/**
 * Who receives a paid purchase, through the real Stripe webhook, access resolver, "Restore access" and reseller code, against an
 * in-memory database with the constraints of the real one (clerk_user_id is unique, email is NOT; maybeSingle() errors on 2+ rows).
 *
 * The rule: a purchase reaches an account only if that account VERIFIED the purchase's email, or made the purchase for itself while
 * signed in. And no paid purchase is ever dropped.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

type Row = Record<string, any>
const h = vi.hoisted(() => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_1'
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_1'
  delete process.env.NEXT_PUBLIC_STRIPE_PRODUCT_MAP
  process.env.STRIPE_PRODUCT_MAP = JSON.stringify({ price_viral: 'go_viral_ai', price_outreach: 'video_outreach', price_go: 'smartvideo_go' })
  process.env.RESELLER_STRIPE_PRICE_DIY = 'price_diy'
  return {
    db: {} as Record<string, Record<string, any>[]>,
    accounts: [] as { id: string; primaryEmailAddressId: string; emailAddresses: { id: string; emailAddress: string; verification: { status: string } }[] }[],
    session: null as string | null,
    invited: [] as string[],
    clerkDown: false,
    fail: null as null | ((table: string, op: string) => boolean),
    retrieve: vi.fn(),
    retrieveCharge: vi.fn(),
    seq: 0,
  }
})

vi.mock('stripe', () => ({
  default: class {
    webhooks = { constructEvent: (body: string) => JSON.parse(body) }
    checkout = { sessions: { retrieve: h.retrieve } }
    charges = { retrieve: h.retrieveCharge }
  },
}))
vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: h.session }),
  currentUser: async () => h.accounts.find((a) => a.id === h.session) ?? null,
}))

const UNIQUE: Record<string, string[]> = {
  user_entitlements: ['id', 'clerk_user_id'],
  user_purchases: ['id', 'stripe_session_id'],
  reseller_purchases: ['id', 'stripe_session_id'],
  stripe_webhook_events: ['id'],
}
function from(table: string) {
  const rows = (h.db[table] ??= [])
  const filters: ((r: Row) => boolean)[] = []
  let op = 'select'
  let payload: Row = {}
  let conflict = ''
  let take = Infinity
  const clash = (row: Row, self?: Row) => rows.some((r) => r !== self && UNIQUE[table].some((c) => row[c] != null && r[c] === row[c]))
  const duplicate = { data: null, error: { code: '23505', message: 'duplicate key value' } }
  const run = (): { data: any; error: any } => {
    if (h.fail?.(table, op)) return { data: null, error: { code: 'XX000', message: 'connection reset' } }
    const hit = rows.filter((r) => filters.every((f) => f(r)))
    if (op === 'select') return { data: hit.slice(0, take).map((r) => structuredClone(r)), error: null }
    if (op === 'delete') { h.db[table] = rows.filter((r) => !hit.includes(r)); return { data: null, error: null } }
    if (op === 'update') {
      if (hit.some((r) => clash({ ...r, ...payload }, r))) return duplicate
      hit.forEach((r) => Object.assign(r, structuredClone(payload)))
      return { data: null, error: null }
    }
    const existing = op === 'upsert' ? rows.find((r) => r[conflict] === payload[conflict]) : undefined
    if (existing) { Object.assign(existing, structuredClone(payload)); return { data: null, error: null } }
    const row = { id: `row${++h.seq}`, created_at: String(h.seq), ...structuredClone(payload) }
    if (clash(row)) return duplicate
    rows.push(row)
    return { data: null, error: null }
  }
  const q: any = {
    select: () => q,
    insert: (p: Row) => { op = 'insert'; payload = p; return q },
    update: (p: Row) => { op = 'update'; payload = p; return q },
    upsert: (p: Row, o: { onConflict: string }) => { op = 'upsert'; payload = p; conflict = o.onConflict; return q },
    delete: () => { op = 'delete'; return q },
    eq: (c: string, v: unknown) => { filters.push((r) => r[c] === v); return q },
    in: (c: string, v: unknown[]) => { filters.push((r) => v.includes(r[c])); return q },
    // As in SQL: % is any text, _ is any one character.
    like: (c: string, p: string) => {
      const re = new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.')}$`)
      filters.push((r) => re.test(r[c]))
      return q
    },
    order: () => q,
    limit: (n: number) => { take = n; return q },
    maybeSingle: async () => {
      const { data, error } = run()
      if (error) return { data: null, error }
      return data.length > 1 ? { data: null, error: { code: 'PGRST116', message: 'multiple rows returned' } } : { data: data[0] ?? null, error: null }
    },
    then: (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad),
  }
  return q
}
vi.mock('@/lib/supabaseServer', () => ({ getSupabaseAdmin: () => ({ from }) }))
vi.mock('@/src/lib/supabaseServer', () => ({ getSupabaseAdmin: () => ({ from }) }))

import { POST } from '@/app/api/webhooks/stripe/route'
import { resolveSmartVideoAccessForUser, restoreAccessByEmail, grantEntitlement } from '@/access/resolveAccess'
import { getResellerUserState } from '@/lib/reseller/entitlements'
import { setClerkBackendForTests } from '@/lib/buyerOnboarding'

const VICTIM = 'victim@example.com'
const OTHER = 'other@example.com'

/** An account; addresses are verified unless written as "?address". */
function account(id: string, ...addresses: string[]) {
  const emailAddresses = addresses.map((a, i) => ({
    id: `${id}_${i}`,
    emailAddress: a.replace(/^\?/, ''),
    verification: { status: a.startsWith('?') ? 'unverified' : 'verified' },
  }))
  h.accounts = [...h.accounts.filter((x) => x.id !== id), { id, primaryEmailAddressId: `${id}_0`, emailAddresses }]
}
async function access(userId: string) {
  h.session = userId
  const a = (await resolveSmartVideoAccessForUser(userId))!
  return { viral: a.hasSmartVideoViral, outreach: a.hasVideoOutreach, status: a.status }
}
let events = 0
async function stripeEvent(type: string, object: Row) {
  h.session = null // a webhook has no signed-in user
  return (await POST({ text: async () => JSON.stringify({ id: `evt_${++events}`, type, data: { object } }), headers: { get: () => 'sig' } } as any)).status
}
let purchases = 0
/** A completed checkout. `by`: the signed-in buyer. Returns what later Stripe events refer to. */
async function buy(price: string, email: string, o: { by?: string; subscription?: boolean; session?: Row } = {}) {
  const n = ++purchases
  const ids = { session: `cs_${n}`, intent: `pi_${n}`, customer: o.subscription ? `cus_${n}` : null, subscription: o.subscription ? `sub_${n}` : null, price }
  const status = await stripeEvent('checkout.session.completed', {
    id: ids.session,
    customer: ids.customer,
    subscription: ids.subscription,
    payment_intent: o.subscription ? null : ids.intent,
    customer_details: { email },
    line_items: { data: [{ price: { id: price } }] },
    metadata: o.by ? { clerk_user_id: o.by } : {},
    ...o.session,
  })
  expect(status).toBe(200)
  return ids
}
type Bought = Awaited<ReturnType<typeof buy>>
const sub = (b: Bought, status: string, type = 'updated') =>
  stripeEvent(`customer.subscription.${type}`, { id: b.subscription, customer: b.customer, status, items: { data: [{ price: { id: b.price } }] }, metadata: {} })
