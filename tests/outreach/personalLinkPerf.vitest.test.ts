/* eslint-disable @typescript-eslint/no-explicit-any */
// The published personal link is resolved ONCE per batch (one review, one export), not once per prospect, and gives the same answers as the old per-call logic.
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../apps/video-outreach/src/lib/outreach/prospectPage.js', async () => {
  const actual: any = await vi.importActual('../../apps/video-outreach/src/lib/outreach/prospectPage.js')
  return { ...actual, cleanProspectPage: vi.fn(actual.cleanProspectPage) }
})

import { cleanProspectPage } from '../../apps/video-outreach/src/lib/outreach/prospectPage.js'
import { publishedPageUrl, publishedLinkLookup } from '../../apps/video-outreach/src/lib/outreach/personalLink.js'
import { pageReviewRows, setApproval, markPublished } from '../../apps/video-outreach/src/lib/outreach/pageShare.js'
import { buildReview, linkOfProspect } from '../../apps/video-outreach/src/lib/outreach/campaignReview.js'

const PAGE = 'abcdefgh12'
const STILL = 'https://proj.example/storage/v1/object/public/uploads/s.jpg'
const cid = (i: number) => `c${String(i).padStart(7, '0')}`
const pageUrl = (i: number) => `https://site.example/p/${PAGE}?c=${cid(i)}`
// What a prospect is sent: the stored page address plus the player's contact id (`pc`) from their /watch/ link.
const sent = (i: number) => `${pageUrl(i)}&pc=${cid(i)}`
const page = (i: number, status = 'draft', over: any = {}) => ({ pageId: PAGE, contactId: cid(i), url: pageUrl(i), status, updatedAt: '2026-12-01T00:00:00Z', ...over })
const rev = (extra: any = {}) => ({ at: '2026-12-01T00:00:00Z', included: ['name'], omitted: [], thumbnailUrl: STILL, approvedAt: '2026-12-01T01:00:00Z', ...extra })

// pages: contact index -> stored page; reviews: contact index -> review entry
const campaign = (n: number, pages: Record<number, any> = {}, reviews: Record<number, any> = {}): any => ({
  name: 'Big',
  contacts: Array.from({ length: n }, (_, i) => ({ id: cid(i), firstName: `P${i}`, company: `Co${i}`, email: `p${i}@co${i}.example`, ...(pages[i] ? { page: pages[i] } : {}) })),
  campaign: { id: 'c1', url: 'https://site.example/watch/vid12345', links: Array.from({ length: n }, (_, i) => ({ contactId: cid(i), link: `https://site.example/watch/vid12345?c=${cid(i)}`, stillUrl: STILL })) },
  pageReview: Object.fromEntries(Object.entries(reviews).map(([i, r]) => [cid(Number(i)), r])),
})

// The previous logic: one scan of all rows per prospect. Used as the oracle.
function oldUrl(draft: any, link: any) {
  const id = String(link?.contactId ?? '')
  if (!id) return ''
  const row = pageReviewRows(draft).find((r: any) => r.id === id)
  if (!row || !row.approved || row.pageStatus !== 'published' || !row.pageUrl) return ''
  return /^https:\/\//i.test(row.pageUrl) ? `${row.pageUrl}&pc=${id}` : ''
}

beforeEach(() => { (cleanProspectPage as any).mockClear() })

