// @vitest-environment node
/* eslint-disable @typescript-eslint/no-explicit-any */
// Task 07 security: owner B can read or change NOTHING of owner A through the REAL route handlers and the REAL server data layer,
// signed-out callers get 401, public routes only touch live pages, and the public writers reject bad input.
// The database is an in-memory stand-in (no RLS): the second wall (RLS, grants) is reviewed in docs/video-pages/SCHEMA_CONTRACT.md.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({ db: null as any, user: null as string | null }))
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: h.user }) }))
vi.mock('@/lib/supabase', () => ({ createServerClient: () => h.db }))
vi.mock('@/lib/rateLimit', () => {
  const hits = new Map<string, number>()
  return {
    resolveRateLimitKey: (_u: unknown, ip?: string) => ip || 'anon',
    rateLimit: (key: string, o: { max: number }) => { const c = (hits.get(key) || 0) + 1; hits.set(key, c); return { allowed: c <= o.max, retryAfterMs: 1000 } },
    rateLimit429: () => new Response(JSON.stringify({ error: 'Too many requests' }), { status: 429 }),
  }
})

type Row = Record<string, any>
/** Small in-memory PostgREST-like client: select/eq/in/gte/order/limit, insert, update, upsert, delete, rpc, storage.signed urls. */
function memDb(seed: Record<string, Row[]>) {
  const tables: Record<string, Row[]> = Object.fromEntries(Object.entries(seed).map(([k, v]) => [k, v.map((r) => ({ ...r }))]))
  const rpcCalls: Array<[string, any]> = []; const signed: string[] = []
  const rpcData: Record<string, any> = { landing_page_stats: [{ views: 1 }], landing_page_events_by_contact: [], landing_page_interactions_for_owner_for: [], page_heat_clicks_for: [], page_heat_scroll_for: [], page_heat_watch_for: [], page_heat_by_contact_for: [] }
  const from = (name: string) => {
    tables[name] ||= []
    let op = 'select'; let payload: any = null; let opts: any = {}; const f: Array<(r: Row) => boolean> = []; let lim = Infinity
    const run = () => {
      const rows = tables[name]; const hit = rows.filter((r) => f.every((p) => p(r)))
      if (op === 'insert') { const made = [].concat(payload).map((r: Row) => ({ id: r.id ?? rows.length + 1, created_at: new Date().toISOString(), ...r })); rows.push(...made); return { data: made, error: null } }
      if (op === 'upsert') { const keys = String(opts.onConflict || 'id').split(','); for (const r of [].concat(payload) as Row[]) { const ex = rows.find((x) => keys.every((k) => x[k] === r[k])); if (ex) Object.assign(ex, r); else rows.push({ ...r }) } return { data: null, error: null } }
      if (op === 'update') { hit.forEach((r) => Object.assign(r, payload)); return { data: hit, error: null } }
      if (op === 'delete') { tables[name] = rows.filter((r) => !hit.includes(r)); return { data: null, error: null } }
      return { data: hit.slice(0, lim), error: null }
    }
    const api: any = {
      select: () => api, order: () => api, limit: (n: number) => { lim = n; return api },
      insert: (p: any) => { op = 'insert'; payload = p; return api }, upsert: (p: any, o: any) => { op = 'upsert'; payload = p; opts = o || {}; return api },
      update: (p: any) => { op = 'update'; payload = p; return api }, delete: () => { op = 'delete'; return api },
      eq: (k: string, v: any) => { f.push((r) => r[k] === v); return api }, neq: (k: string, v: any) => { f.push((r) => r[k] !== v); return api },
      in: (k: string, v: any[]) => { f.push((r) => v.includes(r[k])); return api }, gte: (k: string, v: any) => { f.push((r) => String(r[k]) >= v); return api },
      ilike: () => api, is: () => api,
      maybeSingle: () => Promise.resolve({ data: run().data?.[0] || null, error: null }),
      single: () => { const d = run().data?.[0]; return Promise.resolve(d ? { data: d, error: null } : { data: null, error: { code: 'PGRST116', message: 'no rows' } }) },
      then: (res: any, rej: any) => Promise.resolve(run()).then(res, rej),
    }
    return api
  }
  return {
    tables, rpcCalls, signed, from,
    // rate_limit_check (the shared limiter) is not a data write: no answer here makes the routes use the in-memory fallback
    rpc: async (fn: string, args: any) => { if (fn !== 'rate_limit_check') rpcCalls.push([fn, args]); return { data: rpcData[fn] ?? [], error: null } },
    storage: { from: () => ({ createSignedUrl: async (p: string) => { signed.push(p); return { data: { signedUrl: `https://signed.test/${p}` }, error: null } }, list: async () => ({ data: [], error: null }), remove: async () => ({ error: null }), upload: async () => ({ error: null }) }) },
  }
}

