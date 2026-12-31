// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { renderEngagementCard, renderBulkCard } from '../../../apps/video-outreach/src/components/outreach/CampaignInsights.js'
import { renderPersonalPagesCard } from '../../../apps/video-outreach/src/components/outreach/PersonalPages.js'
import { createInsightsGlue } from '../../../apps/video-outreach/src/components/outreach/BulkAndPages.js'
import { hostHook } from '../../../apps/video-outreach/src/lib/outreach/hostBridge.js'

const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, removeItem: (k: string) => { m.delete(k) } } }
const txt = (n: Element) => n.textContent || ''
const btnBy = (root: Element, re: RegExp) => [...root.querySelectorAll('button')].find((b) => re.test(b.textContent || '')) as HTMLButtonElement | undefined

describe('host bridge', () => {
  it('finds a hook on the window or its parent, and returns null when absent', () => {
    const parent: any = { __ovX: () => 1 }; const win: any = { parent }
    expect(hostHook('__ovX', win)!()).toBe(1); expect(hostHook('__ovY', win)).toBeNull()
    const own: any = { __ovX: () => 2 }; own.parent = own; expect(hostHook('__ovX', own)!()).toBe(2)
  })
})

describe('personal pages card hint', () => {
  const contacts = [{ id: 'a', firstName: 'Ann' }]
  const hint = (kind: any) => txt(renderPersonalPagesCard({ contacts, available: true, busy: new Set<string>(), messages: {}, factsStatusOf: () => 'needs_review', factsHintOf: () => kind, create: vi.fn() }) as any)
  it('sends the owner to Research when facts were never decided, and to the Review card after a withdrawal or refresh', () => {
    expect(hint('research')).toMatch(/approve or type the business name in Research/)
    const f = hint('research-first'); expect(f).toMatch(/research this prospect first, then approve or type the business name/); expect(f).not.toMatch(/approve Business facts in the Review card/)
    const r = hint('review'); expect(r).toMatch(/approve Business facts in the Review card/); expect(r).not.toMatch(/business name in Research/)
  })
})

describe('personal pages card', () => {
  const contacts = [{ id: 'a', firstName: 'Ann', company: 'Ann Co' }, { id: 'b', firstName: 'Bo', page: { pageId: 'abcdefgh12', contactId: 'ct1234', url: 'https://x.example/p/abcdefgh12?c=ct1234', status: 'draft' } }]
  const base = { contacts, available: true, busy: new Set<string>(), messages: {}, factsStatusOf: (c: any) => (c.id === 'a' ? 'needs_review' : 'approved') }
  it('has a button per prospect, disabled until the facts are approved, and says the page is a draft', () => {
    const create = vi.fn(); const card = renderPersonalPagesCard({ ...base, create })
    expect(txt(card)).toMatch(/saved as a draft: nothing is published or sent/)
    const a = card.querySelector('[data-create-personal-page="a"]') as HTMLButtonElement; const b = card.querySelector('[data-create-personal-page="b"]') as HTMLButtonElement
    expect(a.disabled).toBe(true); expect(txt(card)).toMatch(/Facts not approved yet/)
    expect(b.disabled).toBe(false); expect(b.textContent).toBe('Update personal page'); expect(txt(card)).toMatch(/Draft personal page \(not published\)/)
    b.click(); expect(create).toHaveBeenCalledWith(contacts[1])
  })
  it('is disabled with a reason when the host cannot make pages, and shows a result message', () => {
    const card = renderPersonalPagesCard({ ...base, available: false, unavailableReason: 'Personal pages are not available: nope', messages: { b: { ok: false, text: 'Add your video first' } }, create: vi.fn() })
    expect(txt(card)).toMatch(/not available: nope/); expect((card.querySelector('[data-create-personal-page="b"]') as HTMLButtonElement).disabled).toBe(true)
    expect(txt(card.querySelector('[data-personal-page-message="b"]')!)).toBe('Add your video first')
  })
})

