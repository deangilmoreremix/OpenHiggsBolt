// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { installHostModalHooks, cleanContacts, cleanThumbData, cleanVideo } from '../../../src/lib/outreach/hostModalHooks'
import { contactsForPages, thumbDataFor, attachThumbnail, applyHostThumbs } from '../../../apps/video-outreach/src/components/outreach/HostWindows.js'

const openers = () => ({ videoPages: vi.fn(), myPages: vi.fn(), personalization: vi.fn(), thumbnailDesigner: vi.fn() })

describe('host modal hooks', () => {
  it('opens Video Pages with the campaign video and prospects, and settles with the saved page', async () => {
    const win: any = {}; const o = openers(); installHostModalHooks(win, o as any)
    const p = win.__ovOpenVideoPages({ video: { url: 'https://cdn.example/v.mp4', name: 'Spring', duration: 20 }, contacts: [{ id: 'c1', firstName: 'Ada', evil: '<x>' }, null, 7], preselect: 'all' })
    const [req, done] = o.videoPages.mock.calls[0] as any[]
    expect(req.video).toMatchObject({ url: 'https://cdn.example/v.mp4', kind: 'video', studio: 'outreach' })
    expect(req.customers).toEqual([{ id: 'c1', firstName: 'Ada' }]) // unknown keys and non-objects never reach the app
    expect(req.preselect).toBe('all')
    done({ id: 'page12345', url: 'https://h/p/page12345', published: false })
    await expect(p).resolves.toMatchObject({ id: 'page12345' })
  })
  it('settles with null when a window is closed without a result, and ignores later calls from the same window', async () => {
    const win: any = {}; const o = openers(); installHostModalHooks(win, o as any)
    const p = win.__ovOpenVideoPages({ video: { url: 'https://cdn.example/v.mp4' } })
    const done = (o.videoPages.mock.calls[0] as any[])[1]
    await expect(win.__ovOpenVideoPages({ video: { url: 'https://cdn.example/v.mp4' } })).rejects.toThrow(/already open/)
    done(null); done({ id: 'late', url: 'x', published: false })
    await expect(p).resolves.toBeNull()
    win.__ovOpenVideoPages({ video: { url: 'https://cdn.example/v.mp4' } }) // can be opened again
    expect(o.videoPages).toHaveBeenCalledTimes(2)
  })
  it('refuses a video that is not a permanent https link (blob:, http:, javascript:)', async () => {
    const win: any = {}; const o = openers(); installHostModalHooks(win, o as any)
    for (const url of ['blob:https://h/1', 'http://x/v.mp4', 'javascript:alert(1)', '']) await expect(win.__ovOpenVideoPages({ video: { url } })).rejects.toThrow(/https/)
    await expect(win.__ovOpenPersonalization({ media: { url: 'blob:https://h/1' } })).rejects.toThrow(/https/)
    expect(o.videoPages).not.toHaveBeenCalled(); expect(o.personalization).not.toHaveBeenCalled()
  })
  it('hands Personalization a studio source and the Thumbnail Designer cleaned start values', async () => {
    const win: any = {}; const o = openers(); installHostModalHooks(win, o as any)
    win.__ovOpenPersonalization({ media: { url: 'https://cdn.example/v.mp4', poster: 'http://no', duration: 20 }, title: 'T', projectId: 'cmp1' })
    const opt: any = (o.personalization.mock.calls[0] as any[])[0]
    expect(opt).toMatchObject({ originStudio: 'video-outreach', studioProjectId: 'cmp1', media: { mediaType: 'video', url: 'https://cdn.example/v.mp4', poster: null, duration: 20 } })
    win.__ovOpenThumbnailDesigner({ personalization: { firstName: 'Ada', logoUrl: 'https://l/x.png', screenshotUrl: 'javascript:1', brandColor: 'red', productUrls: ['https://p/1', 'ftp://x'] }, videoUrl: 'blob:https://h/abc', aspectRatio: '16:9' })
    const req: any = (o.thumbnailDesigner.mock.calls[0] as any[])[0]
    expect(req.personalization).toEqual({ firstName: 'Ada', logoUrl: 'https://l/x.png', productUrls: ['https://p/1'] })
    expect(req.videoUrl).toBe('blob:https://h/abc'); expect(req.aspectRatio).toBe('16:9')
  })
  it('removes the hooks again', () => {
    const win: any = {}; const off = installHostModalHooks(win, openers() as any)
    expect(typeof win.__ovOpenThumbnailDesigner).toBe('function'); off()
    expect(win.__ovOpenThumbnailDesigner).toBeUndefined(); expect(win.__ovOpenMyPages).toBeUndefined()
  })
  it('cleaners bound their input', () => {
    expect(cleanContacts(Array.from({ length: 900 }, () => ({ firstName: 'a' }))).length).toBe(500)
    expect(cleanVideo({ url: 'https://x/v.mp4', kind: 'image' })).toMatchObject({ kind: 'image' })
    expect(cleanThumbData({ brandColor: '#22d3ee', durationSeconds: 12, headline: 'x'.repeat(900) }).headline).toHaveLength(200)
  })
})