const A = 'user_A'; const B = 'user_B'
const PAGE = 'pageAAAA01'; const LIVE = 'pageLive001'; const DRAFT = 'pageDraft01'
const CONTACT = 'contactA0001'; const OTHER_CONTACT = 'contactA0002'
const VERSION = '11111111-1111-4111-8111-111111111111'
const puck = { content: [{ type: 'TextBlock', props: { id: 'T1', title: 'Hello', text: 'Words' } }], root: { props: {} }, zones: {} }
const pageRow = (over: Row = {}) => ({ id: PAGE, clerk_user_id: A, title: 'A secret title', video_url: 'https://cdn.test/a.mp4', poster_url: null, duration: null, source: {}, config: { businessProfile: { name: 'A Private Co' } }, published: false, view_count: 0, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', ...over })
const seed = () => ({
  landing_pages: [pageRow(), pageRow({ id: LIVE, published: true, title: 'Live', config: { puck } }), pageRow({ id: DRAFT, published: false, title: 'Draft', config: { puck } })],
  landing_page_contacts: [
    { id: CONTACT, page_id: PAGE, clerk_user_id: A, fields: { firstname: 'Maya', email: 'maya-private@example.com' }, created_at: '2026-01-01T00:00:00Z' },
    { id: OTHER_CONTACT, page_id: LIVE, clerk_user_id: A, fields: { firstname: 'Omar', email: 'omar-private@example.com', linkRevoked: true }, created_at: '2026-01-01T00:00:00Z' },
  ],
  landing_page_leads: [{ id: 7, page_id: PAGE, contact_id: CONTACT, data: { EMAIL: 'lead@example.com', 'reply-video': `${PAGE}/x.webm` }, kind: 'lead-form', created_at: '2026-01-02T00:00:00Z', reply_review: null }],
  landing_page_drafts: [{ page_id: PAGE, clerk_user_id: A, puck, title: 'A draft', base_updated_at: '', updated_at: '2026-01-01T00:00:00Z' }],
  landing_page_versions: [{ id: VERSION, page_id: PAGE, clerk_user_id: A, label: 'v1', title: 'A version', puck, created_at: '2026-01-01T00:00:00Z' }],
  landing_page_library_items: [{ clerk_user_id: A, kind: 'section', item_id: 'sec-A-1', name: 'A section', version: 1, saved_at: '2026-01-01T00:00:00Z', data: { id: 'sec-A-1', name: 'A section' } }],
  landing_page_form_settings: [{ page_id: PAGE, clerk_user_id: A, settings: { webhookEnabled: true, webhook: 'https://hooks.example.com/secret' } }],
  landing_page_interactions: [{ page_id: PAGE, session_id: 'sessionAAA1', kind: 'view', ts: '2026-01-02T00:00:00Z' }],
})

let ip = 0
const req = (method: string, body?: unknown, url = 'http://localhost/api/x') => new NextRequest(url, { method, headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.9.${Math.floor(ip / 250)}.${(ip++ % 250) + 1}` }, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) }) as any
const ctx = (id = PAGE, extra: Row = {}) => ({ params: Promise.resolve({ id, ...extra }) })
const snapshot = () => JSON.stringify(h.db.tables)

const R = {
  pages: () => import('../../../../app/api/landing-pages/route'),
  page: () => import('../../../../app/api/landing-pages/[id]/route'),
  draft: () => import('../../../../app/api/landing-pages/[id]/draft/route'),
  versions: () => import('../../../../app/api/landing-pages/[id]/versions/route'),
  version: () => import('../../../../app/api/landing-pages/[id]/versions/[versionId]/route'),
  contacts: () => import('../../../../app/api/landing-pages/[id]/contacts/route'),
  contactStats: () => import('../../../../app/api/landing-pages/[id]/contacts/stats/route'),
  revoke: () => import('../../../../app/api/landing-pages/[id]/contacts/[contactId]/revoke/route'),
  variant: () => import('../../../../app/api/landing-pages/[id]/contacts/[contactId]/variant/route'),
  leads: () => import('../../../../app/api/landing-pages/[id]/leads/route'),
  stats: () => import('../../../../app/api/landing-pages/[id]/stats/route'),
  interactions: () => import('../../../../app/api/landing-pages/[id]/interactions/route'),
  heat: () => import('../../../../app/api/landing-pages/[id]/heat/route'),
  response: () => import('../../../../app/api/landing-pages/[id]/response/route'),
  settings: () => import('../../../../app/api/landing-pages/[id]/form-settings/route'),
  deliveries: () => import('../../../../app/api/landing-pages/[id]/form-settings/deliveries/route'),
  library: () => import('../../../../app/api/landing-pages/library/route'),
  events: () => import('../../../../app/api/landing-pages/[id]/events/route'),
}

/** Every owner call: [label, run]. Each takes the page A owns. */
const ownerCalls: Array<[string, () => Promise<Response>]> = [
  ['GET page', async () => (await R.page()).GET(req('GET'), ctx())],
  ['PATCH page (title)', async () => (await R.page()).PATCH(req('PATCH', { title: 'HACKED' }), ctx())],
  ['PATCH page (publish)', async () => (await R.page()).PATCH(req('PATCH', { published: true }), ctx())],
  ['PATCH page (unpublish live)', async () => (await R.page()).PATCH(req('PATCH', { published: false }), ctx(LIVE))],
  ['DELETE page', async () => (await R.page()).DELETE(req('DELETE'), ctx())],
  ['GET draft', async () => (await R.draft()).GET(req('GET'), ctx())],
  ['PUT draft', async () => (await R.draft()).PUT(req('PUT', { puck, title: 'x' }), ctx())],
  ['DELETE draft', async () => (await R.draft()).DELETE(req('DELETE'), ctx())],
  ['GET versions', async () => (await R.versions()).GET(req('GET'), ctx())],
  ['POST version', async () => (await R.versions()).POST(req('POST', { puck, title: 'x', label: 'x' }), ctx())],
  ['GET version', async () => (await R.version()).GET(req('GET'), ctx(PAGE, { versionId: VERSION }))],
  ['DELETE version', async () => (await R.version()).DELETE(req('DELETE'), ctx(PAGE, { versionId: VERSION }))],
  ['GET contacts (list / export source)', async () => (await R.contacts()).GET(req('GET'), ctx())],
  ['POST contacts (create)', async () => (await R.contacts()).POST(req('POST', { contacts: [{ fields: { firstname: 'Evil' } }] }), ctx())],
  ['DELETE contact', async () => (await R.contacts()).DELETE(req('DELETE', undefined, `http://localhost/x?contactId=${CONTACT}`), ctx())],
  ['GET contact stats', async () => (await R.contactStats()).GET(req('GET'), ctx())],
  ['POST revoke link (disable)', async () => (await R.revoke()).POST(req('POST'), ctx(PAGE, { contactId: CONTACT }))],
  ['DELETE revoke (restore)', async () => (await R.revoke()).DELETE(req('DELETE'), ctx(PAGE, { contactId: CONTACT }))],
  ['PUT contact variant (regenerate)', async () => (await R.variant()).PUT(req('PUT', { variant: { headline: 'Hacked' } }), ctx(PAGE, { contactId: CONTACT }))],
  ['DELETE contact variant', async () => (await R.variant()).DELETE(req('DELETE'), ctx(PAGE, { contactId: CONTACT }))],
  ['GET leads (list / export source)', async () => (await R.leads()).GET(req('GET'), ctx())],
  ['PATCH lead status', async () => (await R.leads()).PATCH(req('PATCH', { leadId: 7, review: 'approved' }), ctx())],
  ['GET stats', async () => (await R.stats()).GET(req('GET'), ctx())],
  ['GET interactions (analytics)', async () => (await R.interactions()).GET(req('GET'), ctx())],
  ['GET heat', async () => (await R.heat()).GET(req('GET', undefined, 'http://localhost/x?days=30'), ctx())],
  ['GET video response (signed url)', async () => (await R.response()).GET(req('GET', undefined, `http://localhost/x?path=${PAGE}/x.webm`), ctx())],
  ['GET form settings', async () => (await R.settings()).GET(req('GET'), ctx())],
  ['PUT form settings', async () => (await R.settings()).PUT(req('PUT', { webhookEnabled: true, webhook: 'https://evil.example.com/x' }), ctx())],
  ['GET deliveries', async () => (await R.deliveries()).GET(req('GET'), ctx())],
]

beforeEach(() => { h.db = memDb(seed()); h.user = null })

describe('signed out: every owner route answers 401 and touches nothing', () => {
  for (const [label, run] of ownerCalls) {
    it(label, async () => {
      const before = snapshot()
      const res = await run()
      expect(res.status).toBe(401)
      expect(snapshot()).toBe(before)
      expect(h.db.rpcCalls).toHaveLength(0)
    })
  }
  it('list pages, create page, library list / save / delete', async () => {
    expect((await (await R.pages()).GET(req('GET'))).status).toBe(401)
    expect((await (await R.pages()).POST(req('POST', { videoUrl: 'https://cdn.test/v.mp4' }))).status).toBe(401)
    expect((await (await R.library()).GET()).status).toBe(401)
    expect((await (await R.library()).PUT(req('PUT', { kind: 'section', item: {} }))).status).toBe(401)
    expect((await (await R.library()).DELETE(req('DELETE', undefined, 'http://localhost/x?kind=section&id=sec-A-1'))).status).toBe(401)
  })
})

describe('owner B cannot read or change what owner A owns', () => {
  for (const [label, run] of ownerCalls) {
    it(`${label}: 404 and no change, no analytics query, no signed url`, async () => {
      h.user = B
      const before = snapshot()
      const res = await run()
      expect(res.status).toBe(404)
      const text = await res.text()
      for (const secret of ['A secret title', 'A Private Co', 'maya-private', 'lead@example.com', 'hooks.example.com', 'A draft', 'A version']) expect(text).not.toContain(secret)
      expect(snapshot()).toBe(before)
      expect(h.db.rpcCalls).toHaveLength(0)
      expect(h.db.signed).toHaveLength(0)
    })
  }
  it('B lists only B pages (A pages never appear) and A still sees all of theirs', async () => {
    h.user = B
    expect((await (await (await R.pages()).GET(req('GET'))).json()).pages).toEqual([])
    h.user = A
    expect((await (await (await R.pages()).GET(req('GET'))).json()).pages).toHaveLength(3)
  })
  it('B saved library never lists or deletes A items', async () => {
    h.user = B
    const out = await (await (await R.library()).GET()).json()
    expect(JSON.stringify(out)).not.toContain('A section')
    await (await R.library()).DELETE(req('DELETE', undefined, 'http://localhost/x?kind=section&id=sec-A-1'))
    expect(h.db.tables.landing_page_library_items).toHaveLength(1)
    await (await R.library()).PUT(req('PUT', { kind: 'section', item: { id: 'sec-A-1', name: 'B takes over', version: 1, savedAt: Date.now(), data: {} } }))
    expect(h.db.tables.landing_page_library_items.find((r: Row) => r.clerk_user_id === A)?.name).toBe('A section')
  })
  it('B cannot move a lead review by naming A\'s lead id on a page B owns', async () => {
    h.db.tables.landing_pages.push(pageRow({ id: 'pageBBBB01', clerk_user_id: B }))
    h.user = B
    const res = await (await R.leads()).PATCH(req('PATCH', { leadId: 7, review: 'approved' }), ctx('pageBBBB01'))
    expect(res.status).toBe(404)
    expect(h.db.tables.landing_page_leads[0].reply_review).toBeNull()
  })
  it('B cannot read A\'s reply video by naming A\'s file under B\'s own page', async () => {
    h.db.tables.landing_pages.push(pageRow({ id: 'pageBBBB01', clerk_user_id: B }))
    h.user = B
    const res = await (await R.response()).GET(req('GET', undefined, `http://localhost/x?path=${PAGE}/x.webm`), ctx('pageBBBB01'))
    expect(res.status).toBe(400)
    expect(h.db.signed).toHaveLength(0)
  })
  it('the owner is never taken from the body: a clerk_user_id in a page patch is ignored', async () => {
    h.user = A
    await (await R.page()).PATCH(req('PATCH', { title: 'Mine', clerk_user_id: B }), ctx())
    expect(h.db.tables.landing_pages.find((r: Row) => r.id === PAGE)).toMatchObject({ title: 'Mine', clerk_user_id: A })
  })
  it('control: A can use each of these routes (the 404s above are about the owner, not a broken fixture)', async () => {
    h.user = A
    for (const [label, run] of ownerCalls.filter(([l]) => /^(GET (page|draft|versions|contacts|contact stats|leads|stats|interactions|heat|form settings|deliveries))/.test(l))) {
      const res = await run()
      expect([label, res.status]).toEqual([label, 200])
    }
  })
})

describe('public routes: unpublished, unknown and closed pages record nothing and expose nothing', () => {
  const post = async (id: string, body: unknown) => (await R.events()).POST(req('POST', body), ctx(id))
  const batch = (extra: Row = {}) => ({ session: 'sess12345678', events: [{ kind: 'view', eventId: 'evt1abcdef' }], ...extra })
  it('an event for an unpublished page is accepted by the route but never reaches the database', async () => {
    await post(PAGE, { kind: 'view' }); await post(PAGE, batch())
    await post('nopage12345', { kind: 'view' }); await post('nopage12345', batch())
    expect(h.db.rpcCalls).toHaveLength(0)
  })
  it('a live page stores a batch and a single event; a made-up contact id is not stored', async () => {
    expect((await post(LIVE, batch({ contactId: 'madeUpContact1' }))).status).toBe(200)
    expect(h.db.rpcCalls.map((c: any) => c[0])).toEqual(['record_page_interaction'])
    expect(h.db.rpcCalls[0][1].p_contact_id).toBeNull()
  })
  it('malformed JSON, arrays, oversized bodies, unknown kinds and a forged lead are refused', async () => {
    expect((await post(LIVE, 'not json')).status).toBe(400)
    expect((await post(LIVE, '[1,2]')).status).toBe(400)
    expect((await post(LIVE, { kind: 'view', pad: 'x'.repeat(2100) })).status).toBe(400)
    expect((await post(LIVE, batch({ pad: 'x'.repeat(13_000) }))).status).toBe(400)
    expect((await post(LIVE, { kind: 'hack' })).status).toBe(400)
    expect((await post(LIVE, { kind: 'lead' })).status).toBe(400)
    expect((await post(LIVE, { session: 'bad session!', events: [{ kind: 'view' }] })).status).toBe(400)
    expect((await post(LIVE, { session: 'sess12345678', events: [{ kind: 'lead' }, { kind: 'booking_confirmed' }, { kind: 'purchase_confirmed' }] })).status).toBe(400)
    expect(h.db.rpcCalls).toHaveLength(0)
  })
  it('an event flood from one address is rate limited (429)', async () => {
    const same = () => new Request('http://localhost/x', { method: 'POST', headers: { 'x-forwarded-for': '198.51.100.9' }, body: JSON.stringify({ kind: 'view' }) }) as any
    const codes: number[] = []
    for (let i = 0; i < 95; i += 1) codes.push((await (await R.events()).POST(same(), ctx(LIVE))).status)
    expect(codes.at(-1)).toBe(429)
    expect(codes.filter((c) => c === 200).length).toBeLessThanOrEqual(90)
  })
  it('heat samples: unpublished, unknown and scheduled / ended pages record nothing; a made-up contact id is dropped', async () => {
    const { POST } = await R.heat()
    const body = { session: 'sess12345678', events: [{ t: 'click', x: 1, y: 2 }] }
    await POST(req('POST', body), ctx(PAGE)); await POST(req('POST', body), ctx('nopage12345'))
    expect(h.db.rpcCalls).toHaveLength(0)
    h.db.tables.landing_pages.push(pageRow({ id: 'pageSched01', published: true, config: { publish: { publishAt: new Date(Date.now() + 86_400_000).toISOString() } } }))
    h.db.tables.landing_pages.push(pageRow({ id: 'pageEnded01', published: true, config: { publish: { expiresAt: new Date(Date.now() - 86_400_000).toISOString() } } }))
    h.db.tables.landing_pages.push(pageRow({ id: 'pagePriv001', published: true, config: { publish: { visibility: 'private' } } }))
    for (const id of ['pageSched01', 'pageEnded01', 'pagePriv001']) await POST(req('POST', body), ctx(id))
    expect(h.db.rpcCalls).toHaveLength(0)
    expect((await POST(req('POST', { ...body, contactId: 'madeUpContact1' }), ctx(LIVE))).status).toBe(200)
    expect(h.db.rpcCalls).toHaveLength(1)
    expect(h.db.rpcCalls[0][1].p_contact_id).toBeNull()
  })
  it('a lead for an unpublished page is a 404 and stores nothing', async () => {
    const { POST } = await import('../../../../app/api/landing-pages/[id]/lead/route')
    const before = h.db.tables.landing_page_leads.length
    expect((await POST(req('POST', { data: { EMAIL: 'x@example.com' } }), ctx(PAGE))).status).toBe(404)
    expect(h.db.tables.landing_page_leads.length).toBe(before)
  })
  it('the A/B arm route returns nothing for an unpublished page', async () => {
    const { GET } = await import('../../../../app/api/landing-pages/[id]/arm/route')
    expect(await (await GET(req('GET', undefined, 'http://localhost/x?exp=e1&arm=a'), ctx(PAGE))).json()).toEqual({ changes: null })
  })
})

describe('public page read: only live pages, never the owner, the profile or contact e-mails', () => {
  it('an unpublished page and a made-up slug are not found; a live page row has no owner id and no business profile', async () => {
    const { getPublishedPage } = await import('../server/pages.js')
    expect(await getPublishedPage(h.db, PAGE)).toBeNull()
    expect(await getPublishedPage(h.db, 'nopage12345')).toBeNull()
    h.db.tables.landing_pages.find((r: Row) => r.id === LIVE).config.businessProfile = { name: 'Secret Co', email: 'owner@example.com' }
    const live = await getPublishedPage(h.db, LIVE)
    expect(live).toBeTruthy()
    const { PUBLIC_COLUMNS } = await import('../server/pages.js')
    expect(PUBLIC_COLUMNS).not.toMatch(/clerk_user_id/)            // the owner column is never selected for a public read (the stand-in returns whole rows, so check the column list)
    const text = JSON.stringify(live)
    expect(text).not.toContain('Secret Co'); expect(text).not.toContain('owner@example.com')
  })
  it('a personal link shows only that contact\'s allow-listed tokens (never e-mail), a revoked link shows none, a contact of another page shows none', async () => {
    const { resolvePublicContact } = await import('../server/contactVariant.js')
    h.db.tables.landing_pages.find((r: Row) => r.id === LIVE).config.puck = puck
    h.db.tables.landing_page_contacts.push({ id: 'contactLive01', page_id: LIVE, clerk_user_id: A, fields: { firstname: 'Ada', email: 'ada-private@example.com', notes: 'PRIVATE NOTE' }, created_at: '2026-01-01T00:00:00Z' })
    const ok = await resolvePublicContact(h.db, LIVE, 'contactLive01')
    expect(ok.tokens.firstname).toBe('Ada')
    expect(JSON.stringify(ok)).not.toMatch(/ada-private|PRIVATE NOTE/)
    expect(await resolvePublicContact(h.db, LIVE, OTHER_CONTACT)).toEqual({ tokens: {}, variant: null })          // revoked: generic page
    expect(await resolvePublicContact(h.db, LIVE, 'contactLive99')).toEqual({ tokens: {}, variant: null })        // guessed id
    expect(await resolvePublicContact(h.db, LIVE, CONTACT)).toEqual({ tokens: {}, variant: null })                // a contact of ANOTHER page
    expect(await resolvePublicContact(h.db, PAGE, CONTACT)).toEqual({ tokens: {}, variant: null })                // unpublished page
  })
})
