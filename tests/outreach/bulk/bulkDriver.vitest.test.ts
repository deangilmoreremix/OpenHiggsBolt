import { describe, it, expect, vi } from 'vitest'
import { createBulkDriver } from '../../../apps/video-outreach/src/lib/outreach/bulkDriver.js'
import { loadRun, saveRun, createRun, markRunning } from '../../../apps/video-outreach/src/lib/outreach/bulkCampaign.js'

const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, removeItem: (k: string) => { m.delete(k) }, m } }
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`)
const mk = (over: any = {}) => {
  const storage = memory(); const worker = vi.fn(async (_id: string) => 'ok')
  const d = createBulkDriver({ storage: storage as any, ownerId: () => 'u1', campaignId: () => 'camp1', listIds: () => ids(over.n ?? 5), worker: over.worker || worker, options: { chunkSize: 2, concurrency: 2, throttleMs: 0 }, onChange: over.onChange, newId: () => 'run1' })
  return { d, storage, worker: over.worker || worker }
}

describe('bulk driver', () => {
  it('Start runs every prospect of the stage and saves the run', async () => {
    const { d, storage, worker } = mk()
    expect(d.snapshot().run).toBeNull(); expect(d.snapshot().canStart).toBe(true)
    await d.start(30)
    const s = d.snapshot()
    expect(worker).toHaveBeenCalledTimes(5)
    expect(s.counts).toMatchObject({ total: 5, done: 5, failed: 0 }); expect(s.run!.state).toBe('complete'); expect(s.canContinue).toBe(false)
    expect(loadRun(storage as any, 'u1', 'camp1')!.items.every((i) => i.status === 'done')).toBe(true)
  })
  it('only the staged number of prospects run; the rest wait, and "next stage" adds them without redoing finished ones', async () => {
    const worker = vi.fn(async () => '')
    const { d } = mk({ n: 40, worker })
    await d.start(30)
    expect(worker).toHaveBeenCalledTimes(30); expect(d.snapshot().counts!.deferred).toBe(10); expect(d.snapshot().canRaise).toBe(true); expect(d.snapshot().nextStage).toBe(100)
    await d.raise()
    expect(worker).toHaveBeenCalledTimes(40); expect(d.snapshot().counts).toMatchObject({ done: 40, deferred: 0 })
  })
  it('Cancel stops new work; Continue finishes only what was left', async () => {
    let release!: () => void; const gate = new Promise<void>((r) => { release = r })
    const calls: string[] = []
    const worker = vi.fn(async (id: string) => { calls.push(id); if (id === 'p1') await gate; return '' })
    const { d } = mk({ worker })
    const running = d.start(30)
    await vi.waitFor(() => expect(calls).toContain('p1'))
    expect(d.snapshot().running).toBe(true); expect(d.snapshot().canCancel).toBe(true)
    const stopping = d.cancel(); release(); await stopping; await running
    const s = d.snapshot()
    expect(s.run!.state).toBe('cancelled'); expect(s.canContinue).toBe(true); expect(s.counts!.done).toBeLessThan(5)
    const doneBefore = s.run!.items.filter((i) => i.status === 'done').map((i) => i.id)
    const callsBefore = worker.mock.calls.length
    await d.continueRun()
    expect(d.snapshot().run!.state).toBe('complete'); expect(d.snapshot().counts!.done).toBe(5)
    expect(worker.mock.calls.length - callsBefore).toBe(5 - doneBefore.length) // finished prospects were not redone
  })
  it('a failing prospect fails alone; Retry failed runs only that one', async () => {
    let fail = true
    const worker = vi.fn(async (id: string) => { if (id === 'p3' && fail) throw new Error('Page: facts not approved'); return '' })
    const { d } = mk({ worker })
    await d.start(30)
    let s = d.snapshot(); expect(s.counts).toMatchObject({ done: 4, failed: 1 }); expect(s.canRetry).toBe(true)
    expect(s.run!.items.find((i) => i.id === 'p3')!.error).toBe('Page: facts not approved')
    fail = false; const before = worker.mock.calls.length
    await d.retry()
    s = d.snapshot(); expect(s.counts).toMatchObject({ done: 5, failed: 0 }); expect(worker.mock.calls.length - before).toBe(1); expect(s.canRetry).toBe(false)
  })
  it('stops retrying an item that has used its attempts', async () => {
    const worker = vi.fn(async () => { throw new Error('nope') })
    const { d } = mk({ n: 1, worker })
    await d.start(30); await d.retry(); await d.retry()
    expect(worker).toHaveBeenCalledTimes(3); expect(d.snapshot().canRetry).toBe(false)
  })
  it('resumes after a reload: a saved half-done run offers Continue and finishes without redoing finished work', async () => {
    const storage = memory()
    let r = createRun({ id: 'run1', campaignId: 'camp1', stage: 30, prospectIds: ids(4) })
    r = markRunning(r, ['p1', 'p2'])
    r = { ...r, items: r.items.map((i) => (i.id === 'p1' ? { ...i, status: 'done' } : i)) } as any // p1 finished, p2 was in progress when the tab closed
    saveRun(storage as any, 'u1', r)
    const worker = vi.fn(async () => '')
    const d = createBulkDriver({ storage: storage as any, ownerId: () => 'u1', campaignId: () => 'camp1', listIds: () => ids(4), worker, options: { chunkSize: 2, throttleMs: 0 } })
    const s = d.snapshot()
    expect(s.interrupted).toBe(true); expect(s.canContinue).toBe(true); expect(s.running).toBe(false)
    await d.continueRun()
    expect(worker.mock.calls.map((c: any[]) => c[0]).sort()).toEqual(['p2', 'p3', 'p4']) // p1 not redone
    expect(d.snapshot().run!.state).toBe('complete'); expect(d.snapshot().run!.recovered).toBe(1)
  })
  it('keeps runs apart per owner and campaign', async () => {
    const { d, storage } = mk(); await d.start(30)
    expect(loadRun(storage as any, 'someone-else', 'camp1')).toBeNull(); expect(loadRun(storage as any, 'u1', 'other-campaign')).toBeNull()
  })
  it('does nothing without prospects, and never starts two runs at once', async () => {
    const empty = mk({ n: 0 }); await empty.d.start(30); expect(empty.d.snapshot().run).toBeNull()
    let release!: () => void; const gate = new Promise<void>((r) => { release = r })
    const worker = vi.fn(async () => { await gate; return '' })
    const { d } = mk({ worker, n: 2 })
    const a = d.start(30); const b = d.start(30)
    release(); await Promise.all([a, b])
    expect(worker).toHaveBeenCalledTimes(2)
  })
  it('a throwing screen callback cannot stop the run', async () => {
    const { d, worker } = mk({ onChange: () => { throw new Error('ui') } })
    await d.start(30); expect(worker).toHaveBeenCalledTimes(5); expect(d.snapshot().run!.state).toBe('complete')
  })
})
