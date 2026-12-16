// @vitest-environment jsdom
// Task 02: the review shows products, services and pictures with their facts; each can be edited, approved or removed.
import { describe, it, expect, beforeEach } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react'

import BusinessProfileReview from '../BusinessProfileReview'
import { normalizeDiscovery } from '@/src/lib/landingPages/enhance/businessProfile.js'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
const S = 'https://shop.example/'
const raw = {
  discoveredAssets: [
    { source_url: S + 'logo.png', preview_url: S + 'logo.png', category: 'logo', width: 200, height: 80 },
    { source_url: S + 'tea.jpg', preview_url: S + 'tea.jpg', category: 'product', related_name: 'Green tea', related_kind: 'product', width: 800, height: 600, source_page: S + 'shop' },
    { source_url: S + 'broken.jpg', preview_url: S + 'broken.jpg', category: 'other' },
  ],
  business_profile: {
    website: S, about_text: 'A shop.',
    products: [{ name: 'Green tea', description: 'Loose leaf', price: 'USD 12.50', amount: '12.50', currency: 'USD', image_url: S + 'tea.jpg', source_url: S + 'p/green' }, { name: 'Plain mug', source_url: S + 'p/mug' }],
    services: [{ name: 'Drain cleaning', source_url: S + 'services' }],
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
const item = (h: Element, name: string) => [...h.querySelectorAll('[data-catalog-item]')].find((e) => (e.querySelector('input[type="text"], input:not([type])') as HTMLInputElement | null)?.value === name) as HTMLElement

beforeEach(() => { document.body.innerHTML = ''; current = normalizeDiscovery(raw, { websiteUrl: S, now: '2026-12-01T10:00:00.000Z' }) })

describe('products and services in the review', () => {
  it('shows name, description, published price, source and read date; a missing price stays empty and says so', () => {
    const h = mount()
    const tea = item(h, 'Green tea')
    expect((tea.querySelector('textarea') as HTMLTextAreaElement).value).toBe('Loose leaf')
    expect((tea.querySelector('input[id$="-price"]') as HTMLInputElement).value).toBe('12.5')
    expect((tea.querySelector('input[id$="-cur"]') as HTMLInputElement).value).toBe('USD')
    expect(tea.textContent).toMatch(/read 2026-12-01/); expect(tea.textContent).toMatch(/Shown as: USD 12.50/)
    expect(tea.querySelector('a[href="https://shop.example/p/green"]') || tea.textContent!.includes('shop.example')).toBeTruthy()
    const mug = item(h, 'Plain mug')
    expect((mug.querySelector('input[id$="-price"]') as HTMLInputElement).value).toBe('')
    expect((mug.querySelector('textarea') as HTMLTextAreaElement).value).toBe('')
    expect(mug.querySelector('[data-no-price]')).toBeTruthy()
    expect(h.querySelector('[data-catalog="services"] [data-catalog-item]')).toBeTruthy()
  })
  it('edits description and price, approves, removes, and adds a manual item', () => {
    const h = mount()
    const mug = item(h, 'Plain mug')
    const price = mug.querySelector('input[id$="-price"]') as HTMLInputElement
    type(price, '7.5'); blur(price)
    type(mug.querySelector('input[id$="-cur"]') as HTMLInputElement, 'gbp'); blur(mug.querySelector('input[id$="-cur"]')!)
    const desc = mug.querySelector('textarea') as HTMLTextAreaElement
    type(desc, 'Hand glazed'); blur(desc)
    expect(current.products.find((p: any) => p.name === 'Plain mug')).toMatchObject({ price: 7.5, currency: 'GBP', description: 'Hand glazed' })
    click(item(h, 'Plain mug').querySelector('input[aria-label="Use Plain mug"]')!)
    expect(current.products.find((p: any) => p.name === 'Plain mug').approved).toBe(true)
    click(item(h, 'Green tea').querySelector('button[aria-label="Remove Green tea"]')!)
    expect(current.products.map((p: any) => p.name)).toEqual(['Plain mug'])
    expect(item(h, 'Green tea')).toBeUndefined()
    const add = h.querySelector('input[aria-label="Add a service"]') as HTMLInputElement
    type(add, 'Boiler repair'); click(add.closest('[data-add-item]')!.querySelector('button')!)
    expect(current.services.find((s: any) => s.name === 'Boiler repair')).toMatchObject({ approved: true })
  })
  it('the picture grid shows category, dimensions, source and the product a picture belongs to, and filters by category', () => {
    const h = mount()
    const tea = [...h.querySelectorAll('[data-asset]')].find((e) => e.querySelector('img')?.getAttribute('src') === S + 'tea.jpg') as HTMLElement
    expect(tea.textContent).toMatch(/product · 800×600/); expect(tea.textContent).toMatch(/from shop.example/); expect(tea.textContent).toMatch(/Picture of product: Green tea/)
    expect(h.querySelectorAll('[data-asset]').length).toBe(3)
    click(h.querySelector('[data-filter-category="logo"]')!)
    expect(h.querySelectorAll('[data-asset]').length).toBe(1)
    click(h.querySelector('[data-asset-filter] button')!)   // All
    expect(h.querySelectorAll('[data-asset]').length).toBe(3)
  })
  it('a picture whose address does not load is marked unavailable and cannot be approved', () => {
    const h = mount()
    const card = [...h.querySelectorAll('[data-asset]')].find((e) => e.querySelector('img')?.getAttribute('src') === S + 'broken.jpg') as HTMLElement
    act(() => { card.querySelector('img')!.dispatchEvent(new Event('error')) })
    const after = [...h.querySelectorAll('[data-asset]')].find((e) => e.getAttribute('data-broken') === 'true') as HTMLElement
    expect(after).toBeTruthy()
    expect(after.textContent).toMatch(/Picture unavailable/); expect(after.textContent).toMatch(/Could not load this picture/)
    expect((after.querySelector('button[aria-pressed]') as HTMLButtonElement).disabled).toBe(true)
    expect(current.assets.find((a: any) => a.broken)).toMatchObject({ approved: false })
  })
  it('a picture is ready to use only after approval AND a rights choice', () => {
    const h = mount()
    const card = () => [...h.querySelectorAll('[data-asset]')].find((e) => e.querySelector('img')?.getAttribute('src') === S + 'tea.jpg') as HTMLElement
    click(card().querySelector('button[aria-pressed]')!)
    expect(card().getAttribute('data-usable')).toBe('false')
    const sel = card().querySelector('select') as HTMLSelectElement
    act(() => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(sel, 'owned'); sel.dispatchEvent(new Event('change', { bubbles: true })) })
    expect(card().getAttribute('data-usable')).toBe('true')
  })
})
