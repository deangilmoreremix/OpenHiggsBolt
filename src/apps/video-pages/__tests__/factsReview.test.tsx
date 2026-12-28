// @vitest-environment jsdom
// Task 03: the review shows videos, offers and contact details with their facts; each can be edited, approved, removed or added.
import { describe, it, expect, beforeEach } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react'

import BusinessProfileReview from '../BusinessProfileReview'
import { normalizeDiscovery } from '@/src/lib/landingPages/enhance/businessProfile.js'
import { approvedView } from '@/src/lib/landingPages/enhance/approvedView.js'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
const S = 'https://acme.example/'
const raw = {
  discoveredAssets: [],
  business_profile: {
    website: S, name: 'Acme', about_text: 'We fix things.', extracted_at: '2026-12-01T09:00:00Z',
    phone: { value: '555.234.5678', source_url: S + 'contact', method: 'json-ld', confidence: 0.9 },
    email: { value: 'info@acme.example', source_url: S + 'contact', method: 'mailto', confidence: 0.8 },
    video_items: [
      { url: S + 'media/tour.mp4', kind: 'file', title: 'Shop tour', thumbnail_url: S + 'p/poster.jpg', source_url: S + 'about', method: 'video-tag', confidence: 0.85 },
      { url: 'https://www.youtube.com/embed/abcDEF12345', kind: 'embed', provider: 'youtube', title: 'Our story', source_url: S, method: 'iframe', confidence: 0.85 },
    ],
    offers: [
      { text: 'Winter tune-up: 20% off', title: 'Winter tune-up', discount: '20% off', conditions: 'New customers only', valid_until: '2099-12-31', source_url: S + 'deals', method: 'json-ld', confidence: 0.8 },
      { text: 'Summer special 10% off', discount: '10% off', valid_until: '2020-06-30', source_url: S + 'deals', method: 'json-ld', confidence: 0.8 },
      { text: 'Free quote on every job', source_url: S, method: 'page-text', confidence: 0.5 },
    ],
    contact_points: [
      { kind: 'phone', value: '+15550109999', label: 'Service line', source_url: S, method: 'tel', confidence: 0.8 },
      { kind: 'email', value: 'joe.smith@gmail.com', source_url: S + 'team', method: 'mailto', confidence: 0.8 },
      { kind: 'contact_page', value: S + 'contact-us', label: 'Contact', source_url: S, method: 'link', confidence: 0.7 },
    ],
  },
}
let current: any
function Harness() {
  const [p, setP] = React.useState<any>(current)
  return <BusinessProfileReview profile={p} onChange={(n: any) => { current = n; setP(n) }} />
}
const mount = () => { const h = document.createElement('div'); document.body.appendChild(h); act(() => { createRoot(h).render(<Harness />) }); return h }
const click = (el: Element) => act(() => { (el as HTMLElement).click() })
const type = (el: HTMLInputElement | HTMLTextAreaElement, v: string) => act(() => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v)
  el.dispatchEvent(new Event('input', { bubbles: true }))
})
const blur = (el: Element) => act(() => { (el as HTMLElement).focus(); el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); (el as HTMLElement).blur() })
const pick = (el: HTMLSelectElement, v: string) => act(() => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('change', { bubbles: true })) })
const q = <T extends Element = HTMLElement>(h: Element, sel: string) => h.querySelector(sel) as T
const video = (h: Element, title: string) => [...h.querySelectorAll('[data-video]')].find((e) => (e.querySelector('input[id$="-title"]') as HTMLInputElement).value === title) as HTMLElement
const offer = (h: Element, title: string) => [...h.querySelectorAll('[data-offer]')].find((e) => (e.querySelector('input[id^="bp-offer-"]:not([id*="-discount"]):not([id*="-from"]):not([id*="-until"])') as HTMLInputElement | null)?.value === title) as HTMLElement

beforeEach(() => { document.body.innerHTML = ''; current = normalizeDiscovery(raw, { websiteUrl: S, now: '2026-12-01T10:00:00.000Z' }) })

