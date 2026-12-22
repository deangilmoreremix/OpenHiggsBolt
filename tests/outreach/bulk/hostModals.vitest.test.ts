// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { cleanVideoPagesRequest, cleanPickedPage, cleanPersonalizationRequest, cleanPersonalizationOutput, createModalGate, installOutreachModalHooks } from '../../../src/lib/outreach/hostModals'

describe('cleanVideoPagesRequest (input comes from an iframe)', () => {
  it('keeps an https video, clips text, drops scripts and non-https links', () => {
    const r = cleanVideoPagesRequest({ video: { url: 'https://cdn.example/v.mp4', title: ' My   video '.repeat(40), thumbnail_url: 'http://insecure/p.jpg', studio: 'outreach' }, campaignId: 'camp_12345', prospectId: 'p1', masterPageId: 'abcdefgh12' })
    expect(r.video?.url).toBe('https://cdn.example/v.mp4'); expect(r.video?.title.length).toBeLessThanOrEqual(120); expect(r.video?.posterUrl).toBeNull()
    expect(r.campaignId).toBe('camp_12345'); expect(r.masterPageId).toBe('abcdefgh12')
  })
  it('opens with no video rather than a javascript: link, and ignores a malformed master page id', () => {
    const r = cleanVideoPagesRequest({ video: { url: 'javascript:alert(1)' }, masterPageId: '../../x' } as any)
    expect(r.video).toBeNull(); expect(r.masterPageId).toBe('')
    expect(cleanVideoPagesRequest(null).customers).toEqual([])
  })
  it('passes only known customer fields, bounded', () => {
    const r = cleanVideoPagesRequest({ customers: [{ firstName: 'Ann', company: 'Acme', apiKey: 'sk-secret', token: 't' }, 'x', null, {}] })
    expect(r.customers).toEqual([{ firstName: 'Ann', company: 'Acme' }])
    expect(cleanVideoPagesRequest({ customers: Array.from({ length: 500 }, () => ({ company: 'A' })) }).customers).toHaveLength(200)
  })
})

describe('cleanPickedPage', () => {
  it('returns ids and links only, never the page body', () => {
    const r = cleanPickedPage({ id: 'abcdefgh12', url: 'https://h/p/abcdefgh12', published: false, page: { title: 'T', config: { secret: 1 } }, contacts: [{ fields: { email: 'a@b.co' } }] }, 'https://h')
    expect(r).toEqual({ id: 'abcdefgh12', url: 'https://h/p/abcdefgh12', published: false, title: 'T' })
  })
  it('builds the link itself when the url is unusable, and rejects a bad id', () => {
    expect(cleanPickedPage({ id: 'abcdefgh12', url: 'http://x' }, 'https://h/')?.url).toBe('https://h/p/abcdefgh12')
    expect(cleanPickedPage({ id: 'no' }, 'https://h')).toBeNull(); expect(cleanPickedPage(null, 'https://h')).toBeNull()
  })
})

describe('personalization request / output', () => {
  it('refuses with a plain message when there is no https media', () => {
    expect(() => cleanPersonalizationRequest({ media: { url: 'http://x/v.mp4' } })).toThrow(/permanent https/)
    expect(() => cleanPersonalizationRequest(undefined)).toThrow()
  })
  it('only edits a page when it is asked to and the page id is valid', () => {
    expect(cleanVideoPagesRequest({ edit: true, masterPageId: 'HostPage01' }).edit).toBe(true)
    expect(cleanVideoPagesRequest({ edit: true, masterPageId: 'x' }).edit).toBe(false)
    expect(cleanVideoPagesRequest({ edit: 'yes', masterPageId: 'HostPage01' }).edit).toBe(false)
    expect(cleanVideoPagesRequest({ masterPageId: 'HostPage01' }).edit).toBe(false)
  })
  it('keeps business facts that are text, and only an https logo', () => {
    const r = cleanPersonalizationRequest({ media: { url: 'https://c/v.mp4' }, business: { name: 'Acme', logoUrl: 'http://x/l.png', website: 'https://acme.example', cookie: 'x' } })
    expect(r.business).toEqual({ name: 'Acme', website: 'https://acme.example' }); expect(r.media.mediaType).toBe('video')
  })
  it('hands back only https outputs', () => {
    expect(cleanPersonalizationOutput({ outputs: { images: ['https://c/a.png', 'data:image/png;base64,AAA', 'http://c/b.png'], videos: ['https://c/v.mp4'], prompts: ['secret prompt'] }, projectId: 'proj_12345' })).toEqual({ images: ['https://c/a.png'], videos: ['https://c/v.mp4'], projectId: 'proj_12345' })
    expect(cleanPersonalizationOutput(undefined)).toEqual({ images: [], videos: [], projectId: '' })
  })
})

describe('createModalGate', () => {
  const mk = () => { let settleIt: any; const mount = vi.fn((_r: any, s: any) => { settleIt = s }); const unmount = vi.fn(); const g = createModalGate<any, string>(mount, unmount); return { g, mount, unmount, settle: (r: any) => settleIt(r) } }
  it('settles once with the result, then allows a new window', async () => {
    const { g, settle, unmount } = mk(); const p = g.open({}); expect(g.isOpen()).toBe(true); settle('x'); settle('y')
    await expect(p).resolves.toBe('x'); expect(unmount).toHaveBeenCalledTimes(1); expect(g.isOpen()).toBe(false)
    const p2 = g.open({}); settle(null); await expect(p2).resolves.toBeNull()
  })
  it('refuses a second window while one is open (no duplicate instances)', async () => {
    const { g, mount, settle } = mk(); const p = g.open({}); await expect(g.open({})).rejects.toThrow(/already open/); expect(mount).toHaveBeenCalledTimes(1); settle('a'); await p
  })
  it('dispose settles the pending one with null and refuses later opens (no stale callbacks)', async () => {
    const { g, settle } = mk(); const p = g.open({}); g.dispose(); await expect(p).resolves.toBeNull(); settle('late'); await expect(g.open({})).rejects.toThrow(/closed/)
  })
})

describe('installOutreachModalHooks', () => {
  it('validates input before the host api sees it, and removes only its own hooks', async () => {
    const win: any = { other: 1, location: { origin: 'https://h' } }
    const api = { openVideoPages: vi.fn(async () => null), openPersonalization: vi.fn(async () => null), openMyPages: vi.fn() }
    const off = installOutreachModalHooks(win, api)
    await win.__ovOpenVideoPages({ video: { url: 'http://bad' } }); expect((api.openVideoPages.mock.calls[0] as any[])[0].video).toBeNull()
    await expect(win.__ovOpenPersonalization({})).rejects.toThrow(); expect(api.openPersonalization).not.toHaveBeenCalled()
    win.__ovOpenMyPages(); expect(api.openMyPages).toHaveBeenCalled()
    off(); expect(win.__ovOpenVideoPages).toBeUndefined(); expect(win.other).toBe(1)
  })
})