const refund = (b: Bought, email: string) =>
  stripeEvent('charge.refunded', { id: 'ch', payment_intent: b.intent, customer: b.customer, receipt_email: email, billing_details: { email } })
const row = (key: string) => h.db.user_entitlements.find((r) => r.clerk_user_id === key)

beforeEach(() => {
  h.db = { user_entitlements: [], user_purchases: [], reseller_purchases: [], stripe_webhook_events: [] }
  h.accounts = []
  h.session = null
  h.invited = []
  h.clerkDown = false
  h.fail = null
  h.retrieve.mockReset().mockResolvedValue({ line_items: { data: [] } })
  h.retrieveCharge.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
  setClerkBackendForTests({
    users: {
      getUserList: async ({ emailAddress, limit = 10, offset = 0 }: any) => {
        if (h.clerkDown) throw new Error('clerk is down')
        return { data: h.accounts.filter((a) => a.emailAddresses.some((e) => emailAddress.includes(e.emailAddress))).slice(offset, offset + limit) }
      },
    },
    invitations: { createInvitation: async ({ emailAddress }) => { h.invited.push(emailAddress); return { id: 'inv' } } },
  })
})

describe('attacks', () => {
  it('typing a victim address at Stripe takes nothing that waits under it', async () => {
    await buy('price_viral', VICTIM)
    account('user_attacker', OTHER)
    await buy('price_outreach', VICTIM, { by: 'user_attacker' })
    expect(await access('user_attacker')).toMatchObject({ viral: false, outreach: true })

    account('user_victim', VICTIM)
    expect(await access('user_victim')).toMatchObject({ viral: true, outreach: false })
  })

  it('listing the address without proving it takes nothing: not from a new purchase, a waiting one, or Restore', async () => {
    account('user_attacker', OTHER, `?${VICTIM}`)
    await buy('price_viral', VICTIM)
    expect((await access('user_attacker')).viral).toBe(false)
    expect((await restoreAccessByEmail('user_attacker', VICTIM)).status).toBe('error')
    account('user_victim', VICTIM)
    expect((await access('user_victim')).viral).toBe(true)
  })

  it('a row that merely carries the address (typed at checkout) does not receive its next purchase', async () => {
    account('user_attacker', OTHER)
    await buy('price_outreach', VICTIM, { by: 'user_attacker' })
    await buy('price_viral', VICTIM)
    expect((await access('user_attacker')).viral).toBe(false)
    expect(row(`email:${VICTIM}`)).toMatchObject({ status: 'active', entitlements: { go_viral_ai: true } })
  })

  it('Restore does not move a purchase another account made for itself with this address', async () => {
    account('user_1', OTHER)
    await buy('price_viral', VICTIM, { by: 'user_1' })
    account('user_victim', VICTIM)
    h.session = 'user_victim'
    expect((await restoreAccessByEmail('user_victim', VICTIM)).status).toBe('not_found')
    expect((await access('user_1')).viral).toBe(true)
  })

  it.each(['charge.refunded', 'charge.dispute.created'])('buying with a victim address and then %s does not revoke the victim', async (type) => {
    account('user_victim', VICTIM)
    await buy('price_viral', VICTIM, { by: 'user_victim' })
    await buy('price_outreach', VICTIM.replace('victim', 'waiting'))
    account('user_attacker', OTHER)
    for (const typed of [VICTIM, VICTIM.replace('victim', 'waiting')]) {
      const bought = await buy('price_viral', typed, { by: 'user_attacker' })
      const charge = { id: 'ch', payment_intent: bought.intent, receipt_email: typed, billing_details: { email: typed }, metadata: {} }
      h.retrieveCharge.mockResolvedValue(charge)
      await stripeEvent(type, type === 'charge.refunded' ? charge : { id: 'dp', charge: 'ch' })
    }
    expect(await access('user_attacker')).toMatchObject({ viral: false, status: 'inactive' })
    expect((await access('user_victim')).viral).toBe(true)
    expect(row('email:waiting@example.com')!.status).toBe('active')
  })

  it('cancelling a subscription bought with a victim address does not revoke the victim', async () => {
    account('user_victim', VICTIM)
    await buy('price_viral', VICTIM, { by: 'user_victim' })
    account('user_attacker', OTHER)
    const first = await buy('price_outreach', VICTIM, { by: 'user_attacker', subscription: true })
    await buy('price_outreach', VICTIM, { by: 'user_attacker', subscription: true }) // replaces the ids on the attacker's row
    await sub(first, 'canceled', 'deleted')
    expect((await access('user_victim')).viral).toBe(true)
  })

  it('paying as a guest with a victim address and then a refund does not end what the victim paid for', async () => {
    await buy('price_viral', VICTIM)
    await refund(await buy('price_viral', VICTIM), VICTIM)
    account('user_victim', VICTIM)
    expect((await access('user_victim')).viral).toBe(true)
    await refund(await buy('price_viral', VICTIM), VICTIM)
    expect((await access('user_victim')).viral).toBe(true)
  })

  it('a refund of another product sold on the same Stripe account does not end it', async () => {
    await buy('price_viral', VICTIM)
    await stripeEvent('charge.refunded', { id: 'ch', payment_intent: 'pi_other_product', receipt_email: VICTIM })
    expect(row(`email:${VICTIM}`)!.status).toBe('active')
  })

  it('150 accounts claiming the address do not hide the one that verified it', async () => {
    for (let i = 0; i < 150; i++) account(`user_claim${i}`, `x${i}@example.com`, `?${VICTIM}`)
    account('user_victim', VICTIM)
    await buy('price_viral', VICTIM)
    expect(row('user_victim')?.entitlements).toEqual({ go_viral_ai: true })
  })

  it('an account whose id matches another one as a LIKE pattern does not read its claimed purchases', async () => {
    await grantEntitlement('userX1#row9', VICTIM, 'go_viral_ai')
    account('user_1', OTHER)
    expect((await access('user_1')).viral).toBe(false)
  })
})

