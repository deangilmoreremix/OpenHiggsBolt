import { describe, it, expect, vi, beforeEach } from 'vitest'
import { generateKeyPairSync } from 'node:crypto'
import { handleBridgeTokenRequest, bridgeOrigins, BRIDGE_APP_ID, BRIDGE_TOKEN_TTL_SEC, type BridgeTokenDeps } from '../src/lib/postmill/bridgeToken'
// Contract check: what this mints must be accepted by the bridge's OWN verifier (host side of the Bulk Create bridge), and nothing else.
import { MAX_BRIDGE_TOKEN_TTL_SEC, verifyBridgeToken } from '../services/postmill/bridge/src/token'
import { createHostVerifier } from '../services/postmill/bridge/src/verifier'
import { buildEnvelope } from '../services/postmill/bridge/src/protocol'
import { createInMemoryLedgerStore, createSpendLedger } from '../services/postmill/host-core/src/spendLedger'
import { createInMemoryAgentStores } from '../services/postmill/host-core/src/agentSpend'
import { createAgentReservationSweeper } from '../services/postmill/host-core/src/agentReservations'
// The existing Postmill sign-in: the entitlement here must be exactly its entitlement.
// @ts-ignore plain JS module
import { hasPostmillAccess as signInAccess } from '../netlify/functions/postmill-session.mjs'

const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const other = generateKeyPairSync('ed25519')
const PRIV = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string
const PUB = publicKey.export({ type: 'spki', format: 'pem' }) as string
const POSTMILL = 'https://social.example'
const BATCH = 'batch_0123456789'
const NOW_MS = 1_800_000_000_000
const NOW = NOW_MS / 1000
const verifyKey = { alg: 'EdDSA' as const, publicKey: PUB }
const baseEnv = () => ({ POSTMILL_BRIDGE_PRIVATE_KEY: PRIV, POSTMILL_URL: POSTMILL } as Record<string, string | undefined>)

const entitled = { userId: 'user_9', sessionClaims: { fea: 'u:smartvideo_full_access' } }
const deps = (over: Partial<BridgeTokenDeps> = {}, session: { userId?: string | null; sessionClaims?: Record<string, unknown> | null } = entitled): BridgeTokenDeps => ({
  auth: async () => session, getPublicMetadata: async () => ({}), env: baseEnv(), now: () => NOW_MS, ...over,
})
const body = (over: Record<string, unknown> = {}) => ({ appId: BRIDGE_APP_ID, origin: POSTMILL, batchId: BATCH, ...over })
const post = (b: unknown, headers: Record<string, string> = {}) => new Request('https://app.example/api/postmill/bridge-token', {
  method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof b === 'string' ? b : JSON.stringify(b),
})
const run = async (req: Request, d: BridgeTokenDeps = deps()) => { const r = await handleBridgeTokenRequest(req, d); const text = await r.text(); return { status: r.status, headers: r.headers, text, json: text ? JSON.parse(text) : null } }
const want = (over: Record<string, unknown> = {}) => ({ appId: BRIDGE_APP_ID, origin: POSTMILL, batchId: BATCH, scope: 'render' as const, now: NOW + 5, ...over }) as Parameters<typeof verifyBridgeToken>[2]

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}) })

