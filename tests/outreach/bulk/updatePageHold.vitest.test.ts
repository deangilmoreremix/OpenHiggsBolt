/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment jsdom
// VO-10 gap fix: the per-prospect "Update personal page" button must fail closed like Publish and "Make draft pages": on a live campaign page the
// updated prospect's link is switched off (generic page) until a person ticks its page again. Hooks are fakes (no database, nothing is sent or paid).
import { describe, it, expect, vi } from 'vitest'
import { createInsightsGlue } from '../../../apps/video-outreach/src/components/outreach/BulkAndPages.js'
import { reviewEntryAfterBuild } from '../../../apps/video-outreach/src/lib/outreach/pageShare.js'

const PAGE = 'abcdefgh12'
const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, removeItem: (k: string) => { m.delete(k) } } }
const txt = (n: Element) => n.textContent || ''

function setup({ live = true, failHold = false } = {}) {
  const thumb = (i: number) => `https://cdn.example/t${i}.jpg`
  const draft: any = {
    name: 'Camp', video: { url: 'https://cdn.example/v.mp4', duration: 10 }, cta: {}, hostPage: { id: PAGE, published: live }, personalPages: { masterPageId: PAGE },
    campaign: { id: 'camp1', url: 'https://w.example/watch/abcdefgh', links: [0, 1].map((i) => ({ contactId: `c${i}`, link: `https://w/${i}`, stillUrl: thumb(i) })) },
    contacts: [0, 1].map((i) => ({ id: `c${i}`, firstName: `P${i}`, company: `Co${i}`, website: `https://p${i}.example`, page: { pageId: PAGE, contactId: `ct${i}000000`, url: `https://x.example/p/${PAGE}?c=ct${i}000000`, status: live ? 'published' : 'draft' } })),
    research: Object.fromEntries([0, 1].map((i) => [`c${i}`, { identity: `p${i}.example`, approved: { businessName: `Co${i}`, service: 'Taxes' }, overrides: {} }])),
    // both pages were ticked before
    pageReview: Object.fromEntries([0, 1].map((i) => [`c${i}`, { ...reviewEntryAfterBuild(null, { transfer: { included: ['business name'], omitted: [] }, thumbnailUrl: thumb(i), now: 1 }), approvedAt: 'x' }])),
  }
  const create = vi.fn(async (input: any) => ({ pageId: PAGE, masterPageId: PAGE, contactId: input.existing?.contactId || 'ctnew00000', url: `https://x.example/p/${PAGE}?c=${input.existing?.contactId}`, published: live }))
  const hold = vi.fn(async (_id: string, i: any) => {
    if (failHold) return { done: [], failed: [{ contactId: (i.revoke || [])[0], message: 'network' }] }
    return { done: [...(i.revoke || []).map((contactId: string) => ({ contactId, held: true })), ...(i.restore || []).map((contactId: string) => ({ contactId, held: false }))], failed: [] }
  })
  const win: any = { __ovCreatePersonalPage: create, __ovHoldPersonalLinks: hold }; win.parent = win
  const glue = createInsightsGlue({ getDraft: () => draft, persist: vi.fn(), rerender: vi.fn(), research: { runner: { profileOf: () => null } }, review: { factsStatusOf: () => 'approved' }, userId: () => 'u1', win, storage: memory() as any })
  return { draft, glue, create, hold }
}
const click = (glue: any, id: string) => (glue.pagesCard().querySelector(`[data-create-personal-page="${id}"]`) as HTMLButtonElement).click()

describe('Update personal page holds the link on a live campaign page', () => {
  it('an update that changes the facts (tick is lost) switches that prospect\u2019s link off at once; the other ticked prospect stays on', async () => {
    const s = setup()
    // new thumbnail on prospect 0 so the page needs a new look (its tick no longer applies)
    s.draft.campaign.links[0].stillUrl = 'https://cdn.example/new0.jpg'
    click(s.glue, 'c0')
    await vi.waitFor(() => expect(s.hold).toHaveBeenCalled())
    const input = (s.hold.mock.calls[0] as any[])[1]
    expect(input.revoke).toEqual([s.draft.contacts[0].page.contactId])
    expect(input.restore).toEqual([])
    await vi.waitFor(() => expect(s.draft.linksHeld?.[s.draft.contacts[0].page.contactId]).toBe(true))
    expect(s.draft.linksHeld?.[s.draft.contacts[1].page.contactId]).toBeUndefined()
    await vi.waitFor(() => expect(txt(s.glue.pagesCard().querySelector('[data-personal-page-message="c0"]')!)).toMatch(/stays switched off.*until you tick/))
  })
  it('fails closed in words: if the link cannot be switched off the message says it may still be open', async () => {
    const s = setup({ failHold: true })
    s.draft.campaign.links[0].stillUrl = 'https://cdn.example/new0.jpg'
    click(s.glue, 'c0')
    await vi.waitFor(() => expect(txt(s.glue.pagesCard().querySelector('[data-personal-page-message="c0"]')!)).toMatch(/may still be open/))
    expect(s.draft.linksHeld?.[s.draft.contacts[0].page.contactId]).toBeUndefined()
  })
  it('a campaign page that is not live needs no hold (nothing is open yet)', async () => {
    const s = setup({ live: false })
    s.draft.campaign.links[0].stillUrl = 'https://cdn.example/new0.jpg'
    click(s.glue, 'c0')
    await vi.waitFor(() => expect(s.create).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(s.hold).not.toHaveBeenCalled()
  })
})
