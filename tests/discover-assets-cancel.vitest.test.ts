import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

// VO-C12: cancelling a discovery job through the app route. Owner-scoped, idempotent, and a finished job is never rewritten.
type Row = Record<string, unknown>
let owner: string | null = 'user-1'
let row: Row | null
let beamConfigured = true
const cancelBeamJob = vi.fn(async () => true)
const updateDiscoveryJob = vi.fn()

const makeRow = (over: Row = {}): Row => ({ id: 'job-1', clerk_user_id: 'user-1', website_url: 'https://acme.example', status: 'running', telemetry_json: { beamJobId: 'beam-9' }, ...over })

beforeEach(() => {
  vi.resetModules(); cancelBeamJob.mockClear(); updateDiscoveryJob.mockReset(); beamConfigured = true; owner = 'user-1'; row = makeRow()
  updateDiscoveryJob.mockImplementation(async (_id: string, input: Row) => (row && row.status === input.expectedStatus ? { ...row, status: input.status } : null))
  vi.doMock('@clerk/nextjs/server', () => ({ auth: vi.fn(async () => ({ userId: owner })) }))
  vi.doMock('@/server/discoveryJobs', () => ({ getDiscoveryJobForUser: vi.fn(async (_id: string, who: string) => (row && row.clerk_user_id === who ? row : null)), updateDiscoveryJob, createDiscoveryJob: vi.fn() }))
  vi.doMock('@/server/discoveryBeamClient', () => ({ cancelBeamJob, isBeamConfigured: () => beamConfigured, startBeamDiscovery: vi.fn(), getBeamJobStatus: vi.fn() }))
})
afterEach(() => { vi.restoreAllMocks() })

const del = (jobId?: string) => new NextRequest(`http://localhost/api/personalization/discover-assets${jobId ? `?jobId=${jobId}` : ''}`, { method: 'DELETE' })
const load = async () => (await import('@/app/api/personalization/discover-assets/route')).DELETE

describe('DELETE /api/personalization/discover-assets', () => {
  it('stops the worker and marks the job cancelled', async () => {
    const res = await (await load())(del('job-1'))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: true, status: 'cancelled', changed: true, workerStopped: true })
    expect(cancelBeamJob).toHaveBeenCalledWith('beam-9')
    expect(updateDiscoveryJob).toHaveBeenCalledWith('job-1', expect.objectContaining({ status: 'cancelled', expectedStatus: 'running' }))
  })
  it('needs a job id, and treats another caller’s job as not found (nothing is cancelled)', async () => {
    expect((await (await load())(del())).status).toBe(400)
    owner = 'user-2'
    const res = await (await load())(del('job-1'))
    expect(res.status).toBe(404)
    expect(cancelBeamJob).not.toHaveBeenCalled(); expect(updateDiscoveryJob).not.toHaveBeenCalled()
  })
  it('never rewrites a finished job, and a repeated cancel changes nothing', async () => {
    for (const status of ['complete', 'error', 'cancelled']) {
      row = makeRow({ status })
      const body = await (await (await load())(del('job-1'))).json()
      expect(body).toMatchObject({ ok: true, status, changed: false })
    }
    expect(cancelBeamJob).not.toHaveBeenCalled(); expect(updateDiscoveryJob).not.toHaveBeenCalled()
  })
  it('lets a result that arrived during the cancel win, and reports the real state', async () => {
    updateDiscoveryJob.mockImplementation(async () => { row = makeRow({ status: 'complete' }); return null })
    const body = await (await (await load())(del('job-1'))).json()
    expect(body).toMatchObject({ ok: true, status: 'complete', changed: false })
  })
  it('works for a job that never went to the worker (no worker call)', async () => {
    row = makeRow({ telemetry_json: null })
    const body = await (await (await load())(del('job-1'))).json()
    expect(body).toMatchObject({ status: 'cancelled', changed: true, workerStopped: false }); expect(cancelBeamJob).not.toHaveBeenCalled()
  })
  it('anonymous callers can only cancel the jobs scoped to their own address', async () => {
    owner = null; row = makeRow({ clerk_user_id: 'anon-1.2.3.4' })
    const req = new NextRequest('http://localhost/api/personalization/discover-assets?jobId=job-1', { method: 'DELETE', headers: { 'x-forwarded-for': '1.2.3.4' } })
    expect((await (await load())(req)).status).toBe(200)
    const other = new NextRequest('http://localhost/api/personalization/discover-assets?jobId=job-1', { method: 'DELETE', headers: { 'x-forwarded-for': '9.9.9.9' } })
    expect((await (await load())(other)).status).toBe(404)
  })
})