describe('readiness card run buttons', () => {
  const contacts = [{ id: 'a', firstName: 'Ann' }, { id: 'b', firstName: 'Bo' }]
  const mk = (snapshot: any, extra: any = {}) => {
    const actions = { start: vi.fn(), continueRun: vi.fn(), cancel: vi.fn(), retry: vi.fn(), raise: vi.fn() }
    const card = renderBulkCard({ draft: {}, contacts, links: [], stage: 30, setStage: vi.fn(), downloadText: vi.fn(), bulk: { snapshot, actions, options: { thumbnails: true, pages: false }, setOption: vi.fn(), pagesReason: '', ...extra } })
    return { card, actions }
  }
  const snap = (o: any = {}) => ({ run: null, running: false, interrupted: false, counts: null, canStart: true, canContinue: false, canRetry: false, canCancel: false, canRaise: false, nextStage: null, ...o })
  it('Start passes the chosen stage; says that nothing is sent, published or paid for', () => {
    const { card, actions } = mk(snap())
    expect(txt(card)).toMatch(/Nothing is sent, published or paid for/); btnBy(card, /^Start \(2\)/)!.click(); expect(actions.start).toHaveBeenCalledWith(30)
    expect(btnBy(card, /Continue|Cancel|Retry/)).toBeUndefined()
  })
  it('shows Cancel while running, and Continue / Retry / next stage when they apply', () => {
    const run = { state: 'running', items: [], deferred: [] }
    expect(mk(snap({ run, running: true, canStart: false, canCancel: true, counts: { total: 2, done: 1, failed: 0, running: 1, cancelled: 0, deferred: 0 } })).card.querySelector('[data-bulk-cancel]')).toBeTruthy()
    const f = mk(snap({ run: { state: 'complete', items: [{ id: 'b', status: 'failed', error: 'Page: facts not approved' }], deferred: ['c'] }, counts: { total: 2, done: 1, failed: 1, running: 0, cancelled: 0, deferred: 1 }, canRetry: true, canRaise: true, nextStage: 100, canContinue: true, interrupted: true }), { nameOf: (id: string) => `Name ${id}` })
    expect(txt(f.card)).toMatch(/interrupted/); expect(txt(f.card.querySelector('[data-bulk-failures]')!)).toBe('Name b: Page: facts not approved')
    btnBy(f.card, /^Continue/)!.click(); btnBy(f.card, /^Retry failed \(1\)/)!.click(); btnBy(f.card, /next stage \(up to 100\)/)!.click(); btnBy(f.card, /^Start over/)!.click()
    expect(f.actions.continueRun).toHaveBeenCalled(); expect(f.actions.retry).toHaveBeenCalled(); expect(f.actions.raise).toHaveBeenCalled(); expect(f.actions.start).toHaveBeenCalled()
  })
  it('disables the page option with the reason when the host cannot make pages', () => {
    const { card } = mk(snap(), { pagesReason: 'the Video Pages tools are not available here, so no pages can be made.' })
    expect((card.querySelector('[data-bulk-option="pages"]') as HTMLInputElement).disabled).toBe(true); expect(txt(card)).toMatch(/Personal pages: the Video Pages tools are not available/)
  })
})

describe('visit events in the engagement card', () => {
  const contacts = [{ id: 'c1', firstName: 'Ann', page: { pageId: 'abcdefgh12', contactId: 'ct1234', url: 'https://a.example/p/abcdefgh12?c=ct1234' } }]
  const links = [{ contactId: 'c1', link: 'https://w/1', name: 'Ann' }]
  const card = (interactions: any, load = vi.fn()) => renderEngagementCard({ links, contacts, byContact: {}, interactions, loadInteractions: load, downloadText: vi.fn(), rerender: vi.fn() })
  it('says "not available yet" instead of faking numbers when the host cannot read them', () => {
    const c = card({ status: 'unavailable', events: [], reason: 'this version of the app has no way to read page visit events.' })
    expect(txt(c.querySelector('[data-outreach-interactions]')!)).toMatch(/Not available yet: this version of the app/); expect(btnBy(c, /Read visit events/)).toBeUndefined()
  })
  it('reads events on request and feeds scroll depth and booking clicks into the scores', () => {
    const load = vi.fn(); const idle = card({ status: 'idle', events: [] }, load); btnBy(idle, /Read visit events/)!.click(); expect(load).toHaveBeenCalledWith(['abcdefgh12'])
    const ready = card({ status: 'ready', events: [{ eventId: 'e1', session: 's1', kind: 'view', ts: 1, contactId: 'ct1234' }, { eventId: 'e2', session: 's1', kind: 'scroll_75', ts: 2, contactId: 'ct1234' }, { eventId: 'e3', session: 's1', kind: 'booking_click', ts: 3, contactId: 'ct1234' }, { eventId: 'e4', session: 's2', kind: 'scroll_100', ts: 4, contactId: 'ct1234', optedOut: true }] })
    expect(txt(ready.querySelector('[data-engagement-row="c1"]')!)).toMatch(/Clicked to book.*Scrolled most of the page|Scrolled most of the page.*Clicked to book/)
    expect(txt(ready)).toMatch(/4 visit events read/); expect(txt(ready)).toMatch(/Product and service clicks are not told apart yet/)
  })
})

