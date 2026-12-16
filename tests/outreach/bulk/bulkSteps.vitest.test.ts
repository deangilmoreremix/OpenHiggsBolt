import { describe, it, expect, vi } from 'vitest'
import { makeBulkWorker } from '../../../apps/video-outreach/src/lib/outreach/bulkSteps.js'
import { createPageMaker } from '../../../apps/video-outreach/src/lib/outreach/personalPage.js'

const draftOf = () => ({
  name: 'Camp', cta: { label: 'Book a call', url: 'https://cal.example/x' }, video: { url: 'https://cdn.example/v.mp4', duration: 20 }, page: null,
  contacts: [{ id: 'p1', firstName: 'Joe', company: 'Joe Plumbing', website: 'https://joes.example' }, { id: 'p2', firstName: 'Ann', company: 'Ann Co', website: 'https://ann.example' }],
  campaign: { url: 'https://w.example/watch/abcdefgh', links: [{ contactId: 'p1', link: 'https://w.example/watch/abcdefgh?c=p1' }, { contactId: 'p2', link: 'https://w.example/watch/abcdefgh?c=p2', thumbnailUrl: 'https://t/x.jpg' }] },
  research: { p1: { identity: 'joes.example', approved: { businessName: 'Joe Plumbing', service: 'Drains' }, overrides: {} } },
}) as any
const base = (draft: any, over: any = {}) => ({ getDraft: () => draft, recOf: (c: any) => draft.research[c.id] || null, profileOf: () => null, persist: vi.fn(), ...over })

describe('bulk worker', () => {
  it('prepares script and message drafts (counts only) without any other step when none are chosen', async () => {
    const d = draftOf(); const thumb = vi.fn(); const page = vi.fn()
    const w = makeBulkWorker({ ...base(d), thumbnail: thumb, makePage: page, options: () => ({ thumbnails: false, pages: false }) })
    await w('p1')
    expect(d.prepared.p1).toMatchObject({ messages: expect.any(Number), scriptGaps: expect.any(Number) }); expect(d.prepared.p1.messages).toBeGreaterThan(3)
    expect(JSON.stringify(d.prepared)).not.toMatch(/Joe Plumbing|Drains/) // counts, not the text
    expect(thumb).not.toHaveBeenCalled(); expect(page).not.toHaveBeenCalled()
  })
  it('makes a missing thumbnail, keeps an existing one, and skips with a reason when it cannot', async () => {
    const d = draftOf(); const thumb = vi.fn(async (link: any) => ({ ...link, thumbnailUrl: 'https://t/new.jpg', stillUrl: 'https://t/new.jpg' }))
    const w = makeBulkWorker({ ...base(d), thumbnail: thumb, options: () => ({ thumbnails: true, pages: false }) })
    expect(await w('p1')).toMatch(/thumbnail made/); expect(d.campaign.links[0].thumbnailUrl).toBe('https://t/new.jpg')
    expect(await w('p2')).toMatch(/already made/); expect(thumb).toHaveBeenCalledTimes(1)
    d.video.url = ''; d.campaign.links[0].thumbnailUrl = ''
    expect(await w('p1')).toMatch(/skipped: no video/)
    const bad = makeBulkWorker({ ...base(draftOf()), thumbnail: async () => null, options: () => ({ thumbnails: true, pages: false }) })
    await expect(bad('p1')).rejects.toThrow(/thumbnail could not be made/)
  })
  it('makes draft pages for approved prospects and fails (with the reason) for the others', async () => {
    const d = draftOf()
    const host = vi.fn(async () => ({ pageId: 'abcdefgh12', masterPageId: 'abcdefgh12', contactId: 'ct1234567', url: 'https://x.example/p/abcdefgh12?c=ct1234567', published: false }))
    const maker = createPageMaker({ ...base(d), factsStatusOf: (c: any) => (c.id === 'p1' ? 'approved' : 'needs_review'), host: () => host })
    const w = makeBulkWorker({ ...base(d), makePage: maker.make, options: () => ({ thumbnails: false, pages: true }) })
    expect(await w('p1')).toMatch(/draft page made/); expect(d.contacts[0].page.status).toBe('draft')
    await expect(w('p2')).rejects.toThrow(/Page: Approve this prospect/)
    expect(host).toHaveBeenCalledTimes(1); expect(d.contacts[1].page).toBeUndefined()
  })
  it('fails a prospect that was removed from the campaign', async () => {
    const d = draftOf(); const w = makeBulkWorker({ ...base(d) })
    await expect(w('gone')).rejects.toThrow(/no longer in the campaign/)
  })
})
