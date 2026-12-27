// @vitest-environment jsdom
// Task 05 (VP-013 / VP-014 / VP-015): the Create-from-website flow end to end in the picker, on data only:
// approve facts -> recommended designs (+ override) -> summary of what will be filled -> editor with headline ideas (apply / undo / typed text)
// -> back without losing the edit -> save (draft only, business profile kept).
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
    services: [{ name: 'Drain cleaning' }, { name: 'SECRETSERVICE' }], locations: [{ name: 'Downtown', address: '1 Main St', city: 'Austin' }],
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
  Array.from(document.querySelectorAll('input[type=checkbox]')).forEach((c: any) => { if (/Use (Drain cleaning|description|industry|Spring check-up|Downtown)/i.test(c.getAttribute('aria-label') || '') && !c.checked) act(() => { c.click() }) })
  act(() => { btn('Approve and see designs').click() })
}

beforeEach(() => { document.body.innerHTML = ''; clearDiscoveryCache(); localStorage.clear(); puck.last = null; vi.stubGlobal('fetch', vi.fn()); (createPage as any).mockReset(); (updatePage as any).mockReset() })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('Create from website: recommend -> summary -> edit', () => {
  it('shows the top 3 designs with reasons and a why-this-one, and the first is the trade design', async () => {
    await toPick()
    const cards = document.querySelectorAll('[data-recommended-card]')
    expect(cards.length).toBe(3)
    expect(cards[0].getAttribute('data-recommended-card')).toBe('puck-pc-plumbing')
    cards.forEach((c) => { expect(c.querySelector('[data-match-reasons] > span')).not.toBeNull(); expect(c.querySelector('[data-why-text]')!.textContent).toMatch(/goal/) })
  })

  it('the owner can change the goal (re-ranks) and can pick any other design', async () => {
    await toPick()
    const before = Array.from(document.querySelectorAll('[data-recommended-card]')).map((c) => c.getAttribute('data-recommended-card'))
    act(() => { setValue(q('[data-pick-objective]') as HTMLSelectElement, 'sales') })
    expect(q('[data-why-text]')!.textContent).toMatch(/sell products/)
    expect(before).toHaveLength(3)
    click(q('[data-show-all-designs]'))
    expect(document.querySelectorAll('[data-pick-design]').length).toBe(TEMPLATES.length)
    click(q('[data-pick-design="puck-pa-spa"]'))
    expect(q('[data-creation-summary]')).not.toBeNull()
    expect(q('[data-creation-summary]')!.textContent).toMatch(/Spa/i)
  })

  it('the summary lists what is filled and from which approved items, what stays, and creates nothing yet', async () => {
    await toPick()
    click(q('[data-recommended]'))
    const s = q('[data-creation-summary]')!
    expect(s.textContent).toMatch(/Filled from your approved details/)
    expect(q('[data-summary-filled]')!.textContent).toMatch(/Hero headline/)
    expect(s.textContent).toMatch(/Stays as the design/)
    expect(s.textContent).toMatch(/Not used, because you have not approved them/)
    expect(s.textContent).not.toMatch(/SECRETSERVICE/)
    expect(createPage).not.toHaveBeenCalled()
    click(btn('Back to designs')); expect(q('[data-recommendations]')).not.toBeNull()
  })

  it('without a video the page cannot be created yet and says so; the chooser is on the same step', async () => {
    await toPick(<Modal video={null} onClose={() => {}} />)
    click(q('[data-recommended]'))
    expect((q('[data-create-page]') as HTMLButtonElement).disabled).toBe(true)
    expect(q('[data-need-video]')).not.toBeNull(); expect(q('[data-media-chooser]')).not.toBeNull()
  })

  it('opens the editor with only approved details and offers headline ideas with their sources; apply, undo', async () => {
    await toPick()
    click(q('[data-recommended]')); click(q('[data-create-page]'))
    expect(heroOf(puck.last.data).headline).toBe('Fast fixes since 1998')
    expect(JSON.stringify(puck.last.data)).not.toMatch(/SECRETSERVICE/)
    const panel = q('[data-headlines]')!
    expect(panel).not.toBeNull()
    expect(panel.querySelectorAll('[data-headline-slot]').length).toBe(3)
    const cands = panel.querySelectorAll('[data-headline-slot="headline"] [data-headline-candidate]')
    expect(cands.length).toBeGreaterThanOrEqual(3); expect(cands.length).toBeLessThanOrEqual(5)
    expect(panel.querySelector('[data-candidate-from]')!.textContent).toMatch(/from: /)
    click(panel.querySelector('[data-headline-candidate="h-service-place"]'))
    expect(q('[data-headline-diff]')!.textContent).toMatch(/Now:[\s\S]*Fast fixes since 1998[\s\S]*New:[\s\S]*Drain cleaning — Austin/)
    click(q('[data-headline-apply]'))
    expect(heroOf(puck.last.data).headline).toBe('Drain cleaning — Austin')
    expect(q('[data-headline-applied]')!.textContent).toMatch(/from: Approved service/)
    click(q('[data-headline-undo]'))
    expect(heroOf(puck.last.data).headline).toBe('Fast fixes since 1998')
    expect(q('[data-headline-applied]')).toBeNull()
  })

  it('typed text is never replaced without a confirmation', async () => {
    await toPick()
    click(q('[data-recommended]')); click(q('[data-create-page]'))
    const typed = JSON.parse(JSON.stringify(puck.last.data)); heroOf(typed).headline = 'My own words'
    act(() => { puck.last.onChange(typed) })
    click(q('[data-headline-candidate="h-name-place"]'))
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    click(q('[data-headline-apply]'))
    expect(confirm).toHaveBeenCalled(); expect(q('[data-headline-applied]')).toBeNull()   // refused: nothing was applied
    confirm.mockReturnValue(true)
    click(q('[data-headline-apply]'))
    expect(heroOf(puck.last.data).headline).toBe('Acme Plumbing · Austin')
    click(q('[data-headline-undo]')); expect(heroOf(puck.last.data).headline).toBe('My own words')
  })

  it('going back keeps the edit ("Continue editing") and closing with unsaved changes asks first', async () => {
    const onClose = vi.fn()
    await toPick(<Modal video={video} onClose={onClose} />)
    click(q('[data-recommended]')); click(q('[data-create-page]'))
    const edited = JSON.parse(JSON.stringify(puck.last.data)); heroOf(edited).headline = 'Edited in the editor'
    act(() => { puck.last.onChange(edited) })
    click(q('[data-back-from-edit]'))
    expect(q('[data-resume-edit]')).not.toBeNull()
    click(btn('Continue editing'))
    expect(heroOf(puck.last.data).headline).toBe('Edited in the editor')
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    click(q('button[aria-label="Close"]')); expect(confirm).toHaveBeenCalled(); expect(onClose).not.toHaveBeenCalled()
    confirm.mockReturnValue(true); click(q('button[aria-label="Close"]')); expect(onClose).toHaveBeenCalled()
  })

  it('saves a draft with the reviewed profile and the applied headline; it is never published', async () => {
    ;(createPage as any).mockResolvedValue({ id: 'p1', published: false, config: {} })
    await toPick()
    click(q('[data-recommended]')); click(q('[data-create-page]'))
    click(q('[data-headline-candidate="h-name-place"]')); click(q('[data-headline-apply]'))
    await act(async () => { btn('Save as my page').click() }); await flush()
    const arg = (createPage as any).mock.calls.at(-1)[0]
    expect(arg.videoUrl).toBe(video.url)
    expect(arg.config.businessProfile.business.name.value).toBe('Acme Plumbing')
    expect(heroOf(arg.config.puck).headline).toBe('Acme Plumbing · Austin')
    expect(updatePage).not.toHaveBeenCalled()
    expect(q('[data-personal-links]')).toBeNull()
    expect(document.body.textContent).toMatch(/as a draft/)
  })

  it('a failed save keeps the editor and the edits, and saving again works', async () => {
    ;(createPage as any).mockRejectedValueOnce(new Error('Could not create the page')).mockResolvedValueOnce({ id: 'p2', published: false, config: {} })
    await toPick()
    click(q('[data-recommended]')); click(q('[data-create-page]'))
    await act(async () => { btn('Save as my page').click() }); await flush()
    expect(q('[role=alert]')!.textContent).toMatch(/Could not create the page/); expect(q('[data-testid=puck]')).not.toBeNull()
    await act(async () => { btn('Save as my page').click() }); await flush()
    expect(document.body.textContent).toMatch(/Saved to Video Pages/)
  })

  it('the saved-profile path for the signed-in owner skips the crawl', async () => {
    const { saveProfileToClients } = await import('@/src/shared/profileBridge/savedProfileStore')
    const { normalizeDiscovery, approveProfile } = await import('@/src/lib/landingPages/enhance/businessProfile.js')
    const p = approveProfile(normalizeDiscovery({ business_profile: { name: 'Acme Plumbing', tagline: 'Fast fixes' }, discoveredAssets: [] }, { websiteUrl: 'https://acme.test', now: new Date().toISOString() }), ['business.name', 'business.tagline'])
    expect(saveProfileToClients('user_a', p).ok).toBe(true)
    mount(<Modal video={video} ownerId="user_a" onClose={() => {}} />)
    click(q('[data-from-website-button]'))
    act(() => { setValue(q('[data-from-website] input[inputmode=url]') as HTMLInputElement, 'acme.test') })
    expect(q('[data-use-saved-profile]')).not.toBeNull()
    click(btn('Use saved profile'))
    // The only network traffic allowed is the owner's own account copies (saved clients, saved library); no website is read.
    const urls = (fetch as any).mock.calls.map((c: any[]) => String(c[0]))
    expect(urls.every((u: string) => u.includes('/api/personalization/business-profiles') || u.includes('/api/landing-pages/library'))).toBe(true)
    expect(urls.some((u: string) => /discover|crawl|acme\.test/.test(u))).toBe(false)
    expect(q('[data-business-profile-review]')).not.toBeNull()
  })

  it("another owner does not get the saved profile", async () => {
    mount(<Modal video={video} ownerId="user_b" onClose={() => {}} />)
    click(q('[data-from-website-button]'))
    act(() => { setValue(q('[data-from-website] input[inputmode=url]') as HTMLInputElement, 'acme.test') })
    expect(q('[data-use-saved-profile]')).toBeNull()
  })
})