describe('videos in the review', () => {
  it('shows title, picture, kind, source page, read date; nothing is ticked; an embed says it plays inside the player', () => {
    const h = mount()
    const tour = video(h, 'Shop tour')
    expect(tour.textContent).toMatch(/Video file/); expect(tour.textContent).toMatch(/read 2026-12-01/)
    expect(q(tour, 'img').getAttribute('src')).toBe(S + 'p/poster.jpg')
    expect(q(tour, 'a[href="https://acme.example/about"]')).toBeTruthy()
    expect(tour.getAttribute('data-usable')).toBe('false'); expect((q(tour, 'input[type="checkbox"]') as HTMLInputElement).checked).toBe(false)
    const yt = video(h, 'Our story')
    expect(yt.textContent).toMatch(/YouTube embed/); expect(q(yt, '[data-video-embed]').textContent).toMatch(/plays inside your video player/); expect(q(yt, '[data-video-link-only]')).toBeNull()
    expect(q(h, '[data-videos]').textContent).toMatch(/approve it and say you own it or have a licence/)
  })
  it('a video is usable only after approval AND a rights choice; "belongs to someone else" is not usable', () => {
    const h = mount()
    click(q(video(h, 'Shop tour'), 'input[type="checkbox"]'))
    expect(video(h, 'Shop tour').getAttribute('data-usable')).toBe('false')
    expect(video(h, 'Shop tour').textContent).toMatch(/Confirm you own it or have a licence/)
    pick(q(video(h, 'Shop tour'), 'select'), 'licensed')
    expect(video(h, 'Shop tour').getAttribute('data-usable')).toBe('true')
    expect(approvedView(current).videos.map((v: any) => v.title)).toEqual(['Shop tour'])
    pick(q(video(h, 'Shop tour'), 'select'), 'third_party')
    expect(video(h, 'Shop tour').getAttribute('data-usable')).toBe('false')
    expect(approvedView(current).videos).toEqual([])
  })
  it('edits a title, removes a video and adds one by address (http and non-video addresses are refused)', () => {
    const h = mount()
    const t = q<HTMLInputElement>(video(h, 'Shop tour'), 'input[id$="-title"]')
    type(t, 'Our workshop'); blur(t)
    expect(current.videos.find((v: any) => v.url.endsWith('tour.mp4')).title).toBe('Our workshop')
    click(q(video(h, 'Our story'), 'button[aria-label^="Remove video"]'))
    expect(current.videos).toHaveLength(1); expect(Object.keys(current.dismissed).some((k) => k.startsWith('videos.'))).toBe(true)
    const add = q<HTMLInputElement>(h, 'input[aria-label="Add a video by address"]')
    const addBtn = () => q(add.closest('[data-add-item]')!, 'button')
    type(add, 'http://cdn.example/a.mp4'); click(addBtn())
    expect(q(h, '[data-videos] [data-add-error]').textContent).toMatch(/https/); expect(current.videos).toHaveLength(1)
    type(add, 'https://example.com/about'); click(addBtn())
    expect(q(h, '[data-videos] [data-add-error]').textContent).toMatch(/not a video/)
    type(add, 'https://cdn.example/new.webm'); click(addBtn())
    expect(current.videos).toHaveLength(2); expect(current.videos[1]).toMatchObject({ approved: false, rights: 'unreviewed' })
    type(add, 'https://cdn.example/new.webm'); click(addBtn())
    expect(q(h, '[data-videos] [data-add-error]').textContent).toMatch(/already/)
  })
})

describe('offers in the review', () => {
  it('shows terms and dates as published; an ended offer is flagged but not hidden; an undated one says so', () => {
    const h = mount()
    const w = offer(h, 'Winter tune-up')
    expect(q<HTMLTextAreaElement>(w, 'textarea').value).toBe('New customers only')
    expect(q<HTMLInputElement>(w, 'input[id$="-until"]').value).toBe('2099-12-31')
    expect(w.getAttribute('data-offer-status')).toBe('active')
    const summer = offer(h, 'Summer special 10% off')
    expect(summer.getAttribute('data-offer-status')).toBe('expired'); expect(q(summer, '[data-expired]').textContent).toMatch(/Expired \(ended 2020-06-30\)/)
    expect(summer.getAttribute('data-usable')).toBe('false')
    const free = offer(h, 'Free quote on every job')
    expect(q<HTMLInputElement>(free, 'input[id$="-until"]').value).toBe('')
    expect(q(free, '[data-offer-validity]').textContent).toMatch(/No end date published/)
    expect(q(w, '[data-source]').textContent).toMatch(/read 2026-12-01/)
  })
  it('edits terms and dates (a bad date shows an error and is not saved), approves, removes and adds', () => {
    const h = mount()
    const free = () => offer(h, 'Free quote on every job')
    const terms = q<HTMLTextAreaElement>(free(), 'textarea'); type(terms, 'Within 10 miles'); blur(terms)
    const o = () => current.offers.find((x: any) => x.name === 'Free quote on every job')
    expect(o().terms).toBe('Within 10 miles')
    const until = () => q<HTMLInputElement>(free(), 'input[id$="-until"]')
    type(until(), 'tomorrow'); blur(until())
    expect(q(free(), '[data-field-error]').textContent).toMatch(/year-month-day/); expect(o().endsAt).toBe('')
    type(until(), '2020-01-01'); blur(until())
    expect(o().endsAt).toBe('2020-01-01'); expect(free().getAttribute('data-offer-status')).toBe('expired')
    click(q(free(), 'input[type="checkbox"]')); expect(o().approved).toBe(true)
    expect(free().getAttribute('data-usable')).toBe('false')      // approved but ended: never on the page
    click(q(free(), 'button[aria-label^="Remove offer"]')); expect(o()).toBeUndefined()
    const add = q<HTMLInputElement>(h, 'input[aria-label="Add an offer"]'); type(add, 'Spring checkup'); click(q(add.closest('[data-add-item]')!, 'button'))
    expect(current.offers.find((x: any) => x.name === 'Spring checkup')).toMatchObject({ approved: true, terms: '', endsAt: '' })
  })
})