describe('insights glue (host hooks, personal page, bulk run, events)', () => {
  const mkDraft = () => ({
    name: 'Camp', video: { url: 'https://cdn.example/v.mp4', duration: 10 }, cta: {}, campaign: { id: 'camp1', url: 'https://w.example/watch/abcdefgh', links: [{ contactId: 'a', link: 'https://w/a' }] },
    contacts: [{ id: 'a', firstName: 'Ann', company: 'Ann Co', website: 'https://ann.example' }], research: { a: { identity: 'ann.example', approved: { businessName: 'Ann Co', service: 'Taxes' }, overrides: {} } },
  }) as any
  const glueFor = (draft: any, win: any, status = 'approved') => {
    const rerender = vi.fn()
    const glue = createInsightsGlue({ getDraft: () => draft, persist: vi.fn(), rerender, research: { runner: { profileOf: () => null } }, review: { factsStatusOf: () => status }, userId: () => 'u1', win, storage: memory() as any })
    return { glue, rerender }
  }
  it('the button asks the host window and stores a draft page link on the prospect', async () => {
    const host = vi.fn(async () => ({ pageId: 'abcdefgh12', masterPageId: 'abcdefgh12', contactId: 'ct1234567', url: 'https://x.example/p/abcdefgh12?c=ct1234567', published: false }))
    const draft = mkDraft(); const win: any = { __ovCreatePersonalPage: host }; win.parent = win
    const { glue } = glueFor(draft, win)
    const card = () => glue.pagesCard()
    ;(card().querySelector('[data-create-personal-page="a"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(draft.contacts[0].page).toBeTruthy())
    expect(draft.contacts[0].page).toMatchObject({ pageId: 'abcdefgh12', contactId: 'ct1234567', status: 'draft' })
    expect((host.mock.calls[0] as any[])[0].variant.headline).toMatch(/Ann Co/)
    expect(txt(card().querySelector('[data-personal-page-message="a"]')!)).toMatch(/Draft page saved\. It is not published/)
  })
  it('without a host the card is disabled and says why; the bulk page option is off', () => {
    const win: any = {}; win.parent = win
    const { glue } = glueFor(mkDraft(), win)
    expect((glue.pagesCard().querySelector('[data-create-personal-page="a"]') as HTMLButtonElement).disabled).toBe(true)
    expect(glue.bulk().pagesReason).toMatch(/not available here/)
    expect(glue.interactions().interactions).toMatchObject({ status: 'unavailable' })
  })
  it('Start in the bulk run prepares prospects and makes draft pages when chosen, with no host call for unapproved ones', async () => {
    const host = vi.fn(async () => ({ pageId: 'abcdefgh12', contactId: 'ct1234567', url: 'https://x.example/p/abcdefgh12?c=ct1234567', published: false }))
    const draft = mkDraft(); const win: any = { __ovCreatePersonalPage: host }; win.parent = win
    const { glue } = glueFor(draft, win)
    glue.bulk().setOption('thumbnails', false); glue.bulk().setOption('pages', true)
    await glue.bulk().actions.start(30)
    const s = glue.bulk().snapshot
    expect(s.counts).toMatchObject({ done: 1, failed: 0 }); expect(draft.prepared.a).toBeTruthy(); expect(draft.contacts[0].page.status).toBe('draft')
    const none = glueFor(mkDraft(), win, 'needs_review'); none.glue.bulk().setOption('pages', true)
    host.mockClear(); await none.glue.bulk().actions.start(30)
    expect(none.glue.bulk().snapshot.counts).toMatchObject({ failed: 1 }); expect(host).not.toHaveBeenCalled()
  })
  it('reads visit events through the host, and reports a table that is not set up', async () => {
    const ev = vi.fn(async () => ({ available: true, rows: [{ kind: 'scroll_75' }] }))
    const win: any = { __ovPageInteractions: ev }; win.parent = win
    const { glue } = glueFor(mkDraft(), win)
    await glue.interactions().loadInteractions(['abcdefgh12'])
    expect(glue.interactions().interactions).toMatchObject({ status: 'ready', events: [{ kind: 'scroll_75' }] }); expect(ev).toHaveBeenCalledWith('abcdefgh12', 30)
    win.__ovPageInteractions = async () => ({ available: false, rows: [] })
    await glue.interactions().loadInteractions(['abcdefgh12'])
    expect(glue.interactions().interactions).toMatchObject({ status: 'unavailable', reason: expect.stringMatching(/not set up/) })
  })
})
