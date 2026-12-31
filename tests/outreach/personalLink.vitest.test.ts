/* eslint-disable @typescript-eslint/no-explicit-any */
// Which address a prospect is sent: the /watch/ video page until their personal landing page is approved AND published, then that /p/ page; never a draft, unticked or out-of-date one.
import { describe, it, expect } from 'vitest'
import { publishedPageUrl, withPreviewThumb } from '../../apps/video-outreach/src/lib/outreach/personalLink.js'
import { outreachPlayerSrc } from '../../apps/video-outreach/src/lib/outreach/landingPage.js'
import { setApproval, markPublished } from '../../apps/video-outreach/src/lib/outreach/pageShare.js'
import { linkOfProspect, exportTable, exportCsv } from '../../apps/video-outreach/src/lib/outreach/campaignReview.js'

const STILL = 'https://proj.example/storage/v1/object/public/uploads/ann-still.jpg'
const WATCH = 'https://site.example/watch/vid12345?c=ann12345&firstName=Ann&company=Acme'
const PAGE_URL = 'https://site.example/p/abcdefgh12?c=ann12345'
// What Ann is sent: her page plus the player parameters of her /watch/ link (her contact id travels as `pc`; the page's own `c` is its contact). Never her email.
const SENT = `${PAGE_URL}&pc=ann12345&firstName=Ann&company=Acme`

const mk = (page: any = { pageId: 'abcdefgh12', contactId: 'ann12345', url: PAGE_URL, status: 'draft' }): any => ({
  name: 'Campaign',
  contacts: [{ id: 'ann12345', firstName: 'Ann', company: 'Acme', email: 'ann@acme.example', ...(page ? { page } : {}) }, { id: 'bob12345', firstName: 'Bob', company: 'Bobs' }],
  campaign: { id: 'c1', url: 'https://site.example/watch/vid12345', links: [
    { contactId: 'ann12345', link: WATCH, stillUrl: STILL },
    { contactId: 'bob12345', link: 'https://site.example/watch/vid12345?c=bob12345' },
  ] },
  pageReview: { ann12345: { at: '2026-12-01T00:00:00Z', included: ['name'], omitted: [], thumbnailUrl: STILL } },
})
const approve = (d: any) => { const r = setApproval(d, ['ann12345'], true); return { ...d, contacts: r.contacts, pageReview: r.pageReview } }
const publish = (d: any) => ({ ...d, contacts: markPublished(d).contacts })
const ann = (d: any) => d.campaign.links[0]

describe('the personal link follows what the owner published', () => {
  it('with no page made, the link stays the /watch/ page', () => {
    const d = mk(null)
    expect(publishedPageUrl(d, ann(d))).toBe('')
    expect(linkOfProspect(d, ann(d))).toBe(WATCH)
  })
  it('a draft page, and an approved page that is not published yet, are never used', () => {
    const d = mk()
    expect(publishedPageUrl(d, ann(d))).toBe('')
    expect(linkOfProspect(d, ann(d))).toBe(WATCH)
    const a = approve(d)
    expect(a.contacts[0].page.status).toBe('approved')
    expect(publishedPageUrl(a, ann(a))).toBe('')
  })
  it('after the owner ticks and publishes it, the link is that contact\u2019s /p/ page; others are unchanged', () => {
    const d = publish(approve(mk()))
    expect(d.contacts[0].page.status).toBe('published')
    expect(publishedPageUrl(d, ann(d))).toBe(SENT)
    expect(linkOfProspect(d, ann(d))).toBe(SENT)
    expect(publishedPageUrl(d, d.campaign.links[1])).toBe('')
    expect(linkOfProspect(d, d.campaign.links[1])).toBe('https://site.example/watch/vid12345?c=bob12345')
  })
  it('an unticked page that is somehow marked published, an out-of-date page and a non-https address are not used', () => {
    const unticked = mk({ pageId: 'abcdefgh12', contactId: 'ann12345', url: PAGE_URL, status: 'published' })
    expect(publishedPageUrl(unticked, ann(unticked))).toBe('')
    const d = publish(approve(mk()))
    d.campaign.links[0] = { ...ann(d), stillUrl: 'https://proj.example/storage/v1/object/public/uploads/new.jpg' }
    expect(publishedPageUrl(d, ann(d))).toBe('')
    const http = publish(approve(mk({ pageId: 'abcdefgh12', contactId: 'ann12345', url: 'http://site.example/p/abcdefgh12?c=ann12345', status: 'draft' })))
    expect(publishedPageUrl(http, ann(http))).toBe('')
  })
  it('a published page whose approval was taken back is not used', () => {
    const d: any = publish(approve(mk()))
    const r = setApproval(d, ['ann12345'], false)
    expect(publishedPageUrl({ ...d, contacts: r.contacts, pageReview: r.pageReview }, ann(d))).toBe('')
  })
  it('the CSV Page link column is empty for a draft and holds the published page after Publish', () => {
    const rev = (d: any) => ({ rows: [{ id: 'ann12345', status: 'approved', link: WATCH, pageLink: linkOfProspect(d, ann(d)), thumbnailUrl: '', stillUrl: STILL, waivedKeys: [], decision: { at: '' } }] })
    const draft = mk(); const live = publish(approve(mk()))
    expect(exportTable(draft, rev(draft))[1][6]).toBe('')
    expect(exportTable(live, rev(live))[1][6]).toBe(SENT)
    expect(exportCsv(live, rev(live))).toContain(SENT)
    expect(exportCsv(draft, rev(draft))).not.toContain('/p/')
  })
})