describe('buyers always get what they paid for', () => {
  it('a guest who signs up later', async () => {
    await buy('price_viral', 'Buyer@Example.com ')
    expect(h.invited).toEqual(['buyer@example.com'])
    account('user_1', 'buyer@example.com')
    expect(await access('user_1')).toMatchObject({ viral: true, status: 'active' })
    expect(h.db.user_entitlements).toHaveLength(1)
  })

  it('a guest who already has an account with the verified address, at once', async () => {
    account('user_1', VICTIM)
    await buy('price_viral', VICTIM)
    expect(row('user_1')).toMatchObject({ entitlements: { go_viral_ai: true }, status: 'active' })
    expect(h.invited).toEqual([])
  })

  it('a guest while Clerk cannot be reached: the purchase waits and is found later', async () => {
    account('user_1', VICTIM)
    await buy('price_outreach', VICTIM, { by: 'user_1' })
    h.clerkDown = true
    await buy('price_viral', VICTIM)
    expect(await access('user_1')).toMatchObject({ viral: true, outreach: true })
  })

  it('signed in, own address', async () => {
    account('user_1', VICTIM)
    await buy('price_viral', VICTIM, { by: 'user_1' })
    expect((await access('user_1')).viral).toBe(true)
  })

  it('signed in, another address: the account gets it, and keeps its own address', async () => {
    account('user_1', VICTIM)
    await buy('price_viral', VICTIM, { by: 'user_1' })
    await buy('price_outreach', OTHER, { by: 'user_1' })
    expect(await access('user_1')).toMatchObject({ viral: true, outreach: true })
    expect(row('user_1')!.email).toBe(VICTIM)
    expect(row(`email:${OTHER}`)).toBeUndefined()
  })

  it.each(['the resolver', 'Restore access'])('a second purchase under an address verified only afterwards, through %s', async (way) => {
    account('user_1', VICTIM, `?${OTHER}`)
    await buy('price_viral', VICTIM, { by: 'user_1' })
    await buy('price_outreach', OTHER)
    expect(await access('user_1')).toMatchObject({ viral: true, outreach: false })

    account('user_1', VICTIM, OTHER)
    if (way === 'Restore access') {
      h.session = 'user_1'
      expect((await restoreAccessByEmail('user_1', OTHER)).status).toBe('restored')
      expect(row(`email:${OTHER}`)).toBeUndefined()
    }
    expect(await access('user_1')).toMatchObject({ viral: true, outreach: true })
    // It stays theirs when the address later leaves the account.
    account('user_1', VICTIM)
    expect((await access('user_1')).outreach).toBe(true)
  })

  it('purchases waiting under two addresses', async () => {
    await buy('price_viral', VICTIM)
    await buy('price_outreach', OTHER)
    account('user_1', VICTIM, OTHER)
    expect(await access('user_1')).toMatchObject({ viral: true, outreach: true })
  })

  it('although other rows carry the same address', async () => {
    h.db.user_entitlements.push(
      { id: 'a', clerk_user_id: 'user_a', email: VICTIM, entitlements: {}, status: 'active' },
      { id: 'b', clerk_user_id: 'user_b', email: VICTIM, entitlements: {}, status: 'active' },
    )
    await buy('price_viral', VICTIM)
    account('user_1', VICTIM)
    expect((await access('user_1')).viral).toBe(true)
    expect(row('user_a')!.entitlements).toEqual({})
  })

  it('when two pages ask for access at the same moment', async () => {
    await buy('price_viral', VICTIM)
    await buy('price_outreach', OTHER)
    account('user_1', VICTIM, OTHER)
    const both = await Promise.all([access('user_1'), access('user_1')])
    expect(both.at(-1)).toMatchObject({ viral: true, outreach: true })
    expect(h.db.user_entitlements).toHaveLength(2)
  })

  it('when the database or Stripe fails half way, Stripe is asked to send the event again', async () => {
    const session = { id: 'cs_retry', customer_details: { email: VICTIM }, metadata: {} }
    h.retrieve.mockRejectedValueOnce(new Error('stripe is down'))
    expect(await stripeEvent('checkout.session.completed', session)).toBe(500)

    h.retrieve.mockResolvedValue({ line_items: { data: [{ price: { id: 'price_viral' } }] } })
    account('user_1', VICTIM)
    await buy('price_outreach', VICTIM, { by: 'user_1' })
    h.fail = (table, op) => table === 'user_entitlements' && op === 'select'
    expect(await stripeEvent('checkout.session.completed', session)).toBe(500)
    expect(row('user_1')!.entitlements).toEqual({ video_outreach: true })

    h.fail = null
    expect(await stripeEvent('checkout.session.completed', session)).toBe(200)
    expect(await access('user_1')).toMatchObject({ viral: true, outreach: true })
  })

  it('an event processed twice after the purchase was claimed adds nothing', async () => {
    account('user_1', VICTIM)
    await buy('price_outreach', VICTIM, { by: 'user_1' })
    await buy('price_viral', VICTIM, { session: { id: 'cs_same' } })
    const rows = h.db.user_entitlements.length
    await buy('price_viral', VICTIM, { session: { id: 'cs_same' } })
    expect(h.db.user_entitlements).toHaveLength(rows)
  })
})

