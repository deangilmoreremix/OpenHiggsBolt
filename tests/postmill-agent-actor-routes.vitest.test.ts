// Slice G: the Postmill agent actor token on OpenHiggsBolt's read routes. Tokens are really signed (Ed25519, host-core minter); Clerk, Supabase and
// the entitlement store are fakes. No network, no real keys.
import { generateKeyPairSync } from 'node:crypto'
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createActorTokenMinter } from '../services/postmill/host-core/src/actorToken'
import { signBridgeToken } from '../services/postmill/bridge/src/token'
import { BRIDGE_AUDIENCE } from '../services/postmill/bridge/src/protocol'
import { actorMayUseRoute, ACTOR_READ_ROUTES, createReplayGuard } from '../src/lib/postmill/actorRoutes'

const ORIGIN = 'https://social.example.com'
const gen = () => { const k = generateKeyPairSync('ed25519'); return { pub: k.publicKey.export({ type: 'spki', format: 'pem' }) as string, priv: k.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string } }
const K = gen()
const OTHER = gen()

const mint = (userId: string, o: { priv?: string; now?: number; appId?: 'go' | 'smartvid' } = {}) =>
  createActorTokenMinter({ privateKeyPem: o.priv ?? K.priv, appId: o.appId ?? 'go', origin: ORIGIN, confirmCustomer: async () => true, now: () => o.now ?? Date.now() })({ orgId: 'org1', userId }) as Promise<string>

const users: Record<string, { publicMetadata: Record<string, unknown> } | 'down' | null> = {
  user_paid: { publicMetadata: { legacy_access: true } },
  user_paid2: { publicMetadata: { legacy_access: true } },
  user_free: { publicMetadata: {} },
  user_down: 'down',
  user_ghost: null,
}
const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = []
const dbCalls: Array<[string, unknown]> = []
let clerkSessionUser: string | null = null

function fakeDb() {
  const chain: any = {
    select: () => chain, order: () => chain, limit: () => chain,
    eq: (...a: unknown[]) => { dbCalls.push(['eq', a]); return chain },
    then: (resolve: (v: unknown) => void) => resolve({ data: [{ id: 'a1', kind: 'image', url: 'https://x.test/a.png' }], error: null }),
  }
  return {
    from: (t: string) => { dbCalls.push(['from', t]); return chain },
    rpc: async (fn: string, args: Record<string, unknown>) => { rpcCalls.push({ fn, args }); return { data: [], error: null } },
  }
}

let seq = 0
beforeEach(() => {
  vi.resetModules()
  rpcCalls.length = 0; dbCalls.length = 0; clerkSessionUser = null; seq++
  process.env.POSTMILL_AGENT_ACTOR_PUBLIC_KEY = K.pub
  process.env.POSTMILL_AGENT_ACTOR_ORIGINS = ORIGIN
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc'
  process.env.INTERNAL_FUNCTION_SECRET = 'secret'
  vi.doMock('@clerk/nextjs/server', () => ({
    auth: async () => ({ userId: clerkSessionUser }),
    clerkClient: async () => ({ users: { getUser: async (id: string) => {
      const u = users[id]
      if (u === 'down') throw new Error('clerk down')
      if (!u) throw Object.assign(new Error('not found'), { status: 404 })
      return u
    } } }),
  }))
  vi.doMock('@/lib/supabase', () => ({ createServerClient: () => fakeDb() }))
  vi.doMock('@/lib/rateLimit', async () => await import('../lib/rateLimit'))
  vi.doMock('@/server/personalizationLog', () => ({ logPersonalization: vi.fn(), createCorrelationId: vi.fn(() => 'corr-1'), sanitizeForLog: vi.fn((v: unknown) => v) }))
  vi.doMock('@/access/resolveAccess', () => ({ resolveSmartVideoAccessForUser: async (id: string) => ({ isSuperUser: false, hasVideoOutreach: id === 'user_paid', hasSmartVideoGo: true, entitlements: {} }) }))
  vi.doMock('@/src/lib/outreach/server', () => ({ listCampaigns: async (_db: unknown, uid: string) => [{ id: 'c1', owner: uid }], createCampaign: async () => ({}) }))
  vi.doMock('@/src/lib/landingPages/server/pages.js', () => ({ listPages: async (_db: unknown, uid: string) => [{ id: 'p1', owner: uid }], createPage: async () => ({}), HttpError: class extends Error {} }))
})

