/**
 * /api/smartsales/key: the customer's saved SmartVideo OpenAI key reaches their own pod workspace server to server, with a scoped
 * short-lived token. The browser only ever sees masked status. The pod is faked here; it is keyed by the token's subject so two
 * customers can be checked against each other.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('stripe', () => ({ default: class Stripe { constructor() {} webhooks = { constructEvent: vi.fn() } } }))
vi.mock('@/src/lib/supabaseServer', () => ({ getSupabaseAdmin: vi.fn() }))
vi.mock('@/lib/supabaseServer', () => ({ getSupabaseAdmin: vi.fn() }))

const auth = vi.fn()
const currentUser = vi.fn()
const resolveAccess = vi.fn()
const getKey = vi.fn()
vi.mock('@clerk/nextjs/server', () => ({ auth: () => auth(), currentUser: () => currentUser() }))
vi.mock('@/access/resolveAccess', () => ({ grantEntitlement: vi.fn(), resolveSmartVideoAccessForUser: (id: string) => resolveAccess(id) }))
vi.mock('@/src/lib/openaiKeyServer', () => ({ getOpenAiKeyForUser: () => getKey() }))

import { GET, POST, DELETE } from '@/app/api/smartsales/key/route'
import { verifyToken, AUDIENCE_KEY, AUDIENCE } from '@/src/lib/smartsalesToken'
import { maskKey, pushKeyToPod, readPodKey, removePodKey } from '@/src/lib/smartsalesKeySync'

const SECRET = 's'.repeat(48)
const ORIGIN = 'https://smartsales.smartvid.app'
const KEY_A = 'sk-proj-AAAAAAAAAAAAAAAAAAAA1234'
const KEY_B = 'sk-proj-BBBBBBBBBBBBBBBBBBBB5678'
const user = (id: string) => ({ id, firstName: id, lastName: '', username: null, primaryEmailAddressId: 'e', emailAddresses: [{ id: 'e', emailAddress: `${id}@example.com`, verification: { status: 'verified' } }] })
const entitled = { entitlements: {}, status: 'active', hasSmartSalesAI: true, isSuperUser: false, hasSmartVideoGo: true }

type Call = { url: string; method: string; headers: Record<string, string>; body?: string }
let calls: Call[]
let pod: Map<string, { key: string; status: string }>
let podStatus: (sub: string) => number

function podFetch() {
  return vi.fn(async (url: string, init: RequestInit = {}) => {
    const headers = init.headers as Record<string, string>
    calls.push({ url, method: String(init.method), headers, body: init.body as string | undefined })
    const v = verifyToken((headers.Authorization || '').replace('Bearer ', ''), SECRET, Date.now(), AUDIENCE_KEY)
    if (!v.ok) return new Response('{"error":"not_signed_in"}', { status: 401 })
    const sub = v.claims.sub
    const forced = podStatus(sub)
    if (forced) return new Response(JSON.stringify({ error: 'x' }), { status: forced })
    const state = () => ({ configured: Boolean(pod.get(sub)), supported: true, mask: pod.get(sub) ? maskKey(pod.get(sub)!.key) : null, status: pod.get(sub)?.status ?? null, provider: 'openai', checkedAt: null })
    if (init.method === 'GET') return Response.json(state())
    if (init.method === 'PUT') {
      const key = JSON.parse(init.body as string).key as string
      if (key.includes('BAD')) return new Response('{"error":"key_rejected"}', { status: 422 })
      pod.set(sub, { key, status: 'ok' })
      return Response.json(state())
    }
    if (init.method === 'DELETE') { pod.delete(sub); return Response.json(state()) }
    return new Response('', { status: 405 })
  })
}

const post = (body: unknown) => new Request('http://localhost/api/smartsales/key', { method: 'POST', body: JSON.stringify(body) })
const as = (id: string, key: string | null) => {
  auth.mockResolvedValue({ userId: id }); currentUser.mockResolvedValue(user(id)); resolveAccess.mockResolvedValue({ ...entitled, clerkUserId: id }); getKey.mockResolvedValue(key)
}

let saved: NodeJS.ProcessEnv
beforeEach(() => {
  saved = { ...process.env }
  Object.assign(process.env, { SMARTSALES_SSO_SECRET: SECRET, SMARTSALES_URL: ORIGIN })
  calls = []; pod = new Map(); podStatus = () => 0
  vi.stubGlobal('fetch', podFetch())
  as('user_1', KEY_A)
})
afterEach(() => { process.env = saved; vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('/api/smartsales/key', () => {
  it('needs sign-in on every method, and nothing else: it is free, so no entitlement row is read or required', async () => {
    auth.mockResolvedValue({ userId: null })
    for (const res of [await GET(), await POST(post({ consent: true })), await DELETE()]) expect(res.status).toBe(401)
    expect(calls).toHaveLength(0)
    as('user_1', KEY_A); resolveAccess.mockResolvedValue({ ...entitled, hasSmartSalesAI: false, status: 'inactive', isSuperUser: false })
    for (const res of [await GET(), await DELETE()]) expect(res.status).not.toBe(403)
    expect((await POST(post({ consent: true }))).status).not.toBe(403)
    expect(resolveAccess).not.toHaveBeenCalled()
  })

  it('missing -> connect needs explicit consent, then connected with a mask only', async () => {
    let res = await GET()
    expect(await res.json()).toMatchObject({ status: 'missing', mask: null, smartvideoKeySaved: true, smartvideoMask: 'sk-p…1234' })

    res = await POST(post({}))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'consent_required' })
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(0)

    res = await POST(post({ consent: true }))
    const body = await res.json()
    expect(body).toMatchObject({ status: 'connected', mask: 'sk-p…1234' })
    expect(JSON.stringify(body)).not.toContain(KEY_A)
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('409 when the customer has no key saved in SmartVideo, and nothing is pushed', async () => {
    as('user_1', null)
    const res = await POST(post({ consent: true }))
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'no_smartvideo_key' })
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(0)
  })

  it('the key goes only in the PUT body over a short-lived scoped token: never in a URL, header or response', async () => {
    const res = await POST(post({ consent: true }))
    const text = JSON.stringify(await res.json())
    for (const c of calls) {
      expect(c.url).not.toContain(KEY_A)
      expect(c.url).toBe(`${ORIGIN}/api/host/key`)
      expect(JSON.stringify(c.headers)).not.toContain(KEY_A)
      const t = verifyToken(c.headers.Authorization.replace('Bearer ', ''), SECRET, Date.now(), AUDIENCE_KEY)
      expect(t.ok).toBe(true)
      if (t.ok) { expect(t.claims.sub).toBe('user_1'); expect(t.claims.exp - t.claims.iat).toBe(300); expect(t.claims.aud).not.toBe(AUDIENCE) }
      if (c.method !== 'PUT') expect(c.body ?? '').not.toContain(KEY_A)
    }
    expect(calls.find((c) => c.method === 'PUT')?.body).toBe(JSON.stringify({ key: KEY_A }))
    expect(text).not.toContain(KEY_A)
  })

  it('a key token cannot be used as a sign-in token (separate audience)', async () => {
    await GET()
    const token = calls[0].headers.Authorization.replace('Bearer ', '')
    expect(verifyToken(token, SECRET, Date.now(), AUDIENCE)).toEqual({ ok: false, reason: 'audience' })
  })

  it('replacing a different key reports replaced; remove reports removed and leaves the SmartVideo key alone', async () => {
    await POST(post({ consent: true }))
    getKey.mockResolvedValue(KEY_B)
    let res = await POST(post({ consent: true }))
    expect(await res.json()).toMatchObject({ status: 'replaced', mask: 'sk-p…5678' })
    res = await DELETE()
    expect(await res.json()).toMatchObject({ status: 'removed', mask: null, smartvideoKeySaved: true })
    expect(pod.has('user_1')).toBe(false)
  })

  it('invalid when the provider refuses the key (nothing stored); expired when the workspace is not open', async () => {
    getKey.mockResolvedValue('sk-proj-BAD-BAD-BAD-BAD-0000')
    expect(await (await POST(post({ consent: true }))).json()).toMatchObject({ status: 'invalid', mask: null })
    expect(pod.size).toBe(0)
    podStatus = () => 401
    expect(await (await GET()).json()).toMatchObject({ status: 'expired' })
  })

  it('a pod that is down reads as an error, not as a thrown 500', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('boom') }))
    const res = await GET()
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ status: 'error' })
  })

  it('two unrelated customers never see each other\'s status or key', async () => {
    await POST(post({ consent: true })) // user_1 connects KEY_A
    as('user_2', null)
    const other = await (await GET()).json()
    expect(other).toMatchObject({ status: 'missing', mask: null, smartvideoKeySaved: false, smartvideoMask: null })
    expect(JSON.stringify(other)).not.toContain('1234')
    as('user_2', KEY_B)
    await POST(post({ consent: true }))
    as('user_1', KEY_A)
    expect(await (await GET()).json()).toMatchObject({ status: 'connected', mask: 'sk-p…1234' })
    expect(pod.get('user_1')?.key).toBe(KEY_A)
    expect(pod.get('user_2')?.key).toBe(KEY_B)
    const subs = new Set(calls.map((c) => (verifyToken(c.headers.Authorization.replace('Bearer ', ''), SECRET, Date.now(), AUDIENCE_KEY) as { claims: { sub: string } }).claims.sub))
    expect(subs).toEqual(new Set(['user_1', 'user_2']))
  })

  it('never logs the key or a token', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    podStatus = () => 500
    await POST(post({ consent: true }))
    const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls))
    expect(logged).not.toContain(KEY_A)
    expect(logged).not.toContain(SECRET)
  })
})

describe('smartsalesKeySync helpers', () => {
  it('maskKey matches the pod mask format', () => {
    expect(maskKey('sk-proj-AAAAAAAAAAAAAAAAAAAA1234')).toBe('sk-p…1234')
    expect(maskKey('short-key')).toBe('…ey')
    expect(maskKey('  ')).toBeNull()
    expect(maskKey(undefined)).toBeNull()
  })

  it('maps 5xx and unreachable pods to error and 401 to expired for every call', async () => {
    const f = (status: number) => vi.fn(async () => new Response('{}', { status }))
    for (const [status, want] of [[500, 'error'], [401, 'expired'], [403, 'expired']] as const) {
      expect((await readPodKey({ origin: ORIGIN, token: 't', fetchImpl: f(status) })).status).toBe(want)
      expect((await removePodKey({ origin: ORIGIN, token: 't', fetchImpl: f(status) })).status).toBe(want)
      expect((await pushKeyToPod({ origin: ORIGIN, token: 't', key: KEY_A, fetchImpl: f(status) })).status).toBe(want)
    }
    expect((await pushKeyToPod({ origin: ORIGIN, token: 't', key: KEY_A, fetchImpl: vi.fn(async () => new Response('{"error":"byok_not_configured"}', { status: 503 })) })).status).toBe('unsupported')
  })
})
