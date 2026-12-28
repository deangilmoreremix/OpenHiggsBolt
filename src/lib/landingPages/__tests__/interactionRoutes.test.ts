// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fakeDb } from './helpers/fakeLandingDb.js'

const h = vi.hoisted(() => ({ db: null as any, user: null as string | null, deliver: null as any }))
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: h.user }) }))
vi.mock('@/src/lib/landingPages/server/leadsHeat.js', async (orig) => ({ ...(await orig<any>()), deliverLead: (...a: unknown[]) => h.deliver(...a) }))
vi.mock('@/lib/supabase', () => ({ createServerClient: () => h.db }))
// The real limiter lives outside the test alias map; this one has the same shape: a fixed window per key.
vi.mock('@/lib/rateLimit', () => {
  const hits = new Map<string, number>()
  return {
    resolveRateLimitKey: (_u: unknown, ip?: string) => ip || 'anon',
    rateLimit: (key: string, o: { max: number }) => { const c = (hits.get(key) || 0) + 1; hits.set(key, c); return { allowed: c <= o.max, retryAfterMs: 1000 } },
    rateLimit429: () => new Response(JSON.stringify({ error: 'Too many requests' }), { status: 429 }),
  }
})

import { POST as eventsPost } from '../../../../app/api/landing-pages/[id]/events/route'
import { POST as leadPost } from '../../../../app/api/landing-pages/[id]/lead/route'
import { GET as armGet } from '../../../../app/api/landing-pages/[id]/arm/route'
import { GET as interactionsGet } from '../../../../app/api/landing-pages/[id]/interactions/route'