describe('postmill bridge token (OpenHiggsBolt)', () => {
  it('is the "go" app', () => { expect(BRIDGE_APP_ID).toBe('go') })

  it('rejects anonymous callers and cross-site requests', async () => {
    expect((await run(post(body()), deps({}, { userId: null }))).status).toBe(401)
    expect((await run(post(body()), deps({}, {}))).status).toBe(401)
    const cross = await run(post(body(), { 'sec-fetch-site': 'cross-site' }))
    expect(cross.status).toBe(403)
    expect(cross.json.error).toBe('cross_site')
    expect((await run(post(body(), { 'sec-fetch-site': 'same-origin' }))).status).toBe(200)
    expect((await run(post(body(), { 'sec-fetch-site': 'same-site' }))).status).toBe(403)
  })

  it('fails closed (503) when the key or every Postmill origin is missing, or the key is bad', async () => {
    const noKey = baseEnv(); delete noKey.POSTMILL_BRIDGE_PRIVATE_KEY
    expect((await run(post(body()), deps({ env: noKey }))).status).toBe(503)
    const noOrigin = baseEnv(); delete noOrigin.POSTMILL_URL
    expect((await run(post(body()), deps({ env: noOrigin }))).status).toBe(503)
    expect((await run(post(body({ origin: 'http://social.example' })), deps({ env: { ...baseEnv(), POSTMILL_URL: 'http://social.example' } }))).status).toBe(503)
    const bad = await run(post(body()), deps({ env: { ...baseEnv(), POSTMILL_BRIDGE_PRIVATE_KEY: 'not a key' } }))
    expect(bad.status).toBe(503)
    expect(bad.text).not.toContain('not a key')
  })

  it('round trip: the bridge verifier accepts the minted token for this app, origin and batch, scope render only', async () => {
    const r = await run(post(body()))
    expect(r.status).toBe(200)
    expect(r.headers.get('cache-control')).toBe('no-store')
    expect(Object.keys(r.json).sort()).toEqual(['expiresAt', 'token'])
    const v = await verifyBridgeToken(r.json.token, verifyKey, want())
    expect(v.ok).toBe(true)
    if (!v.ok) return
    expect(v.claims).toMatchObject({ iss: 'go', aud: 'smartvideo-render-bridge', batchId: BATCH, origin: POSTMILL, scope: ['render'], sub: 'user_9' })
    expect(v.claims.spend).toBeUndefined()
    expect(v.claims.exp - v.claims.iat).toBe(BRIDGE_TOKEN_TTL_SEC)
    expect(BRIDGE_TOKEN_TTL_SEC).toBeLessThanOrEqual(MAX_BRIDGE_TOKEN_TTL_SEC)
    expect(r.json.expiresAt).toBe(v.claims.exp * 1000)
    expect(await verifyBridgeToken(r.json.token, verifyKey, want({ scope: 'generate' }))).toMatchObject({ ok: false, code: 'token-scope' })
  })

  it('works end to end through the host verifier that a message passes', async () => {
    const r = await run(post(body()))
    const verifier = createHostVerifier({ apps: { go: { origins: [POSTMILL], key: verifyKey } }, now: () => NOW_MS + 5000 })
    const msg = buildEnvelope('cancel', 'go', BATCH, {}, { now: NOW_MS + 5000, token: r.json.token })
    expect(await verifier.verify({ origin: POSTMILL, data: msg })).toMatchObject({ ok: true })
  })

  it('expires: refused after the lifetime', async () => {
    const r = await run(post(body()))
    expect((await verifyBridgeToken(r.json.token, verifyKey, want({ now: NOW + BRIDGE_TOKEN_TTL_SEC - 1 }))).ok).toBe(true)
    expect(await verifyBridgeToken(r.json.token, verifyKey, want({ now: NOW + BRIDGE_TOKEN_TTL_SEC + 1 }))).toMatchObject({ ok: false, code: 'token-expired' })
  })

  it('wrong app: the smartvid app id is refused here, and a go token is useless as smartvid', async () => {
    const refused = await run(post(body({ appId: 'smartvid' })))
    expect(refused.status).toBe(400)
    expect(refused.json.error).toBe('wrong_app')
    expect((await run(post(body({ appId: undefined })))).status).toBe(400)
    const r = await run(post(body()))
    expect(await verifyBridgeToken(r.json.token, verifyKey, want({ appId: 'smartvid' }))).toMatchObject({ ok: false, detail: 'wrong-app' })
    const verifier = createHostVerifier({ apps: { smartvid: { origins: [POSTMILL], key: verifyKey } }, now: () => NOW_MS + 5000 })
    const msg = buildEnvelope('cancel', 'smartvid', BATCH, {}, { now: NOW_MS + 5000, token: r.json.token })
    expect(await verifier.verify({ origin: POSTMILL, data: msg })).toMatchObject({ ok: false, code: 'bad-token' })
  })

  it('a verifier holding a different key rejects it', async () => {
    const r = await run(post(body()))
    const otherKey = { alg: 'EdDSA' as const, publicKey: other.publicKey.export({ type: 'spki', format: 'pem' }) as string }
    expect(await verifyBridgeToken(r.json.token, otherKey, want())).toMatchObject({ ok: false, detail: 'bad-signature' })
  })

  it('missing entitlement: no token (403), whatever the request says', async () => {
    const none = await run(post(body()), deps({}, { userId: 'user_9', sessionClaims: {} }))
    expect(none.status).toBe(403)
    expect(none.json).toEqual({ error: 'not_entitled' })
    expect(none.text).not.toContain('token')
    expect((await run(post(body()), deps({}, { userId: 'user_9', sessionClaims: { fea: 'u:something_else' } }))).status).toBe(403)
    expect((await run(post({ ...body(), userId: 'user_1', claims: { fea: 'u:smartvideo_full_access' }, sessionClaims: { fea: 'u:smartvideo_full_access' } }), deps({}, { userId: 'user_9', sessionClaims: {} }))).status).toBe(403)
  })

  it('has exactly the entitlement of the Postmill sign-in', async () => {
    const cases: Array<[Record<string, unknown>, Record<string, unknown>]> = [
      [{ fea: 'u:smartvideo_full_access,o:x' }, {}], [{ fea: ['u:smartvideo_full_access'] }, {}], [{}, { legacy_access: true }], [{}, { legacy_access: 'true' }],
      [{ fea: 'u:something_else' }, {}], [{}, {}], [{ fea: 'u:smartvideo_full_access_extra' }, {}],
    ]
    for (const [claims, meta] of cases) {
      const expected = signInAccess(claims, { public_metadata: meta }) === true
      const r = await run(post(body()), deps({ getPublicMetadata: async () => meta }, { userId: 'u', sessionClaims: claims }))
      expect(r.status === 200, JSON.stringify([claims, meta])).toBe(expected)
    }
  })

  it('reads public metadata only when the session token does not settle it; a failed lookup is 502 with no details', async () => {
    const lookup = vi.fn(async () => ({}))
    expect((await run(post(body()), deps({ getPublicMetadata: lookup }))).status).toBe(200)
    expect(lookup).not.toHaveBeenCalled()
    const down = await run(post(body()), deps({ getPublicMetadata: async () => { throw new Error('secret-detail') } }, { userId: 'u', sessionClaims: {} }))
    expect(down.status).toBe(502)
    expect(down.text).not.toContain('secret-detail')
  })

  it('only configured Postmill origins get a token (exact match), and the token is bound to it', async () => {
    for (const origin of ['https://evil.example', 'https://social.example.evil.com', 'https://social.example/', 'http://social.example', 'null', '*', undefined, 7]) {
      const r = await run(post(body({ origin })))
      expect(r.status, String(origin)).toBe(403)
      expect(r.json).toEqual({ error: 'origin_not_allowed' })
    }
    const env = { ...baseEnv(), POSTMILL_BRIDGE_ORIGINS: 'https://a.example, https://b.example' }
    expect((await run(post(body({ origin: 'https://b.example' })), deps({ env }))).status).toBe(200)
    expect((await run(post(body({ origin: POSTMILL })), deps({ env }))).status).toBe(403)
    const r = await run(post(body({ origin: 'https://b.example' })), deps({ env }))
    expect(await verifyBridgeToken(r.json.token, verifyKey, want({ origin: 'https://a.example' }))).toMatchObject({ ok: false, code: 'token-origin-mismatch' })
  })

  it('batch id must be well formed and the token is bound to it', async () => {
    for (const batchId of [undefined, '', 'short', 'has space in it', 'x'.repeat(65), 12345678, '../../etc/passwd']) {
      expect((await run(post(body({ batchId })))).status, String(batchId)).toBe(400)
    }
    const r = await run(post(body()))
    expect(await verifyBridgeToken(r.json.token, verifyKey, want({ batchId: 'batch_other_one' }))).toMatchObject({ ok: false, code: 'token-batch-mismatch' })
  })

  it('never issues generate or spend, even when the request asks for them', async () => {
    const r = await run(post({ ...body(), scope: ['render', 'generate'], scopes: ['generate'], spend: { approved: true, maxJobs: 5, maxSpendUsd: 50 }, sub: 'user_1', exp: 9_999_999_999, ttl: 99999 }))
    expect(r.status).toBe(200)
    const v = await verifyBridgeToken(r.json.token, verifyKey, want())
    if (!v.ok) throw new Error('token rejected')
    expect(v.claims.scope).toEqual(['render'])
    expect(v.claims.spend).toBeUndefined()
    expect(v.claims.sub).toBe('user_9')
    expect(v.claims.exp - v.claims.iat).toBe(BRIDGE_TOKEN_TTL_SEC)
  })

  describe('paid generation (off unless the operator enables it with both ceilings)', () => {
    const paidEnv = (jobs = '20', usd = '10') => ({ ...baseEnv(), POSTMILL_BRIDGE_PAID_GENERATION: '1', POSTMILL_BRIDGE_MAX_JOBS: jobs, POSTMILL_BRIDGE_MAX_SPEND_USD: usd })
    // The ledger is an in-memory fake with the database's compare-and-swap semantics (NOT Supabase). Default caps are far above the test amounts.
    const ledgerFor = (caps = { dailyUsd: 50, monthlyUsd: 100 }) => createSpendLedger({ store: createInMemoryLedgerStore(), caps })
    const ask = (spend: unknown, env: Record<string, string | undefined>, getLedger: BridgeTokenDeps['getLedger'] = () => ledgerFor()) => run(post({ ...body(), spend }), deps({ env, getLedger }))

    it('signs generate scope and a spend claim equal to the request, bound to this token', async () => {
      const r = await ask({ maxJobs: 8, maxSpendUsd: 2.5 }, paidEnv())
      expect(r.status).toBe(200)
      const v = await verifyBridgeToken(r.json.token, verifyKey, want({ scope: 'generate' }))
      if (!v.ok) throw new Error('token rejected')
      expect(v.claims.scope).toEqual(['render', 'generate'])
      expect(v.claims.spend).toEqual({ approved: true, maxJobs: 8, maxSpendUsd: 2.5, authorizationId: v.claims.jti })
      expect(r.json.spend).toEqual(v.claims.spend)
      expect(v.claims.sub).toBe('user_9')
    })

    it('clamps to the ceilings: a request can never raise them', async () => {
      const r = await ask({ maxJobs: 1000, maxSpendUsd: 9999 }, paidEnv('20', '10'))
      expect(r.json.spend).toMatchObject({ maxJobs: 20, maxSpendUsd: 10 })
    })

    it('is render-only when the flag is off, a ceiling is missing or invalid, or the request is not a valid limit', async () => {
      const renderOnly = async (spend: unknown, env: Record<string, string | undefined>) => {
        const r = await ask(spend, env)
        expect(r.status).toBe(200)
        expect(r.json.spend).toBeUndefined()
        const v = await verifyBridgeToken(r.json.token, verifyKey, want())
        if (!v.ok) throw new Error('token rejected')
        expect(v.claims.scope).toEqual(['render'])
        expect(v.claims.spend).toBeUndefined()
      }
      await renderOnly({ maxJobs: 5, maxSpendUsd: 5 }, baseEnv())
      for (const bad of [undefined, null, 'x', 5, [], {}, { maxJobs: 0, maxSpendUsd: 5 }, { maxJobs: 1.5, maxSpendUsd: 5 }, { maxJobs: 5, maxSpendUsd: 0 }, { maxJobs: 5, maxSpendUsd: -1 }, { maxJobs: '5', maxSpendUsd: 5 }, { maxJobs: 5, maxSpendUsd: 0.001 }]) await renderOnly(bad, paidEnv())
      await renderOnly({ maxJobs: 5, maxSpendUsd: 5 }, { ...paidEnv(), POSTMILL_BRIDGE_PAID_GENERATION: 'true' })
      await renderOnly({ maxJobs: 5, maxSpendUsd: 5 }, paidEnv('0', '10'))
      await renderOnly({ maxJobs: 5, maxSpendUsd: 5 }, paidEnv('20', 'abc'))
      await renderOnly({ maxJobs: 5, maxSpendUsd: 5 }, { ...paidEnv(), POSTMILL_BRIDGE_MAX_SPEND_USD: undefined })
    })

    describe('per-account running total (the spend ledger)', () => {
      it('reserves each grant against the customer daily cap; the grant that would pass it gets a render-only token, with the reason', async () => {
        const ledger = ledgerFor({ dailyUsd: 4, monthlyUsd: 6 })
        expect((await ask({ maxJobs: 2, maxSpendUsd: 3 }, paidEnv(), () => ledger)).json.spend).toMatchObject({ maxSpendUsd: 3 })
        const second = await ask({ maxJobs: 2, maxSpendUsd: 3 }, paidEnv(), () => ledger)
        expect(second.status).toBe(200)
        expect(second.json.spend).toBeUndefined()
        expect(second.json.spendRefused).toBe('daily_cap')
        const v = await verifyBridgeToken(second.json.token, verifyKey, want())
        if (!v.ok) throw new Error('token rejected')
        expect(v.claims.scope).toEqual(['render'])
        expect((await ledger.usage('user_9')).day.reservedUsd).toBe(3)
      })
      it('without a configured ledger, or when it errors, a paid grant is never signed (render still works)', async () => {
        const none = await ask({ maxJobs: 2, maxSpendUsd: 1 }, paidEnv(), () => null)
        expect(none.json).toMatchObject({ spendRefused: 'ledger_not_configured' })
        expect(none.json.spend).toBeUndefined()
        const boom = await ask({ maxJobs: 2, maxSpendUsd: 1 }, paidEnv(), () => { throw new Error('no db settings') })
        expect(boom.json.spendRefused).toBe('ledger_not_configured')
        const down = await ask({ maxJobs: 2, maxSpendUsd: 1 }, paidEnv(), () => ({ reserve: async () => { throw new Error('db down') } }) as never)
        expect(down.json.spendRefused).toBe('ledger_unavailable')
        expect(down.status).toBe(200)
      })
      it('releases this customer\'s expired, unused AI-agent reservations first (release on read), best effort: a failing sweep never blocks the token', async () => {
        const store = createInMemoryLedgerStore()
        const caps = { dailyUsd: 4, monthlyUsd: 6 }
        const ledger = createSpendLedger({ store, caps, now: () => NOW_MS })
        // an agent approval from 2 hours ago that nobody turned into a job; its authorization (1 hour) has expired
        const stale = createSpendLedger({ store, caps, now: () => NOW_MS - 2 * 3_600_000 })
        expect((await stale.reserve({ userId: 'user_9', ref: `spend:${'a'.repeat(64)}`, amountUsd: 3, source: 'agent' })).ok).toBe(true)
        const stores = createInMemoryAgentStores()
        const sweeper = createAgentReservationSweeper({ ledger, requests: stores.requests, jobs: stores.jobs, maxAuthorizationTtlMs: 3_600_000, now: () => NOW_MS })
        const withSweeper = (getSweeper: BridgeTokenDeps['getSweeper']) => run(post({ ...body(), spend: { maxJobs: 2, maxSpendUsd: 3 } }), deps({ env: paidEnv(), getLedger: () => ledger, getSweeper }))
        const broken = await withSweeper(() => { throw new Error('sweep down') })
        expect(broken.status).toBe(200)
        expect(broken.json.spendRefused).toBe('daily_cap') // judged by the caps alone: 3 reserved + 3 asked > 4
        const ok = await withSweeper(() => sweeper)
        expect(ok.json.spend).toMatchObject({ maxSpendUsd: 3 })
        expect((await ledger.usage('user_9')).day.reservedUsd).toBe(3)
        // a bridge or bulk-dialog reservation is not the sweep's to give back
        await ledger.reserve({ userId: 'user_9', ref: 'bridge:old', amountUsd: 0.5, source: 'bridge' })
        expect((await sweeper.sweep('user_9', { force: true })).released).toBe(0)
      })
      describe('settling (the unused part of a batch reservation goes back)', () => {
        const settle = (ledger: ReturnType<typeof ledgerFor>, release: unknown, session = entitled) => run(post({ release }), deps({ env: paidEnv(), getLedger: () => ledger }, session))
        it('the cap is no longer used up by unused reservations, and an over-spend request is still refused', async () => {
          const ledger = ledgerFor({ dailyUsd: 5, monthlyUsd: 50 })
          const ids: string[] = []
          for (let i = 0; i < 2; i++) { const g = await ask({ maxJobs: 6, maxSpendUsd: 2 }, paidEnv(), () => ledger); ids.push(g.json.spend.authorizationId) }
          const full = await ask({ maxJobs: 6, maxSpendUsd: 2 }, paidEnv(), () => ledger)
          expect(full.json.spendRefused).toBe('daily_cap') // what the old behaviour did after two unused 2 USD reservations
          for (const id of ids) expect((await settle(ledger, { authorizationId: id, spentUsd: 0.1 })).json).toMatchObject({ ok: true, releasedUsd: 1.9 })
          expect((await ledger.usage('user_9')).day.reservedUsd).toBe(0.2)
          expect((await ask({ maxJobs: 6, maxSpendUsd: 2 }, paidEnv(), () => ledger)).json.spend).toMatchObject({ maxSpendUsd: 2 })
          // 0.2 + 2 reserved so far; a request for more than what is left of the 5 USD day is refused as before
          const over = await ask({ maxJobs: 6, maxSpendUsd: 10 }, { ...paidEnv(), POSTMILL_BRIDGE_MAX_SPEND_USD: '10' }, () => ledger)
          expect(over.json.spendRefused).toBe('daily_cap')
        })
        it('is idempotent and cannot give back more than was reserved', async () => {
          const ledger = ledgerFor()
          const id = (await ask({ maxJobs: 6, maxSpendUsd: 2 }, paidEnv(), () => ledger)).json.spend.authorizationId
          expect((await settle(ledger, { authorizationId: id, spentUsd: 0.5 })).json).toMatchObject({ releasedUsd: 1.5, alreadySettled: false })
          expect((await settle(ledger, { authorizationId: id, spentUsd: 0.5 })).json).toMatchObject({ releasedUsd: 0, alreadySettled: true })
          expect((await settle(ledger, { authorizationId: id, spentUsd: 0 })).json).toMatchObject({ releasedUsd: 0, alreadySettled: true })
          expect((await ledger.usage('user_9')).day.reservedUsd).toBe(0.5)
          const id2 = (await ask({ maxJobs: 6, maxSpendUsd: 2 }, paidEnv(), () => ledger)).json.spend.authorizationId
          expect((await settle(ledger, { authorizationId: id2, spentUsd: 500 })).json).toMatchObject({ releasedUsd: 0 })
          expect((await ledger.usage('user_9')).day.reservedUsd).toBe(2.5)
        })
        it('another customer cannot settle it (404, nothing changes) and a request without a session is refused', async () => {
          const ledger = ledgerFor()
          const id = (await ask({ maxJobs: 6, maxSpendUsd: 2 }, paidEnv(), () => ledger)).json.spend.authorizationId
          const mallory = await settle(ledger, { authorizationId: id, spentUsd: 0 }, { userId: 'user_other', sessionClaims: { fea: 'u:smartvideo_full_access' } })
          expect(mallory.status).toBe(404)
          expect((await ledger.usage('user_9')).day.reservedUsd).toBe(2)
          expect((await settle(ledger, { authorizationId: id, spentUsd: 0 }, { userId: null, sessionClaims: null })).status).toBe(401)
          expect((await settle(ledger, { authorizationId: id, spentUsd: 0 }, { userId: 'user_9', sessionClaims: {} })).status).toBe(403)
          expect((await ledger.usage('user_9')).day.reservedUsd).toBe(2)
        })
        it('a cross-site request is refused and a ledger that cannot be read answers 503 with nothing given back', async () => {
          const ledger = ledgerFor()
          const id = (await ask({ maxJobs: 6, maxSpendUsd: 2 }, paidEnv(), () => ledger)).json.spend.authorizationId
          expect((await run(post({ release: { authorizationId: id, spentUsd: 0 } }, { 'sec-fetch-site': 'cross-site' }), deps({ env: paidEnv(), getLedger: () => ledger }))).status).toBe(403)
          const down = await run(post({ release: { authorizationId: id, spentUsd: 0 } }), deps({ env: paidEnv(), getLedger: () => ({ settle: async () => { throw new Error('db down') } }) as never }))
          expect(down.status).toBe(503)
          expect((await ledger.usage('user_9')).day.reservedUsd).toBe(2)
        })
        it('a token that cannot be signed gives its reservation back whole', async () => {
          const ledger = ledgerFor()
          const r = await run(post({ ...body(), spend: { maxJobs: 6, maxSpendUsd: 2 } }), deps({ env: { ...paidEnv(), POSTMILL_BRIDGE_PRIVATE_KEY: 'not a key' }, getLedger: () => ledger }))
          expect(r.status).toBe(503)
          expect((await ledger.usage('user_9')).day.reservedUsd).toBe(0)
        })
      })
      it('a render-only request touches no ledger at all', async () => {
        const r = await run(post(body()), deps({ env: paidEnv(), getLedger: () => ({ reserve: async () => { throw new Error('must not be called') } }) as never }))
        expect(r.status).toBe(200)
        expect(r.json.spendRefused).toBeUndefined()
      })
    })

    it('a scope or authorization id in the body is never believed', async () => {
      const r = await run(post({ ...body(), scope: ['generate'], spend: { approved: true, maxJobs: 3, maxSpendUsd: 1, authorizationId: 'forged' } }), deps({ env: paidEnv(), getLedger: () => ledgerFor() }))
      const v = await verifyBridgeToken(r.json.token, verifyKey, want({ scope: 'generate' }))
      if (!v.ok) throw new Error('token rejected')
      expect(v.claims.spend?.authorizationId).toBe(v.claims.jti)
    })
  })

  it('refuses a missing, non-JSON, oversized or malformed body', async () => {
    expect((await run(new Request('https://app.example/x', { method: 'POST' }))).status).toBe(400)
    expect((await run(post('{not json'))).status).toBe(400)
    expect((await run(post('[1]'))).status).toBe(400)
    expect((await run(post({ ...body(), pad: 'x'.repeat(4000) }))).status).toBe(400)
    expect((await run(post(JSON.stringify(body()), { 'content-type': 'text/plain' }))).status).toBe(400)
  })

  it('every token has a fresh id', async () => {
    const a = await run(post(body())); const b = await run(post(body()))
    const jti = async (t: string) => { const v = await verifyBridgeToken(t, verifyKey, want()); return v.ok ? v.claims.jti : null }
    expect(await jti(a.json.token)).not.toBe(await jti(b.json.token))
  })

  it('bridgeOrigins: explicit list wins, falls back to POSTMILL_URL, drops invalid and (in production) http entries', () => {
    expect(bridgeOrigins({ POSTMILL_URL: 'https://a.example/x' })).toEqual(['https://a.example'])
    expect(bridgeOrigins({ POSTMILL_BRIDGE_ORIGINS: 'https://a.example,https://b.example/,*,null,ftp://x', POSTMILL_URL: 'https://z.example' })).toEqual(['https://a.example'])
    expect(bridgeOrigins({ POSTMILL_BRIDGE_ORIGINS: 'http://localhost:4200' })).toEqual(['http://localhost:4200'])
    expect(bridgeOrigins({ POSTMILL_BRIDGE_ORIGINS: 'http://localhost:4200', CONTEXT: 'production' })).toEqual([])
    expect(bridgeOrigins({ POSTMILL_BRIDGE_ORIGINS: 'http://localhost:4200', NODE_ENV: 'production' })).toEqual([])
    expect(bridgeOrigins({})).toEqual([])
  })
})

