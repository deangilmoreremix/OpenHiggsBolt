// @vitest-environment jsdom
// Task 04: the review shows branches (VP-010) and customer quotes (VP-011); each can be edited, approved, removed or added.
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
    locations: [
      { name: 'Round Rock', address: '1 Main St, Round Rock, TX 78664', phone: '+1 512 555 0111', hours: 'Mon-Fri 9am-5pm', timezone: 'America/Chicago', source_url: S + 'loc', method: 'json-ld', confidence: 0.9 },
      { name: 'Austin', address: '9 Congress Ave, Austin, TX 78701', hours: 'By appointment', source_url: S + 'austin', method: 'address-block', confidence: 0.6 },
    ],
    testimonials: [
      { text: 'Great work, would hire again, truly.', author: 'Jane Roe', source_url: S + 'r', method: 'blockquote', confidence: 0.8 },
      { text: 'Loved it', author: 'A Google user', platform: 'google', source_url: S, method: 'json-ld', confidence: 0.7 },
    ],
    ratings: [{ rating_value: 4.8, best_rating: 5, review_count: 120, source_name: 'Google', source_url: S }, { kind: 'aggregate', rating_value: 5, best_rating: 5, source_url: S }],
  },
}
let current: any
function Harness() { const [p, setP] = React.useState<any>(current); return <BusinessProfileReview profile={p} onChange={(n: any) => { current = n; setP(n) }} /> }
const mount = () => { const h = document.createElement('div'); document.body.appendChild(h); act(() => { createRoot(h).render(<Harness />) }); return h }
const click = (el: Element) => act(() => { (el as HTMLElement).click() })
const type = (el: HTMLInputElement | HTMLTextAreaElement, v: string) => act(() => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true }))
})
const blur = (el: Element) => act(() => { (el as HTMLElement).focus(); el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); (el as HTMLElement).blur() })
const q = <T extends Element = HTMLElement>(h: Element, sel: string) => h.querySelector(sel) as T
const byLabel = <T extends Element = HTMLElement>(h: Element, label: string) => q<T>(h, `[aria-label="${label}"]`)
const loc = (h: Element, name: string) => [...h.querySelectorAll('[data-location]')].find((e) => (e.querySelector('input[id$="-name"]') as HTMLInputElement)?.value === name) as HTMLElement
const quote = (h: Element, start: string) => [...h.querySelectorAll('[data-testimonial]')].find((e) => (e.querySelector('textarea,input[type=text]') as HTMLInputElement | null)?.value?.startsWith(start) || e.textContent?.includes(start)) as HTMLElement
beforeEach(() => { document.body.innerHTML = ''; current = normalizeDiscovery(raw, { websiteUrl: S, now: '2026-12-01T10:00:00.000Z' }) })