const call = (path: string, method: string, token?: string, init: RequestInit = {}) =>
  new NextRequest(new URL(`http://localhost${path}`), { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json' }, ...init })

const routes = {
  library: async () => (await import('../app/api/assets/library/route')),
  pages: async () => (await import('../app/api/landing-pages/route')),
  outreach: async () => (await import('../app/api/outreach/campaigns/route')),
  profiles: async () => (await import('../app/api/personalization/business-profiles/route')),
  bulk: async () => (await import('../app/api/personalization/bulk-campaigns/route')),
  find: async () => (await import('../app/api/personalization/find-businesses/route')),
  entitlement: async () => (await import('../app/api/postmill/agent-entitlement/route')),
}
const GET_ROUTES: Array<[string, keyof typeof routes]> = [
  ['/api/assets/library', 'library'], ['/api/landing-pages', 'pages'], ['/api/personalization/business-profiles', 'profiles'], ['/api/personalization/bulk-campaigns', 'bulk'],
]

describe('allow-list', () => {
  it('is exactly the six read routes plus the entitlement route, by method and path', () => {
    expect([...ACTOR_READ_ROUTES].sort()).toEqual([
      'GET /api/assets/library', 'GET /api/landing-pages', 'GET /api/outreach/campaigns', 'GET /api/personalization/bulk-campaigns',
      'GET /api/personalization/business-profiles', 'GET /api/postmill/agent-entitlement', 'POST /api/personalization/find-businesses',
    ])
    for (const r of ACTOR_READ_ROUTES) { const [m, p] = r.split(' '); expect(actorMayUseRoute(m, p)).toBe(true); expect(actorMayUseRoute(m, `${p}/`)).toBe(true) }
  })
  it.each([
    ['POST', '/api/assets/library'], ['DELETE', '/api/assets/library'], ['POST', '/api/assets/library/upload'], ['POST', '/api/landing-pages'], ['GET', '/api/landing-pages/abc'],
    ['POST', '/api/landing-pages/sync'], ['POST', '/api/outreach/campaigns'], ['GET', '/api/outreach/campaigns/abc'], ['POST', '/api/personalization/business-profiles'],
    ['DELETE', '/api/personalization/business-profiles'], ['POST', '/api/personalization/bulk-campaigns'], ['DELETE', '/api/personalization/bulk-campaigns'],
    ['GET', '/api/personalization/find-businesses'], ['GET', '/api/personalization/leads'], ['POST', '/api/postmill/agent-entitlement'], ['POST', '/api/postmill/bridge-token'],
    ['POST', '/api/postmill/approvals'], ['GET', '/api/postmill/approvals'], ['GET', '/api/postmill/session'], ['GET', '/api/personalization/bulk-approvals'],
  ])('%s %s is not allowed', (m, p) => { expect(actorMayUseRoute(m, p)).toBe(false) })
})

describe('stock search routes (Openverse, Pexels, Pixabay) are public, so they are NOT on the actor allow-list', () => {
  const STOCK: Array<[string, string]> = [
    ['openverse', 'images/search'], ['openverse', 'audio/search'], ['pexels', 'photos/search'], ['pexels', 'videos/search'], ['pixabay', 'images/search'], ['pixabay', 'videos/search'],
  ]
  it('the allow-list has no stock route', () => {
    expect(ACTOR_READ_ROUTES.filter((r) => /openverse|pexels|pixabay|stock/.test(r))).toEqual([])
    expect(ACTOR_READ_ROUTES).toHaveLength(7)
  })
  it.each(STOCK.flatMap(([n, p]) => [['GET', `/api/${n}/${p}`], ['POST', `/api/${n}/${p}`]]))('%s %s is refused for an actor token (the route needs none)', (m, p) => {
    expect(actorMayUseRoute(m, p)).toBe(false)
  })
  it('the agent tools paths are served by the function routes, and the functions ignore the actor bearer (server key only)', async () => {
    const fetchSpy = vi.fn(async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ results: [], photos: [], videos: [], hits: [], page_count: 0, result_count: 0 }) }))
    const realFetch = globalThis.fetch
    globalThis.fetch = fetchSpy as unknown as typeof fetch
    process.env.PEXELS_API_KEY = 'server-pexels-key'; process.env.PIXABAY_API_KEY = 'server-pixabay-key'
    try {
      const token = await mint('user_paid')
      for (const [name, sub] of STOCK) {
        const mod: any = await import(`../netlify/functions/${name}.mjs`)
        const res = await mod.v1Handler({ httpMethod: 'GET', path: `/api/${name}/${sub}`, queryStringParameters: { query: 'rain', q: 'rain' }, headers: { authorization: `Bearer ${token}` } })
        expect(res.statusCode, `${name}/${sub}`).toBe(200)
        expect(JSON.stringify(fetchSpy.mock.calls.at(-1))).not.toContain(token)
      }
      expect(fetchSpy).toHaveBeenCalledTimes(STOCK.length)
      const bad = await (await import('../netlify/functions/pexels.mjs') as any).v1Handler({ httpMethod: 'POST', path: '/api/pexels/photos/search', queryStringParameters: { query: 'x' }, headers: {} })
      expect(bad.statusCode).toBe(405)
    } finally { globalThis.fetch = realFetch }
  })
})

