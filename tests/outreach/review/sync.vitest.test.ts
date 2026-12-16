import { describe, it, expect, vi } from 'vitest'
import { createReviewSync, emptyState, STATUS, statusText } from '../../../apps/video-outreach/src/lib/outreach/review/sync.js'
import { SyncError, classifyError, createSupabaseRemote, TABLES } from '../../../apps/video-outreach/src/lib/outreach/review/remote.js'

const mem = () => { const m = new Map<string, any>(); return { m, get: async (k: string) => m.get(k), set: async (k: string, v: any) => { m.set(k, v) }, del: async (k: string) => { m.delete(k) } } }
const item = (decision: string | null) => ({ decision, profileRevision: 'r1', fingerprint: '', at: '2026-12-12T10:00:00.000Z' })
const rec = (rev: number, items: any = {}) => ({ contactKey: 'e:a@x', businessKey: 'd:acme.com', rev, updatedAt: '2026-12-12T10:00:00.000Z', items })
const fakeRemote = (over: any = {}) => ({
  pullReviews: vi.fn(async () => ({})), pushReviews: vi.fn(async () => {}), pullBusinesses: vi.fn(async () => ({})), pushBusinesses: vi.fn(async () => {}), ...over,
})

describe('classifying account-store errors', () => {
  it.each([
    [{ code: '42P01', message: 'relation "public.outreach_prospect_reviews" does not exist' }, 'missing-table'],
    [{ code: 'PGRST205', message: "Could not find the table 'public.outreach_prospect_reviews' in the schema cache" }, 'missing-table'],
    [{ code: '40001', message: 'stale revision: stored 3 is not older than 2' }, 'stale'],
    [{ code: '42501', message: 'new row violates row-level security policy' }, 'auth'],
    [new TypeError('Failed to fetch'), 'offline'],
    [{ message: 'boom' }, 'other'],
  ])('%j -> %s', (err, kind) => { expect(classifyError(err)).toBe(kind) })
})

describe('device copy (IndexedDB)', () => {
  it('is keyed by user and campaign, so another account never sees it', async () => {
    const idb = mem(); let user: string | null = 'user_a'
    const s = createReviewSync({ userId: () => user, idb })
    const st = { ...emptyState(), records: { k: rec(1) } }
    expect(await s.save('camp1', st)).toBe(true)
    expect((await s.load('camp1')).records.k.rev).toBe(1)
    user = 'user_b'
    expect(await s.load('camp1')).toEqual(emptyState())
    expect([...idb.m.keys()].every((k) => k.includes('user_a'))).toBe(true)
  })
  it('writes and reads nothing when nobody is signed in', async () => {
    const idb = mem(); const s = createReviewSync({ userId: () => null, idb })
    expect(await s.save('camp1', emptyState())).toBe(false); expect(idb.m.size).toBe(0)
    expect(await s.load('camp1')).toEqual(emptyState())
  })
  it('never throws when IndexedDB is broken', async () => {
    const bad = { get: async () => { throw new Error('idb blocked') }, set: async () => { throw new Error('quota') }, del: async () => {} }
    const s = createReviewSync({ userId: () => 'u', idb: bad })
    expect(await s.load('c')).toEqual(emptyState()); expect(await s.save('c', emptyState())).toBe(false)
  })
})

describe('fail-soft sync (the migration is not applied yet)', () => {
  const state = { ...emptyState(), records: { k: rec(2, { facts: item('approved') }) } }
  it('a missing table is reported as "not synced yet", the local state comes back untouched, and the table is not hammered', async () => {
    const remote = fakeRemote({ pullReviews: vi.fn(async () => { throw new SyncError('missing-table', 'no table') }) })
    const s = createReviewSync({ userId: () => 'u', idb: mem(), remote })
    const r = await s.sync('c', state)
    expect(r.status).toBe(STATUS.missing); expect(r.state).toBe(state); expect(r.message).toMatch(/Not synced yet/)
    expect(s.tableMissing).toBe(true)
    await s.sync('c', state); expect(remote.pullReviews).toHaveBeenCalledTimes(1)
    s.retry(); await s.sync('c', state); expect(remote.pullReviews).toHaveBeenCalledTimes(2)
  })
  it('a raw Supabase error object (not a SyncError) is classified the same way', async () => {
    const remote = fakeRemote({ pullReviews: async () => { throw { code: 'PGRST205', message: "Could not find the table" } } })
    expect((await createReviewSync({ userId: () => 'u', idb: mem(), remote }).sync('c', state)).status).toBe(STATUS.missing)
  })
  it('offline, signed out and no remote each say so and keep the state', async () => {
    const remote = fakeRemote()
    expect((await createReviewSync({ userId: () => 'u', idb: mem(), remote, online: () => false }).sync('c', state)).status).toBe(STATUS.offline)
    expect(remote.pullReviews).not.toHaveBeenCalled()
    expect((await createReviewSync({ userId: () => null, idb: mem(), remote }).sync('c', state)).status).toBe(STATUS.signedOut)
    expect((await createReviewSync({ userId: () => 'u', idb: mem(), remote: null }).sync('c', state)).status).toBe(STATUS.local)
    expect((await createReviewSync({ userId: () => 'u', idb: mem(), remote: fakeRemote({ pullReviews: async () => { throw new TypeError('Failed to fetch') } }) }).sync('c', state)).status).toBe(STATUS.offline)
    expect((await createReviewSync({ userId: () => 'u', idb: mem(), remote: fakeRemote({ pullReviews: async () => { throw new Error('weird') } }) }).sync('c', state)).status).toBe(STATUS.error)
    for (const s of Object.values(STATUS)) expect(statusText(s)).toBeTruthy()
  })
})