describe('the published page keeps the prospect\u2019s campaign-player parameters', () => {
  it('forwards only the known player parameters (greeting name, website background), never email, and never replaces the page\u2019s own c', () => {
    const d: any = publish(approve(mk()))
    d.campaign.links[0] = { ...ann(d), link: 'https://site.example/watch/vid12345?c=ann12345&firstName=Ann&company=Acme&email=ann%40acme.example&websiteShotUrl=https%3A%2F%2Fcdn.example%2Fshot.jpg&websiteShotUrl__f=50%2C20&websiteShotUrl__l=0.4&utm_source=x&junk=1' }
    const u = new URL(publishedPageUrl(d, ann(d)))
    expect(u.origin + u.pathname).toBe('https://site.example/p/abcdefgh12')
    expect(u.searchParams.get('c')).toBe('ann12345')
    expect(u.searchParams.get('pc')).toBe('ann12345')
    expect(u.searchParams.get('firstName')).toBe('Ann')
    expect(u.searchParams.get('websiteShotUrl')).toBe('https://cdn.example/shot.jpg')
    expect(u.searchParams.get('websiteShotUrl__f')).toBe('50,20')
    expect(u.searchParams.get('websiteShotUrl__l')).toBe('0.4')
    for (const k of ['email', 'utm_source', 'junk']) expect(u.searchParams.has(k)).toBe(false)
    expect(publishedPageUrl(d, ann(d)).toLowerCase()).not.toContain('acme.example')
  })
  it('copies exactly the names the player reads: each name token, website, job title, every image token and its focus/brightness; never returnUrl, cancelUrl, nextUrl, profileUrl or email', () => {
    const real = ['firstName', 'lastName', 'fullName', 'company', 'website', 'jobTitle', 'websiteShotUrl', 'logoUrl', 'avatarUrl', 'productImageUrl', 'brandImageUrl', 'ctaImageUrl', 'firstFrameUrl', 'lastFrameUrl', 'serviceImageUrl', 'locationImageUrl', 'pageBackgroundUrl', 'logoUrl__f', 'logoUrl__l', 'websiteShotUrl__f', 'websiteShotUrl__l']
    const bad = ['returnUrl', 'cancelUrl', 'nextUrl', 'profileUrl', 'redirectUrl', 'websiteShotUrlFocus', 'email']
    const d: any = publish(approve(mk()))
    const q = new URLSearchParams(); q.set('c', 'ann12345')
    for (const k of [...real, ...bad]) q.set(k, k === 'email' ? 'ann@acme.example' : `https://cdn.example/${k}`)
    d.campaign.links[0] = { ...ann(d), link: `https://site.example/watch/vid12345?${q}` }
    const u = new URL(publishedPageUrl(d, ann(d)))
    for (const k of real) expect(u.searchParams.get(k), k).toBe(`https://cdn.example/${k}`)
    for (const k of bad) expect(u.searchParams.has(k), k).toBe(false)
    expect(u.searchParams.get('pc')).toBe('ann12345')
    // and the page hands the same names (and no others) to its player
    const src = new URL(outreachPlayerSrc('https://site.example/watch/vid12345', u.search, 'https://site.example') as string)
    for (const k of real) expect(src.searchParams.has(k), k).toBe(true)
    for (const k of bad) expect(src.searchParams.has(k), k).toBe(false)
  })
  it('the page hands those parameters to its embedded player, with the contact id as c', () => {
    const d: any = publish(approve(mk()))
    const search = new URL(publishedPageUrl(d, ann(d))).search
    const src = new URL(outreachPlayerSrc('https://site.example/watch/vid12345', search, 'https://site.example') as string)
    expect(src.pathname).toBe('/watch/vid12345')
    expect(src.searchParams.get('embed')).toBe('1')
    expect(src.searchParams.get('c')).toBe('ann12345')
    expect(src.searchParams.get('firstName')).toBe('Ann')
    expect(src.searchParams.get('company')).toBe('Acme')
    expect(src.searchParams.has('pc')).toBe(false)
  })
  it('a page link whose c is the page\u2019s own contact still plays that contact\u2019s greeting: pc wins over c', () => {
    const src = new URL(outreachPlayerSrc('https://site.example/watch/vid12345', '?c=pagecontact1&pc=ann12345', 'https://site.example') as string)
    expect(src.searchParams.get('c')).toBe('ann12345')
    expect(new URL(outreachPlayerSrc('https://site.example/watch/vid12345', '?c=ann12345', 'https://site.example') as string).searchParams.get('c')).toBe('ann12345')
  })
})

describe('a /watch/ link carries the prospect\u2019s own thumbnail for its social preview', () => {
  it('adds thumb only to a plain /watch/ link of a prospect with a valid thumbnail, keeping the rest of the address', () => {
    const u = new URL(withPreviewThumb(WATCH, { stillUrl: STILL }))
    expect(u.searchParams.get('thumb')).toBe(STILL)
    expect(u.searchParams.get('c')).toBe('ann12345')
  })
  it('leaves the link as it was with no thumbnail, an animated GIF, plain http, or a /p/ page', () => {
    expect(withPreviewThumb(WATCH, {})).toBe(WATCH)
    expect(withPreviewThumb(WATCH, { thumbnailUrl: 'https://proj.example/a.gif' })).toBe(WATCH)
    expect(withPreviewThumb(WATCH, { stillUrl: 'http://proj.example/a.jpg' })).toBe(WATCH)
    expect(withPreviewThumb(PAGE_URL, { stillUrl: STILL })).toBe(PAGE_URL)
    expect(withPreviewThumb('not a url', { stillUrl: STILL })).toBe('not a url')
  })
})
