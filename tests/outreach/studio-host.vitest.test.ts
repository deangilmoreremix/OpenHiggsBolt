import { describe, it, expect, vi } from 'vitest'
import { createVideoPagesBridge, installStudioHostHooks, sanitizeProspects, sanitizeVideo, MAX_PROSPECTS, type PickerOpenArgs } from '@/src/lib/outreach/studioHost'
// the REAL customer normaliser the host picker uses, not a stand-in
import { normalizeCustomer } from '@/src/lib/landingPages/customerProfile.js'

const norm = normalizeCustomer as any
const mk = (open: (a: PickerOpenArgs) => void) => createVideoPagesBridge({ openPicker: open, normalizeCustomer: norm })

describe('studio host bridge: input validation', () => {
  it('keeps only a permanent https video', () => {
    expect(sanitizeVideo({ url: 'blob:abc' })).toBeNull()
    expect(sanitizeVideo({ url: 'http://x.co/a.mp4' })).toBeNull()
    expect(sanitizeVideo({ url: 'javascript:alert(1)' })).toBeNull()
    expect(sanitizeVideo({ url: 'https://cdn.x.co/a.mp4', title: '  My   video ', posterUrl: 'https://cdn.x.co/p.jpg', duration: 27 }))
      .toMatchObject({ url: 'https://cdn.x.co/a.mp4', title: 'My video', thumbnail_url: 'https://cdn.x.co/p.jpg', duration: 27, studio: 'outreach' })
  })
  it('turns prospects into real picker customers and never invents data', () => {
    const out = sanitizeProspects([
      { id: 'p1', name: 'Ann Lee', businessName: 'Acme', website: 'acme.com', email: 'ann@acme.com', logoUrl: 'https://cdn.x.co/l.png', evil: '<script>' },
      { id: 'p2' }, null as any, { name: 'No Site' },
    ], norm) as any[]
    expect(out).toHaveLength(2)
    expect(out[0].tokens.firstname).toBe('Ann'); expect(out[0].tokens.company).toBe('Acme')
    expect(out[0].brand.logoUrl).toBe('https://cdn.x.co/l.png')
    expect(JSON.stringify(out)).not.toContain('<script>')
    expect(out[1].business.website).toBe('')
  })
  it('caps the prospect list', () => {
    const many = Array.from({ length: MAX_PROSPECTS + 50 }, (_, i) => ({ id: `p${i}`, name: `N${i}`, businessName: 'B' }))
    expect(sanitizeProspects(many, norm)).toHaveLength(MAX_PROSPECTS)
  })
})

describe('studio host bridge: opening, results, cleanup', () => {
  it('returns the saved page with the campaign and prospect it was opened for', async () => {
    let args!: PickerOpenArgs
    const b = mk((a) => { args = a })
    const p = b.open({ campaignId: 'c1', prospectId: 'p1', video: { url: 'https://cdn.x.co/a.mp4' }, prospects: [{ id: 'p1', name: 'Ann', businessName: 'Acme' }] })
    expect(b.isOpen()).toBe(true)
    args.onPick({ id: 'page_1', url: 'https://go.smartvid.app/v/page_1', published: false })
    args.onClose()
    expect(await p).toEqual({ status: 'saved', campaignId: 'c1', prospectId: 'p1', page: { id: 'page_1', url: 'https://go.smartvid.app/v/page_1', published: false } })
    expect(b.isOpen()).toBe(false)
  })
  it('reports cancel, and ignores a second close', async () => {
    let args!: PickerOpenArgs
    const b = mk((a) => { args = a })
    const p = b.open({ video: { url: 'https://cdn.x.co/a.mp4' } })
    args.onClose(); args.onClose()
    expect(await p).toMatchObject({ status: 'cancelled', page: null })
  })
  it('refuses a second window while one is open (no duplicate instances)', async () => {
    const open = vi.fn()
    const b = mk(open)
    void b.open({})
    await expect(b.open({})).rejects.toThrow(/already open/)
    expect(open).toHaveBeenCalledTimes(1)
  })
  it('surfaces an opener failure instead of hiding it, and can open again afterwards', async () => {
    let fail = true
    const b = mk(() => { if (fail) throw new Error('boom') })
    await expect(b.open({})).rejects.toThrow('boom')
    fail = false
    void b.open({}); expect(b.isOpen()).toBe(true)
  })
  it('drops bad ids instead of echoing them', async () => {
    let args!: PickerOpenArgs
    const b = mk((a) => { args = a })
    const p = b.open({ campaignId: '<img onerror=1>', prospectId: 'ok_1' })
    args.onClose()
    expect(await p).toMatchObject({ campaignId: '', prospectId: 'ok_1' })
  })
  it('installs and removes its window hook, and frees a waiting caller on unmount', async () => {
    const win: any = {}
    const b = mk(() => {})
    const off = installStudioHostHooks(win, b)
    expect(typeof win.__ovOpenVideoPages).toBe('function'); expect(win.__ovBridgeVersion).toBe(1)
    const p = win.__ovOpenVideoPages({})
    off()
    expect(win.__ovOpenVideoPages).toBeUndefined()
    expect(await p).toMatchObject({ status: 'cancelled' })
    await expect(b.open({})).rejects.toThrow(/not available/)
  })
})

