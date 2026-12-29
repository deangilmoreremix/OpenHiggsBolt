// The one approval store: OHB reads and writes outreach_research_approvals, falls back to the old tables for reading, and never leaks across accounts.
import { describe, it, expect } from 'vitest'
import { createUnifiedRemote } from '../../../apps/video-outreach/src/lib/outreach/review/unifiedRemote.js'
import { createReviewSync, emptyState, STATUS } from '../../../apps/video-outreach/src/lib/outreach/review/sync.js'
import { sha256Hex, contactRowId, businessRowId, campaignRowId, BUSINESS_CAMPAIGN } from '../../../apps/video-outreach/src/lib/outreach/review/approvalContract.js'

type Row = Record<string, any>
const PK: Record<string, string[]> = {
  outreach_research_approvals: ['clerk_user_id', 'campaign_id', 'contact_id'],
  outreach_prospect_reviews: ['clerk_user_id', 'campaign_key', 'contact_key'],
  outreach_business_profiles: ['clerk_user_id', 'business_key'],
}
// In-memory stand-in applying the same rules as the live tables: owner scoping (RLS), primary key, revision +1 on update of the new table.
function fakeDb(tables: Record<string, Row[]> = {}) {
  for (const t of Object.keys(PK)) tables[t] ||= []
  const log: string[] = []
  const client = (uid: string, missing: string[] = []) => ({
    from(t: string) {
      log.push(t)
      const filters: [string, unknown][] = []; const ins: [string, unknown[]][] = []; let op = 'select'; let payload: any = {}; let lim = 1e9
      const mine = () => (tables[t] || []).filter((r) => r.clerk_user_id === uid && filters.every(([k, v]) => r[k] === v) && ins.every(([k, vs]) => vs.includes(r[k])))
      const run = () => {
        if (missing.includes(t)) return { data: null, error: { code: '42P01', message: `relation "${t}" does not exist` } }
        if (op === 'insert') {
          const row = { ...payload, clerk_user_id: uid }
          if (row.clerk_user_id !== uid) return { data: null, error: { code: '42501' } }
          if (tables[t].some((r) => PK[t].every((k) => r[k] === row[k]))) return { data: null, error: { code: '23505' } }
          tables[t].push(row); return { data: [row], error: null }
        }
        if (op === 'update') {
          const rows = mine()
          for (const r of rows) { if (payload.revision !== r.revision + 1) return { data: null, error: { code: 'P0001' } }; Object.assign(r, payload) }
          return { data: rows, error: null }
        }
        return { data: mine().slice(0, lim), error: null }
      }
      const b: any = {
        select() { return b }, order() { return b }, limit(n: number) { lim = n; return b },
        eq(k: string, v: unknown) { filters.push([k, v]); return b }, in(k: string, vs: unknown[]) { ins.push([k, vs]); return b },
        insert(p: Row) { op = 'insert'; payload = p; return b }, update(p: Row) { op = 'update'; payload = p; return b },
        maybeSingle() { const r = run(); return Promise.resolve({ data: Array.isArray(r.data) ? r.data[0] || null : r.data, error: r.error }) },
        then(res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) { return Promise.resolve(run()).then(res, rej) },
      }
      return b
    },
  })
  return { tables, client, log }
}
const remoteFor = (db: ReturnType<typeof fakeDb>, uid: string, missing: string[] = []) => createUnifiedRemote(async () => db.client(uid, missing) as never, () => uid)
const review = (rev: number, items: any = { facts: { decision: 'approved', profileRevision: 'r1', at: '2026-12-12T10:00:00.000Z' } }, contactKey = 'e:a@x.com') => ({ contactKey, businessKey: 'd:acme.com', rev, updatedAt: '2026-12-12T10:00:00.000Z', items })
const biz = (rev: number, facts: any = { businessName: 'Acme' }) => ({ businessKey: 'd:acme.com', domain: 'acme.com', name: 'Acme', addressKey: '', rev, profileRevision: 'p1', facts, seenIn: [{ campaignKey: 'camp1', at: '2026-12-12' }], updatedAt: '' })