describe('one lookup per batch', () => {
  it('buildReview resolves 500 prospects with published pages from a single lookup', () => {
    const n = 500; const pages: any = {}; const reviews: any = {}
    for (let i = 0; i < n; i += 1) { pages[i] = page(i, 'published'); reviews[i] = rev() }
    const d = campaign(n, pages, reviews)
    ;(cleanProspectPage as any).mockClear()
    const rows = buildReview(d, { now: 1 }).rows
    expect(rows).toHaveLength(n)
    expect(rows[0].pageLink).toBe(sent(0))
    expect(rows[n - 1].pageLink).toBe(sent(n - 1))
    const calls = (cleanProspectPage as any).mock.calls.length
    expect(calls).toBeGreaterThan(0) // the spy really sees the page cleaner
    // each contact's page is cleaned a fixed small number of times (not once per prospect per link lookup)
    expect(calls).toBeLessThanOrEqual(n * 2)
  })

  it('a campaign with NO personal pages resolves 500 prospects without cleaning a single page', () => {
    const d = campaign(500)
    ;(cleanProspectPage as any).mockClear()
    const rows = buildReview(d, { now: 1 }).rows
    expect(rows).toHaveLength(500)
    expect(rows[3].pageLink).toBe(`https://site.example/watch/vid12345?c=${cid(3)}`)
    for (const l of d.campaign.links) expect(publishedPageUrl(d, l)).toBe('')
    expect(cleanProspectPage).not.toHaveBeenCalled()
  })

  it('pages that exist but none is published also exit before any work', () => {
    const d = campaign(500, { 0: page(0, 'approved') }, { 0: rev() })
    ;(cleanProspectPage as any).mockClear()
    for (const l of d.campaign.links) expect(publishedPageUrl(d, l)).toBe('')
    expect(cleanProspectPage).not.toHaveBeenCalled()
  })

  it('with a passed lookup, per-prospect resolution does no page work at all', () => {
    const n = 200; const pages: any = {}; const reviews: any = {}
    for (let i = 0; i < n; i += 1) { pages[i] = page(i, 'published'); reviews[i] = rev() }
    const d = campaign(n, pages, reviews)
    const lookup = publishedLinkLookup(d)
    expect(lookup.size).toBe(n)
    ;(cleanProspectPage as any).mockClear()
    for (const l of d.campaign.links) expect(linkOfProspect(d, l, lookup)).toBe(sent(Number(l.contactId.slice(1))))
    expect(cleanProspectPage).not.toHaveBeenCalled()
  })

  it('the lookup is never kept between calls: unpublishing is seen at once', () => {
    const d = campaign(3, { 1: page(1, 'published') }, { 1: rev() })
    expect(publishedPageUrl(d, d.campaign.links[1])).toBe(sent(1))
    d.contacts[1].page.status = 'approved'
    expect(publishedPageUrl(d, d.campaign.links[1])).toBe('')
  })
})

describe('same answers as the old per-call logic', () => {
  it('a mixed campaign: published, draft, unticked, out of date, non-https, no page', () => {
    const d = campaign(7, {
      0: page(0, 'published'),                                        // live
      1: page(1, 'draft'),                                            // draft
      2: page(2, 'published'),                                        // published but not ticked
      3: page(3, 'published'),                                        // out of date (new thumbnail)
      4: page(4, 'published', { url: 'http://site.example/p/x' }),    // non-https (cleaned away)
      5: page(5, 'approved'),                                         // approved, not published
    }, { 0: rev(), 1: rev({ approvedAt: undefined }), 2: rev({ approvedAt: undefined }), 3: rev({ thumbnailUrl: 'https://proj.example/old.jpg' }), 4: rev(), 5: rev() })
    const lookup = publishedLinkLookup(d)
    const expected: any = {}
    for (const l of d.campaign.links) expected[l.contactId] = oldUrl(d, l)
    expect(expected[cid(0)]).toBe(sent(0))
    expect(Object.values(expected).filter(Boolean)).toHaveLength(1)
    for (const l of d.campaign.links) {
      expect(publishedPageUrl(d, l, lookup)).toBe(expected[l.contactId])
      expect(publishedPageUrl(d, l)).toBe(expected[l.contactId])
    }
  })

  it('after ticking and publishing through the real helpers', () => {
    let d = campaign(4, { 0: page(0), 1: page(1) }, { 0: rev({ approvedAt: undefined }), 1: rev({ approvedAt: undefined }) })
    const a = setApproval(d, [cid(0)], true); d = { ...d, contacts: a.contacts, pageReview: a.pageReview }
    d = { ...d, contacts: markPublished(d).contacts }
    for (const l of d.campaign.links) expect(publishedPageUrl(d, l)).toBe(oldUrl(d, l))
    expect(publishedPageUrl(d, d.campaign.links[0])).toBe(sent(0))
    expect(publishedPageUrl(d, d.campaign.links[1])).toBe('')
  })

  it('an unknown contact or a link without a contact id gets nothing', () => {
    const d = campaign(1, { 0: page(0, 'published') }, { 0: rev() })
    expect(publishedPageUrl(d, { contactId: 'nobody' })).toBe('')
    expect(publishedPageUrl(d, {})).toBe('')
    expect(publishedPageUrl(d, null)).toBe('')
  })
})
