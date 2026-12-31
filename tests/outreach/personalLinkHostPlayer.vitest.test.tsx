// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://site.example/"}
/* eslint-disable @typescript-eslint/no-explicit-any */
// PR review: "Support campaign players in the public renderer before switching links". A personal page made through the app host stores the campaign's /watch/<id> address as its
// video, and the host's public route (app/p/[slug]/PublicPage.tsx -> src/lib/landingPages/puck/components.jsx VideoPlayer) used to hand it to a native <video src>, which cannot
// play an HTML page. These tests render the REAL host component and follow the real link a prospect is sent all the way to the iframe the page makes.
import { describe, it, expect, vi, afterEach } from 'vitest'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; (globalThis as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } })
import { PageContext, ViewerContext } from '../../src/lib/landingPages/puck/context.js'
import { VideoPlayer } from '../../src/lib/landingPages/puck/components.jsx'
import { createPersonalPage } from '../../src/lib/outreach/personalPageHost'
import { publishedPageUrl } from '../../apps/video-outreach/src/lib/outreach/personalLink.js'
import { setApproval, markPublished } from '../../apps/video-outreach/src/lib/outreach/pageShare.js'

const ORIGIN = window.location.origin
const WATCH = `${ORIGIN}/watch/vid12345`
const MP4 = 'https://proj.example/storage/v1/object/public/videos/intro.mp4'
const ctx = (video_url: string, extra: any = {}) => ({ page: { id: 'p1', title: 'Hello', video_url, poster_url: null }, tokens: {}, handlers: {}, preview: false, ...extra })

async function mount(videoUrl: string, search = '', extra: any = {}, viewer: any = {}, slot: any = {}) {
  window.history.replaceState({}, '', `/p/abcdefgh12${search}`)
  const host = document.createElement('div'); document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => { root.render(<PageContext.Provider value={ctx(videoUrl, extra) as any}><ViewerContext.Provider value={viewer}><VideoPlayer {...slot} /></ViewerContext.Provider></PageContext.Provider>) })
  return { host, unmount: () => act(async () => root.unmount()) }
}
afterEach(() => { document.body.innerHTML = ''; window.history.replaceState({}, '', '/') })

describe('host /p/ page: a campaign /watch/ video is the campaign player, a real media file stays a native <video>', () => {
  it('a real media file plays in a native <video>, no iframe', async () => {
    const m = await mount(MP4)
    expect(m.host.querySelector('video')?.getAttribute('src')).toBe(MP4)
    expect(m.host.querySelector('iframe')).toBeNull()
    await m.unmount()
  })
  it('an HLS playlist and a storage file stay native too (never the campaign path)', async () => {
    for (const u of ['https://cdn.example/live/stream.m3u8', 'https://proj.example/storage/v1/object/public/v/watch/abcdefgh.webm']) {
      const m = await mount(u)
      expect(m.host.querySelector('iframe')).toBeNull()
      expect(m.host.querySelector('video')).not.toBeNull()
      await m.unmount()
    }
  })
  it('a campaign /watch/ address becomes the campaign player iframe, with the greeting parameters and the contact id the player needs (pc -> c)', async () => {
    const m = await mount(WATCH, '?c=pagec12345&pc=ann12345&firstName=Ann&company=Acme&websiteShotUrl=https%3A%2F%2Fshots.example%2Fa.png&firstname=Ann')
    expect(m.host.querySelector('video')).toBeNull()
    const src = new URL(m.host.querySelector('iframe')!.getAttribute('src')!)
    expect(src.origin + src.pathname).toBe(`${ORIGIN}/watch/vid12345`)
    expect(src.searchParams.get('embed')).toBe('1')
    expect(src.searchParams.get('c')).toBe('ann12345')            // the campaign contact, not the page's own contact (pagec12345)
    expect(src.searchParams.get('firstName')).toBe('Ann')
    expect(src.searchParams.get('company')).toBe('Acme')
    expect(src.searchParams.get('websiteShotUrl')).toBe('https://shots.example/a.png')
    expect(src.searchParams.has('pc')).toBe(false)
    expect(src.toString()).not.toContain('pagec12345')
    await m.unmount()
  })
  it('an address on another site is never framed (it falls back to the page\u2019s ordinary video handling)', async () => {
    const m = await mount('https://other.example/watch/vid12345', '?pc=ann12345')
    expect(m.host.querySelector('iframe')).toBeNull()
    await m.unmount()
  })
  it('the editor preview and a "still only" slot do not play the campaign player', async () => {
    const a = await mount(WATCH, '?pc=ann12345', { preview: true })
    expect(a.host.querySelector('iframe')).toBeNull(); await a.unmount()
    const b = await mount(WATCH, '?pc=ann12345', {}, { type: 'still' })
    expect(b.host.querySelector('iframe')).toBeNull(); await b.unmount()
  })
  it('the server HTML makes no <video> of the /watch/ address and no iframe (the iframe is set in the browser, so server and first render agree)', () => {
    const out = renderToStaticMarkup(<PageContext.Provider value={ctx(WATCH) as any}><VideoPlayer /></PageContext.Provider>)
    expect(out).not.toContain('<video')
    expect(out).not.toContain('<iframe')
    expect(out).toContain('data-video-kind="campaign"')
  })
})

