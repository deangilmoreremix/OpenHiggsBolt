/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment jsdom
// VO-10 slice C, release-blocking rule: publishing the campaign page must not make a prospect's link live unless a person ticked that prospect's page.
// The glue is the real one; the host hooks are the real ones (personalPagePublish.ts) over the real server functions (setLinkRevoked, updatePage, resolvePublicContact) on a fake database.
import { describe, it, expect, vi } from 'vitest'
import { createPageReviewGlue } from '../../../apps/video-outreach/src/components/outreach/PageReviewGlue.js'
import { renderPageReviewCard } from '../../../apps/video-outreach/src/components/outreach/PageReview.js'
import { linkPlan, publishConfirmText, pageReviewRows, reviewEntryAfterBuild } from '../../../apps/video-outreach/src/lib/outreach/pageShare.js'
import { publishMasterPage, holdPersonalLinks } from '../../../src/lib/outreach/personalPagePublish'
import { setContactVariant, setLinkRevoked } from '../../../src/lib/landingPages/server/contactVariantAdmin.js'
import { resolvePublicContact } from '../../../src/lib/landingPages/server/contactVariant.js'
import { addContacts, updatePage, createPage } from '../../../src/lib/landingPages/server/pages.js'
import { defaultConfig } from '../../../src/lib/landingPages/templates.js'

function fakeDb() {
  const tables: any = { landing_pages: [], landing_page_contacts: [] }
  const asRows = (p: any) => (Array.isArray(p) ? p : [p])
  const builder = (name: string) => {
    let op = 'select'; let payload: any = null; let single = false; let maybe = false; const filters: any[] = []
    const run = () => {
      let out = tables[name].filter((r: any) => filters.every(([k, v]: any) => r[k] === v))
      if (op === 'insert') { const made = asRows(payload).map((p: any) => ({ ...p, view_count: 0, created_at: 'now', updated_at: 'now' })); tables[name].push(...made); out = made }
      if (op === 'update') out.forEach((r: any) => Object.assign(r, payload))
      if (single || maybe) return { data: out[0] || null, error: single && !out[0] ? { message: 'no rows' } : null }
      return { data: out, error: null }
    }
    const api: any = { select: () => api, order: () => api, limit: () => api, insert: (p: any) => { op = 'insert'; payload = p; return api }, update: (p: any) => { op = 'update'; payload = p; return api }, eq: (k: string, v: any) => { filters.push([k, v]); return api }, single: () => { single = true; return Promise.resolve(run()) }, maybeSingle: () => { maybe = true; return Promise.resolve(run()) }, then: (res: any, rej: any) => Promise.resolve(run()).then(res, rej) }
    return api
  }
  return { tables, from: builder }
}

const NAMES = [['Ann', 'Acme'], ['Bob', 'Bobs'], ['Cy', 'Cyco']]
async function setup(opts: { failRevokeFor?: string } = {}) {
  const db = fakeDb(); const U = 'user_a'
  const page = await createPage(db, U, { title: 'Campaign', videoUrl: 'https://cdn.example/v.mp4', config: defaultConfig('puck-starter') })
  const contacts = await addContacts(db, U, page.id, NAMES.map(([f, c]) => ({ fields: { firstname: f, company: c } })))
  for (const c of contacts) await setContactVariant(db, U, page.id, c.id, { headline: `For ${c.fields.company}` })
  const thumbs = (i: number) => `https://cdn.example/thumbs/p${i}.jpg`
  const draft: any = {
    name: 'C', email: { subject: 's', body: '{{link}}' }, fallbacks: {}, personalPages: { masterPageId: page.id }, hostPage: { id: page.id, published: false },
    campaign: { links: contacts.map((c: any, i: number) => ({ contactId: String(i), link: `https://w.example/${i}`, stillUrl: thumbs(i) })) },
    contacts: contacts.map((c: any, i: number) => ({ id: String(i), firstName: NAMES[i][0], company: NAMES[i][1], page: { pageId: page.id, contactId: c.id, url: `https://x.example/p/${page.id}?c=${c.id}`, status: 'draft' } })),
    pageReview: Object.fromEntries(contacts.map((_: any, i: number) => [String(i), reviewEntryAfterBuild(null, { transfer: { included: ['business name'], omitted: [] }, thumbnailUrl: thumbs(i), now: 1 })])),
  }
  const calls: string[] = []
  const api = {
    updatePage: async (id: string, patch: any) => { calls.push('publish'); return updatePage(db, U, id, patch) },
    revokeContactLink: async (id: string, cid: string) => { calls.push(`revoke:${cid}`); if (cid === opts.failRevokeFor) throw new Error('network'); return setLinkRevoked(db, U, id, cid, true) },
    restoreContactLink: async (id: string, cid: string) => { calls.push(`restore:${cid}`); return setLinkRevoked(db, U, id, cid, false) },
  }
  const win: any = { __ovPublishPersonalPages: (id: string) => publishMasterPage(api, id), __ovHoldPersonalLinks: (id: string, i: any) => holdPersonalLinks(api, id, i) }
  const driver: any = { snapshot: () => ({ running: false }), start: async () => {} }
  const glue = createPageReviewGlue({ getDraft: () => draft, persist: vi.fn(), rerender: vi.fn(), driver, setPagesOption: () => {}, pagesReason: () => '', win })
  const open = async (i: number) => (await resolvePublicContact(db, page.id, contacts[i].id)).variant?.headline || null
  return { db, page, contacts, draft, glue, calls, open, win }
}