describe.each(['before', 'after'])('a subscription and a one-time purchase, %s they are claimed', (when) => {
  /** The account has a purchase of its own, so the guest purchases below join it as rows of their own. */
  async function setup(subscription: boolean) {
    account('user_1', VICTIM)
    await buy('price_viral', VICTIM, { by: 'user_1' })
    const bought = await buy('price_outreach', OTHER, { subscription })
    const claim = async () => { account('user_1', VICTIM, OTHER); return access('user_1') }
    if (when === 'after') expect(await claim()).toMatchObject({ viral: true, outreach: true })
    return { bought, claim }
  }

  it('renewal keeps it', async () => {
    const { bought, claim } = await setup(true)
    await sub(bought, 'active')
    expect(await claim()).toMatchObject({ viral: true, outreach: true })
    expect(h.db.user_entitlements).toHaveLength(2)
  })

  it('cancellation ends it, and only it', async () => {
    const { bought, claim } = await setup(true)
    await sub(bought, 'canceled', 'deleted')
    expect(await claim()).toMatchObject({ viral: true, outreach: false })
  })

  it('a missed payment ends it until it is paid', async () => {
    const { bought, claim } = await setup(true)
    await sub(bought, 'past_due')
    expect(await claim()).toMatchObject({ viral: true, outreach: false })
    await sub(bought, 'active')
    expect(await claim()).toMatchObject({ viral: true, outreach: true })
  })

  it.each([true, false])('a refund ends it, and only it (subscription: %s)', async (subscription) => {
    const { bought, claim } = await setup(subscription)
    if (subscription) await stripeEvent('charge.refunded', { id: 'ch', payment_intent: 'pi_of_invoice', customer: bought.customer, receipt_email: OTHER })
    else await refund(bought, OTHER)
    expect(await claim()).toMatchObject({ viral: true, outreach: false })
    h.session = 'user_1'
    await restoreAccessByEmail('user_1', OTHER)
    expect(await claim()).toMatchObject({ viral: true, outreach: false })
  })
})

