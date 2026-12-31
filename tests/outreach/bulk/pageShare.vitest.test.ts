/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment jsdom
// VO-10 slice C: thumbnail -> that prospect's page, the review rows, human approval, share outputs. Test contacts only (*.example); nothing is sent.
import { describe, it, expect, vi } from 'vitest'
import { createPageMaker, createPersonalPage } from '../../../apps/video-outreach/src/lib/outreach/personalPage.js'
import { buildProspectVariant } from '../../../apps/video-outreach/src/lib/outreach/prospectPage.js'
import { pageReviewRows, setApproval, markPublished, shareRows, shareCsv, copyAllText, emailDraftFor, allEmailsText, previewLinkFor, reviewEntryAfterBuild, reviewSummary } from '../../../apps/video-outreach/src/lib/outreach/pageShare.js'

const NOW = Date.parse('2026-12-01T12:00:00Z')
const A_THUMB = 'https://cdn.example/thumbs/ann.jpg'; const B_THUMB = 'https://cdn.example/thumbs/bob.jpg'
const mkDraft = (): any => ({
  name: 'Campaign', cta: { label: 'Book a call', url: 'https://cal.example/x' }, video: { url: 'https://cdn.example/v.mp4' }, campaign: {
    id: 'c1', url: 'https://w.example/watch/abc',
    links: [
      { contactId: 'a', link: 'https://w.example/watch/a', thumbnailUrl: 'https://cdn.example/thumbs/ann.gif', stillUrl: A_THUMB },
      { contactId: 'b', link: 'https://w.example/watch/b', thumbnailUrl: B_THUMB },
      { contactId: 'c', link: 'https://w.example/watch/c' },
    ] },
  email: { subject: 'A video for {{company}}', body: 'Hi {{firstname}},\n\nI made this for you:\n\n{{link}}\n\nThanks' }, fallbacks: {},
  contacts: [
    { id: 'a', firstName: 'Ann', lastName: 'Lee', company: 'Acme Plumbing', website: 'https://acme-plumbing.example', email: 'ann@acme-plumbing.example' },
    { id: 'b', firstName: 'Bob', lastName: 'Ray', company: 'Bobs Bakery', website: 'https://bobs-bakery.example', email: 'bob@bobs-bakery.example' },
    { id: 'c', firstName: 'Cy', lastName: 'Fox', company: 'Cy Co', website: 'https://cy-co.example' },
  ],
  research: Object.fromEntries([['a', 'acme-plumbing.example', 'Acme Plumbing'], ['b', 'bobs-bakery.example', 'Bobs Bakery'], ['c', 'cy-co.example', 'Cy Co']].map(([id, identity, n]) => [id, { identity, approved: { businessName: n }, overrides: {} }])),
})
const hostFor = (calls: any[]) => vi.fn(async (input: any) => { calls.push(input); const id = input.contact.company.startsWith('Acme') ? 'a' : input.contact.company.startsWith('Bobs') ? 'b' : 'c'; return { pageId: 'abcdefgh12', masterPageId: 'abcdefgh12', contactId: `ct_${id}_123456`, url: `https://x.example/p/abcdefgh12?c=ct_${id}_123456`, published: false } })
const maker = (draft: any, host: any) => createPageMaker({ getDraft: () => draft, recOf: (c: any) => draft.research[String(c.id)], profileOf: () => null, factsStatusOf: () => 'approved', host: () => host, persist: () => {}, now: () => NOW })