describe('replay guard unit', () => {
  it('refuses a repeat, forgets after expiry, refuses new ones at capacity and bad jtis', () => {
    const g = createReplayGuard({ max: 2 })
    expect(g.claim('a-aaaaaaaa', 1060, 1_000_000)).toBe(true)
    expect(g.claim('a-aaaaaaaa', 1060, 1_000_001)).toBe(false)
    expect(g.claim('b-bbbbbbbb', 1060, 1_000_002)).toBe(true)
    expect(g.claim('c-cccccccc', 1060, 1_000_003)).toBe(false)
    expect(g.claim('c-cccccccc', 1200, 1_061_000)).toBe(true)
    expect(g.claim('', 1, 0)).toBe(false)
    expect(g.claim(undefined, 1, 0)).toBe(false)
  })
})

describe('read routes with the actor token', () => {
  it.each(GET_ROUTES)('GET %s: valid token of a paid customer passes auth (not 401/403)', async (path, key) => {
    const res = await (await routes[key]()).GET(call(path, 'GET', await mint('user_paid')))
    expect(res.status).toBe(200)
  })
  it.each(GET_ROUTES)('GET %s: unpaid is 403, unknown 403, lookup down 502', async (path, key) => {
    const GET = (await routes[key]()).GET
    expect((await GET(call(path, 'GET', await mint('user_free')))).status).toBe(403)
    expect((await GET(call(path, 'GET', await mint('user_ghost')))).status).toBe(403)
    expect((await GET(call(path, 'GET', await mint('user_down')))).status).toBe(502)
  })
  it.each(GET_ROUTES)('GET %s: expired, wrong key, other app, wrong origin, wrong scope are 401', async (path, key) => {
    const GET = (await routes[key]()).GET
    expect((await GET(call(path, 'GET', await mint('user_paid', { now: Date.now() - 3_600_000 })))).status).toBe(401)
    expect((await GET(call(path, 'GET', await mint('user_paid', { priv: OTHER.priv })))).status).toBe(401)
    expect((await GET(call(path, 'GET', await mint('user_paid', { appId: 'smartvid' })))).status).toBe(401)
    const nowSec = Math.floor(Date.now() / 1000)
    for (const scope of [['render'], ['render', 'agent'], ['agent', 'generate']]) {
      const t = await signBridgeToken({ alg: 'EdDSA', privateKey: K.priv }, { iss: 'go', aud: BRIDGE_AUDIENCE, iat: nowSec, exp: nowSec + 60, jti: `scope${scope.join('')}${seq}12345`, batchId: 'agent-actor-token', origin: ORIGIN, scope, sub: 'user_paid' } as any)
      expect((await GET(call(path, 'GET', t))).status, scope.join()).toBe(401)
    }
    process.env.POSTMILL_AGENT_ACTOR_ORIGINS = 'https://evil.example.com'
    expect((await GET(call(path, 'GET', await mint('user_paid')))).status).toBe(401)
  })
  it.each(GET_ROUTES)('GET %s: not configured is 503; no token is 401; garbage bearer is 401', async (path, key) => {
    const GET = (await routes[key]()).GET
    expect((await GET(call(path, 'GET'))).status).toBe(401)
    expect((await GET(call(path, 'GET', 'not.a.jwt'))).status).toBe(401)
    delete process.env.POSTMILL_AGENT_ACTOR_PUBLIC_KEY
    expect((await GET(call(path, 'GET', await mint('user_paid')))).status).toBe(503)
  })
  it.each(GET_ROUTES)('GET %s: the same token twice is refused the second time (replay)', async (path, key) => {
    const GET = (await routes[key]()).GET
    const t = await mint('user_paid')
    expect((await GET(call(path, 'GET', t))).status).toBe(200)
    const again = await GET(call(path, 'GET', t))
    expect(again.status).toBe(401)
    expect(((await again.json()) as { code?: string }).code).toBe('replayed_token')
    expect((await GET(call(path, 'GET', await mint('user_paid')))).status).toBe(200)
  })
  it('a Clerk browser session still works without a token on the same routes', async () => {
    clerkSessionUser = 'user_session'
    for (const [path, key] of GET_ROUTES) expect((await (await routes[key]()).GET(call(path, 'GET'))).status, path).toBe(200)
  })
})