describe('publishing makes only the ticked prospects\u2019 links live', () => {
  it('3 prospects, 2 ticked: after Publish the third link resolves to nothing; ticking it and publishing again opens it', async () => {
    const s = await setup()
    await s.glue.approve(['0', '1'], true)
    expect(await s.open(2)).toBeNull()                          // the campaign page is not live yet
    await s.glue.publish()
    expect(s.calls[0]).toBe(`revoke:${s.contacts[2].id}`)        // the unticked link is switched off BEFORE the page is published
    expect(s.calls.indexOf('publish')).toBeGreaterThan(s.calls.indexOf(`revoke:${s.contacts[2].id}`))
    expect(await s.open(0)).toBe('For Acme'); expect(await s.open(1)).toBe('For Bobs'); expect(await s.open(2)).toBeNull()
    expect(s.db.tables.landing_pages[0].published).toBe(true)
    expect(s.draft.contacts.map((c: any) => c.page.status)).toEqual(['published', 'published', 'draft'])
    await s.glue.approve(['2'], true); await s.glue.publish()
    expect(await s.open(2)).toBe('For Cyco')
    expect(s.calls.filter((c: string) => c.startsWith('restore:'))).toEqual([`restore:${s.contacts[2].id}`])   // only the held one is restored; the others are not touched again
  })
  it('un-ticking a page of a live campaign page switches its link off at once', async () => {
    const s = await setup(); await s.glue.approve(['0', '1', '2'], true); await s.glue.publish()
    expect(await s.open(1)).toBe('For Bobs')
    await s.glue.approve(['1'], false)
    expect(await s.open(1)).toBeNull(); expect(await s.open(0)).toBe('For Acme')
  })
  it('fails closed: if a link cannot be switched off nothing is published and every link stays as it was', async () => {
    const t = await setup(); const failing = { ...t.win, __ovHoldPersonalLinks: async () => { throw new Error('offline') } }
    const g = createPageReviewGlue({ getDraft: () => t.draft, persist: vi.fn(), rerender: vi.fn(), driver: { snapshot: () => ({ running: false }), start: async () => {} } as any, setPagesOption: () => {}, pagesReason: () => '', win: failing })
    await g.approve(['0'], true); await g.publish()
    expect(t.db.tables.landing_pages[0].published).toBe(false); expect(t.calls).not.toContain('publish'); expect(await t.open(0)).toBeNull()
    expect(g.card({ downloadText: vi.fn() }).querySelector('[data-page-review-message]')!.textContent).toMatch(/nothing was published/)
  })
  it('a failure part-way through the switching stops at once, before anything is published or switched on', async () => {
    const t = await setup(); const first = t.contacts[1].id
    const api = { updatePage: async () => ({ published: true }), revokeContactLink: async (_p: string, c: string) => { if (c === first) throw new Error('boom'); return {} }, restoreContactLink: async () => ({}) }
    const r = await holdPersonalLinks(api, t.page.id, { revoke: [t.contacts[2].id, first], restore: [t.contacts[0].id] })
    expect(r.done.map((d) => d.contactId)).toEqual([t.contacts[2].id]); expect(r.failed).toHaveLength(1); expect(r.failed[0].contactId).toBe(first)
    await expect(holdPersonalLinks({ updatePage: api.updatePage }, t.page.id, { revoke: ['abcdef1'] })).rejects.toThrow(/not available/)
    await expect(holdPersonalLinks(api, 'bad id', {})).rejects.toThrow()
  })
  it('without the host\u2019s switch-off tool Publish publishes nothing', async () => {
    const t = await setup(); const win = { __ovPublishPersonalPages: t.win.__ovPublishPersonalPages }
    const g = createPageReviewGlue({ getDraft: () => t.draft, persist: vi.fn(), rerender: vi.fn(), driver: { snapshot: () => ({ running: false }), start: async () => {} } as any, setPagesOption: () => {}, pagesReason: () => '', win })
    await g.approve(['0'], true); await g.publish()
    expect(t.db.tables.landing_pages[0].published).toBe(false)
  })
})

describe('the confirm says exactly how many links go live', () => {
  it('counts the ticked pages and the ones that stay off', async () => {
    const s = await setup(); await s.glue.approve(['0', '1'], true)
    const plan = linkPlan(s.draft, s.page.id); expect(plan).toMatchObject({ live: 2, held: 1 })
    expect(publishConfirmText(plan)).toBe('Publish the campaign page now? 2 personal links (the pages you ticked) will go live for anyone who has them. 1 other personal link with a draft page stays switched off and shows the generic page. Nothing is sent.')
    const confirm = vi.fn(() => false); const publish = vi.fn()
    const el = renderPageReviewCard({ draft: s.draft, available: true, publishAvailable: true, approve: () => {}, makeDrafts: () => {}, publish, downloadText: vi.fn(), confirm, masterId: s.page.id })
    ;(el.querySelector('[data-page-review-publish]') as HTMLElement).click()
    expect(confirm).toHaveBeenCalledWith(publishConfirmText(plan)); expect(confirm.mock.calls[0][0]).toMatch(/^Publish the campaign page now\? 2 personal links/); expect(publish).not.toHaveBeenCalled()
    expect(pageReviewRows(s.draft).filter((r) => r.approved)).toHaveLength(2)
  })
})