describe('refunded and cancelled purchases stay that way', () => {
  it('a refunded waiting purchase is not revived by signing up or by Restore', async () => {
    await refund(await buy('price_viral', VICTIM), VICTIM)
    account('user_1', VICTIM)
    expect((await access('user_1')).viral).toBe(false)
    expect((await restoreAccessByEmail('user_1', VICTIM)).status).toBe('not_found')
    expect((await access('user_1')).viral).toBe(false)
  })

  it('Restore does not revive the account\'s own refunded purchase', async () => {
    account('user_1', VICTIM)
    await refund(await buy('price_viral', VICTIM, { by: 'user_1' }), VICTIM)
    h.session = 'user_1'
    expect((await restoreAccessByEmail('user_1', VICTIM)).status).toBe('not_found')
    expect(await access('user_1')).toMatchObject({ viral: false, status: 'inactive' })
  })

  it('a claimed purchase works beside a refunded one without reviving it', async () => {
    account('user_1', VICTIM)
    await refund(await buy('price_viral', VICTIM, { by: 'user_1' }), VICTIM)
    await buy('price_outreach', VICTIM)
    expect(await access('user_1')).toMatchObject({ viral: false, outreach: true, status: 'active' })
  })

  it('a new guest purchase does not revive a refunded one', async () => {
    await refund(await buy('price_viral', VICTIM), VICTIM)
    await buy('price_outreach', VICTIM)
    account('user_1', VICTIM)
    expect(await access('user_1')).toMatchObject({ viral: false, outreach: true })
  })

  it('a lifetime status is kept', async () => {
    h.db.user_entitlements.push({ id: 'l', clerk_user_id: `email:${VICTIM}`, email: VICTIM, entitlements: { go_viral_ai: true }, status: 'lifetime' })
    account('user_1', VICTIM)
    expect(await access('user_1')).toMatchObject({ viral: true, status: 'lifetime' })
  })
})

