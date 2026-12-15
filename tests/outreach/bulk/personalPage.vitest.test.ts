import { describe, it, expect, vi } from 'vitest'
import { approvedProfileFor, planPersonalPage, createPersonalPage, attachPage, describePage, createPageMaker } from '../../../apps/video-outreach/src/lib/outreach/personalPage.js'

const prospect = { id: 'p1', firstName: 'Joe', lastName: 'Lee', company: 'Joe Plumbing', website: 'https://www.joes.example/contact' }
const rec = (over: any = {}) => ({ identity: 'joes.example', approved: { businessName: 'Joe Plumbing', service: 'Drain cleaning', product: '' }, overrides: {}, ...over })
const PAGE = { pageId: 'abcdefgh12', masterPageId: 'abcdefgh12', contactId: 'ct1234567', url: 'https://x.example/p/abcdefgh12?c=ct1234567', published: false }

describe('approvedProfileFor', () => {
  it('uses only approved or typed values and never colours, logo, pictures or contact details', () => {
    const p = approvedProfileFor(prospect, rec({ approved: { businessName: 'Joe Plumbing', service: 'Drains', product: 'Kit', offer: 'Never confirmed', phone: '555' } }), { website: 'https://joes.example', brand: { colors: [{ value: '#ff0000' }] }, contacts: [{ value: '555' }] })
    expect(p.approvedFields).toEqual(['business.name'])
    expect(p.services).toEqual([{ name: 'Drains', approved: true }])
    expect(p.products).toEqual([{ name: 'Kit', approved: true }])
    expect(p.offers).toEqual([]) // an offer with no end date and no same-day confirmation is not usable
    expect(p.assets).toEqual([]); expect(p.brand).toEqual({})
    expect(JSON.stringify(p)).not.toMatch(/ff0000|555/)
  })
})

describe('planPersonalPage', () => {
  it('needs the Review card to have approved the business facts', () => {
    const r = planPersonalPage({ prospect, rec: rec(), factsStatus: 'needs_review' })
    expect(r.ok).toBe(false); expect(r.reason).toMatch(/Approve this prospect/)
    expect(planPersonalPage({ prospect, rec: rec(), factsStatus: 'exception' }).ok).toBe(false)
  })
  it('builds a variant from approved facts when approved or knowingly overridden', () => {
    for (const st of ['approved', 'overridden']) {
      const r = planPersonalPage({ prospect, rec: rec(), factsStatus: st, extras: { video: 'https://cdn.example/v.mp4' } })
      expect(r.ok).toBe(true)
      expect(r.variant).toMatchObject({ headline: 'Joe, a video for Joe Plumbing', video: 'https://cdn.example/v.mp4' })
      expect((r.variant as any).services).toEqual([{ name: 'Drain cleaning', description: '' }])
    }
  })
  it('refuses when nothing is approved', () => {
    const r = planPersonalPage({ prospect, rec: rec({ approved: {} }), factsStatus: 'approved' })
    expect(r.ok).toBe(false); expect(r.reason).toMatch(/No approved business name/)
  })
  it('refuses a profile saved for a different business', () => {
    const r = planPersonalPage({ prospect, rec: rec({ identity: 'lee-electric.example' }), profile: { website: 'https://lee-electric.example' }, factsStatus: 'approved' })
    expect(r.ok).toBe(false); expect(r.reason).toMatch(/different business/)
    expect(r.variant).toEqual({})
  })
})