describe('studio side of the host windows', () => {
  it('builds Video Pages customers, designer start values and the thumbnail attachment', () => {
    expect(contactsForPages([{ id: 'a', firstName: 'Ada', company: 'X', secret: 1 }, { id: 'b' }])).toEqual([{ id: 'a', firstName: 'Ada', lastName: undefined, company: 'X', email: undefined, jobTitle: undefined, website: undefined }])
    expect(thumbDataFor({ contact: { firstName: 'Ada', company: 'X' }, logo: 'https://l/1.png', siteShot: 'http://insecure', cta: 'Book', durationSeconds: 20 }))
      .toMatchObject({ firstName: 'Ada', businessName: 'X', logoUrl: 'https://l/1.png', screenshotUrl: '', cta: 'Book', durationSeconds: 20 })
    const draft: any = { email: {}, campaign: { links: [{ contactId: 'a', thumbnailUrl: 'old' }, { contactId: 'b', thumbnailUrl: 'keep' }] } }
    const out = attachThumbnail(draft, 'a', { url: 'https://t/a.png', project: { p: 1 }, type: 'image/png', width: 1280, height: 720 })
    expect(out.attached).toBe(true)
    expect(out.links).toEqual([expect.objectContaining({ contactId: 'a', thumbnailUrl: 'https://t/a.png', stillUrl: 'https://t/a.png' }), { contactId: 'b', thumbnailUrl: 'keep' }])
    expect(out.hostThumbs.a.project).toEqual({ p: 1 })
    expect(attachThumbnail({ email: {}, campaign: null }, 'a', { url: 'https://t/a.png', project: {}, type: 'image/gif', width: 1, height: 1 }).attached).toBe(false)
  })

  it('keeps designer thumbnails when generate rebuilds the campaign links', () => {
    const rebuilt = [{ contactId: 'a', link: 'L1' }, { contactId: 'b', link: 'L2' }]
    const out = applyHostThumbs(rebuilt, { a: { url: 'https://t/a.gif', type: 'image/gif' }, z: { url: 'https://t/z.png', type: 'image/png' } })
    expect(out[0]).toMatchObject({ contactId: 'a', thumbnailUrl: 'https://t/a.gif', thumbVariant: 'host-designer' })
    expect(out[1]).toEqual({ contactId: 'b', link: 'L2' })
    expect(applyHostThumbs(rebuilt, undefined)).toEqual(rebuilt)
    expect(applyHostThumbs([{ contactId: 'a' }], { a: { url: 'https://t/a.png', type: 'image/png' } })[0].stillUrl).toBe('https://t/a.png')
  })

  it('attaches a GIF with its still for email apps that do not animate', () => {
    const draft: any = { email: {}, campaign: { links: [{ contactId: 'a' }] } }
    const out = attachThumbnail(draft, 'a', { url: 'https://t/a.gif', stillUrl: 'https://t/a.jpg', project: {}, type: 'image/gif', width: 600, height: 338 })
    expect(out.links[0]).toMatchObject({ thumbnailUrl: 'https://t/a.gif', stillUrl: 'https://t/a.jpg', thumbVariant: 'host-designer' })
    expect(applyHostThumbs([{ contactId: 'a' }], out.hostThumbs)[0]).toMatchObject({ thumbnailUrl: 'https://t/a.gif', stillUrl: 'https://t/a.jpg' })
  })
})
