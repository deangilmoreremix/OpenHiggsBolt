// The host side of the agent actor token for OpenHiggsBolt (app id `go`): token from the real minter, FAKE Clerk lookup (no network, no Clerk).
import { generateKeyPairSync } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { handleAgentEntitlementRequest, verifyActorRequest, ACTOR_APP_ID } from '../src/lib/postmill/actorAuth'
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
