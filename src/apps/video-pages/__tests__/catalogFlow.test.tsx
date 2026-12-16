// @vitest-environment jsdom
// Task 06: the picker's summary step lists which products / services fill the page, lets the owner choose them, and the editor opens with them.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
const puck = vi.hoisted(() => ({ last: null as any }))
vi.mock('@puckeditor/core', () => ({ Render: () => null, Puck: (p: any) => { puck.last = p; return <div data-testid="puck" /> } }))
vi.mock('@clerk/nextjs', () => ({ useUser: () => ({ user: null }) }))
vi.mock('../useCustomers', () => ({ useCustomers: () => ({ customers: [], activeId: '', loading: false }) }))
vi.mock('@puckeditor/core/no-external.css', () => ({}))
vi.mock('@/src/lib/landingPages/puck/designCss.js', () => ({}))
vi.mock('@/src/styles/landing-pages/studio-puck-theme.css', () => ({}))
vi.mock('@/src/lib/landingPages/puck/config.jsx', () => ({ puckConfig: {} }))
vi.mock('@/src/lib/landingPages/api.js', () => ({ createPage: vi.fn(), updatePage: vi.fn(), addContacts: vi.fn() }))
import Modal from '../LandingPagePickerModal'
import { clearDiscoveryCache } from '../useBusinessDiscovery'
import { createPage, updatePage } from '@/src/lib/landingPages/api.js'
import { TEMPLATES } from '@/src/lib/landingPages/templates.js'

const flush = async () => { await act(async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve() }) }
const answer = (body: any, status = 200) => ({ ok: status < 400, status, json: async () => body }) as any
const mount = (el: React.ReactElement) => { const h = document.createElement('div'); document.body.appendChild(h); act(() => { createRoot(h).render(el) }); return h }
const setValue = (el: HTMLInputElement | HTMLSelectElement, v: string) => {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v); el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
}
const q = (s: string) => document.querySelector(s) as HTMLElement | null
const click = (el: Element | null) => act(() => { (el as HTMLElement).click() })
const btn = (t: string) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes(t)) as HTMLElement
const box = (label: string) => document.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement
const raw = () => ({
  discoveredAssets: [{ url: 'https://acme.test/img1.jpg', category: 'product', altText: 'pic 1' }],
  business_profile: {
    name: 'Acme Plumbing', tagline: 'Fast fixes since 1998', description: 'A family plumbing business.', industry: 'plumber', phone: '555 123 4567',
    services: [{ name: 'Drain cleaning', description: 'Clears blocked drains.' }, { name: 'Boiler repair' }, { name: 'SECRETSERVICE' }], products: [{ name: 'Water filter', price: 'USD 40' }], locations: [{ name: 'Downtown', address: '1 Main St', city: 'Austin' }],
    offers: [{ name: 'Spring check-up', terms: 'Free call-out' }],
  },
})
const video = { url: 'https://cdn.test/a.mp4', posterUrl: null, title: 'Hi', source: {} } as any
const heroOf = (data: any) => data.content.find((c: any) => c.type === 'Hero').props

async function toPick(m = <Modal video={video} onClose={() => {}} />) {
  ;(fetch as any).mockResolvedValue(answer(raw()))
  mount(m)
  click(q('[data-from-website-button]'))
  act(() => { setValue(q('[data-from-website] input[inputmode=url]') as HTMLInputElement, 'acme.test') })
  await act(async () => { btn('Read my website').click() }); await flush()
  if (process.env.DBG) console.log(Array.from(document.querySelectorAll('input[type=checkbox]')).map((c: any) => c.getAttribute('aria-label')).join(' | '))
  act(() => { box('Use business name').click() }); act(() => { box('Use tagline')?.click() })
  Array.from(document.querySelectorAll('input[type=checkbox]')).forEach((c: any) => { if (/Use (Drain cleaning|Boiler repair|Water filter|description|industry|Spring check-up|Downtown)/i.test(c.getAttribute('aria-label') || '') && !c.checked) act(() => { c.click() }) })
  act(() => { btn('Approve and see designs').click() })
}

beforeEach(() => { document.body.innerHTML = ''; clearDiscoveryCache(); localStorage.clear(); puck.last = null; vi.stubGlobal('fetch', vi.fn()); (createPage as any).mockReset(); (updatePage as any).mockReset() })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

const all = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[]
const comps = (n: any, out: any[] = []): any[] => { if (Array.isArray(n)) n.forEach((x) => comps(x, out)); else if (n && typeof n === 'object') { if (n.type && n.props) out.push(n); Object.values(n).forEach((x) => comps(x, out)) } return out }

describe('Task 06 in the website flow', () => {
  it('the summary step offers the approved items only, says "Showing N of M", and names them in what will be filled', async () => {
    await toPick()
    click(q('[data-recommended]'))
    const picker = q('[data-catalog-picker]')!
    expect(picker).not.toBeNull()
    expect(picker.textContent).toMatch(/Drain cleaning/); expect(picker.textContent).toMatch(/Boiler repair/); expect(picker.textContent).toMatch(/Water filter/)
    expect(picker.textContent).not.toMatch(/SECRETSERVICE/)
    expect(q('[data-catalog-kind="services"] [data-catalog-count]')!.textContent).toMatch(/Showing 2 of 2/)
    expect(q('[data-summary-filled]')!.textContent).toMatch(/services: Drain cleaning/)
  })
  it('un-ticking an item removes it from the summary and from the created page', async () => {
    await toPick()
    click(q('[data-recommended]'))
    click(q('[data-catalog-kind="services"] [data-catalog-item] input[aria-label="Show Boiler repair"]'))
    expect(q('[data-catalog-kind="services"] [data-catalog-count]')!.textContent).toMatch(/Showing 1 of 2/)
    expect(q('[data-summary-filled]')!.textContent).not.toMatch(/Boiler repair/)
    click(q('[data-create-page]'))
    const text = JSON.stringify(puck.last.data)
    expect(text).toMatch(/Drain cleaning/); expect(text).not.toMatch(/Boiler repair/); expect(text).not.toMatch(/SECRETSERVICE/)
    expect(comps(puck.last.data).some((c) => c.props?.autoFilled?.kind === 'services')).toBe(true)
    expect(q('[data-sections-panel]')).not.toBeNull()
  })
})
