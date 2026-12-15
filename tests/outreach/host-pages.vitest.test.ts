import { describe, it, expect, vi } from 'vitest'
// @ts-expect-error plain JS module of the embedded studio
import { buildHostPagesRequest, rememberHostPage, openHostVideoPages } from '../../apps/video-outreach/src/lib/outreach/hostPages.js'
// @ts-expect-error plain JS module
import { hostOpenVideoPages } from '../../apps/video-outreach/src/lib/outreach/hostBridge.js'

const draft = () => ({
  name: 'Spring', campaign: { id: 'camp_1', url: 'https://cdn.x.co/v.mp4' }, video: { duration: 27, poster: 'https://cdn.x.co/p.jpg' },
  contacts: [{ id: 7, firstName: 'Ann', lastName: 'Lee', company: 'Acme', website: 'acme.com', email: 'ann@acme.com' }, { id: 8 }],
})

describe('Video Outreach → Video Pages hand-off', () => {
  it('passes the campaign video, ids and only real prospects', () => {
    const r = buildHostPagesRequest(draft(), { logoFor: (c: any) => (c.id === 7 ? 'https://cdn.x.co/logo.png' : ''), selectedId: '7' })
    expect(r.campaignId).toBe('camp_1'); expect(r.prospectId).toBe('7')
    expect(r.video).toMatchObject({ url: 'https://cdn.x.co/v.mp4', duration: 27 })
    expect(r.prospects).toHaveLength(1); expect(r.prospects[0]).toMatchObject({ name: 'Ann Lee', businessName: 'Acme', logoUrl: 'https://cdn.x.co/logo.png' })
  })
  it('sends no video when the campaign has no permanent https link', () => {
    const d = draft(); d.campaign.url = 'blob:x'; d.video = { duration: 1, poster: '' } as any
    expect(buildHostPagesRequest(d).video).toBeNull()
  })
  it('a saved page becomes the campaign master page, as a draft', async () => {
    const d: any = draft()
    const host = vi.fn().mockResolvedValue({ status: 'saved', page: { id: 'page_9', url: 'https://go.x/v/page_9', published: false } })
    const r = await openHostVideoPages({ host, draft: d })
    expect(r).toMatchObject({ ok: true, status: 'saved' })
    expect(d.personalPages.masterPageId).toBe('page_9'); expect(d.hostPage).toEqual({ id: 'page_9', url: 'https://go.x/v/page_9', published: false })
  })
  it('cancel changes nothing; a failure is reported, not swallowed', async () => {
    const d: any = draft()
    expect(await openHostVideoPages({ host: async () => ({ status: 'cancelled', page: null }), draft: d })).toMatchObject({ ok: true, status: 'cancelled' })
    expect(d.hostPage).toBeUndefined()
    expect(await openHostVideoPages({ host: async () => { throw new Error('Video Pages is already open') }, draft: d })).toEqual({ ok: false, reason: 'Video Pages is already open' })
    expect(await openHostVideoPages({ host: null, draft: d })).toMatchObject({ ok: false })
    expect(await openHostVideoPages({ host: async () => ({ status: 'weird' }), draft: d })).toMatchObject({ ok: false })
    expect(rememberHostPage(d, { id: '' }).hostPage).toBeUndefined()
  })
  it('finds the host hook on the parent window, as the iframe does', async () => {
    const fn = vi.fn()
    const win: any = { parent: { __ovOpenVideoPages: fn } }
    hostOpenVideoPages(win)()
    expect(fn).toHaveBeenCalled()
    expect(hostOpenVideoPages({} as any)).toBeNull()
  })
})