describe('contact details in the review', () => {
  it('warns that contact data must be the business\'s own published information; shows source and read time', () => {
    const h = mount()
    const w = q(h, '[data-contact-warning]')
    expect(w.textContent).toMatch(/your business&apos;s own|business's own published contact details/); expect(w.textContent).toMatch(/private phone numbers or email addresses/)
    expect(q(h, '[data-contacts]').textContent).toMatch(/from acme.example/); expect(q(h, '[data-contacts]').textContent).toMatch(/read 2026-12-01/)
  })
  it('phone and email are validated: a bad value shows why and is not stored; a good phone shows how it will read', () => {
    const h = mount()
    const phone = q<HTMLInputElement>(h, '#bp-field-phone')
    expect(phone.value).toBe('555.234.5678'); expect(q(h, '[data-contacts] [data-phone-display]').textContent).toBe('Shown as: (555) 234-5678')
    type(phone, 'call me'); blur(phone)
    expect(q(h, '#bp-field-phone-err').textContent).toMatch(/digits/); expect(current.business.phone.value).toBe('555.234.5678')
    type(phone, '(555) 987-6543'); blur(phone)
    expect(current.business.phone).toMatchObject({ value: '(555) 987-6543', method: 'manual' }); expect(h.querySelector('#bp-field-phone-err')).toBeNull()
    const email = q<HTMLInputElement>(h, '#bp-field-email')
    type(email, 'nope'); blur(email); expect(q(h, '#bp-field-email-err').textContent).toMatch(/email/); expect(current.business.email.value).toBe('info@acme.example')
  })
  it('a private-looking email needs the owner to confirm it is the business\'s own before it can be approved', () => {
    const h = mount()
    const row = () => q(h, '[data-contact][data-kind="email"]')
    const tick = () => q<HTMLInputElement>(row(), 'input[aria-label^="Use Email"]')
    expect(tick().disabled).toBe(true)
    expect(row().textContent).toMatch(/private person/)
    click(q(row(), 'input[aria-label^="This email address is my business"]'))
    expect(tick().disabled).toBe(false)
    click(tick())
    expect(approvedView(current).contacts.map((c: any) => c.value)).toEqual(['joe.smith@gmail.com'])
    click(q(row(), 'input[aria-label^="This email address is my business"]'))
    expect(approvedView(current).contacts).toEqual([])
  })
  it('"Approve all text" never approves an ended offer, a private-looking email or a video', () => {
    const h = mount()
    click([...h.querySelectorAll('button')].find((b) => /Approve all text/.test(b.textContent || ''))!)
    expect(current.offers.filter((o: any) => o.approved).map((o: any) => o.name).sort()).toEqual(['Free quote on every job', 'Winter tune-up'])
    expect(current.contacts.filter((c: any) => c.approved).map((c: any) => c.kind).sort()).toEqual(['contact_page', 'phone'])
    expect(current.videos.some((v: any) => v.approved)).toBe(false)
    expect(current.approvedFields).toEqual(expect.arrayContaining(['business.phone', 'business.email']))
  })
  it('adds, edits and removes a contact detail; invalid values show a reason', () => {
    const h = mount()
    const add = q<HTMLInputElement>(h, 'input[aria-label="Contact detail"]'); const kind = q<HTMLSelectElement>(h, 'select[aria-label="Kind of contact detail"]')
    const go = () => click(q(add.closest('[data-add-item]')!, 'button:not([disabled])'))
    type(add, 'abc'); go(); expect(q(h, '[data-contacts] [data-add-error]').textContent).toMatch(/digits/)
    type(add, '(555) 222-3333'); go()
    expect(current.contacts.find((c: any) => c.value === '(555) 222-3333')).toMatchObject({ kind: 'phone', approved: true })
    pick(kind, 'contact_page'); type(add, 'http://x.example/contact'); go(); expect(q(h, '[data-contacts] [data-add-error]').textContent).toMatch(/https/)
    const row = [...h.querySelectorAll('[data-contact]')].find((e) => (q<HTMLInputElement>(e, 'input[id^="bp-contact-"]')).value === '+15550109999') as HTMLElement
    const v = q<HTMLInputElement>(row, 'input[id^="bp-contact-"]')
    type(v, '12'); blur(v); expect(q(row, '[data-field-error]')).toBeTruthy()
    click(q(row, 'button[aria-label^="Remove Phone"]'))
    expect(current.contacts.some((c: any) => c.value === '+15550109999')).toBe(false)
  })
})
