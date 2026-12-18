import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

let authUserId: string | null = 'user-1'
let job: Record<string, unknown> | null
const cancelBeamJob = vi.fn(async () => true)
let beamStatus: any = { error: 'BEAM_UNREACHABLE' }
const getBeamJobStatus = vi.fn(async () => beamStatus)
const isBeamTransportError = (b: any) => !('job_id' in b)
const updateDiscoveryJob = vi.fn(async (_id: string, patch: Record<string, unknown>) => ({ ...(job as object), status: patch.status, error_code: patch.errorCode, ...(patch.finalResult ? { final_result_json: patch.finalResult } : {}), ...(patch.telemetry ? { telemetry_json: patch.telemetry } : {}) }))
const getDiscoveryJobForUser = vi.fn(async (_id: string, owner: string) => (job && job.clerk_user_id === owner ? job : null))

const row = (over: Record<string, unknown> = {}) => ({
  id: 'job-1', clerk_user_id: 'user-1', website_url: 'https://a.example', status: 'running',
  fast_result_json: null, browser_result_json: null, final_result_json: null,
  telemetry_json: { beamJobId: 'beam-9' }, error_code: null, error_message: null,
  created_at: '2026-01-01T00:00:00Z', started_at: '2026-01-01T00:00:01Z', completed_at: null, expires_at: '2027-01-01T00:00:00Z', ...over,
})
const post = (body: unknown) => new NextRequest('http://localhost/api/personalization/discover-assets/cancel', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } })

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  authUserId = 'user-1'
  beamStatus = { error: 'BEAM_UNREACHABLE' }
  job = row()
  vi.doMock('@clerk/nextjs/server', () => ({ auth: vi.fn(async () => ({ userId: authUserId })) }))
  vi.doMock('@/server/discoveryJobs', () => ({ getDiscoveryJobForUser, updateDiscoveryJob }))
  vi.doMock('@/server/discoveryBeamClient', () => ({ cancelBeamJob, getBeamJobStatus, isBeamTransportError }))
})

describe('POST /api/personalization/discover-assets/cancel', () => {
  it('stops the Beam worker and closes the job as CANCELLED', async () => {
    const { POST } = await import('../app/api/personalization/discover-assets/cancel/route')
    const res = await POST(post({ jobId: 'job-1' }))
    expect(res.status).toBe(200)
    expect(cancelBeamJob).toHaveBeenCalledWith('beam-9')
    expect(updateDiscoveryJob).toHaveBeenCalledWith('job-1', expect.objectContaining({ status: 'error', errorCode: 'CANCELLED', expectedStatus: 'running' }))
  })

  it("will not cancel, or reveal, another user's job", async () => {
    authUserId = 'someone-else'
    const { POST } = await import('../app/api/personalization/discover-assets/cancel/route')
    const res = await POST(post({ jobId: 'job-1' }))
    expect(res.status).toBe(404)
    expect(cancelBeamJob).not.toHaveBeenCalled()
    expect(updateDiscoveryJob).not.toHaveBeenCalled()
  })

  it('leaves a finished job alone (idempotent) and does not call the worker', async () => {
    job = row({ status: 'complete' })
    const { POST } = await import('../app/api/personalization/discover-assets/cancel/route')
    const res = await POST(post({ jobId: 'job-1' }))
    expect(res.status).toBe(200)
    expect(cancelBeamJob).not.toHaveBeenCalled()
    expect(updateDiscoveryJob).not.toHaveBeenCalled()
  })

  it('needs a jobId', async () => {
    const { POST } = await import('../app/api/personalization/discover-assets/cancel/route')
    expect((await POST(post({}))).status).toBe(400)
    expect((await POST(post({ jobId: 42 }))).status).toBe(400)
  })

  it('closes a quick (non-Beam) job without calling the worker', async () => {
    job = row({ telemetry_json: {} })
    const { POST } = await import('../app/api/personalization/discover-assets/cancel/route')
    expect((await POST(post({ jobId: 'job-1' }))).status).toBe(200)
    expect(cancelBeamJob).not.toHaveBeenCalled()
    expect(updateDiscoveryJob).toHaveBeenCalledTimes(1)
  })

  it('keeps what the worker had found when it is stopped, and reports the pages read', async () => {
    beamStatus = { job_id: 'beam-9', status: 'running', pages_discovered: 12, pages_completed: 5, partial_results: true, result: { discovered_assets: [{ id: 'a1', source_url: 'https://a.example/x.jpg', preview_url: 'https://a.example/x.jpg', category: 'product', extraction_method: 'css', extracted_at: '2026-01-01T00:00:00Z' }] } }
    const { POST } = await import('../app/api/personalization/discover-assets/cancel/route')
    const res = await POST(post({ jobId: 'job-1' }))
    const body = await res.json()
    expect(getBeamJobStatus.mock.invocationCallOrder[0]).toBeLessThan(cancelBeamJob.mock.invocationCallOrder[0])   // read first, then stop
    expect(updateDiscoveryJob).toHaveBeenCalledWith('job-1', expect.objectContaining({ status: 'error', errorCode: 'CANCELLED', telemetry: expect.objectContaining({ pagesCompleted: 5 }) }))
    expect(body.errorCode).toBe('CANCELLED'); expect(body.telemetry.pagesCompleted).toBe(5)
    expect(body.result.discoveredAssets).toHaveLength(1)
  })

  it('a job that finished a moment before the stop is returned as finished, not cancelled', async () => {
    beamStatus = { job_id: 'beam-9', status: 'complete', pages_discovered: 8, pages_completed: 8, result: { discovered_assets: [] } }
    const { POST } = await import('../app/api/personalization/discover-assets/cancel/route')
    const body = await (await POST(post({ jobId: 'job-1' }))).json()
    expect(body.status).toBe('complete'); expect(cancelBeamJob).not.toHaveBeenCalled()
    expect(updateDiscoveryJob).toHaveBeenCalledWith('job-1', expect.objectContaining({ status: 'complete' }))
  })
})
