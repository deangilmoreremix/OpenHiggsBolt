import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

// VO-05: the Scrapling worker scales to zero. A job that already finished is answered from its saved row, so reading it again (a reopened profile, a second
// tab, the Outreach card) never wakes the worker. A job that is still running is the only one that asks the worker for progress.
let job: Record<string, unknown>
const getBeamJobStatus = vi.fn(async () => ({ job_id: 'beam-9', status: 'running', pages_discovered: 4, pages_completed: 2, result: null }))
const isBeamTransportError = (b: any) => !('job_id' in b)
const row = (over: Record<string, unknown> = {}) => ({
  id: 'job-1', clerk_user_id: 'user-1', website_url: 'https://a.example', status: 'complete', fast_result_json: null, browser_result_json: null,
  final_result_json: { discoveredAssets: [{ id: 'x', sourceUrl: 'https://a.example/x.jpg', category: 'logo' }] }, telemetry_json: { beamJobId: 'beam-9' },
  error_code: null, error_message: null, created_at: '2026-01-01T00:00:00Z', started_at: '2026-01-01T00:00:01Z', completed_at: '2026-01-01T00:01:00Z', expires_at: '2027-01-01T00:00:00Z', ...over,
})
const get = () => new NextRequest('http://localhost/api/personalization/discover-assets?jobId=job-1', { method: 'GET' })

beforeEach(() => {
  vi.resetModules(); vi.clearAllMocks(); job = row()
  vi.doMock('@clerk/nextjs/server', () => ({ auth: vi.fn(async () => ({ userId: 'user-1' })) }))
  vi.doMock('@/server/discoveryJobs', () => ({ createDiscoveryJob: vi.fn(), updateDiscoveryJob: vi.fn(async () => job), getDiscoveryJobForUser: vi.fn(async () => job) }))
  vi.doMock('@/server/discoveryBeamClient', () => ({ getBeamJobStatus, isBeamConfigured: () => true, isBeamTransportError, startBeamDiscovery: vi.fn(), cancelBeamJob: vi.fn() }))
  vi.doMock('@/server/personalizationLog', () => ({ logPersonalization: vi.fn(), createCorrelationId: vi.fn(() => 'cid'), sanitizeForLog: vi.fn((v: unknown) => v) }))
  vi.doMock('@/server/envValidation', () => ({ validatePersonalizationEnv: vi.fn(() => ({ valid: true })) }))
})

describe('GET /api/personalization/discover-assets?jobId= does not wake the worker for a finished job', () => {
  for (const status of ['complete', 'error', 'cancelled']) {
    it(`answers a ${status} job from its saved row`, async () => {
      job = row({ status })
      const { GET } = await import('../app/api/personalization/discover-assets/route')
      const res = await GET(get()); expect(res.status).toBe(200)
      expect(getBeamJobStatus).not.toHaveBeenCalled()
      expect((await res.json()).status).toBe(status)
    })
  }
  it('still asks the worker about a job that is running', async () => {
    job = row({ status: 'running', completed_at: null, final_result_json: null })
    const { GET } = await import('../app/api/personalization/discover-assets/route')
    const res = await GET(get()); expect(getBeamJobStatus).toHaveBeenCalledTimes(1)
    expect((await res.json()).pagesCrawled).toBe(4)
  })
})
