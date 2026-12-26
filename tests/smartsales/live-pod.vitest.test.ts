/**
 * Local LIVE-POD integration: the real Next route handlers (/api/smartsales/session and /key) driven against a running
 * Décroche pod over real HTTP. Clerk and Supabase are stubbed (there is no live Clerk here); the SSO secret is shared.
 * Skipped unless SMARTSALES_POD_URL is set, so CI stays hermetic:
 *
 *   SMARTSALES_POD_URL=http://127.0.0.1:8099 SMARTSALES_SSO_SECRET=<same as the pod> \
 *   NODE_EXTRA_CA_CERTS=cert.pem npx vitest run tests/smartsales/live-pod.vitest.test.ts
 *
 * It proves the two sides agree on the wire format, that a real exchange signs in once, and that a key pushed by the route
 * reaches the pod as a masked status only (the provider test server sees it validated, the raw key is never in a response).
 */
import { describe, it, expect, vi, beforeAll } from 'vitest'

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

import { POST as session } from '@/app/api/smartsales/session/route'
import { GET as keyGet, POST as keyPost, DELETE as keyDelete } from '@/app/api/smartsales/key/route'

const POD = process.env.SMARTSALES_POD_URL
const run = POD ? describe : describe.skip
const as = (id: string, email: string, key: string | null) => {
  auth.mockResolvedValue({ userId: id })
  currentUser.mockResolvedValue({ id, firstName: 'L', lastName: 'P', username: null, primaryEmailAddressId: 'e', emailAddresses: [{ id: 'e', emailAddress: email, verification: { status: 'verified' } }] })
  resolveAccess.mockResolvedValue({ clerkUserId: id, entitlements: {}, status: 'active', hasSmartSalesAI: true, isSuperUser: false, hasSmartVideoGo: true })
  getKey.mockResolvedValue(key)
}
const keyReq = (body: unknown) => new Request('http://localhost/api/smartsales/key', { method: 'POST', body: JSON.stringify(body) })

run('Next routes against a running pod', () => {
  beforeAll(() => { process.env.SMARTSALES_URL = POD })
  const KEY = `sk-vitest-live-${Math.random().toString(16).slice(2)}${Math.random().toString(16).slice(2)}`

  it('the session route mints a URL the pod exchanges once into a real session; a replay is refused', async () => {
    as('user_vitest_live', 'vitest-live@example.test', null)
    const res = await session(new Request('http://localhost/api/smartsales/session', { method: 'POST' }))
    expect(res.status).toBe(200)
    const url = (await res.json()).url as string
    expect(url).toContain('/api/host/sso/exchange?token=')
    const first = await fetch(url, { redirect: 'manual' })
    expect(first.status).toBe(302)
    expect(first.headers.getSetCookie().join(';')).toMatch(/PHPSESSID|SESSION|=/)
    const second = await fetch(url, { redirect: 'manual' })
    expect(second.status).toBe(403)
  })

  it('connect pushes the saved key; status is masked; the raw key is in no response; remove clears it', async () => {
    as('user_vitest_live', 'vitest-live@example.test', KEY)
    const connected = await keyPost(keyReq({ consent: true }))
    const body = await connected.text()
    expect(connected.status).toBe(200)
    expect(JSON.parse(body)).toMatchObject({ status: 'connected' })
    expect(body).not.toContain(KEY)
    const status = await (await keyGet()).text()
    expect(status).not.toContain(KEY)
    expect(JSON.parse(status).status).toBe('connected')
    const removed = await keyDelete()
    expect(removed.status).toBe(200)
    expect(JSON.parse(await (await keyGet()).text()).status).toBe('missing')
  })

  it('a key the provider refuses is reported invalid and nothing is stored', async () => {
    as('user_vitest_live', 'vitest-live@example.test', `sk-INVALID-${Math.random().toString(16).slice(2)}`)
    const res = await keyPost(keyReq({ consent: true }))
    expect(JSON.parse(await res.text()).status).toBe('invalid')
    expect(JSON.parse(await (await keyGet()).text()).status).toBe('missing')
  })
})