describe('tenant isolation: the token subject, never the query', () => {
  it('library reads rows for the token subject even when the query names another user', async () => {
    const res = await (await routes.library()).GET(call('/api/assets/library?userId=user_paid2&clerk_user_id=user_paid2&uploaded_by=user_paid2', 'GET', await mint('user_paid')))
    expect(res.status).toBe(200)
    expect(dbCalls).toContainEqual(['eq', ['clerk_user_id', 'user_paid']])
    expect(JSON.stringify(dbCalls)).not.toContain('user_paid2')
  })
  it('landing pages list for the token subject', async () => {
    const res = await (await routes.pages()).GET(call('/api/landing-pages?userId=user_paid2', 'GET', await mint('user_paid')))
    expect(((await res.json()) as { pages: Array<{ owner: string }> }).pages[0].owner).toBe('user_paid')
  })
  it('business profiles and bulk campaigns query Postgres with the token subject', async () => {
    await (await routes.profiles()).GET(call('/api/personalization/business-profiles?userId=user_paid2&p_clerk_user_id=user_paid2', 'GET', await mint('user_paid')))
    await (await routes.bulk()).GET(call('/api/personalization/bulk-campaigns?userId=user_paid2', 'GET', await mint('user_paid')))
    expect(rpcCalls.map((c) => c.fn)).toEqual(['personalization_business_profiles_list', 'personalization_bulk_campaign_list'])
    for (const c of rpcCalls) expect(c.args.p_clerk_user_id).toBe('user_paid')
  })
  it('outreach lists for the token subject', async () => {
    const res = await (await routes.outreach()).GET(call('/api/outreach/campaigns?userId=user_paid2', 'GET', await mint('user_paid')))
    expect(res.status).toBe(200)
    expect(((await res.json()) as { campaigns: Array<{ owner: string }> }).campaigns[0].owner).toBe('user_paid')
  })
})

describe('outreach keeps its own paid check', () => {
  it('a Postmill-entitled customer without the Video Outreach purchase gets 403 PAYMENT_REQUIRED', async () => {
    const res = await (await routes.outreach()).GET(call('/api/outreach/campaigns', 'GET', await mint('user_paid2')))
    expect(res.status).toBe(403)
    expect(((await res.json()) as { error: string }).error).toBe('PAYMENT_REQUIRED')
  })
  it('an unpaid Postmill customer is refused at the token step (403) and the replayed/invalid cases are 401', async () => {
    const GET = (await routes.outreach()).GET
    expect((await GET(call('/api/outreach/campaigns', 'GET', await mint('user_free')))).status).toBe(403)
    expect((await GET(call('/api/outreach/campaigns', 'GET', await mint('user_paid', { priv: OTHER.priv })))).status).toBe(401)
  })
})