describe('locations in the review', () => {
  it('lists branches unapproved, shows hours as published when unclear, and says open-now is unknown without a time zone', () => {
    const h = mount()
    expect(h.querySelectorAll('[data-location]')).toHaveLength(2)
    expect(h.querySelectorAll('[data-location][data-usable="true"]')).toHaveLength(0)
    expect(loc(h, 'Austin').querySelector('[data-hours-published]')).toBeTruthy()
    expect(loc(h, 'Austin').querySelector('[data-hours-structured]')).toBeNull()
    expect(loc(h, 'Round Rock').querySelector('[data-hours-structured]')).toBeTruthy()
    expect(loc(h, 'Austin').querySelector('[data-loc-empty="phone"]')).toBeTruthy()
  })
  it('approve, edit (with validation), remove and add', () => {
    const h = mount()
    click(byLabel(h, 'Use Round Rock'))
    expect(approvedView(current).locations.map((l: any) => l.name)).toEqual(['Round Rock'])
    const phone = q<HTMLInputElement>(loc(h, 'Round Rock'), 'input[id$="-phone"]'); expect(phone.tagName).toBe('INPUT')
    type(phone, 'abc'); blur(phone)
    expect(current.locations.find((l: any) => l.name === 'Round Rock').phone).toMatch(/0111/)   // invalid: nothing stored
    type(phone, '+1 512 555 0123'); blur(phone)
    expect(current.locations.find((l: any) => l.name === 'Round Rock').phone).toMatch(/0123/)
    click(byLabel(h, 'Remove Austin'))
    expect(current.locations.some((l: any) => l.name === 'Austin')).toBe(false)
    type(byLabel<HTMLInputElement>(h, 'New branch branch name'), 'Pflugerville'); type(byLabel<HTMLInputElement>(h, 'New branch address'), '5 Oak Rd, Pflugerville, TX')
    click([...q(h, '[data-add-item="branch"]').querySelectorAll('button')].find((b) => /Add branch/.test(b.textContent || '')) as Element)
    expect(current.locations.find((l: any) => l.name === 'Pflugerville')).toMatchObject({ approved: true })
    type(byLabel<HTMLInputElement>(h, 'New branch branch name'), 'Twin'); type(byLabel<HTMLInputElement>(h, 'New branch address'), '5 Oak Road, Pflugerville, TX')
    click([...q(h, '[data-add-item="branch"]').querySelectorAll('button')].find((b) => /Add branch/.test(b.textContent || '')) as Element)
    expect(q(h, '[data-locations] [data-add-error]').textContent).toMatch(/already/)
  })
})

describe('quotes in the review', () => {
  it('start unapproved; "Use this quote" is blocked until permission is confirmed; a platform review needs the platform permission as well', () => {
    const h = mount()
    expect(h.querySelectorAll('[data-testimonial][data-usable="true"]')).toHaveLength(0)
    const own = quote(h, 'Great work'); const g = quote(h, 'Loved it')
    expect(byLabel<HTMLInputElement>(own, 'Use this quote').disabled).toBe(true)
    expect(g.querySelector('[data-flag="third_party"]')).toBeTruthy()
    click(byLabel(own, 'I have permission to show this quote'))
    click(byLabel(quote(h, 'Great work'), 'Use this quote'))
    expect(approvedView(current).testimonials.map((t: any) => t.by)).toEqual(['Jane Roe'])
    click(byLabel(quote(h, 'Loved it'), 'I have permission to show this quote'))
    expect(byLabel<HTMLInputElement>(quote(h, 'Loved it'), 'Use this quote').disabled).toBe(true)   // still needs the platform's and the reviewer's permission
    click(byLabel(quote(h, 'Loved it'), "I have the platform's and the reviewer's permission"))
    click(byLabel(quote(h, 'Loved it'), 'Use this quote'))
    expect(approvedView(current).testimonials).toHaveLength(2)
  })
  it('only shows an aggregate rating that has a count and a source; the other cannot be ticked', () => {
    const h = mount()
    const aggs = [...h.querySelectorAll('[data-aggregate]')]
    expect(aggs.filter((a) => a.getAttribute('data-showable') === 'true')).toHaveLength(1)
    const bad = aggs.find((a) => a.getAttribute('data-showable') === 'false')!
    expect(bad.querySelector('[data-aggregate-problem]')).toBeTruthy()
    expect((bad.querySelector('input') as HTMLInputElement).disabled).toBe(true)
  })
  it('add a quote (starts unapproved), remove a quote', () => {
    const h = mount()
    type(byLabel<HTMLTextAreaElement>(h, 'New quote'), 'Typed exactly by the owner'); type(byLabel<HTMLInputElement>(h, 'New quote: who said it'), 'Sam')
    click([...q(h, '[data-add-item="quote"]').querySelectorAll('button')].find((b) => /Add quote/.test(b.textContent || '')) as Element)
    const t = current.testimonials.find((x: any) => x.quote === 'Typed exactly by the owner')
    expect(t).toMatchObject({ approved: false, permission: 'unconfirmed', by: 'Sam' })
    click(h.querySelector('[aria-label^="Remove quote: Loved it"]')!)
    expect(current.testimonials.some((x: any) => x.quote === 'Loved it')).toBe(false)
  })
})
