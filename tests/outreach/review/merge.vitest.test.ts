import { describe, it, expect } from 'vitest'
import { mergeRecord, mergeAll, mergeBusiness, rebaseAfterSync } from '../../../apps/video-outreach/src/lib/outreach/review/merge.js'

const item = (decision: string | null, at = '2026-12-12T10:00:00.000Z') => ({ decision, profileRevision: 'r1', fingerprint: '', at })
const rec = (rev: number, items: Record<string, any>, updatedAt = '2026-12-12T10:00:00.000Z') => ({ contactKey: 'e:a@x', businessKey: 'd:acme.com', rev, updatedAt, items })

describe('mergeRecord (revision-aware)', () => {
  it('is a no-op for identical copies', () => {
    const a = rec(2, { facts: item('approved') })
    expect(mergeRecord(a, { ...a }, { syncedRev: 2 }).action).toBe('same')
  })
  it('takes the store copy when only the store moved on (fast-forward)', () => {
    const local = rec(1, { facts: item('approved') }); const remote = rec(3, { facts: item('approved'), page: item('approved') })
    const r = mergeRecord(local, remote, { syncedRev: 1 })
    expect(r.action).toBe('take-remote'); expect(r.record).toBe(remote)
  })
  it('keeps this device copy when only this device moved on, so it gets pushed', () => {
    const local = rec(3, { facts: item('approved') }); const remote = rec(1, {})
    expect(mergeRecord(local, remote, { syncedRev: 1 })).toMatchObject({ action: 'keep-local', record: local })
  })
  it('a missing side is just the other side', () => {
    const a = rec(1, {})
    expect(mergeRecord(a, null).action).toBe('keep-local'); expect(mergeRecord(null, a).action).toBe('take-remote')
  })
  it('concurrent edits are merged item by item: nothing silently overwritten, disagreements go back to review', () => {
    const local = rec(3, { facts: item('approved'), script: item('approved'), page: item('overridden') })
    const remote = rec(4, { facts: item('approved'), script: item('overridden'), thumbnail: item('approved') })
    const r = mergeRecord(local, remote, { syncedRev: 2 })
    expect(r.action).toBe('merged'); expect(r.conflicts).toEqual(['script'])
    expect(r.record.rev).toBe(5)
    expect(r.record.items.facts.decision).toBe('approved')
    expect(r.record.items.page.decision).toBe('overridden')       // only this device had it: kept
    expect(r.record.items.thumbnail.decision).toBe('approved')    // only the store had it: kept
    expect(r.record.items.script).toMatchObject({ decision: null, conflict: { local: 'approved', remote: 'overridden' } })
  })
  it('a revoke on one side and an approval on the other is a conflict, never a revived approval', () => {
    const r = mergeRecord(rec(2, { facts: item('approved') }), rec(2, { facts: item(null) }), { syncedRev: 1 })
    expect(r.conflicts).toEqual(['facts']); expect(r.record.items.facts.decision).toBeNull()
  })
})

describe('mergeAll', () => {
  it('reports what to push, what was pulled and the conflicts', () => {
    const local = { a: rec(2, { facts: item('approved') }), b: rec(1, {}), n: rec(1, { page: item('approved') }) }
    const remote = { b: rec(4, { facts: item('approved') }), c: rec(1, {}) }
    const m = mergeAll(local, remote, { a: 1, b: 1, n: 0 })
    expect(Object.keys(m.merged).sort()).toEqual(['a', 'b', 'c', 'n'])
    expect(m.push.sort()).toEqual(['a', 'n'])
    expect(m.pulled.sort()).toEqual(['b', 'c'])
    expect(m.conflicts).toEqual({})
  })
})

describe('mergeBusiness', () => {
  const biz = (rev: number, facts: object, seen: string[] = [], at = '2026-12-12T10:00:00.000Z') => ({ businessKey: 'd:acme.com', rev, facts, profileRevision: 'r', updatedAt: at, seenIn: seen.map((campaignKey) => ({ campaignKey })) })
  it('concurrent changes keep the newer facts, park the other copy in previous, and union where it was seen', () => {
    const r = mergeBusiness(biz(3, { approved: { city: 'Leeds' } }, ['c1']), biz(3, { approved: { city: 'York' } }, ['c2'], '2026-12-12T11:00:00.000Z'), { syncedRev: 2 })
    expect(r.action).toBe('merged')
    expect(r.record.facts).toEqual({ approved: { city: 'York' } })
    expect(r.record.previous[0].facts).toEqual({ approved: { city: 'Leeds' } })
    expect(r.record.seenIn.map((s: any) => s.campaignKey).sort()).toEqual(['c1', 'c2'])
    expect(r.record.rev).toBe(4)
  })
  it('fast-forwards and keeps local like records do', () => {
    expect(mergeBusiness(biz(1, {}), biz(2, { x: 1 }), { syncedRev: 1 }).action).toBe('take-remote')
    expect(mergeBusiness(biz(2, { x: 1 }), biz(1, {}), { syncedRev: 1 }).action).toBe('keep-local')
  })
})