describe('shared row ids (the migration SQL computes the same ids)', () => {
  it('sha-256 matches the known test vector', async () => { expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad') })
  it('prospect, business and campaign ids fit the live check constraints', async () => {
    expect(await contactRowId('e:a@x.com')).toMatch(/^h[0-9a-f]{64}$/)
    expect(await businessRowId('d:acme.com')).toMatch(/^b[0-9a-f]{64}$/)
    expect(await campaignRowId('camp1')).toBe('camp1')
    expect(await campaignRowId('draft id with spaces')).toMatch(/^c[0-9a-f]{40}$/)
    expect(await campaignRowId(BUSINESS_CAMPAIGN)).not.toBe(BUSINESS_CAMPAIGN)
  })
})

describe('writes go to the one store', () => {
  it('pushReviews inserts a new row in outreach_research_approvals and nothing in the old tables', async () => {
    const db = fakeDb(); const r = remoteFor(db, 'user_a')
    await r.pushReviews('camp1', [review(1)])
    expect(db.tables.outreach_research_approvals).toHaveLength(1)
    expect(db.tables.outreach_prospect_reviews).toHaveLength(0)
    const row = db.tables.outreach_research_approvals[0]
    expect(row.clerk_user_id).toBe('user_a'); expect(row.campaign_id).toBe('camp1'); expect(row.contact_id).toBe(await contactRowId('e:a@x.com')); expect(row.revision).toBe(1)
    expect(row.record.approvalReview.items.facts.decision).toBe('approved')
  })
  it('an update advances the row revision by one and keeps what the other app stored in the same record', async () => {
    const db = fakeDb(); const r = remoteFor(db, 'user_a')
    await r.pushReviews('camp1', [review(1)])
    db.tables.outreach_research_approvals[0].record.status = 'complete'; db.tables.outreach_research_approvals[0].record.approved = { businessName: 'Acme' } // RNE's keys
    await r.pushReviews('camp1', [review(2, { facts: { decision: 'revoked' } })])
    const row = db.tables.outreach_research_approvals[0]
    expect(row.revision).toBe(2); expect(row.record.approvalReview.rev).toBe(2); expect(row.record.status).toBe('complete'); expect(row.record.approved).toEqual({ businessName: 'Acme' })
  })
  it('writing the same record again changes nothing (idempotent)', async () => {
    const db = fakeDb(); const r = remoteFor(db, 'user_a')
    await r.pushReviews('camp1', [review(1)]); await r.pushReviews('camp1', [review(1)])
    expect(db.tables.outreach_research_approvals[0].revision).toBe(1)
  })
  it('a stale write is refused as "stale" and nothing is overwritten', async () => {
    const db = fakeDb(); const r = remoteFor(db, 'user_a')
    await r.pushReviews('camp1', [review(3)])
    await expect(r.pushReviews('camp1', [review(2, { facts: { decision: 'rejected' } })])).rejects.toMatchObject({ kind: 'stale' })
    expect(db.tables.outreach_research_approvals[0].record.approvalReview.rev).toBe(3)
  })
  it('pushing back an unchanged business that was copied from the old table is a no-op, not "stale"', async () => {
    const db = fakeDb(); const r = remoteFor(db, 'user_a')
    await r.pushBusinesses([{ ...biz(1), updatedAt: '2026-12-12T10:00:00.000Z' }])
    db.tables.outreach_research_approvals[0].record.businessApproval.migratedFrom = 'outreach_business_profiles'
    await expect(r.pushBusinesses([{ ...biz(1), updatedAt: '2026-12-12T10:00:00.000Z' }])).resolves.toBeUndefined()
    expect(db.tables.outreach_research_approvals[0].revision).toBe(1)
    await expect(r.pushBusinesses([{ ...biz(1, { businessName: 'Changed' }), updatedAt: '2026-12-12T10:00:00.000Z' }])).rejects.toMatchObject({ kind: 'stale' })
  })
  it('approved businesses live under the reserved campaign and round-trip', async () => {
    const db = fakeDb(); const r = remoteFor(db, 'user_a')
    await r.pushBusinesses([biz(1)])
    const row = db.tables.outreach_research_approvals[0]
    expect(row.campaign_id).toBe(BUSINESS_CAMPAIGN); expect(row.contact_id).toBe(await businessRowId('d:acme.com'))
    expect(await r.pullBusinesses(['d:acme.com', 'd:other.com'])).toMatchObject({ 'd:acme.com': { rev: 1, facts: { businessName: 'Acme' }, domain: 'acme.com' } })
  })
})

describe('reads: new store first, old tables as a fallback', () => {
  it('reads reviews written by the new path', async () => {
    const db = fakeDb(); const r = remoteFor(db, 'user_a')
    await r.pushReviews('camp1', [review(1), review(1, {}, 'e:b@x.com')])
    const got = await r.pullReviews('camp1')
    expect(Object.keys(got).sort()).toEqual(['e:a@x.com', 'e:b@x.com']); expect(got['e:a@x.com'].items.facts.decision).toBe('approved')
  })
  it('falls back to a row that exists only in the old table, and the new row wins when both exist', async () => {
    const db = fakeDb({ outreach_prospect_reviews: [
      { clerk_user_id: 'user_a', campaign_key: 'camp1', contact_key: 'e:old@x.com', business_key: '', rev: 4, items: { script: { decision: 'approved' } }, updated_at: 't' },
      { clerk_user_id: 'user_a', campaign_key: 'camp1', contact_key: 'e:a@x.com', business_key: '', rev: 9, items: { facts: { decision: 'old' } }, updated_at: 't' },
    ] })
    const r = remoteFor(db, 'user_a'); await r.pushReviews('camp1', [review(1)])
    const got = await r.pullReviews('camp1')
    expect(got['e:old@x.com'].rev).toBe(4); expect(got['e:a@x.com'].items.facts.decision).toBe('approved')
    const biz0 = fakeDb({ outreach_business_profiles: [{ clerk_user_id: 'user_a', business_key: 'd:old.com', domain: 'old.com', name: 'Old', address_key: null, rev: 2, profile_revision: '', facts: { businessName: 'Old' }, seen_in: [], updated_at: 't' }] })
    expect((await remoteFor(biz0, 'user_a').pullBusinesses(['d:old.com']))['d:old.com'].facts).toEqual({ businessName: 'Old' })
  })
  it('works when the old tables are gone, and reports a missing NEW table as missing-table', async () => {
    const db = fakeDb(); await remoteFor(db, 'user_a').pushReviews('camp1', [review(1)])
    expect(Object.keys(await remoteFor(db, 'user_a', ['outreach_prospect_reviews', 'outreach_business_profiles']).pullReviews('camp1'))).toEqual(['e:a@x.com'])
    await expect(remoteFor(db, 'user_a', ['outreach_research_approvals']).pullReviews('camp1')).rejects.toMatchObject({ kind: 'missing-table' })
  })
  it('a failed (not missing) read of the old tables stops the read instead of hiding a newer record there', async () => {
    const db = fakeDb(); await remoteFor(db, 'user_a').pushReviews('camp1', [review(1)])
    const flaky = (legacyError: any) => createUnifiedRemote(async () => {
      const c: any = db.client('user_a')
      return { from: (t: string) => (t.startsWith('outreach_prospect') || t.startsWith('outreach_business')
        ? { select() { return this }, eq() { return this }, in() { return this }, limit() { return this }, then(res: any, rej: any) { return Promise.reject(legacyError).then(res, rej) } }
        : c.from(t)) } as never
    }, () => 'user_a')
    await expect(flaky(new TypeError('Failed to fetch')).pullReviews('camp1')).rejects.toMatchObject({ kind: 'offline' })
    await expect(flaky(new TypeError('Failed to fetch')).pullBusinesses(['d:acme.com'])).rejects.toMatchObject({ kind: 'offline' })
    // a retired table or no access to it is still just "nothing extra"
    expect(Object.keys(await flaky({ code: '42P01', message: 'relation does not exist' }).pullReviews('camp1'))).toEqual(['e:a@x.com'])
    expect(Object.keys(await flaky({ code: '42501', message: 'permission denied' }).pullReviews('camp1'))).toEqual(['e:a@x.com'])
  })
})

describe('isolation between accounts (the stand-in applies the same owner rule as the policies)', () => {
  it('another account sees nothing, new or old, and cannot update the row', async () => {
    const db = fakeDb({ outreach_prospect_reviews: [{ clerk_user_id: 'user_a', campaign_key: 'camp1', contact_key: 'e:old@x.com', business_key: '', rev: 4, items: {}, updated_at: 't' }] })
    await remoteFor(db, 'user_a').pushReviews('camp1', [review(1)]); await remoteFor(db, 'user_a').pushBusinesses([biz(1)])
    const b = remoteFor(db, 'user_b')
    expect(await b.pullReviews('camp1')).toEqual({}); expect(await b.pullBusinesses(['d:acme.com'])).toEqual({})
    await b.pushReviews('camp1', [review(1, { facts: { decision: 'rejected' } })])
    expect(db.tables.outreach_research_approvals.filter((r) => r.clerk_user_id === 'user_a')[0].record.approvalReview.items.facts.decision).toBe('approved')
    expect(db.tables.outreach_research_approvals.filter((r) => r.clerk_user_id === 'user_b')).toHaveLength(1)
  })
  it('signed out: nothing is read or written', async () => {
    const db = fakeDb(); const r = createUnifiedRemote(async () => db.client('') as never, () => null)
    await expect(r.pullReviews('camp1')).rejects.toMatchObject({ kind: 'auth' }); await expect(r.pushBusinesses([biz(1)])).rejects.toMatchObject({ kind: 'auth' })
    expect(db.log).toEqual([])
  })
})

describe('the studio sync works through the unified remote end to end', () => {
  it('syncs a device record into the new store and back on a second device', async () => {
    const db = fakeDb(); const idb = () => { const m = new Map<string, any>(); return { get: async (k: string) => m.get(k), set: async (k: string, v: any) => { m.set(k, v) }, del: async (k: string) => { m.delete(k) } } }
    const a = createReviewSync({ userId: () => 'user_a', idb: idb(), remote: remoteFor(db, 'user_a') })
    const st = { ...emptyState(), records: { 'e:a@x.com': review(1) } }
    expect((await a.sync('camp1', st)).status).toBe(STATUS.synced)
    expect(db.tables.outreach_research_approvals).toHaveLength(1)
    const b = createReviewSync({ userId: () => 'user_a', idb: idb(), remote: remoteFor(db, 'user_a') })
    const out = await b.sync('camp1', emptyState())
    expect(out.state.records['e:a@x.com'].items.facts.decision).toBe('approved')
  })
})
