import { describe, it, expect, vi } from 'vitest'
import * as B from '../../../apps/video-outreach/src/lib/outreach/bulkCampaign.js'

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`)
const noSleep = async () => {}
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, removeItem: (k: string) => { m.delete(k) } } }

describe('staged limits', () => {
  it('runs the first stage and defers the rest in order', () => {
    const ps = ids(120).map((id) => ({ id }))
    const plan = B.planStage(ps, 30)
    expect(plan.run).toHaveLength(30); expect(plan.deferred).toHaveLength(90); expect(plan.nextStage).toBe(100)
    expect(B.planStage(ps, 100).run).toHaveLength(100)
    expect(B.planStage(ps, 7).stage).toBe(30)
    expect(B.stageLimit(31)).toBe(100); expect(B.stageLimit(251)).toBe(500); expect(B.stageLimit(9999)).toBe(500)
  })
  it('never accepts more than the hard maximum', () => {
    const plan = B.planStage(ids(600).map((id) => ({ id })), 500)
    expect(plan.run).toHaveLength(500); expect(plan.overHardMax).toBe(100); expect(plan.nextStage).toBeNull()
    expect(B.createRun({ id: 'r', prospectIds: ids(700), stage: 500 }).items).toHaveLength(500)
  })
  it('bounds chunk size, concurrency, throttle and attempts', () => {
    expect(B.clampOptions({ chunkSize: 9999, concurrency: 99, throttleMs: -5, maxAttempts: 0 })).toEqual({ chunkSize: 25, concurrency: 6, throttleMs: 0, maxAttempts: 1 })
    expect(B.clampOptions({})).toEqual({ chunkSize: 10, concurrency: 3, throttleMs: 250, maxAttempts: 3 })
    expect(B.clampOptions({ chunkSize: 'x' }).chunkSize).toBe(10)
  })
})

describe('readiness', () => {
  const all = Object.fromEntries(B.READINESS_FIELDS.map((f) => [f, true]))
  it('is ready only when everything is there; video, link and message block', () => {
    expect(B.readinessFor({ id: 'a', firstName: 'A' }, all)).toMatchObject({ state: 'ready', score: 100, missing: [] })
    const r = B.readinessFor({ id: 'a' }, { ...all, thumbnail: false, link: false })
    expect(r.state).toBe('blocked'); expect(r.blockers).toEqual(['link']); expect(r.missing).toEqual(['thumbnail', 'link']); expect(r.score).toBe(80)
    expect(B.readinessFor({ id: 'a' }, { ...all, thumbnail: false }).state).toBe('partial')
    expect(B.readinessFor({ id: 'a' }, {}).score).toBe(0)
  })
  it('reads the draft tolerantly and never mutates it', () => {
    const draft = { greeting: 'Hi {{firstname}}', video: { url: 'https://v/x.mp4' }, email: { subject: 's', body: 'b' }, campaign: { links: [{ contactId: 'c1', link: 'https://x/y', thumbnailUrl: 'https://t/1.gif' }] }, research: { c1: { status: 'complete', snapshot: { business: { name: 'A', description: 'd' }, brand: { colors: ['#fff'] }, assets: [{ url: 'u' }] } } } }
    const before = JSON.stringify(draft)
    const inp = B.readinessInputsFromDraft(draft, { id: 'c1', page: { url: 'https://p' } })
    expect(Object.values(inp).every(Boolean)).toBe(true)
    expect(JSON.stringify(draft)).toBe(before)
    expect(Object.values(B.readinessInputsFromDraft({}, { id: 'zz' })).some(Boolean)).toBe(false)
    expect(Object.values(B.readinessInputsFromDraft(null, null)).some(Boolean)).toBe(false)
  })
  it('summarises', () => {
    const rows = [B.readinessFor({ id: '1' }, { video: true, link: true, message: true }), B.readinessFor({ id: '2' }, {})]
    expect(B.summarizeReadiness(rows)).toMatchObject({ total: 2, partial: 1, blocked: 1, ready: 0 })
    expect(B.summarizeReadiness([])).toMatchObject({ total: 0, averageScore: 0 })
  })
})

describe('run state machine', () => {
  it('cancel keeps finished work; resume re-queues cancelled', () => {
    let r = B.createRun({ id: 'r', prospectIds: ids(5), stage: 30 })
    r = B.markDone(B.markRunning(r, ['p0', 'p1']), 'p0')
    r = B.cancelRun(r)
    expect(B.runCounts(r)).toMatchObject({ done: 1, running: 1, cancelled: 3, queued: 0 })
    expect(B.nextChunk(r)).toEqual([])
    r = B.resumeRun(r)
    expect(B.runCounts(r).queued).toBe(3)
  })
  it('recovers an interrupted run without losing done items, and counts the recovery', () => {
    let r = B.createRun({ id: 'r', prospectIds: ids(4) })
    r = B.markDone(B.markRunning(r, ['p0', 'p1', 'p2']), 'p0')
    const st = mem(); B.saveRun(st, 'u1', r)
    const back = B.loadRun(st, 'u1', '')!
    expect(B.isInterrupted(back)).toBe(true)
    const rec = B.recoverRun(back)
    expect(B.runCounts(rec)).toMatchObject({ done: 1, queued: 3, running: 0 }); expect(rec.recovered).toBe(1)
    expect(rec.items.find((i: any) => i.id === 'p1').attempts).toBe(1)
  })
  it('retries only failed items below the attempt limit', () => {
    let r = B.createRun({ id: 'r', prospectIds: ids(3) })
    r = B.markFailed(B.markRunning(r, ['p0', 'p1', 'p2']), 'p0', 'boom')
    r = B.markDone(r, 'p1'); r = B.markFailed(r, 'p2', 'x')
    r = B.retryFailed(r, 1)
    expect(B.runCounts(r)).toMatchObject({ failed: 2, done: 1, queued: 0 })
    r = B.retryFailed(r, 3)
    expect(B.runCounts(r)).toMatchObject({ queued: 2, done: 1 })
  })
  it('raises the stage with the deferred prospects, keeping results', () => {
    let r = B.createRun({ id: 'r', prospectIds: ids(40), stage: 30 })
    expect(r.deferred).toHaveLength(10)
    r = B.markDone(B.markRunning(r, ['p0']), 'p0', 'https://l/0')
    r = B.raiseStage(r, 100)
    expect(r.items).toHaveLength(40); expect(r.deferred).toHaveLength(0); expect(r.items[0].ref).toBe('https://l/0'); expect(r.stage).toBe(100)
    expect(B.raiseStage(r, 30)).toBe(r)
  })
  it('refuses to load foreign or oversize runs', () => {
    const st = mem(); st.setItem(B.runKey('u', 'c'), JSON.stringify({ v: 2, items: [], deferred: [] }))
    expect(B.loadRun(st, 'u', 'c')).toBeNull(); expect(B.loadRun(st, 'other', 'c')).toBeNull()
    st.setItem(B.runKey('u', 'c'), '{bad'); expect(B.loadRun(st, 'u', 'c')).toBeNull()
  })
})

describe('runChunks', () => {
  it('processes everything in chunks within the concurrency bound and throttles between chunks', async () => {
    const r0 = B.createRun({ id: 'r', prospectIds: ids(23) })
    let live = 0; let peak = 0; const sleeps: number[] = []
    const out = await B.runChunks(r0, async (id) => { live += 1; peak = Math.max(peak, live); await Promise.resolve(); live -= 1; return `https://l/${id}` }, { chunkSize: 10, concurrency: 4, throttleMs: 50, sleep: async (ms: number) => { sleeps.push(ms) } })
    expect(out.state).toBe('complete'); expect(B.runCounts(out).done).toBe(23); expect(peak).toBeLessThanOrEqual(4); expect(peak).toBeGreaterThan(1)
    expect(sleeps).toEqual([50, 50])
    expect(out.items[22].ref).toBe('https://l/p22')
  })
  it('a failing prospect does not stop the others', async () => {
    const out = await B.runChunks(B.createRun({ id: 'r', prospectIds: ids(6) }), async (id) => { if (id === 'p2') throw new Error('site down'); }, { sleep: noSleep })
    expect(B.runCounts(out)).toMatchObject({ done: 5, failed: 1 }); expect(out.items[2].error).toBe('site down'); expect(out.state).toBe('complete')
  })
  it('stops starting new work after a cancel and can be resumed to finish', async () => {
    const ctl = new AbortController(); const seen: string[] = []
    const out = await B.runChunks(B.createRun({ id: 'r', prospectIds: ids(30) }), async (id) => { seen.push(id); if (seen.length === 12) ctl.abort() }, { chunkSize: 5, concurrency: 1, signal: ctl.signal, sleep: noSleep })
    expect(out.state).toBe('cancelled'); expect(seen.length).toBeLessThan(30)
    expect(B.runCounts(out).running).toBe(0)
    const done = B.runCounts(out).done
    const again = await B.runChunks(B.resumeRun(out), async () => {}, { sleep: noSleep })
    expect(again.state).toBe('complete'); expect(B.runCounts(again).done).toBe(30); expect(done).toBeLessThan(30)
  })
  it('saves after each chunk and survives a failing save', async () => {
    const save = vi.fn(() => { throw new Error('quota') }); const prog = vi.fn()
    const out = await B.runChunks(B.createRun({ id: 'r', prospectIds: ids(12) }), async () => {}, { chunkSize: 5, save, onProgress: prog, sleep: noSleep })
    expect(out.state).toBe('complete'); expect(save.mock.calls.length).toBeGreaterThanOrEqual(6); expect(prog).toHaveBeenCalled()
  })
  it('a retry of a failed item uses a higher attempt number', async () => {
    const attempts: number[] = []
    let r = await B.runChunks(B.createRun({ id: 'r', prospectIds: ['p0'] }), async (_id, { attempt }) => { attempts.push(attempt); if (attempt < 2) throw new Error('flaky') }, { sleep: noSleep })
    expect(r.items[0].status).toBe('failed')
    r = await B.runChunks(B.retryFailed(r), async (_id, { attempt }) => { attempts.push(attempt) }, { sleep: noSleep })
    expect(attempts).toEqual([1, 2]); expect(r.state).toBe('complete')
  })
})

describe('export', () => {
  it('writes links and readiness and neutralises formulas; email only on request', () => {
    const rows = [B.readinessFor({ id: 'a', firstName: '=cmd', company: 'Acme, Inc' }, { video: true, link: true, message: true })]
    const links = { a: { link: 'https://x/y', pageUrl: 'https://p/z?c=1' } }
    const csv = B.readinessCsv(rows, { links, contacts: [{ id: 'a', email: 'a@b.co' }] })
    expect(csv.split('\r\n')[0]).toBe('name,company,state,score,profile,brand,summary,assets,script,video,thumbnail,message,page,link,missing,video_link,page_link')
    expect(csv).toContain("'=cmd"); expect(csv).toContain('"Acme, Inc"'); expect(csv).toContain('https://p/z?c=1'); expect(csv).not.toContain('a@b.co')
    expect(B.readinessCsv(rows, { contacts: [{ id: 'a', email: 'a@b.co' }], includeEmail: true })).toContain('a@b.co')
  })
})