describe('sync with a reachable store', () => {
  it('pushes this device\'s newer records, pulls the others, remembers the revisions and caches on the device', async () => {
    const idb = mem()
    const remote = fakeRemote({ pullReviews: vi.fn(async () => ({ other: { ...rec(1), contactKey: 'other' } })) })
    const s = createReviewSync({ userId: () => 'u', idb, remote })
    const r = await s.sync('c', { ...emptyState(), records: { k: rec(2, { facts: item('approved') }) } })
    expect(r.status).toBe(STATUS.synced)
    expect(remote.pushReviews).toHaveBeenCalledWith('c', [expect.objectContaining({ contactKey: 'e:a@x', rev: 2 })])
    expect(Object.keys(r.state.records).sort()).toEqual(['k', 'other'])
    expect(r.state.synced).toEqual({ k: 2, other: 1 })
    expect((await s.load('c')).synced.k).toBe(2)
  })
  it('a second device\'s concurrent edit is merged, reported as a conflict, and written back', async () => {
    const remote = fakeRemote({ pullReviews: async () => ({ k: rec(3, { script: item('overridden') }) }) })
    const s = createReviewSync({ userId: () => 'u', idb: mem(), remote })
    const r = await s.sync('c', { ...emptyState(), synced: { k: 1 }, records: { k: rec(2, { script: item('approved') }) } })
    expect(r.status).toBe(STATUS.conflict); expect(r.conflicts).toEqual({ k: ['script'] })
    expect(r.state.records.k.items.script.decision).toBeNull()
    expect(remote.pushReviews).toHaveBeenCalled()
  })
  it('a stale-revision refusal triggers one re-read and merge instead of an overwrite', async () => {
    let pushes = 0
    const remote = fakeRemote({
      pullReviews: vi.fn(async () => ({ k: rec(pushes ? 5 : 1, { page: item('approved') }) })),
      pushReviews: vi.fn(async () => { pushes += 1; if (pushes === 1) throw new SyncError('stale', 'stale revision') }),
    })
    const s = createReviewSync({ userId: () => 'u', idb: mem(), remote })
    const r = await s.sync('c', { ...emptyState(), synced: { k: 1 }, records: { k: rec(2, { facts: item('approved') }) } })
    expect(remote.pullReviews).toHaveBeenCalledTimes(2)
    expect([STATUS.synced, STATUS.conflict]).toContain(r.status)
    expect(Object.keys(r.state.records.k.items).sort()).toEqual(['facts', 'page'])
  })
  it('syncs the business registry with the same rules', async () => {
    const remote = fakeRemote()
    const s = createReviewSync({ userId: () => 'u', idb: mem(), remote })
    const biz = { businessKey: 'd:acme.com', rev: 1, facts: { approved: { city: 'Leeds' } }, seenIn: [], profileRevision: '', updatedAt: 't' }
    const r = await s.sync('c', { ...emptyState(), businesses: { 'd:acme.com': biz } })
    expect(remote.pushBusinesses).toHaveBeenCalledWith([expect.objectContaining({ businessKey: 'd:acme.com' })])
    expect(r.state.bsynced).toEqual({ 'd:acme.com': 1 })
  })
})

describe('supabase remote', () => {
  const chain = (result: any) => { const q: any = { select: () => q, eq: () => q, in: () => q, limit: async () => result, then: (f: any) => f(result) }; return q }
  it('turns a "table missing" response into a SyncError(missing-table)', async () => {
    const db = { from: () => chain({ data: null, error: { code: 'PGRST205', message: 'Could not find the table' } }) }
    const r = createSupabaseRemote(async () => db, () => 'u')
    await expect(r.pullReviews('c')).rejects.toMatchObject({ kind: 'missing-table' })
  })
  it('refuses to talk without a signed-in user and asks only for this user\'s rows', async () => {
    const eqs: any[] = []
    const q: any = { select: () => q, eq: (...a: any[]) => { eqs.push(a); return q }, limit: async () => ({ data: [{ contact_key: 'k', business_key: 'd:a.com', rev: 2, items: { facts: {} }, updated_at: 't' }], error: null }) }
    const r = createSupabaseRemote(async () => ({ from: (t: string) => { expect(t).toBe(TABLES.reviews); return q } }), () => 'u1')
    expect(await r.pullReviews('camp')).toEqual({ k: { contactKey: 'k', businessKey: 'd:a.com', rev: 2, updatedAt: 't', items: { facts: {} } } })
    expect(eqs).toEqual([['clerk_user_id', 'u1'], ['campaign_key', 'camp']])
    await expect(createSupabaseRemote(async () => ({}), () => null).pullReviews('c')).rejects.toMatchObject({ kind: 'auth' })
  })
  it('upserts rows owned by the signed-in user with the revision', async () => {
    const calls: any[] = []
    const db = { from: () => ({ upsert: async (rows: any, opt: any) => { calls.push([rows, opt]); return { error: null } } }) }
    await createSupabaseRemote(async () => db, () => 'u1').pushReviews('camp', [rec(3, { facts: item('approved') }) as any])
    expect(calls[0][0][0]).toMatchObject({ clerk_user_id: 'u1', campaign_key: 'camp', contact_key: 'e:a@x', rev: 3 })
    expect(calls[0][1]).toEqual({ onConflict: 'clerk_user_id,campaign_key,contact_key' })
  })
})