describe('POST /api/postmill/bridge-token route', () => {
  beforeEach(() => { vi.resetModules() })
  const load = async (a: { userId: string | null; sessionClaims?: unknown }, meta: unknown = {}) => {
    vi.resetModules()
    vi.doMock('@clerk/nextjs/server', () => ({ auth: async () => a, currentUser: async () => (a.userId ? { publicMetadata: meta } : null) }))
    return import('../app/api/postmill/bridge-token/route')
  }
  const withEnv = async <T,>(fn: () => Promise<T>) => {
    const saved = { ...process.env }
    process.env.POSTMILL_BRIDGE_PRIVATE_KEY = PRIV; process.env.POSTMILL_URL = POSTMILL
    try { return await fn() } finally { process.env = saved }
  }
  it('signed-out is 401; a signed-in customer without access is 403; with access gets a verifiable token', async () => {
    await withEnv(async () => {
      expect((await (await load({ userId: null })).POST(post(body()))).status).toBe(401)
      expect((await (await load({ userId: 'u', sessionClaims: {} })).POST(post(body()))).status).toBe(403)
      const legacy = await (await load({ userId: 'u', sessionClaims: {} }, { legacy_access: true })).POST(post(body()))
      expect(legacy.status).toBe(200)
      const ok = await (await load({ userId: 'u', sessionClaims: { fea: 'u:smartvideo_full_access' } })).POST(post(body()))
      expect(ok.status).toBe(200)
      const { token } = await ok.json()
      expect((await verifyBridgeToken(token, verifyKey, { appId: 'go', origin: POSTMILL, batchId: BATCH, scope: 'render', now: Math.floor(Date.now() / 1000) })).ok).toBe(true)
    })
  })
})