describe('the thumbnail goes to that prospect\u2019s page only', () => {
  it('the variant carries the https still; an animated GIF, http and a long address are refused with a reason', () => {
    const p = { id: 'a', firstName: 'Ann', company: 'Acme Plumbing', website: 'https://acme-plumbing.example' }
    const prof = { website: 'https://acme-plumbing.example', approvedFields: ['business.name'], business: { name: { value: 'Acme Plumbing' } }, assets: [], services: [], products: [], offers: [] }
    const ok = buildProspectVariant(p, prof, { thumbnail: A_THUMB })
    expect(ok.variant.thumbnail).toBe(A_THUMB); expect(ok.transfer.included).toContain('thumbnail')
    for (const bad of ['https://cdn.example/t.gif', 'http://cdn.example/t.jpg', `https://cdn.example/${'a'.repeat(2100)}.jpg`, 'https://u:p@cdn.example/t.jpg', '']) {
      const r = buildProspectVariant(p, prof, { thumbnail: bad }); expect(r.variant.thumbnail, bad.slice(0, 40)).toBeUndefined(); expect(r.transfer.omitted.some((o: any) => o.what === 'thumbnail')).toBe(true)
    }
  })
  it('each prospect\u2019s page is asked for with their own thumbnail: A\u2019s still (not the GIF), B\u2019s, and none for C; A\u2019s never reaches B', async () => {
    const draft = mkDraft(); const calls: any[] = []; const m = maker(draft, hostFor(calls))
    for (const c of draft.contacts) expect((await m.make(c)).ok).toBe(true)
    const by = Object.fromEntries(calls.map((x) => [x.contact.company.split(' ')[0], x.variant]))
    expect(by.Acme.thumbnail).toBe(A_THUMB); expect(by.Bobs.thumbnail).toBe(B_THUMB); expect(by.Cy.thumbnail).toBeUndefined()
    expect(JSON.stringify(by.Bobs)).not.toContain('ann.'); expect(JSON.stringify(by.Acme)).not.toContain('thumbs/bob'); expect(JSON.stringify(by.Cy)).not.toMatch(/thumbs\//)
  })
  it('a thumbnail made after the page shows as "not on the page yet" and the page needs an update', async () => {
    const draft = mkDraft(); draft.campaign.links[0] = { contactId: 'a', link: 'https://w.example/watch/a' }
    const calls: any[] = []; await maker(draft, hostFor(calls)).make(draft.contacts[0])
    expect(pageReviewRows(draft)[0]).toMatchObject({ thumbnailPresent: false, needsUpdate: false })
    draft.campaign.links[0] = { ...draft.campaign.links[0], stillUrl: A_THUMB }
    expect(pageReviewRows(draft)[0]).toMatchObject({ thumbnailPresent: true, thumbnailOnPage: false, needsUpdate: true, approved: false })
  })
  it('createPersonalPage still never publishes: the host result decides, and the result carries the variant for the review', async () => {
    const host = vi.fn(async () => ({ pageId: 'abcdefgh12', contactId: 'ct1234567', url: 'https://x.example/p/abcdefgh12?c=ct1234567' }))
    const d = mkDraft(); const r: any = await createPersonalPage({ prospect: d.contacts[0], rec: d.research.a, factsStatus: 'approved', host, extras: { thumbnail: A_THUMB }, now: NOW })
    expect(r.page.status).toBe('draft'); expect(r.variant.thumbnail).toBe(A_THUMB)
  })
})

async function madeDraft() {
  const draft = mkDraft(); const calls: any[] = []; const m = maker(draft, hostFor(calls))
  for (const c of draft.contacts) await m.make(c)
  return draft
}

describe('the review rows', () => {
  it('show per prospect: the link, whether a thumbnail is present and on the page, the approved facts used, and a plain status', async () => {
    const rows = pageReviewRows(await madeDraft())
    expect(rows.map((r) => r.name)).toEqual(['Ann Lee', 'Bob Ray', 'Cy Fox'])
    expect(rows[0]).toMatchObject({ pageUrl: 'https://x.example/p/abcdefgh12?c=ct_a_123456', thumbnailUrl: A_THUMB, thumbnailPresent: true, thumbnailOnPage: true, approved: false, status: 'Draft, needs your review' })
    expect(rows[0].facts).toEqual(expect.arrayContaining(['business name', 'thumbnail'])); expect(rows[0].facts.length).toBeGreaterThan(1)
    expect(rows[2]).toMatchObject({ thumbnailPresent: false, thumbnailOnPage: false }); expect(rows[2].omitted.some((o) => o.what === 'thumbnail')).toBe(true)
    expect(pageReviewRows({ ...mkDraft() })[0]).toMatchObject({ pageUrl: '', status: 'No page yet' })
  })
  it('nothing is shareable until a person approves, and only the approved rows are', async () => {
    const draft = await madeDraft()
    expect(shareRows(draft)).toEqual([])
    const r = setApproval(draft, ['a', 'c'], true, { now: NOW }); Object.assign(draft, { contacts: r.contacts, pageReview: r.pageReview })
    expect(r.changed).toBe(2); expect(draft.contacts[0].page.status).toBe('approved'); expect(draft.contacts[1].page.status).toBe('draft')
    expect(shareRows(draft).map((x: any) => x.id)).toEqual(['a', 'c'])
    const off = setApproval(draft, ['a'], false); expect(off.contacts[0].page.status).toBe('draft'); expect(off.pageReview.a.approvedAt).toBeUndefined()
  })
  it('a page that needs an update, or that does not exist, cannot be approved', async () => {
    const draft = await madeDraft(); draft.campaign.links[1] = { ...draft.campaign.links[1], thumbnailUrl: 'https://cdn.example/thumbs/bob-2.jpg' }
    const r = setApproval({ ...draft, contacts: [...draft.contacts, { id: 'z', firstName: 'No', company: 'Page' }] }, ['b', 'z'], true)
    expect(r.changed).toBe(0); expect(r.pageReview.b.approvedAt).toBeUndefined()
  })
  it('making the page again with the same facts keeps the approval; a new thumbnail or new facts need a new look', async () => {
    const draft = await madeDraft(); const r = setApproval(draft, ['a'], true, { now: NOW }); Object.assign(draft, { contacts: r.contacts, pageReview: r.pageReview })
    const same = reviewEntryAfterBuild(draft.pageReview.a, { transfer: { included: draft.pageReview.a.included, omitted: draft.pageReview.a.omitted }, thumbnailUrl: A_THUMB, now: NOW + 1 })
    expect(same.approvedAt).toBeTruthy()
    expect(reviewEntryAfterBuild(draft.pageReview.a, { transfer: { included: draft.pageReview.a.included, omitted: draft.pageReview.a.omitted }, thumbnailUrl: 'https://cdn.example/thumbs/ann-2.jpg', now: NOW }).approvedAt).toBeUndefined()
    expect(reviewEntryAfterBuild(draft.pageReview.a, { transfer: { included: ['business name', 'price'], omitted: [] }, thumbnailUrl: A_THUMB, now: NOW }).approvedAt).toBeUndefined()
    // republishing through the maker keeps the same personal link
    const calls: any[] = []; const m = maker(draft, hostFor(calls)); await m.make(draft.contacts[0])
    expect(draft.contacts[0].page.url).toBe('https://x.example/p/abcdefgh12?c=ct_a_123456'); expect(calls[0].existing).toEqual({ pageId: 'abcdefgh12', contactId: 'ct_a_123456' })
    expect(draft.pageReview.a.approvedAt).toBeTruthy()
  })
  it('publishing marks only approved pages as published', async () => {
    const draft = await madeDraft(); const r = setApproval(draft, ['a', 'b'], true); Object.assign(draft, { contacts: r.contacts, pageReview: r.pageReview })
    const m = markPublished(draft); expect(m.published).toBe(2)
    expect(m.contacts.map((c: any) => c.page.status)).toEqual(['published', 'published', 'draft'])
    expect(reviewSummary(pageReviewRows({ ...draft, contacts: m.contacts }))).toMatchObject({ total: 3, withPage: 3, approved: 2, published: 2, withThumbnail: 2 })
  })
})

describe('share outputs', () => {
  async function approved() { const d = await madeDraft(); const r = setApproval(d, ['a', 'b'], true); Object.assign(d, { contacts: r.contacts, pageReview: r.pageReview }); return d }
  it('the CSV has prospect, personal link, thumbnail URL and status, only for approved rows, without email unless asked', async () => {
    const d = await approved(); const rows = shareRows(d); const csv = shareCsv(rows).trim().split('\r\n')
    expect(csv[0]).toBe('Prospect,Company,Personal link,Thumbnail URL,Status'); expect(csv).toHaveLength(3)
    expect(csv[1]).toBe(`Ann Lee,Acme Plumbing,https://x.example/p/abcdefgh12?c=ct_a_123456,${A_THUMB},"Approved, not published"`)
    expect(csv.join()).not.toMatch(/Cy Fox|@/); expect(shareCsv(rows, { includeEmail: true })).toContain('ann@acme-plumbing.example')
  })
  it('a name that looks like a formula cannot run in a spreadsheet', async () => {
    const d = await approved(); d.contacts[0].firstName = '=HYPERLINK("x")'
    expect(shareCsv(shareRows(d))).toContain("'=HYPERLINK")
  })
  it('copy-all text, the email (subject and body with the link and the thumbnail) and the preview link', async () => {
    const d = await approved(); const rows = shareRows(d)
    expect(copyAllText(rows)).toBe('Ann Lee: https://x.example/p/abcdefgh12?c=ct_a_123456\nBob Ray: https://x.example/p/abcdefgh12?c=ct_b_123456')
    const m = emailDraftFor(d, rows[0])
    expect(m.subject).toBe('A video for Acme Plumbing'); expect(m.text).toContain('https://x.example/p/abcdefgh12?c=ct_a_123456'); expect(m.text).toContain('Hi Ann,'); expect(m.html).toContain(A_THUMB)
    expect(allEmailsText(d, rows)).toContain('To: bob@bobs-bakery.example'); expect(allEmailsText(d, rows)).not.toContain('ct_a_123456\n\nThanks\n\n----------------------------------------\n\nTo: ann')
    expect(previewLinkFor(rows[0]).href).toBe(`${rows[0].pageUrl}&preview=1`); expect(rows[0].pageUrl).not.toContain('preview'); expect(previewLinkFor(rows[0]).note).toMatch(/not counted as a visit/)
  })
  it('every share output (rows, CSV, copy-all, email) carries the contact\u2019s player parameters (contact id as pc) and never email or an unknown Url parameter', async () => {
    const d = await approved()
    d.campaign.links[0] = { ...d.campaign.links[0], link: 'https://w.example/watch/a?c=a&firstName=Ann&company=Acme&websiteShotUrl=https%3A%2F%2Fcdn.example%2Fa.jpg&websiteShotUrl__f=50%2C20&email=ann%40acme-plumbing.example&returnUrl=https%3A%2F%2Fevil.example&nextUrl=x' }
    const rows = shareRows(d)
    const want = 'https://x.example/p/abcdefgh12?c=ct_a_123456&pc=a&firstName=Ann&company=Acme&websiteShotUrl=https%3A%2F%2Fcdn.example%2Fa.jpg&websiteShotUrl__f=50%2C20'
    expect(rows[0].pageUrl).toBe(want)
    expect(shareCsv(rows)).toContain(want)
    expect(copyAllText(rows)).toContain(`Ann Lee: ${want}`)
    expect(emailDraftFor(d, rows[0]).text).toContain(want)
    expect(rows[1].pageUrl).toBe('https://x.example/p/abcdefgh12?c=ct_b_123456')
    const all = shareCsv(rows) + copyAllText(rows) + emailDraftFor(d, rows[0]).text
    expect(all).not.toMatch(/returnUrl|nextUrl|evil\.example/)
    expect(shareCsv(rows) + copyAllText(rows)).not.toContain('ann%40')
  })
  it('never mixes prospects: every output line for A holds only A\u2019s link and thumbnail', async () => {
    const d = await approved(); const rows = shareRows(d)
    const a = emailDraftFor(d, rows[0]); expect(a.text + a.html).not.toMatch(/ct_b_|bob|Bobs/i)
    const b = emailDraftFor(d, rows[1]); expect(b.text + b.html).not.toMatch(/ct_a_|ann@|Acme/i)
  })
})
