/**
 * A deep crawl that the worker lost (it restarted) is started again from its checkpoint by the status route. The restart must
 * carry the same scope the crawl was first asked for, including the paths the caller included or excluded.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest'

const startBeamDiscovery = vi.fn(async (_req: Record<string, unknown>, _cid?: string) => ({ jobId: 'beam-1' }))
const updateDiscoveryJob = vi.fn(async () => null)
let resumesSoFar = 0
let beamReply: Record<string, unknown> = { status: 'interrupted', pages_discovered: 3, pages_completed: 3 }
let lostSoFar = 0

vi.mock('next/server', () => ({
  NextRequest: class {},
  NextResponse: { json: (body: unknown, init?: { status?: number }) => ({ body, status: init?.status ?? 200 }) },
}))
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: 'user_1' }) }))
vi.mock('@/server/dbTimeout', () => ({
  withDbTimeout: (p: Promise<unknown>) => p,
  DiscoveryDbTimeoutError: class extends Error {},
  DISCOVERY_BUSY_MESSAGE: 'busy',
}))
vi.mock('@/server/discoveryJobs', () => ({
  getDiscoveryJobForUser: async () => ({
    id: 'job_1', status: 'running', website_url: 'https://shop.example/', started_at: new Date().toISOString(),
    telemetry_json: {
      beamJobId: 'beam-1', beamResumes: resumesSoFar, beamResubmits: lostSoFar, depth: 'deep', maxPages: 12, maxAssets: 30, categories: ['logo'], profileSections: ['products'],
      includeSections: ['/menu', '/shop'], excludeSections: ['/blog'],
    },
  }),
  updateDiscoveryJob: (...a: unknown[]) => (updateDiscoveryJob as unknown as (...x: unknown[]) => Promise<null>)(...a),
}))
vi.mock('@/server/discoveryJobResponse', () => ({ buildDiscoveryJobResponse: (j: unknown) => ({ job: j }) }))
vi.mock('@/server/discoveryBeamPoll', () => ({ normalizeBeamResult: () => null }))
vi.mock('@/server/discoveryBeamClient', () => ({
  isBeamConfigured: () => true,
  isBeamTransportError: (b: Record<string, unknown>) => !('job_id' in b) && !('status' in b),
  isBeamJobNotFound: (b: Record<string, unknown>) => b?.error === 'BEAM_404',
  getBeamJobStatus: async () => beamReply,
  startBeamDiscovery: (req: Record<string, unknown>, cid?: string) => startBeamDiscovery(req, cid),
}))

beforeEach(() => { startBeamDiscovery.mockClear(); updateDiscoveryJob.mockClear(); resumesSoFar = 0; lostSoFar = 0; beamReply = { status: 'interrupted', pages_discovered: 3, pages_completed: 3 } })

describe('resuming an interrupted crawl', () => {
  it('forwards the path restrictions it was first asked for', async () => {
    const { GET } = await import('@/app/api/personalization/discover-assets/status/route')
    const req = { nextUrl: new URL('https://app.example/api/personalization/discover-assets/status?jobId=job_1'), headers: new Headers() }
    await GET(req as never)
    expect(startBeamDiscovery).toHaveBeenCalledTimes(1)
    expect(startBeamDiscovery.mock.calls[0][0]).toMatchObject({
      job_id: 'beam-1', depth: 'deep', max_pages: 12, categories: ['logo'],
      include_sections: ['/menu', '/shop'], exclude_sections: ['/blog'],
    })
  })

  it('ends the job with an error once the allowed restarts are used up, instead of reporting it as running', async () => {
    resumesSoFar = 2
    const { GET } = await import('@/app/api/personalization/discover-assets/status/route')
    const req = { nextUrl: new URL('https://app.example/api/personalization/discover-assets/status?jobId=job_1'), headers: new Headers() }
    await GET(req as never)
    expect(startBeamDiscovery).not.toHaveBeenCalled()
    expect(updateDiscoveryJob).toHaveBeenCalledTimes(1)
    expect(updateDiscoveryJob.mock.calls[0] as unknown[]).toEqual(['job_1', expect.objectContaining({ status: 'error', errorCode: 'DISCOVERY_INTERRUPTED', expectedStatus: 'running' })])
  })
})

const getStatus = async () => {
  const { GET } = await import('@/app/api/personalization/discover-assets/status/route')
  const req = { nextUrl: new URL('https://app.example/api/personalization/discover-assets/status?jobId=job_1'), headers: new Headers() }
  return (await GET(req as never)) as unknown as { body: Record<string, any>; status: number }
}

describe('a job the worker lost while the customer was waiting (Job not found)', () => {
  it('starts the same request again once, says it is restarting, and keeps the job running', async () => {
    beamReply = { error: 'BEAM_404' }
    const res = await getStatus()
    expect(startBeamDiscovery).toHaveBeenCalledTimes(1)
    expect(startBeamDiscovery.mock.calls[0][0]).toMatchObject({ job_id: 'beam-1', depth: 'deep', max_pages: 12, include_sections: ['/menu', '/shop'], exclude_sections: ['/blog'] })
    expect(res.body).toMatchObject({ status: 'running', restarting: true })
    expect(updateDiscoveryJob.mock.calls[0] as unknown[]).toEqual(['job_1', expect.objectContaining({ status: 'running', telemetry: expect.objectContaining({ beamResubmits: 1, restarting: true }) })])
  })
  it('after the allowed restarts the job ends with a plain "lost" error and nothing is started', async () => {
    beamReply = { error: 'BEAM_404' }
    lostSoFar = 2
    const res = await getStatus()
    expect(startBeamDiscovery).not.toHaveBeenCalled()
    expect(updateDiscoveryJob.mock.calls[0] as unknown[]).toEqual(['job_1', expect.objectContaining({ status: 'error', errorCode: 'DISCOVERY_JOB_LOST', expectedStatus: 'running' })])
    const message = (updateDiscoveryJob.mock.calls[0] as unknown as [string, { errorMessage: string }])[1].errorMessage
    expect(message).not.toMatch(/beam|scrapling|worker|404|not found/i)
    expect(res).toBeTruthy()
  })
})

describe('a worker failure is told to the customer in plain words', () => {
  it.each([
    ['robots.txt disallows crawling the homepage', undefined, 'DISCOVERY_ROBOTS_BLOCKED'],
    ['Site blocks automated access (CAPTCHA / auth wall)', 'vendor-challenge-title', 'DISCOVERY_SITE_BLOCKED'],
    ['Homepage could not be fetched', undefined, 'DISCOVERY_SITE_UNREACHABLE'],
  ])('%s -> %s', async (error, blocked, expected) => {
    beamReply = { job_id: 'beam-1', status: 'error', error, pages_discovered: 0, pages_completed: 0, result: blocked ? { blocked_reason: blocked } : undefined }
    await getStatus()
    const patch = updateDiscoveryJob.mock.calls[0] as unknown as [string, { status: string; errorCode: string; errorMessage: string }]
    expect(patch[1]).toMatchObject({ status: 'error', errorCode: expected })
    expect(patch[1].errorMessage).not.toMatch(/beam|scrapling|robots\.txt|captcha|traceback/i)
  })
})
