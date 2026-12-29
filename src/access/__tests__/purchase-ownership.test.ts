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
    invoicePayments: vi.fn(),
    seq: 0,
  }
})

vi.mock('stripe', () => ({
  default: class {
    webhooks = { constructEvent: (body: string) => JSON.parse(body) }
    checkout = { sessions: { retrieve: h.retrieve } }
    charges = { retrieve: h.retrieveCharge }
    invoicePayments = { list: h.invoicePayments }
  },
}))
vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: h.session }),
  currentUser: async () => h.accounts.find((a) => a.id === h.session) ?? null,
}))

vi.mock('@clerk/nextjs/webhooks', () => ({ verifyWebhook: async (req: Request) => req.json() }))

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
    ilike: (c: string, p: string) => {
      const re = new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.')}$`, 'i')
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

import { POST as clerkPOST } from '@/app/api/webhooks/clerk/route'
import { POST } from '@/app/api/webhooks/stripe/route'
import { resolveSmartVideoAccessForUser, restoreAccessByEmail, grantEntitlement } from '@/access/resolveAccess'
import { reconcilePurchasers } from '../../../scripts/reconcile-purchasers.mjs'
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
/** The one row an account has, whatever its key. */
const only = (userId: string) => {
  const rows = h.db.user_entitlements.filter((r) => r.clerk_user_id === userId || r.clerk_user_id.startsWith(`${userId}#`))
  expect(rows).toHaveLength(1)
  return rows[0]
}
/** The guest purchases waiting under an address. */
const waiting = (address: string) =>
  h.db.user_entitlements.filter((r) => r.clerk_user_id === `email:${address}` || r.clerk_user_id.startsWith(`email:${address}#`))
/** Stripe says this payment paid an invoice of this subscription. */
const paidInvoiceOf = (subscription: string | null) =>
  h.invoicePayments.mockResolvedValue({ data: [{ invoice: { parent: subscription ? { subscription_details: { subscription } } : null } }] })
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
  h.invoicePayments.mockReset().mockResolvedValue({ data: [] })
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
    expect(waiting(VICTIM)).toEqual([expect.objectContaining({ status: 'active', entitlements: { go_viral_ai: true } })])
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
    expect(waiting('waiting@example.com').map((r) => r.status)).toEqual(['active'])
  })

  it('cancelling a subscription bought with a victim address does not revoke the victim', async () => {
    account('user_victim', VICTIM)
    await buy('price_viral', VICTIM, { by: 'user_victim' })
    account('user_attacker', OTHER)
    const first = await buy('price_outreach', VICTIM, { by: 'user_attacker', subscription: true })
    await buy('price_outreach', VICTIM, { by: 'user_attacker', subscription: true })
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
    expect(waiting(VICTIM).map((r) => r.status)).toEqual(['active'])
  })

  it('150 accounts claiming the address do not hide the one that verified it', async () => {
    for (let i = 0; i < 150; i++) account(`user_claim${i}`, `x${i}@example.com`, `?${VICTIM}`)
    account('user_victim', VICTIM)
    await buy('price_viral', VICTIM)
    expect(only('user_victim').entitlements).toEqual({ go_viral_ai: true })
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
    expect(only('user_1')).toMatchObject({ entitlements: { go_viral_ai: true }, status: 'active' })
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

  it('signed in, another address: the account gets it, and nothing waits under that address', async () => {
    account('user_1', VICTIM)
    await buy('price_viral', VICTIM, { by: 'user_1' })
    await buy('price_outreach', OTHER, { by: 'user_1' })
    expect(await access('user_1')).toMatchObject({ viral: true, outreach: true })
    expect(waiting(OTHER)).toEqual([])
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
      expect(waiting(OTHER)).toEqual([])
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
    expect(only('user_1').entitlements).toEqual({ video_outreach: true })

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
    paidInvoiceOf(bought.subscription)
    if (subscription) await stripeEvent('charge.refunded', { id: 'ch', payment_intent: 'pi_of_invoice', customer: bought.customer, receipt_email: OTHER })
    else await refund(bought, OTHER)
    expect(await claim()).toMatchObject({ viral: true, outreach: false })
    h.session = 'user_1'
    await restoreAccessByEmail('user_1', OTHER)
    expect(await claim()).toMatchObject({ viral: true, outreach: false })
  })
})

