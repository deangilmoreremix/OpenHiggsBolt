/**
 * The worker's three job-status flags (partial results, saved progress, shared crawl) must travel from the Beam status
 * through the status route into the response the modal reads, and only when the worker said exactly true.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { buildDiscoveryJobResponse } from '../discoveryJobResponse'

const row = (telemetry: Record<string, unknown> | null) => ({
  id: 'job_1', status: 'running', website_url: 'https://shop.example/', created_at: '2026-01-01T00:00:00Z', started_at: null, completed_at: null,
  telemetry_json: telemetry, final_result_json: null, fast_result_json: null, error_code: null, error_message: null,
}) as never

describe('buildDiscoveryJobResponse flags', () => {
  it('carries each flag only when the stored telemetry has it as true', () => {
    const r = buildDiscoveryJobResponse(row({ partialResults: true, checkpointAvailable: true, sharedCrawl: true }))
    expect(r.partialResults).toBe(true)
    expect(r.checkpointAvailable).toBe(true)
    expect(r.sharedCrawl).toBe(true)
    const none = buildDiscoveryJobResponse(row({ partialResults: 'true', checkpointAvailable: false }))
    expect(none.partialResults).toBeUndefined()
    expect(none.checkpointAvailable).toBeUndefined()
    expect(none.sharedCrawl).toBeUndefined()
  })
})

let beamStatus: Record<string, unknown> = {}
vi.mock('next/server', () => ({
  NextRequest: class {},
  NextResponse: { json: (body: unknown, init?: { status?: number }) => ({ body, status: init?.status ?? 200 }) },
}))
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: 'user_1' }) }))
vi.mock('@/server/dbTimeout', () => ({ withDbTimeout: (p: Promise<unknown>) => p, DiscoveryDbTimeoutError: class extends Error {}, DISCOVERY_BUSY_MESSAGE: 'busy' }))
vi.mock('@/server/discoveryJobs', () => ({
  getDiscoveryJobForUser: async () => ({
    id: 'job_1', status: 'running', website_url: 'https://shop.example/', created_at: '2026-01-01T00:00:00Z', started_at: null, completed_at: null,
    telemetry_json: { beamJobId: 'beam-1', depth: 'deep' }, final_result_json: null, fast_result_json: null,
  }),
  updateDiscoveryJob: async () => null,
}))
vi.mock('@/server/discoveryBeamPoll', () => ({ normalizeBeamResult: () => null }))
vi.mock('@/server/discoveryBeamClient', () => ({
  isBeamConfigured: () => true,
  isBeamTransportError: () => false,
  getBeamJobStatus: async () => beamStatus,
  startBeamDiscovery: async () => ({ jobId: 'beam-1' }),
}))

beforeEach(() => { beamStatus = {} })

describe('status route while a deep crawl runs', () => {
  const call = async () => {
    const { GET } = await import('@/app/api/personalization/discover-assets/status/route')
    const req = { nextUrl: new URL('https://app.example/api/personalization/discover-assets/status?jobId=job_1'), headers: new Headers() }
    return (await GET(req as never)) as unknown as { body: Record<string, unknown> }
  }

  it('passes the worker flags on to the modal', async () => {
    beamStatus = { status: 'running', pages_discovered: 8, pages_completed: 3, partial_results: true, checkpoint_available: true, shared_crawl: true }
    const { body } = await call()
    expect(body.status).toBe('running')
    expect(body.partialResults).toBe(true)
    expect(body.checkpointAvailable).toBe(true)
    expect(body.sharedCrawl).toBe(true)
  })

  it('reports no flag from an older worker that does not send them', async () => {
    beamStatus = { status: 'running', pages_discovered: 8, pages_completed: 3 }
    const { body } = await call()
    expect(body.partialResults).toBeUndefined()
    expect(body.checkpointAvailable).toBeUndefined()
    expect(body.sharedCrawl).toBeUndefined()
  })
})