describe('purchases recorded before the ledger named the row', () => {
  it('a purchase older than the ledger is still refunded by address', async () => {
    h.db.user_entitlements.push({ id: 'o', clerk_user_id: 'user_1', email: VICTIM, entitlements: { go_viral_ai: true }, status: 'active' })
    await stripeEvent('charge.refunded', { id: 'ch', payment_intent: 'pi_old', receipt_email: VICTIM })
    expect(row('user_1')!.status).toBe('inactive')
  })

  it('a guest purchase that went to an account is still refunded there', async () => {
    h.db.user_entitlements.push({ id: 'o', clerk_user_id: 'user_1', email: VICTIM, entitlements: { go_viral_ai: true }, status: 'active' })
    h.db.user_purchases.push({ id: 'p', clerk_user_id: null, email: VICTIM, stripe_session_id: 'cs_old', stripe_payment_intent_id: 'pi_old' })
    await stripeEvent('charge.refunded', { id: 'ch', payment_intent: 'pi_old', receipt_email: VICTIM })
    expect(row('user_1')!.status).toBe('inactive')
  })
})

describe('reseller packages', () => {
  const hasDiy = async (id: string) => { h.session = id; return (await getResellerUserState(id)).hasDiy }

  it('a guest is recorded, invited, and gets it after signing up', async () => {
    const bought = await buy('price_diy', VICTIM)
    expect(h.invited).toEqual([VICTIM])
    expect(h.db.user_purchases).toEqual([expect.objectContaining({ stripe_session_id: bought.session, entitlement_key: 'apps_studio_diy', purchase_status: 'paid' })])
    expect(h.db.reseller_purchases).toHaveLength(1)
    account('user_1', VICTIM)
    expect(await hasDiy('user_1')).toBe(true)
  })

  it('a row that only carries the address, or an account that only lists it, gets nothing', async () => {
    account('user_attacker', OTHER, `?${VICTIM}`)
    await buy('price_outreach', VICTIM, { by: 'user_attacker' })
    await buy('price_diy', VICTIM)
    expect(await hasDiy('user_attacker')).toBe(false)
  })

  it('signed in with another address, and refunded without touching that address', async () => {
    account('user_1', OTHER)
    account('user_victim', VICTIM)
    await buy('price_viral', VICTIM, { by: 'user_victim' })
    const bought = await buy('price_diy', VICTIM, { by: 'user_1' })
    expect(await hasDiy('user_1')).toBe(true)
    await refund(bought, VICTIM)
    expect(await hasDiy('user_1')).toBe(false)
    expect((await access('user_victim')).viral).toBe(true)
  })

  it('an account that verified the address gets it next to its other purchases', async () => {
    account('user_1', OTHER, VICTIM)
    await buy('price_viral', OTHER, { by: 'user_1' })
    await buy('price_diy', VICTIM)
    expect(await hasDiy('user_1')).toBe(true)
    expect((await access('user_1')).viral).toBe(true)
  })

  it('is not lost when Stripe cannot list the items', async () => {
    h.retrieve.mockRejectedValue(new Error('stripe is down'))
    expect(await stripeEvent('checkout.session.completed', { id: 'cs_r', customer_details: { email: VICTIM }, metadata: { entitlement: 'apps_studio_diy' } })).toBe(500)
  })
})