describe('a guest bundle', () => {
  // An access check can claim the waiting row between any two database calls, so it must never hold only part of what was paid for.
  it('can only be claimed with everything it paid for', async () => {
    const seen: string[][] = []
    h.fail = () => { for (const r of waiting(VICTIM)) seen.push(Object.keys(r.entitlements).sort()); return false }
    await buy('price_viral', VICTIM, { session: { line_items: { data: [{ price: { id: 'price_viral' } }, { price: { id: 'price_outreach' } }] } } })
    h.fail('', '') // and as it was left
    expect(seen.length).toBeGreaterThan(0)
    for (const held of seen) expect(held).toEqual(['go_viral_ai', 'video_outreach'])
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

/** A row from before purchases had rows of their own. */
const legacyRow = (key: string, more: Row = {}) =>
  h.db.user_entitlements.push({ id: `old_${key}`, clerk_user_id: key, email: VICTIM, entitlements: { go_viral_ai: true }, status: 'active', ...more })

describe('every purchase of an account stands alone', () => {
  it('a stranger who pays as a guest with the address, and asks the money back, ends nothing', async () => {
    account('user_victim', VICTIM)
    const gift = await buy('price_outreach', VICTIM)
    await buy('price_viral', VICTIM, { by: 'user_victim' })
    expect(await access('user_victim')).toMatchObject({ viral: true, outreach: true })
    await refund(gift, VICTIM)
    expect(await access('user_victim')).toMatchObject({ viral: true, outreach: false })
    expect(row('user_victim')).toBeUndefined()
  })

  it('refunding one signed-in purchase keeps the other, and buying again does not revive it', async () => {
    account('user_1', VICTIM)
    const viral = await buy('price_viral', VICTIM, { by: 'user_1' })
    const outreach = await buy('price_outreach', VICTIM, { by: 'user_1' })
    await refund(viral, VICTIM)
    expect(await access('user_1')).toMatchObject({ viral: false, outreach: true, status: 'active' })
    await refund(outreach, VICTIM)
    await buy('price_go', VICTIM, { by: 'user_1' })
    expect(await access('user_1')).toMatchObject({ viral: false, outreach: false, status: 'active' })
  })

  it.each(['canceled', 'past_due', 'incomplete', 'incomplete_expired'])('a subscription that becomes %s changes no other purchase', async (status) => {
    account('user_1', VICTIM)
    legacyRow('user_1', { entitlements: { go_viral_ai: true, video_outreach: true } })
    await buy('price_viral', VICTIM, { by: 'user_1' })
    const kept = await buy('price_outreach', VICTIM, { by: 'user_1', subscription: true })
    const before = structuredClone(h.db.user_entitlements)
    // Never paid, so no checkout was completed; only our id on the subscription says whose it is.
    const event = { id: 'sub_new', customer: 'cus_new', status, items: { data: [{ price: { id: 'price_outreach' } }] }, metadata: { clerk_user_id: 'user_1' } }
    for (const type of ['created', 'updated', 'deleted']) await stripeEvent(`customer.subscription.${type}`, event)
    expect(h.db.user_entitlements).toEqual(before)
    await sub(kept, 'active')
    expect(await access('user_1')).toMatchObject({ viral: true, outreach: true })
  })

  it.each(['the subscription event', 'the checkout event'])('the two events of one purchase use the same row when %s comes first', async (first) => {
    account('user_1', VICTIM)
    const n = purchases + 1
    const created = () => stripeEvent('customer.subscription.created', {
      id: `sub_${n}`, customer: `cus_${n}`, status: 'active', items: { data: [{ price: { id: 'price_viral' } }] }, metadata: { clerk_user_id: 'user_1' },
    })
    if (first === 'the subscription event') await created()
    const bought = await buy('price_viral', VICTIM, { by: 'user_1', subscription: true })
    if (first === 'the checkout event') await created()
    expect(only('user_1')).toMatchObject({ clerk_user_id: `user_1#${bought.subscription}`, stripe_subscription_id: bought.subscription })
    await sub(bought, 'canceled', 'deleted')
    expect((await access('user_1')).viral).toBe(false)
  })

  it('a late "incomplete" event does not end a subscription that was paid', async () => {
    account('user_1', VICTIM)
    const bought = await buy('price_viral', VICTIM, { by: 'user_1', subscription: true })
    await sub(bought, 'incomplete', 'created')
    await sub(bought, 'incomplete')
    expect((await access('user_1')).viral).toBe(true)
  })

  it('a second subscription of the same Stripe customer gets a row of its own', async () => {
    account('user_1', VICTIM)
    const first = await buy('price_viral', VICTIM, { by: 'user_1', subscription: true })
    const second = { ...first, subscription: 'sub_portal', price: 'price_outreach' }
    await sub(second, 'active', 'created')
    expect(await access('user_1')).toMatchObject({ viral: true, outreach: true })
    await sub(second, 'canceled', 'deleted')
    expect(await access('user_1')).toMatchObject({ viral: true, outreach: false })
  })

  it('a one-time purchase survives the end of a subscription of the same Stripe customer', async () => {
    account('user_1', VICTIM)
    await buy('price_viral', VICTIM, { by: 'user_1', session: { customer: 'cus_same' } })
    const s = { session: '', intent: '', customer: 'cus_same', subscription: 'sub_same', price: 'price_viral' }
    await sub(s, 'canceled', 'deleted')
    expect((await access('user_1')).viral).toBe(true)
  })

  it('a cancelled subscription cannot come back through a reseller or lifetime purchase', async () => {
    account('user_1', VICTIM)
    const bought = await buy('price_viral', VICTIM, { by: 'user_1', subscription: true })
    await sub(bought, 'canceled', 'deleted')
    await buy('price_diy', VICTIM, { by: 'user_1' })
    expect((await access('user_1')).viral).toBe(false)
    h.session = 'user_1'
    expect((await getResellerUserState('user_1')).hasDiy).toBe(true)
  })
})

describe('rows from before purchases had rows of their own', () => {
  it('keep working next to a new purchase, which can be refunded alone', async () => {
    account('user_1', VICTIM)
    legacyRow('user_1')
    const bought = await buy('price_outreach', VICTIM, { by: 'user_1' })
    expect(await access('user_1')).toMatchObject({ viral: true, outreach: true })
    await refund(bought, VICTIM)
    expect(await access('user_1')).toMatchObject({ viral: true, outreach: false })
  })

  it.each([undefined, 'sub_old'])('a subscription renews and ends on the same row (recorded id: %s)', async (id) => {
    account('user_1', VICTIM)
    legacyRow('user_1', { stripe_customer_id: 'cus_old', stripe_subscription_id: id })
    const old = { session: '', intent: '', customer: 'cus_old', subscription: 'sub_old', price: 'price_viral' }
    await sub(old, 'past_due')
    expect((await access('user_1')).viral).toBe(false)
    await sub(old, 'active')
    expect((await access('user_1')).viral).toBe(true)
    await sub(old, 'canceled', 'deleted')
    expect((await access('user_1')).viral).toBe(false)
    expect(h.db.user_entitlements).toHaveLength(1)
  })

  it('a lifetime row is not turned into a subscription', async () => {
    account('user_1', VICTIM)
    legacyRow('user_1', { status: 'lifetime', stripe_customer_id: 'cus_old' })
    const old = { session: '', intent: '', customer: 'cus_old', subscription: 'sub_new', price: 'price_viral' }
    await sub(old, 'active')
    await sub(old, 'canceled', 'deleted')
    expect(await access('user_1')).toMatchObject({ viral: true, status: 'lifetime' })
  })

  it('two subscriptions that shared a row: ending the older one leaves the one the row records', async () => {
    account('user_1', VICTIM)
    legacyRow('user_1', { entitlements: { go_viral_ai: true, video_outreach: true }, stripe_customer_id: 'cus_b', stripe_subscription_id: 'sub_b' })
    h.db.user_purchases.push({ id: 'p', clerk_user_id: 'user_1', email: VICTIM, stripe_session_id: 'cs_a', stripe_customer_id: 'cus_a', metadata: { stripe_subscription_id: 'sub_a' } })
    const a = { session: '', intent: '', customer: 'cus_a', subscription: 'sub_a', price: 'price_viral' }
    await sub(a, 'active')
    expect(row('user_1')!.stripe_subscription_id).toBe('sub_b')
    await sub(a, 'canceled', 'deleted')
    expect((await access('user_1')).outreach).toBe(true)
    await sub({ ...a, customer: 'cus_b', subscription: 'sub_b' }, 'canceled', 'deleted')
    expect(await access('user_1')).toMatchObject({ viral: false, outreach: false })
  })

  it('refunding an old guest purchase does not end one that is recorded elsewhere', async () => {
    account('user_1', VICTIM)
    await buy('price_viral', VICTIM, { by: 'user_1' })
    h.db.user_purchases.push({ id: 'p', clerk_user_id: null, email: VICTIM, stripe_session_id: 'cs_old', stripe_payment_intent_id: 'pi_old' })
    await stripeEvent('charge.refunded', { id: 'ch', payment_intent: 'pi_old', receipt_email: VICTIM })
    expect((await access('user_1')).viral).toBe(true)
  })
})

describe('placeholders made by hand', () => {
  it.each([
    ['email:vip-7', VICTIM, 'active'],
    [VICTIM, VICTIM, 'active'],
    ['Victim@Example.com', VICTIM, 'lifetime'],
    ['lifetime', 'Victim@Example.com', 'lifetime'],
    ['email:Victim@Example.com', VICTIM, 'lifetime'],
  ])('%s goes to the account that verified its address', async (key, email, status) => {
    legacyRow(key, { email, status })
    account('user_attacker', OTHER, `?${VICTIM}`)
    expect((await access('user_attacker')).viral).toBe(false)
    account('user_1', VICTIM)
    expect(await access('user_1')).toMatchObject({ viral: true, status })
  })

  it('a key that names another address than the row goes to neither the address of the row nor an account row', async () => {
    legacyRow(`email:${OTHER}`)
    legacyRow('user_2')
    account('user_1', VICTIM)
    expect((await access('user_1')).viral).toBe(false)
    account('user_3', OTHER)
    expect((await access('user_3')).viral).toBe(true)
  })
})

describe('a deleted account', () => {
  const remove = async (id: string) => {
    h.accounts = h.accounts.filter((a) => a.id !== id)
    return (await clerkPOST(new Request('http://localhost/x', { method: 'POST', body: JSON.stringify({ type: 'user.deleted', data: { id } }) }) as any)).status
  }
  const ledger = (session: string) => h.db.user_purchases.find((p) => p.stripe_session_id === session)!.clerk_user_id

  it('gives its claimed guest purchases back to their address, not the ones it made signed in', async () => {
    account('user_1', VICTIM, OTHER)
    const guest = await buy('price_viral', OTHER)
    const second = await buy('price_outreach', OTHER, { subscription: true })
    const own = await buy('price_viral', OTHER, { by: 'user_1' })
    const ownSub = await buy('price_viral', OTHER, { by: 'user_1', subscription: true })
    expect(ledger(guest.session)).toMatch(/^user_1#/)
    expect(await remove('user_1')).toBe(200)
    expect(h.db.user_entitlements).toEqual([])
    expect(ledger(guest.session)).toMatch(new RegExp(`^email:${OTHER}(#|$)`))
    expect(ledger(own.session)).toBe(`user_1#${own.session}`)
    expect(ledger(ownSub.session)).toBe(`user_1#${ownSub.subscription}`)

    // The subscription is still being paid: its renewal reaches the next account that verifies the address.
    await sub(second, 'active')
    account('user_2', OTHER)
    expect(await access('user_2')).toMatchObject({ viral: false, outreach: true })
    // And a late refund of the old purchase ends nothing newer under the address.
    await buy('price_viral', OTHER)
    await refund(guest, OTHER)
    expect(await access('user_2')).toMatchObject({ viral: true, outreach: true })
  })

  it.each([
    ['user_purchases', 'select'], ['user_purchases', 'update'], ['user_entitlements', 'delete'], ['app_users', 'delete'],
  ])('answers 500 when %s cannot %s, and a repeat finishes the work', async (table, op) => {
    account('user_1', VICTIM)
    const guest = await buy('price_viral', VICTIM)
    h.fail = (t, o) => t === table && o === op
    expect(await remove('user_1')).toBe(500)
    h.fail = null
    expect(await remove('user_1')).toBe(200)
    expect(h.db.user_entitlements).toEqual([])
    expect(ledger(guest.session)).toMatch(/^email:/)
  })
})

describe('refunds of payments the ledger does not list by payment', () => {
  const charge = (customer: string, intent = 'pi_unlisted') =>
    stripeEvent('charge.refunded', { id: 'ch', payment_intent: intent, customer, receipt_email: VICTIM })

  it('another payment of the same Stripe customer does not end a one-time purchase', async () => {
    account('user_1', VICTIM)
    await buy('price_viral', VICTIM, { by: 'user_1', session: { customer: 'cus_same' } })
    await charge('cus_same')
    expect((await access('user_1')).viral).toBe(true)
  })

  it.each([0, 1])('of two subscriptions of one customer, only the refunded one ends (%s)', async (which) => {
    account('user_1', VICTIM)
    const both = [
      await buy('price_viral', VICTIM, { by: 'user_1', subscription: true, session: { customer: 'cus_same' } }),
      await buy('price_outreach', VICTIM, { by: 'user_1', subscription: true, session: { customer: 'cus_same' } }),
    ]
    paidInvoiceOf(both[which].subscription)
    await charge('cus_same')
    expect(h.invoicePayments).toHaveBeenCalledWith(expect.objectContaining({ payment: { type: 'payment_intent', payment_intent: 'pi_unlisted' } }))
    expect(await access('user_1')).toMatchObject({ viral: which !== 0, outreach: which !== 1 })
  })

  it('with two subscriptions and Stripe unreachable, nothing ends yet and the event is sent again', async () => {
    account('user_1', VICTIM)
    await buy('price_viral', VICTIM, { by: 'user_1', subscription: true, session: { customer: 'cus_same' } })
    const second = await buy('price_outreach', VICTIM, { by: 'user_1', subscription: true, session: { customer: 'cus_same' } })
    h.invoicePayments.mockRejectedValue(new Error('stripe is down'))
    expect(await charge('cus_same')).toBe(500)
    expect(await access('user_1')).toMatchObject({ viral: true, outreach: true })
    paidInvoiceOf(second.subscription)
    expect(await charge('cus_same')).toBe(200)
    expect(await access('user_1')).toMatchObject({ viral: true, outreach: false })
  })

  it.each([
    ['one subscription', true], ['nothing in the ledger', false],
  ])('Stripe unreachable: the event is sent again, also with %s', async (_, subscribed) => {
    account('user_1', VICTIM)
    const customer = 'cus_same'
    if (subscribed) await buy('price_viral', VICTIM, { by: 'user_1', subscription: true, session: { customer } })
    else legacyRow('user_1', { stripe_customer_id: customer })
    h.invoicePayments.mockRejectedValue(new Error('stripe is down'))
    expect(await charge(customer)).toBe(500)
    expect(await stripeEvent('charge.dispute.created', { id: 'dp', charge: 'ch', payment_intent: 'pi_unlisted' })).toBe(500)
    expect((await access('user_1')).viral).toBe(true)
  })

  it.each([
    ['in the ledger', true], ['only on the row', false],
  ])('a payment that paid no subscription ends none, and is logged (subscription %s)', async (_, listed) => {
    account('user_1', VICTIM)
    const customer = 'cus_same'
    if (listed) await buy('price_viral', VICTIM, { by: 'user_1', subscription: true, session: { customer } })
    else legacyRow('user_1', { stripe_customer_id: customer, stripe_subscription_id: 'sub_old' })
    const warned = vi.spyOn(console, 'warn')
    expect(await charge(customer)).toBe(200)
    expect((await access('user_1')).viral).toBe(true)
    expect(warned.mock.calls.flat().join(' ')).toMatch(/by hand.*pi_unlisted/)
  })

  it('a refund that names no payment ends no subscription either', async () => {
    account('user_1', VICTIM)
    await buy('price_viral', VICTIM, { by: 'user_1', subscription: true, session: { customer: 'cus_same' } })
    await stripeEvent('charge.refunded', { id: 'ch', customer: 'cus_same', receipt_email: VICTIM })
    expect((await access('user_1')).viral).toBe(true)
  })

  it('a refunded payment of another product\'s subscription ends nothing', async () => {
    account('user_1', VICTIM)
    await buy('price_viral', VICTIM, { by: 'user_1', subscription: true, session: { customer: 'cus_same' } })
    paidInvoiceOf('sub_other_product')
    await charge('cus_same')
    expect((await access('user_1')).viral).toBe(true)
  })

  it('a subscription that is not in the ledger is found by its own id, also from a dispute', async () => {
    account('user_1', VICTIM)
    const first = await buy('price_viral', VICTIM, { by: 'user_1', subscription: true })
    await sub({ ...first, subscription: 'sub_portal', price: 'price_outreach' }, 'active', 'created')
    paidInvoiceOf('sub_portal')
    await stripeEvent('charge.dispute.created', { id: 'dp', charge: 'ch', payment_intent: 'pi_unlisted' })
    expect(await access('user_1')).toMatchObject({ viral: true, outreach: false })
  })

  it('a subscription recorded without its id is still ended by a refund', async () => {
    account('user_1', VICTIM)
    legacyRow('user_1', { stripe_customer_id: 'cus_old' })
    h.db.user_purchases.push({ id: 'p', clerk_user_id: 'user_1', email: VICTIM, stripe_session_id: 'cs_old', stripe_customer_id: 'cus_old' })
    paidInvoiceOf('sub_old')
    await charge('cus_old')
    expect((await access('user_1')).viral).toBe(false)
  })
})

describe('guest purchases never share a row', () => {
  it('two checkouts at the same moment', async () => {
    const [first] = await Promise.all([buy('price_viral', VICTIM), buy('price_outreach', VICTIM)])
    expect(waiting(VICTIM)).toHaveLength(2)
    await refund(first, VICTIM)
    account('user_1', VICTIM)
    expect(await access('user_1')).toMatchObject({ viral: false, outreach: true })
  })

  it('a purchase after the first was claimed, and a late refund of the first', async () => {
    account('user_1', VICTIM)
    const first = await buy('price_viral', VICTIM)
    h.accounts = []
    const second = await buy('price_outreach', VICTIM)
    expect(waiting(VICTIM).map((r) => r.clerk_user_id)).toEqual([`email:${VICTIM}#${second.session}`])
    await refund(first, VICTIM)
    account('user_1', VICTIM)
    expect(await access('user_1')).toMatchObject({ viral: false, outreach: true })
  })
})

it('a purchase added to a lifetime row leaves it lifetime', async () => {
  legacyRow('user_1', { status: 'lifetime' })
  await grantEntitlement('user_1', VICTIM, 'video_outreach')
  expect(row('user_1')).toMatchObject({ status: 'lifetime', entitlements: { go_viral_ai: true, video_outreach: true } })
})

describe('the reconcile script', () => {
  const run = (entitlement: string, more = {}) => reconcilePurchasers([{ email: ' Victim@Example.com', entitlement, ...more }])

  it.each([false, true])('does not bring back a refunded purchase (account exists: %s)', async (exists) => {
    legacyRow(`email:${VICTIM}`, { status: 'inactive' })
    if (exists) account('user_1', VICTIM)
    expect(await run('go_viral_ai')).toMatchObject({ granted: 0, ended: 1 })
    // Another purchase is added, without touching the refunded one.
    expect(await run('video_outreach')).toMatchObject({ granted: 1, ended: 0 })
    expect(await run('video_outreach')).toMatchObject({ granted: 0, alreadyEntitled: 1 })
    expect(row(`email:${VICTIM}`)).toMatchObject({ status: 'inactive', entitlements: { go_viral_ai: true } })
    account('user_1', VICTIM)
    expect(await access('user_1')).toMatchObject({ viral: false, outreach: true })
  })

  it('does not bring back a purchase the account had refunded, or an ended subscription', async () => {
    account('user_1', VICTIM)
    await refund(await buy('price_viral', VICTIM, { by: 'user_1' }), VICTIM)
    const ended = await buy('price_outreach', VICTIM, { subscription: true })
    await sub(ended, 'canceled', 'deleted')
    expect(await run('go_viral_ai')).toMatchObject({ granted: 0, ended: 1 })
    expect(await run('smartvideo_go', { stripe_subscription_id: ended.subscription })).toMatchObject({ granted: 0, ended: 1 })
    expect(await access('user_1')).toMatchObject({ viral: false, outreach: false })
  })

  it.each(['email:vip-7', 'lifetime-3', VICTIM, `email:${OTHER}`])('does not bring back a refunded placeholder made by hand (%s)', async (key) => {
    legacyRow(key, { status: 'inactive', email: 'Victim@Example.com' })
    expect(await run('go_viral_ai')).toMatchObject({ granted: 0, ended: 1 })
    expect(h.db.user_entitlements).toHaveLength(1)
  })

  it('hands over an active placeholder made by hand instead of adding another', async () => {
    legacyRow('email:vip-7')
    account('user_1', VICTIM)
    expect(await run('go_viral_ai')).toMatchObject({ granted: 0, alreadyEntitled: 1 })
    expect(only('user_1').entitlements).toEqual({ go_viral_ai: true })
  })

  it('hands over a purchase that waits, and changes nothing when the database cannot be read', async () => {
    await buy('price_viral', VICTIM)
    account('user_1', VICTIM)
    h.fail = (table, op) => table === 'user_entitlements' && op === 'select'
    expect(await run('go_viral_ai')).toMatchObject({ failed: 1 })
    h.fail = null
    expect(await run('go_viral_ai')).toMatchObject({ granted: 0, alreadyEntitled: 1 })
    expect(waiting(VICTIM)).toEqual([])
    expect((await access('user_1')).viral).toBe(true)
  })
})

describe('when a claim cannot be completed', () => {
  const ledger = () => h.db.user_purchases[0].clerk_user_id

  it.each(['user_purchases', 'user_entitlements'])('the row and the ledger stay together when %s cannot be updated', async (broken) => {
    const bought = await buy('price_viral', VICTIM)
    account('user_1', VICTIM)
    h.fail = (table, op) => table === broken && op === 'update'
    await access('user_1')
    h.fail = null
    expect(waiting(VICTIM).map((r) => r.clerk_user_id)).toEqual([ledger()])
    expect((await access('user_1')).viral).toBe(true)
    expect(only('user_1').clerk_user_id).toBe(ledger())
    await refund(bought, VICTIM)
    expect((await access('user_1')).viral).toBe(false)
  })

  it('a reseller purchase that stays waiting is not recorded as the account\'s', async () => {
    account('user_1', VICTIM)
    h.fail = (table, op) => table === 'user_entitlements' && op === 'update'
    await buy('price_diy', VICTIM)
    h.fail = null
    expect(waiting(VICTIM)).toHaveLength(1)
    expect(h.db.reseller_purchases[0].clerk_user_id).toBeNull()
    expect(h.invited).toEqual([])
  })
})

describe('a claim whose outcome cannot be read back', () => {
  it('does not record the account for a reseller purchase', async () => {
    account('user_1', VICTIM)
    let claimFailed = false
    // The row cannot be claimed, and reading it back afterwards fails too.
    h.fail = (table, op) => {
      if (table !== 'user_entitlements') return false
      if (op === 'update') return (claimFailed = true)
      return claimFailed && op === 'select'
    }
    await buy('price_diy', VICTIM)
    h.fail = null
    expect(waiting(VICTIM)).toHaveLength(1)
    expect(h.db.reseller_purchases[0].clerk_user_id).toBeNull()
  })
})

describe('the reconcile script and another account\'s history', () => {
  const run = () => reconcilePurchasers([{ email: VICTIM, entitlement: 'go_viral_ai', stripe_subscription_id: 'sub_paid' }])

  it.each(['inactive', 'active'])('does not add a second grant beside an %s purchase of an account that no longer has the address', async (status) => {
    legacyRow('user_old#sub_paid', { status, stripe_subscription_id: 'sub_paid' })
    account('user_new', VICTIM)
    expect(await run()).toMatchObject({ granted: 0, ended: status === 'inactive' ? 1 : 0, heldElsewhere: status === 'active' ? 1 : 0 })
    expect(h.db.user_entitlements).toHaveLength(1)
  })
})

describe('a refund that arrives while a purchase is being claimed', () => {
  /** The claim has moved the ledger and not yet the row. */
  const midClaim = async () => {
    const bought = await buy('price_viral', VICTIM)
    const [held] = waiting(VICTIM)
    h.db.user_purchases[0].clerk_user_id = `user_1#${held.id}`
    return { bought, held }
  }

  it('ends the row that is still waiting, so the claim cannot hand it over active', async () => {
    const { bought, held } = await midClaim()
    await refund(bought, VICTIM)
    expect(held.status).toBe('inactive')
    account('user_1', VICTIM)
    expect((await access('user_1')).viral).toBe(false)
  })

  it('asks Stripe to send it again when the claim finishes after the ledger was read', async () => {
    const bought = await buy('price_viral', VICTIM)
    const [held] = waiting(VICTIM)
    let moved = false
    h.fail = (table, op) => {
      if (table === 'user_entitlements' && op === 'select' && !moved) {
        moved = true
        held.clerk_user_id = h.db.user_purchases[0].clerk_user_id = `user_1#${held.id}`
      }
      return false
    }
    expect(await refund(bought, VICTIM)).toBe(500)
    h.fail = null
    expect(await refund(bought, VICTIM)).toBe(200)
    expect(held.status).toBe('inactive')
  })

  it('asks Stripe to send it again when the row moves before it can be ended', async () => {
    const { bought, held } = await midClaim()
    let reads = 0
    // The third read of the rows is the one that ends them: the claim finishes just before it.
    h.fail = (table, op) => {
      if (table === 'user_entitlements' && op === 'select' && ++reads === 3) held.clerk_user_id = `user_1#${held.id}`
      return false
    }
    expect(await refund(bought, VICTIM)).toBe(500)
    expect(held.status).not.toBe('inactive')
    h.fail = null
    await refund(bought, VICTIM)
    expect(held.status).toBe('inactive')
  })
})