describe('a section\u2019s own video (slotVideo) is resolved before the campaign player is chosen', () => {
  const OTHER_MP4 = 'https://proj.example/storage/v1/object/public/videos/own.mp4'
  it('page video is a campaign address, the section sets its own mp4: native <video> with that mp4, no campaign iframe', async () => {
    const m = await mount(WATCH, '?pc=ann12345', {}, {}, { slotVideo: OTHER_MP4 })
    expect(m.host.querySelector('iframe')).toBeNull()
    expect(m.host.querySelector('video')?.getAttribute('src')).toBe(OTHER_MP4)
    await m.unmount()
  })
  it('page video is an mp4, the section sets a campaign address: the campaign iframe', async () => {
    const m = await mount(MP4, '?pc=ann12345&firstName=Ann', {}, {}, { slotVideo: WATCH })
    expect(m.host.querySelector('video')).toBeNull()
    const src = new URL(m.host.querySelector('iframe')!.getAttribute('src')!)
    expect(src.origin + src.pathname).toBe(`${ORIGIN}/watch/vid12345`)
    expect(src.searchParams.get('c')).toBe('ann12345')
    await m.unmount()
  })
  it('a tokenized slotVideo ({{custom3}}) is filled first: it picks the iframe or the native video from the contact\u2019s own value', async () => {
    const withToken = (custom3: string) => ({ tokens: { custom3 } })
    const a = await mount(MP4, '?pc=ann12345', withToken(WATCH), {}, { slotVideo: '{{custom3}}' })
    expect(a.host.querySelector('iframe')).not.toBeNull(); expect(a.host.querySelector('video')).toBeNull()
    await a.unmount()
    const b = await mount(WATCH, '?pc=ann12345', withToken(OTHER_MP4), {}, { slotVideo: '{{custom3}}' })
    expect(b.host.querySelector('iframe')).toBeNull(); expect(b.host.querySelector('video')?.getAttribute('src')).toBe(OTHER_MP4)
    await b.unmount()
    // an empty token falls back to the page's video
    const c = await mount(WATCH, '?pc=ann12345', withToken(''), {}, { slotVideo: '{{custom3}}' })
    expect(c.host.querySelector('iframe')).not.toBeNull()
    await c.unmount()
  })
  it('no section override and a campaign page address: the campaign iframe, as before', async () => {
    const m = await mount(WATCH, '?pc=ann12345', {}, {}, { slotVideo: '' })
    expect(m.host.querySelector('iframe')).not.toBeNull()
    expect(m.host.querySelector('video')).toBeNull()
    await m.unmount()
  })
})

