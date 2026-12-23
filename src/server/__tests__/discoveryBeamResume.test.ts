import { describe, expect, it, vi } from 'vitest'
import { MAX_BEAM_RESUBMITS, beamRequestFromTelemetry, resubmitCount, resubmitLostBeamJob } from '../discoveryBeamResume'
import { isBeamJobNotFound } from '../discoveryBeamClient'

const telemetry = { beamJobId: 'b1', depth: 'complete_profile', maxPages: 9, maxAssets: 30, categories: ['logo'], profileSections: ['products'], includeAssets: false, includeSections: ['/menu'], excludeSections: ['/blog'] }
const args = (startBeam: any, t: Record<string, unknown> | null = telemetry) => ({ websiteUrl: 'https://shop.example/', telemetry: t, beamJobId: 'b1', correlationId: 'c1', startBeam })

describe('a job the worker lost while polling', () => {
  it('is started again with the SAME request, under the same worker job id, and reported as restarting', async () => {
    const start = vi.fn(async () => ({ jobId: 'b1' }))
    const r = await resubmitLostBeamJob(args(start))
    expect(r.kind).toBe('restarted')
    expect(start).toHaveBeenCalledTimes(1)
    expect(start.mock.calls[0]).toEqual([{
      website_url: 'https://shop.example/', depth: 'complete_profile', max_pages: 9, max_assets: 30, categories: ['logo'], profile_sections: ['products'],
      include_assets: false, include_sections: ['/menu'], exclude_sections: ['/blog'], cache_reuse: true, job_id: 'b1',
    }, 'c1'])
    expect(r.telemetry).toMatchObject({ beamResubmits: 1, restarting: true })
  })
  it('is bounded: after the allowed restarts it gives up and does not start anything', async () => {
    const start = vi.fn(async () => ({ jobId: 'b1' }))
    let t: Record<string, unknown> = { ...telemetry }
    const kinds: string[] = []
    for (let i = 0; i < MAX_BEAM_RESUBMITS + 2; i += 1) { const r = await resubmitLostBeamJob(args(start, t)); kinds.push(r.kind); t = r.telemetry }
    expect(kinds).toEqual([...Array(MAX_BEAM_RESUBMITS).fill('restarted'), 'gave_up', 'gave_up'])
    expect(start).toHaveBeenCalledTimes(MAX_BEAM_RESUBMITS)
    expect(resubmitCount(t)).toBe(MAX_BEAM_RESUBMITS)
  })
  it('counts an attempt even when the worker is down, so the bound still holds; the last failed attempt gives up', async () => {
    const start = vi.fn(async () => ({ jobId: '', error: 'BEAM_UNREACHABLE: down' }))
    let t: Record<string, unknown> = { ...telemetry }
    const kinds: string[] = []
    for (let i = 0; i < MAX_BEAM_RESUBMITS; i += 1) { const r = await resubmitLostBeamJob(args(start, t)); kinds.push(r.kind); t = r.telemetry; expect(r.telemetry.restarting).toBe(false) }
    expect(kinds).toEqual(['retry_later', 'gave_up'])
  })
  it('defaults to a deep read when the job row has no depth, and tolerates no telemetry at all', () => {
    expect(beamRequestFromTelemetry('https://a.example/', null, 'x')).toMatchObject({ website_url: 'https://a.example/', depth: 'deep', job_id: 'x', cache_reuse: true })
    expect(resubmitCount(null)).toBe(0)
  })
  it('the client recognises exactly the worker\'s "Job not found" (BEAM_404) as lost, not other failures', () => {
    expect(isBeamJobNotFound({ error: 'BEAM_404' })).toBe(true)
    expect(isBeamJobNotFound({ error: 'BEAM_500' })).toBe(false)
    expect(isBeamJobNotFound({ error: 'BEAM_UNREACHABLE: x' })).toBe(false)
    expect(isBeamJobNotFound({ job_id: 'j', status: 'running', error: 'BEAM_404' })).toBe(false)
    expect(isBeamJobNotFound(null)).toBe(false)
  })
})