describe('createPersonalPage', () => {
  it('asks the host, keeps the page as a draft even if the host claims otherwise, and never invents a status', async () => {
    const host = vi.fn(async () => ({ ...PAGE, status: 'approved' }))
    const r: any = await createPersonalPage({ prospect, rec: rec(), factsStatus: 'approved', host, master: { pageId: 'abcdefgh12', videoUrl: 'https://cdn.example/v.mp4' }, extras: { video: 'https://cdn.example/v.mp4' } })
    expect(r.ok).toBe(true)
    expect(r.page).toMatchObject({ pageId: 'abcdefgh12', contactId: 'ct1234567', status: 'draft' })
    const sent: any = (host.mock.calls[0] as any[])[0]
    expect(sent.contact).toMatchObject({ firstname: 'Joe', company: 'Joe Plumbing' })
    expect(sent.contact.email).toBeUndefined()
    expect(sent.variant.headline).toMatch(/Joe Plumbing/)
    expect(describePage(r.page)).toMatch(/not published/)
  })
  it('reports a live master page truthfully', async () => {
    const r: any = await createPersonalPage({ prospect, rec: rec(), factsStatus: 'approved', host: async () => ({ ...PAGE, published: true }) })
    expect(r.page.status).toBe('published')
  })
  it('does not call the host when facts are not approved or the business differs', async () => {
    const host = vi.fn()
    expect((await createPersonalPage({ prospect, rec: rec(), factsStatus: 'needs_review', host })).ok).toBe(false)
    expect((await createPersonalPage({ prospect, rec: rec({ identity: 'other.example' }), factsStatus: 'approved', host })).ok).toBe(false)
    expect(host).not.toHaveBeenCalled()
  })
  it('says so when there is no host, and returns a host error as a reason', async () => {
    expect(await createPersonalPage({ prospect, rec: rec(), factsStatus: 'approved', host: null })).toMatchObject({ ok: false, reason: expect.stringMatching(/not available here/) })
    expect(await createPersonalPage({ prospect, rec: rec(), factsStatus: 'approved', host: async () => { throw new Error('Add your video first') } })).toMatchObject({ ok: false, reason: 'Add your video first' })
    expect((await createPersonalPage({ prospect, rec: rec(), factsStatus: 'approved', host: async () => ({ pageId: 'x', url: 'http://bad' }) })).ok).toBe(false)
  })
  it('passes the existing link back so an update keeps the same address', async () => {
    const host = vi.fn(async () => PAGE)
    await createPersonalPage({ prospect: { ...prospect, page: { pageId: 'abcdefgh12', contactId: 'ct1234567', url: PAGE.url } }, rec: rec(), factsStatus: 'approved', host })
    expect((host.mock.calls[0] as any[])[0].existing).toEqual({ pageId: 'abcdefgh12', contactId: 'ct1234567' })
  })
})

describe('attachPage and the shared maker', () => {
  it('sets page on one prospect only and leaves every other field', () => {
    const out = attachPage([{ id: 'p1', email: 'a@b.co', company: 'A' }, { id: 'p2' }], 'p1', { pageId: 'abcdefgh12', contactId: 'ct1234567', url: PAGE.url, status: 'draft' })
    expect(out[0]).toMatchObject({ email: 'a@b.co', company: 'A', page: { status: 'draft', pageId: 'abcdefgh12' } }); expect(out[1]).toEqual({ id: 'p2' })
  })
  it('queues calls (one master page for many prospects) and remembers the master page on the draft', async () => {
    const draft: any = { name: 'Camp', contacts: [prospect, { ...prospect, id: 'p2' }], video: { url: 'https://cdn.example/v.mp4' }, campaign: { links: [] } }
    let active = 0; let maxActive = 0; let n = 0
    const host = vi.fn(async (input: any) => { active += 1; maxActive = Math.max(maxActive, active); await new Promise((r) => setTimeout(r, 5)); active -= 1; n += 1; return { ...PAGE, contactId: `ct${n}00000`, url: `https://x.example/p/abcdefgh12?c=ct${n}00000`, masterPageId: 'abcdefgh12' } })
    const persist = vi.fn()
    const maker = createPageMaker({ getDraft: () => draft, recOf: () => rec(), profileOf: () => null, factsStatusOf: () => 'approved', host: () => host, persist })
    const [a, b]: any[] = await Promise.all([maker.make(draft.contacts[0]), maker.make(draft.contacts[1])])
    expect(a.ok && b.ok).toBe(true); expect(maxActive).toBe(1)
    expect((host.mock.calls[0] as any[])[0].masterPageId).toBe('')
    expect((host.mock.calls[1] as any[])[0].masterPageId).toBe('abcdefgh12') // the second prospect reuses the first one's master page
    expect(draft.personalPages.masterPageId).toBe('abcdefgh12')
    expect(draft.contacts.map((c: any) => c.page.status)).toEqual(['draft', 'draft'])
  })
})