describe('a playlist or branching clip is resolved before the campaign player is chosen (active clip, then the section video, then the page video)', () => {
  const CLIP1 = 'https://proj.example/storage/v1/object/public/videos/clip1.mp4'
  const CLIP2 = 'https://proj.example/storage/v1/object/public/videos/clip2.mp4'
  const playlist = (...urls: string[]) => ({ playlist: JSON.stringify(urls.map((url, i) => ({ id: `c${i + 1}`, url, title: `Clip ${i + 1}` }))) })
  const branching = (...urls: string[]) => ({ branching: JSON.stringify({ start: 'a', nodes: urls.map((url, i) => ({ id: i ? 'b' : 'a', url, title: `Node ${i + 1}`, choices: i ? [] : [{ label: 'More', to: 'b' }] })) }) })
  it('a playlist whose first clip is an mp4 plays that clip natively, whether the page or the section holds a campaign address', async () => {
    const a = await mount(WATCH, '?pc=ann12345', {}, playlist(CLIP1, CLIP2))
    expect(a.host.querySelector('iframe')).toBeNull(); expect(a.host.querySelector('video')?.getAttribute('src')).toBe(CLIP1)
    await a.unmount()
    const b = await mount(MP4, '?pc=ann12345', {}, playlist(CLIP1, CLIP2), { slotVideo: WATCH })
    expect(b.host.querySelector('iframe')).toBeNull(); expect(b.host.querySelector('video')?.getAttribute('src')).toBe(CLIP1)
    await b.unmount()
  })
  it('a branching graph whose start clip is an mp4 plays it natively, with the choices still offered', async () => {
    const m = await mount(WATCH, '?pc=ann12345', {}, branching(CLIP1, CLIP2))
    expect(m.host.querySelector('iframe')).toBeNull(); expect(m.host.querySelector('video')?.getAttribute('src')).toBe(CLIP1)
    await m.unmount()
  })
  it('clips are file addresses only (a /watch/ address is dropped by the playlist rules, so no clip is active) and the campaign page or section video decides', async () => {
    const a = await mount(WATCH, '?pc=ann12345&firstName=Ann', {}, playlist(WATCH))
    expect(a.host.querySelector('video')).toBeNull()
    const src = new URL(a.host.querySelector('iframe')!.getAttribute('src')!)
    expect(src.origin + src.pathname).toBe(`${ORIGIN}/watch/vid12345`); expect(src.searchParams.get('c')).toBe('ann12345'); expect(src.searchParams.get('firstName')).toBe('Ann')
    await a.unmount()
    const b = await mount(MP4, '?pc=ann12345', {}, branching(WATCH), { slotVideo: WATCH })
    expect(b.host.querySelector('iframe')).not.toBeNull(); expect(b.host.querySelector('video')).toBeNull()
    await b.unmount()
  })
  it('with no clips (an empty or invalid playlist) the section video, then the page video, decide as before', async () => {
    const a = await mount(WATCH, '?pc=ann12345', {}, { playlist: '[]', branching: '{"nodes":[]}' }, { slotVideo: MP4 })
    expect(a.host.querySelector('iframe')).toBeNull(); expect(a.host.querySelector('video')?.getAttribute('src')).toBe(MP4)
    await a.unmount()
    const b = await mount(WATCH, '?pc=ann12345', {}, { playlist: 'not json' })
    expect(b.host.querySelector('iframe')).not.toBeNull()
    await b.unmount()
  })
})

describe('end to end: the link the owner copies plays the campaign video on the host page', () => {
  const STILL = 'https://proj.example/storage/v1/object/public/uploads/ann-still.jpg'
  it('createPersonalPage (host) -> publishedPageUrl (studio) -> the page the prospect opens makes the campaign player iframe for THEIR contact', async () => {
    const api: any = {
      createPage: async () => ({ id: 'abcdefgh12', published: false }),
      getPage: async () => { throw Object.assign(new Error('x'), { status: 404 }) },
      addContacts: async () => [{ id: 'pagec12345' }], setContactVariant: async () => ({}), removeContact: async () => ({}),
    }
    const made = await createPersonalPage(api, { videoUrl: WATCH, title: 'T', contact: { firstname: 'Ann' }, variant: { headline: 'Hi' } }, ORIGIN)
    expect(made.url).toBe(`${ORIGIN}/p/abcdefgh12?c=pagec12345`)   // the page's own contact id is in c
    const d: any = {
      contacts: [{ id: 'ann12345', firstName: 'Ann', company: 'Acme', page: { pageId: 'abcdefgh12', contactId: 'pagec12345', url: made.url, status: 'draft' } }],
      campaign: { id: 'c1', url: WATCH, links: [{ contactId: 'ann12345', link: `${WATCH}?c=ann12345&firstName=Ann&company=Acme&email=ann%40acme.example`, stillUrl: STILL }] },
      pageReview: { ann12345: { at: '2026-12-01T00:00:00Z', included: ['name'], omitted: [], thumbnailUrl: STILL } },
    }
    const a = setApproval(d, ['ann12345'], true)
    const dd = { ...d, contacts: a.contacts, pageReview: a.pageReview }
    const published = { ...dd, contacts: markPublished(dd).contacts }
    const link = publishedPageUrl(published, published.campaign.links[0])
    expect(link).toContain('/p/abcdefgh12')
    const u = new URL(link)
    const m = await mount(WATCH, u.search)
    const src = new URL(m.host.querySelector('iframe')!.getAttribute('src')!)
    expect(src.searchParams.get('c')).toBe('ann12345')
    expect(src.searchParams.get('firstName')).toBe('Ann')
    expect(src.searchParams.get('company')).toBe('Acme')
    expect(src.toString()).not.toContain('email')
    expect(src.toString()).not.toContain('pagec12345')
    await m.unmount()
  })
})
