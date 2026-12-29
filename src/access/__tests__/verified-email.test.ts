/**
 * Only a Clerk-VERIFIED address may make someone the super user or hand them a purchase made under that address. Anyone can add
 * an address they do not own to their account; it stays unverified until they prove it.
 * Also: the SmartChat sign-in asks to be told when the database cannot be read, so that a paying customer is not shown "Unlock".
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({
  emails: [] as { emailAddress: string; verification?: { status: string } | null }[],
  rows: [] as Record<string, any>[],
  updates: [] as Record<string, any>[],
  readError: null as null | ((key: string) => boolean),
}))

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ userId: 'user_1' })),
  currentUser: vi.fn(async () => ({ id: 'user_1', emailAddresses: h.emails })),
}))

const supabase = () => ({
  from: () => {
    let filter: [string, unknown] = ['', '']
    let many = false
    let write: Record<string, unknown> | null = null
    const run = () => {
      if (write) {
        h.updates.push(write)
        if (filter[0] === 'clerk_user_id') h.rows = h.rows.map((r) => (r.clerk_user_id === filter[1] ? { ...r, ...write } : r))
        return { data: null, error: null }
      }
      if (h.readError?.(String(filter[1]))) return { data: null, error: { message: 'connection reset' } }
      if (many) return { data: h.rows.filter((r) => String(r[filter[0]]).startsWith(String(filter[1]).slice(0, -1))), error: null }
      return { data: h.rows.find((r) => r[filter[0]] === filter[1]) ?? null, error: null }
    }
    const q: any = {
      select: () => q,
      update: (payload: Record<string, unknown>) => { write = payload; return q },
      upsert: (payload: Record<string, unknown>) => { write = payload; return q },
      eq: (col: string, value: unknown) => { filter = [col, value]; return q },
      like: (col: string, value: string) => { filter = [col, value]; many = true; return q },
      ilike: (col: string, value: string) => q.like(col, `${value}%`),
      order: () => q,
      limit: () => q,
      maybeSingle: async () => run(),
      then: (done: any, failed: any) => Promise.resolve(run()).then(done, failed),
    }
    return q
  },
})
vi.mock('@/lib/supabaseServer', () => ({ getSupabaseAdmin: () => supabase() }))
vi.mock('@/src/lib/supabaseServer', () => ({ getSupabaseAdmin: () => supabase() }))

import { resolveSmartVideoAccess, resolveSmartVideoAccessForUser, restoreAccessByEmail } from '@/access/resolveAccess'
import { SUPER_USER_EMAIL } from '@/access/entitlements'

const BUYER = 'buyer@example.com'
const address = (emailAddress: string, status?: string) => ({ emailAddress, verification: status ? { status } : null })
const UNPROVEN = ['unverified', 'failed', 'expired', 'transferable', undefined]
const placeholder = () => ({ id: 'row_1', clerk_user_id: `email:${BUYER}`, email: BUYER, entitlements: { smartvideo_go: true }, status: 'active' })

beforeEach(() => {
  h.emails = []
  h.rows = []
  h.updates = []
  h.readError = null
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('an address that is not verified', () => {
  it.each(UNPROVEN)('gives no super-user access (status %s)', async (status) => {
    h.emails = [address(SUPER_USER_EMAIL, status)]
    expect((await resolveSmartVideoAccessForUser('user_1'))!.isSuperUser).toBe(false)
    const own = await resolveSmartVideoAccess()
    expect(own.state !== 'signed_out' && own.access.isSuperUser).toBe(false)
  })

  it.each(UNPROVEN)('adopts no purchase made under it (status %s)', async (status) => {
    h.emails = [address(BUYER, status)]
    h.rows = [placeholder()]
    expect((await resolveSmartVideoAccessForUser('user_1'))!.entitlements).toEqual({})
    await resolveSmartVideoAccess()
    expect(h.updates).toEqual([])
  })

  it('cannot be used to restore a purchase', async () => {
    h.emails = [address(BUYER, 'unverified')]
    h.rows = [placeholder()]
    expect((await restoreAccessByEmail('user_1', BUYER)).status).toBe('error')
    expect(h.updates).toEqual([])
  })
})

describe('a verified address', () => {
  it('still makes the super user, among unverified ones', async () => {
    h.emails = [address('other@example.com', 'unverified'), address(SUPER_USER_EMAIL, 'verified')]
    expect((await resolveSmartVideoAccessForUser('user_1'))!.isSuperUser).toBe(true)
  })

  it('still adopts the purchase made under it', async () => {
    h.emails = [address(BUYER, 'verified')]
    h.rows = [placeholder()]
    const access = await resolveSmartVideoAccessForUser('user_1')
    expect(access!.entitlements).toEqual({ smartvideo_go: true })
    expect(h.updates[0]).toEqual(expect.objectContaining({ clerk_user_id: 'user_1#row_1' }))
  })
})

describe('a database read error', () => {
  const strict = () => resolveSmartVideoAccessForUser('user_1', { throwOnReadError: true })

  it.each(['user_1', 'email:', BUYER])('throws when asked to (reading %s)', async (prefix) => {
    h.emails = [address(BUYER, 'verified')]
    h.readError = (key) => key.startsWith(prefix)
    await expect(strict()).rejects.toThrow('connection reset')
  })

  it('is read as "no row" by every other caller, as before', async () => {
    h.readError = () => true
    expect((await resolveSmartVideoAccessForUser('user_1'))!.status).toBe('inactive')
  })

  it('is not raised by a read that simply finds nothing', async () => {
    h.emails = [address(BUYER, 'verified')]
    expect((await strict())!.status).toBe('inactive')
  })
})