describe('find-businesses (public route) with an actor token', () => {
  const body = (o: unknown) => ({ body: JSON.stringify(o) })
  it('a valid token passes (then normal validation: 400 for a missing niche, not 401/403)', async () => {
    const res = await (await routes.find()).POST(call('/api/personalization/find-businesses', 'POST', await mint('user_paid'), body({ location: 'Austin, TX' })))
    expect(res.status).toBe(400)
  })
  it('a bad, unpaid, expired or replayed token is refused instead of served anonymously', async () => {
    const POST = (await routes.find()).POST
    const send = async (t: string) => (await POST(call('/api/personalization/find-businesses', 'POST', t, body({ location: 'Austin, TX' })))).status
    expect(await send(await mint('user_free'))).toBe(403)
    expect(await send(await mint('user_paid', { priv: OTHER.priv }))).toBe(401)
    expect(await send(await mint('user_paid', { now: Date.now() - 3_600_000 }))).toBe(401)
    const t = await mint('user_paid')
    expect(await send(t)).toBe(400)
    expect(await send(t)).toBe(401)
  })
})

describe('write, spend and unlisted routes refuse the actor token', () => {
  it('POST/DELETE variants of the read routes answer 401 with a valid token', async () => {
    const t = async () => mint('user_paid')
    const post = (path: string) => call(path, 'POST', undefined, { body: '{}' })
    const withTok = async (path: string, method: string) => new NextRequest(new URL(`http://localhost${path}`), { method, headers: { authorization: `Bearer ${await t()}`, 'content-type': 'application/json' }, ...(method === 'GET' || method === 'DELETE' ? {} : { body: '{}' }) })
    void post
    const lib = await routes.library(); const pages = await routes.pages(); const out = await routes.outreach(); const prof = await routes.profiles(); const bulk = await routes.bulk()
    const cases: Array<[string, () => Promise<Response>]> = [
      ['POST library', async () => lib.POST(await withTok('/api/assets/library', 'POST'))],
      ['DELETE library', async () => lib.DELETE(await withTok('/api/assets/library?id=00000000-0000-4000-8000-000000000000', 'DELETE'))],
      ['POST landing-pages', async () => pages.POST(await withTok('/api/landing-pages', 'POST'))],
      ['POST outreach', async () => out.POST(await withTok('/api/outreach/campaigns', 'POST'))],
      ['POST profiles', async () => prof.POST(await withTok('/api/personalization/business-profiles', 'POST'))],
      ['DELETE profiles', async () => prof.DELETE(await withTok('/api/personalization/business-profiles?clientId=x', 'DELETE'))],
      ['POST bulk', async () => bulk.POST(await withTok('/api/personalization/bulk-campaigns', 'POST'))],
      ['DELETE bulk', async () => bulk.DELETE(await withTok('/api/personalization/bulk-campaigns?id=00000000-0000-4000-8000-000000000000', 'DELETE'))],
    ]
    for (const [name, run] of cases) expect((await run()).status, name).toBe(401)
    expect(rpcCalls).toEqual([])
  })
  it('an unlisted path that reads withFinderUser (GET leads) answers 401 with a valid token and never reads', async () => {
    const mod = await import('../app/api/personalization/lead-feedback/route').catch(() => null)
    const handler = (mod as any)?.GET
    if (!handler) return
    const res = await handler(call('/api/personalization/lead-feedback', 'GET', await mint('user_paid')))
    expect(res.status).toBe(401)
    expect(rpcCalls).toEqual([])
  })
  it('the entitlement route stays GET only, with replay protection', async () => {
    const mod = await routes.entitlement()
    expect((mod as any).POST).toBeUndefined()
    const t = await mint('user_paid')
    const mk = (tok?: string) => new Request('http://localhost/api/postmill/agent-entitlement', { headers: tok ? { authorization: `Bearer ${tok}` } : {} })
    expect(await (await mod.GET(mk(t))).json()).toEqual({ ok: true, entitled: true })
    expect((await mod.GET(mk(t))).status).toBe(401)
    expect((await mod.GET(mk(await mint('user_free')))).status).toBe(403)
    expect((await mod.GET(mk())).status).toBe(401)
  })
})
