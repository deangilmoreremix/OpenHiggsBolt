/**
 * A deep crawl that the worker lost (it restarted) is started again from its checkpoint by the status route. The restart must
 * carry the same scope the crawl was first asked for, including the paths the caller included or excluded.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest'

const startBeamDiscovery = vi.fn(async (_req: Record<string, unknown>, _cid?: string) => ({ jobId: 'beam-1' }))
const updateDiscoveryJob = vi.fn(async () => null)
let resumesSoFar = 0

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
      beamJobId: 'beam-1', beamResumes: resumesSoFar, depth: 'deep', maxPages: 12, maxAssets: 30, categories: ['logo'], profileSections: ['products'],
      includeSections: ['/menu', '/shop'], excludeSections: ['/blog'],
    },
  }),
  updateDiscoveryJob: (...a: unknown[]) => (updateDiscoveryJob as unknown as (...x: unknown[]) => Promise<null>)(...a),
}))
vi.mock('@/server/discoveryJobResponse', () => ({ buildDiscoveryJobResponse: (j: unknown) => ({ job: j }) }))
vi.mock('@/server/discoveryBeamPoll', () => ({ normalizeBeamResult: () => null }))
vi.mock('@/server/discoveryBeamClient', () => ({
  isBeamConfigured: () => true,
  isBeamTransportError: () => false,
  getBeamJobStatus: async () => ({ status: 'interrupted', pages_discovered: 3, pages_completed: 3 }),
  startBeamDiscovery: (req: Record<string, unknown>, cid?: string) => startBeamDiscovery(req, cid),
}))

beforeEach(() => { startBeamDiscovery.mockClear(); updateDiscoveryJob.mockClear(); resumesSoFar = 0 })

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
    expect(updateDiscoveryJob.mock.calls[0] as unknown[]).toEqual(['job_1', expect.objectContaining({ status: 'error', errorCode: 'BEAM_INTERRUPTED', expectedStatus: 'running' })])
  })
})
