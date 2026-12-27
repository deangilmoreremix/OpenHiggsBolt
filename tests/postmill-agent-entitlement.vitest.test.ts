// The host side of the agent actor token for OpenHiggsBolt (app id `go`): token from the real minter, FAKE Clerk lookup (no network, no Clerk).
import { generateKeyPairSync } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { handleAgentEntitlementRequest, verifyActorRequest, ACTOR_APP_ID, BILLING_FEATURE } from '../src/lib/postmill/actorAuth'
import { createActorTokenMinter } from '../services/postmill/host-core/src/actorToken'

const k = generateKeyPairSync('ed25519')
const priv = k.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string
const pub = k.publicKey.export({ type: 'spki', format: 'pem' }) as string
const ORIGIN = 'https://social.example.com'
const env = { POSTMILL_AGENT_ACTOR_PUBLIC_KEY: pub, POSTMILL_AGENT_ACTOR_ORIGINS: ORIGIN }
const NOW = Date.parse('2026-12-26T10:00:00Z')
const mint = (appId: 'go' | 'smartvid' = 'go') => createActorTokenMinter({ privateKeyPem: priv, appId, origin: ORIGIN, confirmCustomer: async () => true, now: () => NOW })
const users: Record<string, { public_metadata: Record<string, unknown> } | null> = { user_paid: { public_metadata: { legacy_access: true } }, user_free: { public_metadata: {} }, user_gone: null }
const deps = (over = {}) => ({ env, now: () => NOW, getClerkUser: async (id: string) => users[id] ?? null, ...over })
const req = (token?: string) => new Request('https://go.example.com/api/postmill/agent-entitlement', { headers: token ? { authorization: `Bearer ${token}` } : {} })

describe('GET /api/postmill/agent-entitlement (OpenHiggsBolt, FAKE Clerk)', () => {
  it('answers entitled only for a verified token of a paid customer', async () => {
    const t = (await mint()({ orgId: 'o', userId: 'user_paid' }))!
    const r = await handleAgentEntitlementRequest(req(t), deps())
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ ok: true, entitled: true })
    expect(r.headers.get('cache-control')).toBe('no-store')
    expect(await verifyActorRequest(req(t), deps())).toEqual({ ok: true, userId: 'user_paid' })
  })
  it('denies an unpaid, unknown or erroring customer, another app\'s token, no token and a missing configuration', async () => {
    const status = async (t: string | undefined, d = deps()) => (await handleAgentEntitlementRequest(req(t), d)).status
    expect(await status((await mint()({ orgId: 'o', userId: 'user_free' }))!)).toBe(403)
    expect(await status((await mint()({ orgId: 'o', userId: 'user_gone' }))!)).toBe(403)
    expect(await status((await mint()({ orgId: 'o', userId: 'user_paid' }))!, deps({ getClerkUser: async () => { throw new Error('clerk down') } }))).toBe(502)
    expect(await status((await mint('smartvid')({ orgId: 'o', userId: 'user_paid' }))!)).toBe(401) // the other app's token (issuer smartvid) is not accepted here
    expect(await status(undefined)).toBe(401)
    expect(await status('garbage')).toBe(401)
    expect(await status((await mint()({ orgId: 'o', userId: 'user_paid' }))!, deps({ env: {} }))).toBe(503)
    expect(ACTOR_APP_ID).toBe('go')
  })
})

