import { describe, it, expect, vi } from 'vitest'
import { addRecipients, createCampaign, deleteCampaign, getCampaign, updateCampaign, updateRecipient } from '@/src/lib/outreach/server'
import { MAX_RECIPIENTS_PER_CAMPAIGN } from '@/src/lib/outreach/merge'

const ID = '11111111-1111-4111-8111-111111111111'
const RID = '22222222-2222-4222-8222-222222222222'

/** Records every .eq() so tests can assert the query was scoped to the user. */
function fakeDb(result: { data?: unknown; error?: { message: string } | null; count?: number } = {}) {
  const calls: { table: string; eq: [string, unknown][]; op: string; payload?: unknown }[] = []
  const db = {
    from(table: string) {
      const call = { table, eq: [] as [string, unknown][], op: 'select', payload: undefined as unknown }
      calls.push(call)
      const q: any = {
        select: () => q, order: () => q, limit: () => q,
        insert: (p: unknown) => { call.op = 'insert'; call.payload = p; return q },
        update: (p: unknown) => { call.op = 'update'; call.payload = p; return q },
        delete: () => { call.op = 'delete'; return q },
        eq: (c: string, v: unknown) => { call.eq.push([c, v]); return q },
        single: () => Promise.resolve({ data: result.data ?? null, error: result.error ?? null }),
        maybeSingle: () => Promise.resolve({ data: result.data ?? null, error: result.error ?? null }),
        then: (res: (v: unknown) => unknown) => res({ data: result.data ?? [], error: result.error ?? null, count: result.count ?? 0 }),
      }
      return q
    },
  }
  return { db, calls }
}
const scoped = (c: { eq: [string, unknown][] }) => c.eq.some(([k, v]) => k === 'clerk_user_id' && v === 'user_1')

describe('outreach server data layer', () => {
  it('scopes campaign reads, updates and deletes to the signed-in user', async () => {
    const { db, calls } = fakeDb({ data: { id: ID, name: 'x' } })
    await getCampaign(db, 'user_1', ID)
    await updateCampaign(db, 'user_1', ID, { name: 'New' })
    await deleteCampaign(db, 'user_1', ID)
    expect(calls.length).toBeGreaterThan(2)
    expect(calls.every(scoped)).toBe(true)
  })

  it('stamps the owner on create and rejects non-https video links', async () => {
    const { db, calls } = fakeDb({ data: { id: ID } })
    await createCampaign(db, 'user_1', { name: ' ', video_url: 'https://cdn.example.com/a.mp4' })
    expect((calls[0].payload as any).clerk_user_id).toBe('user_1')
    expect((calls[0].payload as any).name).toBe('Untitled campaign')
    await expect(createCampaign(db, 'user_1', { video_url: 'http://insecure.example.com/a.mp4' })).rejects.toMatchObject({ status: 400, code: 'BAD_VIDEO_URL' })
  })

  it('returns 404 for a malformed id without touching the database', async () => {
    const { db, calls } = fakeDb()
    await expect(getCampaign(db, 'user_1', 'not-a-uuid')).rejects.toMatchObject({ status: 404 })
    expect(calls).toHaveLength(0)
  })

  it('returns 404 when the campaign belongs to someone else (no row for this user)', async () => {
    const { db } = fakeDb({ data: null })
    await expect(updateCampaign(db, 'user_1', ID, { name: 'x' })).rejects.toMatchObject({ status: 404 })
  })

  it('rejects an update with nothing to change and an unknown recipient status', async () => {
    const { db } = fakeDb({ data: { id: ID } })
    await expect(updateCampaign(db, 'user_1', ID, {})).rejects.toMatchObject({ code: 'NOTHING_TO_UPDATE' })
    await expect(updateRecipient(db, 'user_1', ID, RID, { status: 'bogus' })).rejects.toMatchObject({ code: 'BAD_STATUS' })
  })

  it('keeps only known contact fields and drops rows with no email', async () => {
    const { db, calls } = fakeDb({ data: { id: ID } })
    await addRecipients(db, 'user_1', ID, [{ fields: { email: 'a@b.co', firstname: 'Ann', evil: 'x' } }, { fields: { firstname: 'NoEmail' } }])
    const insert = calls.find((c) => c.op === 'insert')!
    expect(insert.payload).toEqual([expect.objectContaining({ clerk_user_id: 'user_1', campaign_id: ID, fields: { email: 'a@b.co', firstname: 'Ann' } })])
  })

  it('refuses an import that would push a campaign past its limit', async () => {
    const { db } = fakeDb({ data: { id: ID }, count: MAX_RECIPIENTS_PER_CAMPAIGN })
    await expect(addRecipients(db, 'user_1', ID, [{ fields: { email: 'a@b.co' } }])).rejects.toMatchObject({ status: 400, code: 'CAMPAIGN_FULL' })
  })
})