describe('rebaseAfterSync: the baseline is only what the sync result reports', () => {
  const k = 'e:a@x'
  const sent = { [k]: rec(1, { facts: item('approved') }) }
  const current = { [k]: rec(2, { facts: item('approved'), script: item('approved', '2026-12-12T11:00:00.000Z') }) }

  it('an offline or failed sync (unchanged synced map) leaves no baseline, so a later remote copy is merged, not overwritten', () => {
    const b = rebaseAfterSync(sent, current, sent, {}, {})
    expect(b.synced[k]).toBeUndefined()
    expect(b.records[k].rev).toBe(3)
    const remote = rec(1, { facts: item('approved'), assets: item('approved', '2026-12-12T12:00:00.000Z') })
    const m = mergeAll(b.records, { [k]: remote }, b.synced)
    expect(m.merged[k]).toMatchObject({ rev: 4 })
    expect(Object.keys(m.merged[k].items).sort()).toEqual(['assets', 'facts', 'script'])
    expect(m.push).toContain(k)
  })
  it('a successful sync advances the baseline to the store revision and keeps both approvals', () => {
    const remote = rec(2, { facts: item('approved'), assets: item('approved', '2026-12-12T12:00:00.000Z') })
    const b = rebaseAfterSync(sent, current, { [k]: remote }, { [k]: 2 }, {})
    expect(b.synced[k]).toBe(2)
    expect(b.records[k].rev).toBe(3)
    expect(Object.keys(b.records[k].items).sort()).toEqual(['assets', 'facts', 'script'])
  })
  it('an error result keeps the baseline from before the sync', () => {
    const b = rebaseAfterSync(sent, current, sent, { [k]: 1 }, { [k]: 1 })
    expect(b.synced[k]).toBe(1)
    const b2 = rebaseAfterSync(sent, current, sent, {}, { [k]: 1 })
    expect(b2.synced[k]).toBe(1)
  })
  it('a prospect first received from the account while the owner edited another one is kept', () => {
    const a = 'e:a@x'; const bKey = 'e:b@x'
    const sentA = { [a]: rec(1, { facts: item('approved') }) }
    const curA = { [a]: rec(2, { facts: item('approved'), script: item('approved', '2026-12-12T11:00:00.000Z') }) }
    const recB = { ...rec(1, { facts: item('approved') }), contactKey: bKey }
    const b = rebaseAfterSync(sentA, curA, { [a]: sentA[a], [bKey]: recB }, { [a]: 1, [bKey]: 1 }, {})
    expect(b.records[bKey]).toEqual(recB); expect(b.synced[bKey]).toBe(1)
    expect(Object.keys(b.records[a].items).sort()).toEqual(['facts', 'script'])
  })
  it('a newer revocation of Business facts from the account wins over an automatic approval made meanwhile', () => {
    const auto = { decision: 'approved', profileRevision: 'a.example@r1', fingerprint: 'f', at: '2026-12-12T10:00:00.000Z', note: 'Approved in Research' }
    const revoked = { decision: null, profileRevision: '', fingerprint: '', at: '2026-12-12T09:59:00.000Z' }
    const cur = { [k]: rec(1, { facts: auto }) }
    const win = rebaseAfterSync({}, cur, { [k]: rec(2, { facts: { ...revoked, at: '2026-12-12T10:05:00.000Z' } }) }, { [k]: 2 }, {})
    expect(win.records[k].items.facts.decision).toBeNull(); expect(win.records[k].items.facts.note).toBeUndefined()
    // an older revocation does not beat the approval; an approval the owner made themselves (no automatic note) is a real edit and is kept
    expect(rebaseAfterSync({}, cur, { [k]: rec(2, { facts: revoked }) }, { [k]: 2 }, {}).records[k].items.facts.decision).toBe('approved')
    const manual = { [k]: rec(1, { facts: { ...auto, note: '' } }) }
    expect(rebaseAfterSync({}, manual, { [k]: rec(2, { facts: { ...revoked, at: '2026-12-12T10:05:00.000Z' } }) }, { [k]: 2 }, {}).records[k].items.facts.decision).toBe('approved')
  })
  it('a prospect removed meanwhile stays removed, baseline included', () => {
    const b = rebaseAfterSync(sent, {}, sent, { [k]: 1 }, { [k]: 1 })
    expect(b.records[k]).toBeUndefined(); expect(b.synced[k]).toBeUndefined()
  })
})