// ---- Billing-only customers (Slice I): the subscription is looked up server side, keyed by the verified token subject. FAKE Clerk, no network. ----
describe('Billing-only customers on OpenHiggsBolt (FAKE Clerk billing lookup)', () => {
  const item = (over: Record<string, unknown> = {}, features: unknown[] = [{ slug: 'smartvideo_full_access' }]) => ({ status: 'active', ended_at: null, plan: { slug: 'full', features }, ...over })
  const subs: Record<string, unknown> = {
    user_billing: { subscription_items: [item()] },
    user_pastdue: { subscription_items: [item({ status: 'past_due' })] },
    user_other: { subscription_items: [item({}, [{ slug: 'smartvideo_viral' }])] },
    user_ended: { subscription_items: [item({ ended_at: NOW - 1 })] },
    user_sdk: { subscriptionItems: [{ status: 'active', endedAt: null, plan: { features: [{ slug: 'smartvideo_full_access' }] } }] },
  }
  const clerkUsers: Record<string, { public_metadata: Record<string, unknown> } | null> = { ...users, user_billing: { public_metadata: {} }, user_pastdue: { public_metadata: {} }, user_other: { public_metadata: {} }, user_ended: { public_metadata: {} }, user_sdk: { public_metadata: {} }, user_nosub: { public_metadata: {} } }
  const asked: string[] = []
  const billingDeps = (over = {}) => deps({ getClerkUser: async (id: string) => clerkUsers[id] ?? null, getBillingSubscription: async (id: string) => { asked.push(id); return (subs[id] as never) ?? null }, ...over })
  const status = async (u: string, d = billingDeps()) => (await handleAgentEntitlementRequest(req((await mint()({ orgId: 'o', userId: u }))!), d)).status

  it('a Billing-only customer is entitled; legacy access still is, without a Billing call', async () => {
    asked.length = 0
    expect(await status('user_billing')).toBe(200)
    expect(await status('user_sdk')).toBe(200) // the SDK (camelCase) shape of the same subscription
    expect(asked).toEqual(['user_billing', 'user_sdk'])
    expect(await status('user_paid')).toBe(200)
    expect(asked).toEqual(['user_billing', 'user_sdk']) // user_paid has legacy_access: Billing is not even asked
  })
  it('unknown or errored stays denied: no subscription, past due, ended, another product, an unknown user, a failing lookup', async () => {
    for (const u of ['user_nosub', 'user_pastdue', 'user_ended', 'user_other', 'user_free']) expect(await status(u), u).toBe(403)
    expect(await status('user_gone')).toBe(403)
    expect(await status('user_billing', billingDeps({ getBillingSubscription: async () => { throw new Error('clerk billing down') } }))).toBe(502)
    expect(await status('user_billing', billingDeps({ getBillingSubscription: async () => ({ unexpected: 'shape' }) }))).toBe(403)
  })
  it('a Billing lookup is made only for the verified subject, and only after the user is known', async () => {
    asked.length = 0
    await status('user_gone')
    expect(asked).toEqual([])
    await status('user_free')
    expect(asked).toEqual(['user_free'])
  })
  it('the default lookup is this app\'s own Clerk REST call (404 = none, error = denied, no key = skipped) and never takes an email', async () => {
    const calls: Array<{ url: string; auth: unknown }> = []
    const fetchImpl = (async (url: string, init: { headers: Record<string, string> }) => {
      calls.push({ url, auth: init.headers.Authorization })
      if (url.includes('user_billing')) return new Response(JSON.stringify(subs.user_billing), { status: 200 })
      if (url.includes('user_boom')) return new Response('', { status: 500 })
      return new Response('', { status: 404 })
    }) as unknown as typeof fetch
    const withKey = { env: { ...env, CLERK_SECRET_KEY: 'sk_test_fake' }, fetchImpl, getBillingSubscription: undefined }
    expect(await status('user_billing', billingDeps(withKey))).toBe(200)
    expect(calls[0]).toEqual({ url: 'https://api.clerk.com/v1/users/user_billing/billing/subscription', auth: 'Bearer sk_test_fake' })
    expect(await status('user_nosub', billingDeps(withKey))).toBe(403)
    clerkUsers.user_boom = { public_metadata: {} }
    expect(await status('user_boom', billingDeps(withKey))).toBe(502)
    delete clerkUsers.user_boom
    calls.length = 0
    expect(await status('user_billing', billingDeps({ env, fetchImpl, getBillingSubscription: undefined }))).toBe(403) // no CLERK_SECRET_KEY: Billing is skipped, never granted
    expect(calls).toEqual([])
    expect(calls.concat([{ url: '', auth: '' }]).every((c) => !/@|email/i.test(c.url))).toBe(true)
  })
  it('keeps this app\'s product separate: the feature is this app\'s own slug and the app id stays go', async () => {
    expect(BILLING_FEATURE).toBe('smartvideo_full_access')
    expect(ACTOR_APP_ID).toBe('go')
    expect(await status('user_billing', billingDeps())).toBe(200)
    expect((await handleAgentEntitlementRequest(req((await mint('smartvid')({ orgId: 'o', userId: 'user_billing' }))!), billingDeps())).status).toBe(401) // the other app's token
  })
})