import { createPersonalizationBridge, sanitizePersonalizeMedia, OPEN_GRACE_MS, type PersonalizeOpenArgs } from '@/src/lib/outreach/studioHost'

describe('studio host bridge: Personalized Images', () => {
  const vid = { url: 'https://cdn.x.co/a.mp4', mediaType: 'video', duration: 27 }
  it('refuses media without a permanent https link, with the reason', () => {
    expect(() => sanitizePersonalizeMedia({ url: 'blob:x' })).toThrow(/permanent https/)
    expect(() => sanitizePersonalizeMedia(null)).toThrow(/permanent https/)
    expect(sanitizePersonalizeMedia({ ...vid, aspectRatio: '16:9', poster: 'http://insecure' })).toEqual({ mediaType: 'video', url: vid.url, duration: 27, aspectRatio: '16:9' })
  })
  it('keys the saved design to the campaign and prospect, and returns only https outputs', async () => {
    let a!: PersonalizeOpenArgs
    const b = createPersonalizationBridge({ open: (x) => { a = x } })
    const p = b.open({ campaignId: 'c1', prospectId: 'p1', media: vid })
    expect(a.studioProjectId).toBe('outreach-c1-p1'); expect(a.originStudio).toBe('video-outreach')
    b.notifyOpened()
    a.onComplete({ outputs: { images: ['https://cdn.x.co/i.png', 'javascript:alert(1)', 'blob:zzz'], videos: [] }, projectId: 'proj_1' })
    b.notifyClosed()
    expect(await p).toEqual({ status: 'completed', campaignId: 'c1', prospectId: 'p1', images: ['https://cdn.x.co/i.png'], videos: [], projectId: 'proj_1' })
    expect(b.isOpen()).toBe(false)
  })
  it('closing without finishing is a cancel; a second open is refused while one is up', async () => {
    const b = createPersonalizationBridge({ open: () => {} })
    const p = b.open({ media: vid })
    await expect(b.open({ media: vid })).rejects.toThrow(/already open/)
    b.notifyOpened(); b.notifyClosed()
    expect(await p).toMatchObject({ status: 'cancelled', images: [] })
  })
  it('frees the caller when the host refuses to show the modal (e.g. not entitled)', async () => {
    vi.useFakeTimers()
    const b = createPersonalizationBridge({ open: async () => undefined })
    const p = b.open({ media: vid })
    await vi.advanceTimersByTimeAsync(OPEN_GRACE_MS + 50)
    expect(await p).toMatchObject({ status: 'cancelled' })
    expect(b.isOpen()).toBe(false)
    vi.useRealTimers()
  })
  it('reports an opener failure and unmount cleanup', async () => {
    const bad = createPersonalizationBridge({ open: () => { throw new Error('nope') } })
    await expect(bad.open({ media: vid })).rejects.toThrow('nope')
    const b = createPersonalizationBridge({ open: () => {} })
    const p = b.open({ media: vid }); b.dispose()
    expect(await p).toMatchObject({ status: 'cancelled' })
    await expect(b.open({ media: vid })).rejects.toThrow(/not available/)
  })
})
