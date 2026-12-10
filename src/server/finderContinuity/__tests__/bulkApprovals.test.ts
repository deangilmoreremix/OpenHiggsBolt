import { describe, expect, it } from 'vitest'
import { approvalFromRow, cleanHost, cleanPlanSnapshot, outcomesFromRpc, validateApprovalWrites } from '../bulkApprovals'

const photo = { refId: 'r1', url: 'https://bella.com/a.jpg', sourcePage: 'https://bella.com/menu', label: 'Pizza', reasons: ['x'], category: 'product' }

describe('validateApprovalWrites', () => {
  const ok = (items: unknown[]) => validateApprovalWrites({ items })
  it('accepts a normal approval and derives "approved" from the signature, never from the caller', () => {
    const r = ok([{ host: 'WWW.Bella.com', campaignId: 'c1', review: { approvedSig: 'sig', approvedAt: '2026-12-10T10:00:00Z' }, approved: false, expectedRevision: 2 }])
    expect(r.ok && r.value[0]).toMatchObject({ host: 'bella.com', campaignId: 'c1', approved: true, expectedRevision: 2 })
    const noSig = ok([{ host: 'a.com', review: {}, approved: true }])
    expect(noSig.ok && noSig.value[0].approved).toBe(false)
    expect(noSig.ok && noSig.value[0].approvedAt).toBeNull()
  })
  it('defaults expectedRevision to 0 (never seen)', () => {
    const r = ok([{ host: 'a.com', review: {} }])
    expect(r.ok && r.value[0].expectedRevision).toBe(0)
  })
  it('rejects bad bodies, hosts, revisions and sizes', () => {
    expect(validateApprovalWrites(null).ok).toBe(false)
    expect(validateApprovalWrites({}).ok).toBe(false)
    expect(ok([]).ok).toBe(false)
    expect(ok(Array.from({ length: 101 }, (_, i) => ({ host: `h${i}.com` }))).ok).toBe(false)
    expect(ok([{ host: 'not a host' }]).ok).toBe(false)
    expect(ok([{ host: 'a.com/path' }]).ok).toBe(false)
    expect(ok([{ host: '' }]).ok).toBe(false)
    expect(ok([{ host: 'a.com', expectedRevision: -1 }]).ok).toBe(false)
    expect(ok([{ host: 'a.com', expectedRevision: 1.5 }]).ok).toBe(false)
    expect(ok([{ host: 'a.com', expectedRevision: '2' }]).ok).toBe(false)
    expect(ok([{ host: 'a.com' }, { host: 'A.com' }]).ok).toBe(false) // same business twice in one call
    expect(ok(['x']).ok).toBe(false)
  })
  it('exactly 100 is allowed', () => {
    expect(ok(Array.from({ length: 100 }, (_, i) => ({ host: `h${i}.com` }))).ok).toBe(true)
  })
  it('cleans the review with the browser store rules: https photos only, known slots only', () => {
    const r = ok([{ host: 'a.com', review: { overrides: { logo: photo, 'product-1': { ...photo, url: 'http://insecure/a.jpg' }, bogus: photo, background: null } } }])
    const o = r.ok ? r.value[0].review.overrides! : {}
    expect(Object.keys(o).sort()).toEqual(['background', 'logo'])
    expect(o.background).toBeNull()
  })
  it('keeps a bounded source video and drops a malformed one', () => {
    const r = ok([{ host: 'a.com', sourceVideo: { id: 'v1', title: 'T'.repeat(500), roles: Array.from({ length: 40 }, (_, i) => `role${i}`) } }, { host: 'b.com', sourceVideo: { title: 'no id' } }])
    expect(r.ok && r.value[0].sourceVideo!.title.length).toBe(200)
    expect(r.ok && r.value[0].sourceVideo!.roles.length).toBe(20)
    expect(r.ok && r.value[1].sourceVideo).toBeNull()
  })
  it('a future approvedAt is clamped to now', () => {
    const r = ok([{ host: 'a.com', review: { approvedSig: 's', approvedAt: '2999-01-01T00:00:00Z' } }])
    expect(r.ok && Date.parse(r.value[0].approvedAt!)).toBeLessThanOrEqual(Date.now())
  })
})

describe('cleanHost', () => {
  it('lowercases, strips www and refuses anything that is not a hostname', () => {
    expect(cleanHost(' WWW.Bella.COM ')).toBe('bella.com')
    expect(cleanHost('bella.com:8080')).toBeNull()
    expect(cleanHost('https://bella.com')).toBeNull()
    expect(cleanHost('a_b.com')).toBeNull()
    expect(cleanHost(42)).toBeNull()
    expect(cleanHost('x'.repeat(260))).toBeNull()
  })
})

describe('cleanPlanSnapshot', () => {
  it('keeps plain values and drops a non-https link-like field', () => {
    const p = cleanPlanSnapshot({ headline: 'Hi', slots: [{ key: 'logo', url: 'https://a.com/l.png', sourcePage: 'javascript:alert(1)', label: 'L' }], logo: { url: 'http://x/y' } })
    expect(p).toEqual({ headline: 'Hi', slots: [{ key: 'logo', url: 'https://a.com/l.png', label: 'L' }], logo: {} })
  })
  it('bounds depth, array length and string length, and refuses prototype keys', () => {
    const deep = { a: { b: { c: { d: { e: { f: 1 } } } } } }
    expect(JSON.stringify(cleanPlanSnapshot(deep))).not.toContain('"f"')
    const many = cleanPlanSnapshot({ list: Array.from({ length: 200 }, (_, i) => i) })!
    expect((many.list as number[]).length).toBe(50)
    expect(((cleanPlanSnapshot({ t: 'x'.repeat(2000) })!).t as string).length).toBe(500)
    const evil = cleanPlanSnapshot(JSON.parse('{"__proto__":{"polluted":true},"constructor":1,"ok":1}'))!
    expect(Object.keys(evil)).toEqual(['ok'])
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
  it('returns null for non-objects and for nothing left', () => {
    expect(cleanPlanSnapshot('x')).toBeNull()
    expect(cleanPlanSnapshot([])).toBeNull()
    expect(cleanPlanSnapshot({})).toBeNull()
    expect(cleanPlanSnapshot({ url: 'http://nope' })).toBeNull()
  })
})

describe('rows and RPC outcomes', () => {
  it('maps a stored row and re-cleans its review on the way out', () => {
    const v = approvalFromRow({ host: 'bella.com', campaign_id: 'c1', source_video: { id: 'v1', title: 'T', roles: ['logo'] }, review: { approvedSig: 's', overrides: { logo: { ...photo, url: 'http://bad' } } }, plan: { headline: 'H' }, approved: true, approved_at: '2026-12-10T10:00:00Z', revision: 3, updated_at: '2026-12-10T11:00:00Z' })
    expect(v).toMatchObject({ host: 'bella.com', campaignId: 'c1', approved: true, revision: 3, plan: { headline: 'H' } })
    expect(v.review.overrides).toBeUndefined() // the bad photo was dropped
  })
  it('a malformed outcome is a conflict, never a success', () => {
    const o = outcomesFromRpc([{ host: 'a.com', result: 'ok', row: { host: 'a.com', revision: 2 } }, { host: 'b.com' }, { host: 'c.com', result: 'conflict', row: null }, 'junk'])
    expect(o.map((x) => x.result)).toEqual(['ok', 'conflict', 'conflict', 'conflict'])
    expect(o[0].current?.revision).toBe(2)
    expect(o[2].current).toBeNull()
    expect(outcomesFromRpc('nope')).toEqual([])
  })
})
