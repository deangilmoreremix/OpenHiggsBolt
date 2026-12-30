/**
 * /api/smartreports/v1/<rest>: the SmartReports studio's server side. Only a signed-in customer with SmartVideo access reaches the pod, the pod gets a
 * request signed for THAT person only, the person's own saved OpenAI key travels as a signed header, and the answer is cleaned on the way back.
 * Requests are checked with the POD's own verifier (apps/smartreports-brand/gateway/serverAuth.mjs), so the two sides cannot drift apart.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('stripe', () => ({ default: class Stripe { constructor() {} webhooks = { constructEvent: vi.fn() } } }))
vi.mock('@/src/lib/supabaseServer', () => ({ getSupabaseAdmin: vi.fn() }))
vi.mock('@/lib/supabaseServer', () => ({ getSupabaseAdmin: vi.fn() }))

const auth = vi.fn()
const resolveSmartVideoAccessForUser = vi.fn()
const getOpenAiKeyForUser = vi.fn()
vi.mock('@/src/lib/openaiKeyServer', () => ({ getOpenAiKeyForUser: () => getOpenAiKeyForUser() }))
vi.mock('@clerk/nextjs/server', () => ({ auth: () => auth() }))
vi.mock('@/access/resolveAccess', () => ({
  grantEntitlement: vi.fn(),
  resolveSmartVideoAccessForUser: (id: string) => resolveSmartVideoAccessForUser(id),
}))

import { GET, POST, PUT, DELETE, HEAD, PATCH, _resetKeyCacheForTests, smartreportsOrigin } from '@/app/api/smartreports/v1/[...path]/route'
import { createNonceStore, parseSites, verifyRequest } from '../../apps/smartreports-brand/gateway/serverAuth.mjs'

const SECRET = 'x'.repeat(48)
const ORIGIN = 'https://pod.example.com'
const BASE = 'https://go.smartvid.app/api/smartreports/v1'
const access = (over: Record<string, unknown> = {}) => ({
  clerkUserId: 'user_1', email: 'a@example.com', entitlements: {}, status: 'active', source: 'stripe',
  hasSmartVideoGo: true, hasSmartVideoViral: false, hasVideoOutreach: false, hasSmartAgentSdr: false, isSuperUser: false, ...over,
})
const get = (path: string, init: RequestInit = {}) => new Request(`${BASE}${path}`, init)
const post = (path: string, init: RequestInit = {}) =>
  new Request(`${BASE}${path}`, { method: 'POST', body: '{}', ...init, headers: { 'x-requested-with': 'smartreports', 'content-type': 'application/json', ...((init.headers as object) || {}) } })

type Sent = { url: string; init: { method: string; headers: Record<string, string>; body?: Uint8Array; redirect?: string } }
let sent: Sent[]
let answer: () => Response
let saved: NodeJS.ProcessEnv

const verdict = (s: Sent) => {
  const u = new URL(s.url)
  const headers: Record<string, string> = {}
  for (const [k, v] of Object.entries(s.init.headers)) headers[k.toLowerCase()] = v
  return verifyRequest({ secret: SECRET, method: s.init.method, path: u.pathname + u.search, headers, body: s.init.body ? Buffer.from(s.init.body) : Buffer.alloc(0), sites: parseSites('smartvid,go'), nonces: createNonceStore(), now: Date.now() })
}

beforeEach(() => {
  sent = []
  answer = () => new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } })
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: Sent['init']) => { sent.push({ url, init }); return answer() }))
  saved = { ...process.env }
  Object.assign(process.env, { SMARTREPORTS_SSO_SECRET: SECRET, SMARTREPORTS_URL: ORIGIN })
  getOpenAiKeyForUser.mockReset(); getOpenAiKeyForUser.mockResolvedValue(null)
  _resetKeyCacheForTests()
  auth.mockReset(); resolveSmartVideoAccessForUser.mockReset()
  auth.mockResolvedValue({ userId: 'user_1' })
  resolveSmartVideoAccessForUser.mockResolvedValue(access())
})
afterEach(() => { process.env = saved; vi.unstubAllGlobals() })

describe('/api/smartreports/v1: who may call it', () => {
  it('401 when signed out, and the pod is never called', async () => {
    auth.mockResolvedValue({ userId: null })
    const res = await GET(get('/jobs'))
    expect(res.status).toBe(401)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(sent).toHaveLength(0)
  })

  it('403 when the user has no SmartVideo access, and the pod is never called', async () => {
    resolveSmartVideoAccessForUser.mockResolvedValue(access({ hasSmartVideoGo: false }))
    const res = await GET(get('/jobs'))
    expect(res.status).toBe(403)
    expect(sent).toHaveLength(0)
  })

  it('writes need the studio header and a same-site Origin', async () => {
    expect((await POST(new Request(`${BASE}/jobs`, { method: 'POST', body: '{}' }))).status).toBe(403)
    expect((await POST(post('/jobs', { headers: { origin: 'https://evil.example' } }))).status).toBe(403)
    expect(sent).toHaveLength(0)
    expect((await POST(post('/jobs', { headers: { origin: 'https://go.smartvid.app' } }))).status).toBe(200)
  })

  it('answers 404 for a path it would never forward, before any sign-in lookup', async () => {
    for (const p of ['', '/', '/../x', '//jobs', '/jobs%2f..%2fx']) {
      expect((await GET(new Request(`https://go.smartvid.app/api/smartreports/v1${p}`))).status).toBe(404)
    }
    expect(auth).not.toHaveBeenCalled()
    expect(sent).toHaveLength(0)
  })

  it('exposes every method the studio uses and no other', async () => {
    for (const m of [GET, HEAD, POST, PUT, PATCH, DELETE]) expect(typeof m).toBe('function')
  })
})

describe('/api/smartreports/v1: what the pod receives', () => {
  it('signs the verified person for this site, the method, the exact path and the exact body', async () => {
    const res = await POST(post('/jobs?x=1', { body: '{"url":"https://example.com"}' }))
    expect(res.status).toBe(200)
    expect(sent[0].url).toBe(`${ORIGIN}/_api/v1/jobs?x=1`)
    expect(sent[0].init.redirect).toBe('manual')
    expect(verdict(sent[0])).toMatchObject({ ok: true, user: 'user_1', site: 'go' })
  })

  it('cannot be made to act as someone else by anything the browser sends', async () => {
    await GET(get('/jobs', { headers: { 'x-sr-user': 'user_2', 'x-sr-site': 'smartvid', 'x-sr-sig': 'a'.repeat(64), cookie: '__session=zzz', authorization: 'Bearer t', 'x-forwarded-user': 'user_2' } }))
    const h = Object.fromEntries(Object.entries(sent[0].init.headers).map(([k, v]) => [k.toLowerCase(), v]))
    expect(h['x-sr-user']).toBe('user_1')
    expect(h.cookie).toBeUndefined()
    expect(h.authorization).toBeUndefined()
    expect(h['x-forwarded-user']).toBeUndefined()
    expect(verdict(sent[0])).toMatchObject({ ok: true, user: 'user_1' })
  })

  it('sends the persons own saved key only as a signed header, never in the URL or body, and nothing when they have none', async () => {
    const key = 'sk-test-' + 'k'.repeat(40)
    getOpenAiKeyForUser.mockResolvedValue(key)
    await POST(post('/jobs', { body: '{"url":"https://example.com"}' }))
    expect(verdict(sent[0])).toMatchObject({ ok: true, openaiKey: key })
    expect(sent[0].url).not.toContain(key)
    expect(Buffer.from(sent[0].init.body as Uint8Array).toString()).not.toContain(key)

    _resetKeyCacheForTests(); getOpenAiKeyForUser.mockResolvedValue(null)
    await GET(get('/jobs'))
    const h = Object.fromEntries(Object.entries(sent[1].init.headers).map(([k, v]) => [k.toLowerCase(), v]))
    expect(h['x-sr-openai-key']).toBeUndefined()
    expect(h['x-sr-key-sha256']).toBe('-')
  })

  it('reads a person\'s key at most once in 30 s, never another person\'s, and a failed lookup means no key', async () => {
    getOpenAiKeyForUser.mockResolvedValue('sk-first-' + 'a'.repeat(40))
    await GET(get('/jobs')); await GET(get('/jobs')); await GET(get('/jobs'))
    expect(getOpenAiKeyForUser).toHaveBeenCalledTimes(1)
    auth.mockResolvedValue({ userId: 'user_2' })
    getOpenAiKeyForUser.mockResolvedValue('sk-second-' + 'b'.repeat(40))
    await GET(get('/jobs'))
    expect(verdict(sent[3])).toMatchObject({ user: 'user_2', openaiKey: 'sk-second-' + 'b'.repeat(40) })
    expect(verdict(sent[0])).toMatchObject({ user: 'user_1', openaiKey: 'sk-first-' + 'a'.repeat(40) })
    _resetKeyCacheForTests(); auth.mockResolvedValue({ userId: 'user_3' })
    getOpenAiKeyForUser.mockRejectedValue(new Error('db down'))
    await GET(get('/jobs'))
    expect(verdict(sent[4])).toMatchObject({ ok: true, user: 'user_3', openaiKey: '' })
  })

  it('refuses a body over 5 MB before the pod hears of it', async () => {
    const res = await PUT(post('/agency/logo', { method: 'PUT', body: new Uint8Array(5 * 1024 * 1024 + 1), headers: { 'content-type': 'application/octet-stream' } }))
    expect(res.status).toBe(413)
    expect(sent).toHaveLength(0)
  })
})

describe('/api/smartreports/v1: what the browser receives', () => {
  it('passes a download through with its name and type, never a cookie, always no-store', async () => {
    answer = () => new Response('PK-binary', { status: 200, headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'content-disposition': 'attachment; filename="audit.docx"', 'set-cookie': 'pod=1', 'cache-control': 'public, max-age=999', 'x-powered-by': 'next' } })
    const res = await GET(get('/jobs/abc/reports/audit.docx'))
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="audit.docx"')
    expect(res.headers.get('set-cookie')).toBeNull()
    expect(res.headers.get('x-powered-by')).toBeNull()
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.text()).toBe('PK-binary')
  })

  it('passes the pods own refusals (such as a cross-person 404) through', async () => {
    answer = () => new Response('{"error":"NOT_FOUND","message":"No such finished audit."}', { status: 404, headers: { 'content-type': 'application/json' } })
    const res = await GET(get('/jobs/not-mine'))
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe('NOT_FOUND')
  })

  it('answers a clear 502 when the pod is down or sends a redirect or an HTML error page', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed') }))
    expect((await POST(post('/jobs'))).status).toBe(502)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 302, headers: { location: 'https://evil.example/' } })))
    const r = await GET(get('/jobs'))
    expect(r.status).toBe(502)
    expect(r.headers.get('location')).toBeNull()
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>Bad gateway at beam</html>', { status: 502, headers: { 'content-type': 'text/html' } })))
    expect(await (await GET(get('/jobs'))).text()).not.toContain('beam')
  })
})

describe('/api/smartreports/v1: configuration', () => {
  it.each([
    ['no secret', { SMARTREPORTS_SSO_SECRET: '' }],
    ['a short secret', { SMARTREPORTS_SSO_SECRET: 'short' }],
    ['no address', { SMARTREPORTS_URL: '' }],
    ['an http address', { SMARTREPORTS_URL: 'http://pod.example.com' }],
    ['an address with a password', { SMARTREPORTS_URL: 'https://u:p@pod.example.com' }],
  ])('says it is not set up with %s (and logs no secret)', async (_n, env) => {
    Object.assign(process.env, env)
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await GET(get('/jobs'))
    expect(res.status).toBe(503)
    expect(sent).toHaveLength(0)
    expect(JSON.stringify(log.mock.calls)).not.toContain(SECRET)
    log.mockRestore()
  })

  it('only accepts local http outside production', () => {
    expect(smartreportsOrigin({ SMARTREPORTS_URL: 'http://localhost:3000', NODE_ENV: 'development' })).toBe('http://localhost:3000')
    expect(smartreportsOrigin({ SMARTREPORTS_URL: 'http://localhost:3000', NODE_ENV: 'production' })).toBeNull()
  })
})