const PAGE = { id: 'Page12345A', clerk_user_id: 'user_a', published: true, title: 'T', video_url: 'https://x.io/v.mp4', poster_url: null, duration: null, source: {}, config: {}, view_count: 0 }
let n = 0
const req = (body: unknown, raw?: string) => new Request('http://localhost/x', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.${Math.floor(n / 250)}.${(n++ % 250) + 1}` }, body: raw ?? JSON.stringify(body) }) as any
const ctx = (id = PAGE.id) => ({ params: Promise.resolve({ id }) })

beforeEach(() => { h.deliver = vi.fn(async () => []); h.db = fakeDb({ pages: [{ ...PAGE }], rpc: { record_page_interaction: ['evt1abcdef'] } }); h.user = null })

describe('POST /events: the old single-event shape is unchanged', () => {
  it('records one coarse event through the totals function and answers { ok: true }', async () => {
    const res = await eventsPost(req({ kind: 'play', contactId: 'contactABC1' }), ctx())
    expect(res.status).toBe(200); expect(await res.json()).toEqual({ ok: true })
    expect(h.db.rpcCalls).toEqual([['landing_page_record_event', { p_page_id: PAGE.id, p_kind: 'play', p_contact_id: 'contactABC1' }]])
  })
  it('refuses a browser-sent lead: a lead is counted only by the server after the form is stored (no forged conversions)', async () => {
    const res = await eventsPost(req({ kind: 'lead', contactId: 'contactABC1' }), ctx())
    expect(res.status).toBe(400)
    expect(h.db.rpcCalls).toHaveLength(0)
  })
  it('keeps its errors: unknown kind 400, bad JSON 400, a body over 2 kB 400', async () => {
    expect((await eventsPost(req({ kind: 'hack' }), ctx())).status).toBe(400)
    expect((await eventsPost(req(null, 'not json'), ctx())).status).toBe(400)
    expect((await eventsPost(req({ kind: 'view', pad: 'x'.repeat(2100) }), ctx())).status).toBe(400)
  })
  it('keeps the 90 per minute limit per client', async () => {
    const same = () => new Request('http://localhost/x', { method: 'POST', headers: { 'x-forwarded-for': '203.0.113.7' }, body: JSON.stringify({ kind: 'view' }) }) as any
    const codes: number[] = []
    for (let i = 0; i < 92; i += 1) codes.push((await eventsPost(same(), ctx())).status)
    expect(codes.filter((c) => c === 200)).toHaveLength(90)
    expect(codes.at(-1)).toBe(429)
  })
})

describe('POST /events: the signed-in owner is not a visitor', () => {
  it('stores nothing for the owner of the page (single event and batch), but still stores a visitor', async () => {
    h.user = PAGE.clerk_user_id
    expect(await (await eventsPost(req({ kind: 'view' }), ctx())).json()).toMatchObject({ ok: true, ignored: 'owner' })
    expect(await (await eventsPost(req({ session: 'sess12345678', events: [{ kind: 'view', eventId: 'evt1abcdef' }] }), ctx())).json()).toMatchObject({ ignored: 'owner' })
    expect(h.db.rpcCalls).toHaveLength(0)
    h.user = 'user_other'
    expect((await (await eventsPost(req({ kind: 'view' }), ctx())).json()).ignored).toBeUndefined()
    expect(h.db.rpcCalls).toHaveLength(1)
  })
})

describe('POST /events: the batch shape', () => {
  const batch = (events: unknown[], extra = {}) => ({ session: 'sess12345678', events, ...extra })
  it('stores a batch through the interaction function and never touches the totals', async () => {
    const res = await eventsPost(req(batch([{ kind: 'view', eventId: 'evt1abcdef' }, { kind: 'scroll_50', eventId: 'evt2abcdef' }])), ctx())
    expect(res.status).toBe(200); expect(await res.json()).toEqual({ ok: true })
    expect(h.db.rpcCalls.map((c: any[]) => c[0])).toEqual(['record_page_interaction'])
  })
  it('drops a lead (server-only) event: a batch of only that is a 400', async () => {
    expect((await eventsPost(req(batch([{ kind: 'lead', eventId: 'evt1abcdef' }])), ctx())).status).toBe(400)
    expect(h.db.rpcCalls).toHaveLength(0)
  })
  it('answers 200 even when the interactions table is not migrated', async () => {
    h.db = fakeDb({ pages: [{ ...PAGE }], rpc: { record_page_interaction: Object.assign(new Error('x'), { error: { code: 'PGRST202', message: 'Could not find the function' } }) } })
    const res = await eventsPost(req(batch([{ kind: 'view', eventId: 'evt1abcdef' }])), ctx())
    expect(res.status).toBe(200)
  })
  it('refuses a page id that is not valid', async () => {
    expect((await eventsPost(req(batch([{ kind: 'view', eventId: 'evt1abcdef' }])), ctx('x'))).status).toBe(400)
  })
})

describe('POST /lead', () => {
  const lead = (extra = {}) => ({ data: { EMAIL: 'dana@example.com', NAME: 'Dana' }, kind: 'lead-form', ...extra })
  it('answers { ok: true } and stores the lead with sanitized attribution and its submission id', async () => {
    const res = await leadPost(req(lead({ submissionId: 'abcdef0123456789abcdef01', session: 'sess12345678', attribution: { source: 'newsletter', medium: 'email', referrerHost: 'news.example.com', landingPath: '/p/Page12345A', evil: 'x', term: 'a@b.co' } })), ctx())
    expect(res.status).toBe(200); expect(await res.json()).toEqual({ ok: true })
    expect(h.db.tables.landing_page_leads).toHaveLength(1)
    expect(h.db.tables.landing_page_leads[0]).toMatchObject({ submission_id: 'abcdef0123456789abcdef01', attribution: { source: 'newsletter', medium: 'email', referrerHost: 'news.example.com', landingPath: '/p/Page12345A' } })
    expect(h.db.tables.landing_page_interactions[0]).toMatchObject({ kind: 'lead', session_id: 'sess12345678' })
  })
  it('a double submit of the same form gives one lead, one lead event and two ok answers', async () => {
    const body = lead({ submissionId: 'abcdef0123456789abcdef01', session: 'sess12345678' })
    const a = await leadPost(req(body), ctx()); const b = await leadPost(req(body), ctx())
    expect([a.status, b.status]).toEqual([200, 200])
    expect(h.db.tables.landing_page_leads).toHaveLength(1)
    expect(h.db.tables.landing_page_interactions.filter((r: any) => r.kind === 'lead')).toHaveLength(1)
    expect(h.deliver).toHaveBeenCalledTimes(1)   // the owner's webhook / e-mail runs once, not for the repeat
  })
  it('works exactly as before without submission id, attribution or session', async () => {
    const res = await leadPost(req(lead()), ctx())
    expect(res.status).toBe(200)
    expect(h.db.tables.landing_page_leads[0]).toMatchObject({ page_id: PAGE.id, kind: 'lead-form', data: { EMAIL: 'dana@example.com', NAME: 'Dana' } })
    expect(h.db.tables.landing_page_interactions).toHaveLength(0)
  })
  it('keeps its validation errors', async () => {
    expect((await leadPost(req({ data: { EMAIL: 'nope' } }), ctx())).status).toBe(400)
    expect((await leadPost(req({ data: {} }), ctx())).status).toBe(400)
  })
})

describe('GET /interactions (owner only)', () => {
  const get = () => new Request('http://localhost/api/landing-pages/Page12345A/interactions?days=7') as any
  it('needs a signed-in owner', async () => {
    expect((await interactionsGet(get(), ctx())).status).toBe(401)
  })
  it("returns the owner's rows and 404 for someone else's page", async () => {
    h.db = fakeDb({ pages: [{ ...PAGE }], rpc: { landing_page_interactions_for_owner_for: [{ event_id: 'e1', session_id: 's1', kind: 'view', detail: {}, device: 'mobile', ts: '2026-12-01T10:00:00.000Z' }] } })
    h.user = 'user_a'
    const ok = await interactionsGet(get(), ctx()); expect(ok.status).toBe(200)
    const body = await ok.json(); expect(body.available).toBe(true); expect(body.rows[0]).toMatchObject({ session: 's1', kind: 'view', device: 'mobile' })
    h.user = 'user_b'
    expect((await interactionsGet(get(), ctx())).status).toBe(404)
  })
  it('says available:false (200) when events are not set up yet', async () => {
    h.db = fakeDb({ pages: [{ ...PAGE }], rpc: { landing_page_interactions_for_owner_for: Object.assign(new Error('x'), { error: { code: '42883', message: 'function does not exist' } }) } })
    h.user = 'user_a'
    const res = await interactionsGet(get(), ctx())
    expect(res.status).toBe(200); expect(await res.json()).toEqual({ available: false, rows: [] })
  })
})

describe('GET /arm: the words of one arm of a running test', () => {
  const exp = (status = 'running') => [{ id: 'e1', name: 'T', goal: 'lead', status, arms: [{ id: 'a', label: 'Original', weight: 50 }, { id: 'b', label: 'B', weight: 50, changes: { headline: 'Book in 2 minutes' } }] }]
  const get = (q: string) => armGet(new Request(`http://localhost/x?${q}`, { headers: { 'x-forwarded-for': `10.9.${Math.floor(n / 250)}.${(n++ % 250) + 1}` } }) as any, ctx())
  it('returns only that arm\'s changes; null for the original, unknown arms, a stopped test, bad ids and an unpublished page', async () => {
    h.db = fakeDb({ pages: [{ ...PAGE, config: { experiments: exp() } }] })
    expect(await (await get('exp=e1&arm=b')).json()).toEqual({ changes: { headline: 'Book in 2 minutes' } })
    for (const q of ['exp=e1&arm=a', 'exp=e1&arm=zzz', 'exp=nope&arm=b', 'exp=e1', 'exp=e1&arm=b%20x']) expect(await (await get(q)).json()).toEqual({ changes: null })
    h.db = fakeDb({ pages: [{ ...PAGE, config: { experiments: exp('stopped') } }] })
    expect(await (await get('exp=e1&arm=b')).json()).toEqual({ changes: null })
    h.db = fakeDb({ pages: [{ ...PAGE, published: false, config: { experiments: exp() } }] })
    expect(await (await get('exp=e1&arm=b')).json()).toEqual({ changes: null })
  })
})
