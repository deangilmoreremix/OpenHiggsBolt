// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
const createPage = vi.hoisted(() => vi.fn())
const addContacts = vi.hoisted(() => vi.fn())
const updatePageMock = vi.hoisted(() => vi.fn())
const customersState = vi.hoisted(() => ({ value: { customers: [] as any[], activeId: '', loading: false } }))
const puckProps = vi.hoisted(() => ({ last: null as any }))
const clerk = vi.hoisted(() => ({ user: null as any }))
vi.mock('@clerk/nextjs', () => ({ useUser: () => ({ user: clerk.user }) }))
vi.mock('@puckeditor/core', () => ({ Render: () => null, Puck: (p: any) => { puckProps.last = p; return <div data-testid="puck" onClick={() => p.onChange?.(p.data)} /> } }))
vi.mock('../useCustomers', () => ({ useCustomers: () => customersState.value }))
vi.mock('@puckeditor/core/no-external.css', () => ({}))
vi.mock('@/src/lib/landingPages/puck/designCss.js', () => ({}))
vi.mock('@/src/styles/landing-pages/studio-puck-theme.css', () => ({}))
vi.mock('@/src/lib/landingPages/puck/config.jsx', () => ({ puckConfig: {} }))
vi.mock('@/src/lib/landingPages/api.js', () => ({ createPage, updatePage: updatePageMock, addContacts }))
import Modal from '../LandingPagePickerModal'
import { TEMPLATES } from '@/src/lib/landingPages/templates.js'
import { DESIGN_CATEGORIES, categorizeTemplate } from '@/src/lib/landingPages/enhance/sales.js'
import { createLibraryStore, makeSavedTemplate } from '@/src/lib/landingPages/enhance/library.js'

const video = { url: 'https://cdn.test/a.mp4', posterUrl: null, title: 'Hello', source: { studio: 'video', kind: 'video' } }
const flush = () => act(async () => { await Promise.resolve() })
const mount = (el: React.ReactElement) => { const h = document.createElement('div'); document.body.appendChild(h); act(() => { createRoot(h).render(el) }) }
const q = (s: string) => document.body.querySelector(s) as HTMLElement | null
const click = (el: Element | null) => act(() => { (el as HTMLElement).click() })

describe('LandingPagePickerModal', () => {
  beforeEach(() => { document.body.innerHTML = ''; createPage.mockReset(); updatePageMock.mockReset(); clerk.user = null; localStorage.clear() })

  it('shows every design as a button and filters by search', () => {
    mount(<Modal video={video} onClose={() => {}} />)
    const cards = () => Array.from(document.body.querySelectorAll('div.grid button'))
    expect(cards().length).toBe(TEMPLATES.length)
    const input = q('input[aria-label="Search designs"]') as HTMLInputElement
    act(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!; set.call(input, 'Spa'); input.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(cards().length).toBeGreaterThan(0)
    expect(cards().length).toBeLessThan(TEMPLATES.length)
  })

  it('filters the designs by page type (video sales letter, product demonstration, service proposal) with the same categories as categorizeTemplate', () => {
    mount(<Modal video={video} onClose={() => {}} />)
    const cards = () => Array.from(document.body.querySelectorAll('div.grid button'))
    const sel = q('select[aria-label="Page type"]') as HTMLSelectElement
    const labels = Array.from(sel.options).map((o) => o.textContent || '')
    expect(sel.value).toBe('all'); expect(cards().length).toBe(TEMPLATES.length)
    for (const l of ['Video sales letter', 'Product demonstration', 'Service proposal']) expect(labels.some((t) => t.startsWith(l))).toBe(true)
    const pick = (v: string) => act(() => { const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!; set.call(sel, v); sel.dispatchEvent(new Event('change', { bubbles: true })) })
    for (const c of DESIGN_CATEGORIES as readonly { id: string }[]) {
      const want = (TEMPLATES as any[]).filter((t) => categorizeTemplate(t) === c.id).length
      if (!want) { expect(Array.from(sel.options).some((o) => o.value === c.id)).toBe(false); continue }
      pick(c.id); expect(cards().length).toBe(want)
    }
    pick('vsl'); const names = cards().map((b) => b.textContent || '')
    expect((TEMPLATES as any[]).filter((t) => categorizeTemplate(t) === 'vsl').every((t) => names.some((n) => n.includes(t.name)))).toBe(true)
    // it combines with the existing chips and search, and "All page types" brings every design back
    click(Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent === 'SaaS & outreach') || null)
    expect(cards().length).toBeLessThanOrEqual(names.length)
    pick('all'); click(Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent === 'All') || null)
    expect(cards().length).toBe(TEMPLATES.length)
  })

  it('opens the editor for a design, saves with the video attached and returns the page link', async () => {
    createPage.mockResolvedValue({ id: 'abcd1234', published: false, config: {} })
    const onPick = vi.fn()
    mount(<Modal video={video} onClose={() => {}} onPick={onPick} />)
    click(Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent?.includes((TEMPLATES[1] as any).name)) || null)
    expect(q('[data-testid=puck]')).not.toBeNull()
    click(Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent === 'Save as my page') || null)
    await flush()
    const arg = createPage.mock.calls[0][0]
    expect(arg.videoUrl).toBe(video.url)
    expect(arg.config.template).toBe((TEMPLATES[1] as any).id)
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'abcd1234', published: false }))
    expect(document.body.textContent).toContain('Saved to Video Pages')
  })

  it('publishing refused by the server (PUBLISH_BLOCKED) lists the problems and keeps the page a draft', async () => {
    createPage.mockResolvedValue({ id: 'abcd1234', published: false, config: {} })
    updatePageMock.mockRejectedValueOnce(Object.assign(new Error('This page cannot be published yet. The page has no sections.'), { status: 422, code: 'PUBLISH_BLOCKED', issues: [{ severity: 'critical', rule: 'empty-page', message: 'The page has no sections.' }] }))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    mount(<Modal video={video} onClose={() => {}} />)
    click(Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent?.includes((TEMPLATES[1] as any).name)) || null)
    click(Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent === 'Save as my page') || null)
    await flush()
    click(Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent === 'Publish and copy link') || null)
    await flush()
    expect(updatePageMock).toHaveBeenCalledWith('abcd1234', { published: true })
    expect(q('[data-testid=publish-blocked-issues]')?.textContent).toContain('The page has no sections.')
    expect(document.body.textContent).toContain('It stays a draft')
    expect(document.body.textContent).toContain('Saved to Video Pages with your video attached as a draft.')
    expect(Array.from(document.body.querySelectorAll('button')).some((b) => b.textContent === 'Publish and copy link')).toBe(true)
  })

  it('a plain publish failure shows the server message as it is', async () => {
    createPage.mockResolvedValue({ id: 'abcd1234', published: false, config: {} })
    updatePageMock.mockRejectedValueOnce(Object.assign(new Error('Page not found'), { status: 404, code: 'NOT_FOUND' }))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    mount(<Modal video={video} onClose={() => {}} />)
    click(Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent?.includes((TEMPLATES[1] as any).name)) || null)
    click(Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent === 'Save as my page') || null)
    await flush()
    click(Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent === 'Publish and copy link') || null)
    await flush()
    expect(q('[role=alert]')?.textContent).toContain('Page not found')
    expect(q('[data-testid=publish-blocked-issues]')).toBeNull()
  })

  it('the design picker has a My pages button that closes it and opens My pages', () => {
    const onClose = vi.fn(); const openStudio = vi.fn()
    mount(<Modal video={video} onClose={onClose} openStudio={openStudio} />)
    click(q('[data-my-pages-button]'))
    expect(onClose).toHaveBeenCalled(); expect(openStudio).toHaveBeenCalled()
  })

  it('without a video it offers to choose one, and a design waits for it', () => {
    mount(<Modal video={null} onClose={() => {}} />)
    expect(q('[data-media-chooser]')).not.toBeNull()
    click(Array.from(document.body.querySelectorAll('div.grid button')).find((b) => b.textContent?.includes((TEMPLATES[1] as any).name)) || null)
    expect(q('[data-testid=puck]')).toBeNull()
    expect(document.body.textContent).toContain('Choose a video or picture first')
  })

  it('Escape closes the dialog and Esc in the editor goes back first', () => {
    const onClose = vi.fn()
    mount(<Modal video={video} onClose={onClose} />)
    click(Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent?.includes((TEMPLATES[0] as any).name)) || null)
    act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(onClose).not.toHaveBeenCalled()
    expect(q('[data-testid=puck]')).toBeNull()
    act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(onClose).toHaveBeenCalled()
  })
})

describe('category chips', () => {
  it('every design is reachable from at least one category chip', () => {
    document.body.innerHTML = ''
    mount(<Modal video={video} onClose={() => {}} />)
    const seen = new Set<string>()
    const chips = Array.from(document.body.querySelectorAll('button[aria-pressed]')).filter((b) => b.textContent !== 'All')
    expect(chips.length).toBeGreaterThan(1)
    chips.forEach((c) => { click(c); document.body.querySelectorAll('div.grid button').forEach((b) => seen.add(b.textContent || '')) })
    expect(seen.size).toBe(TEMPLATES.length)
  })
})


describe('personalizing for a customer', () => {
  const C1 = { id: 'c1', label: 'Riverside Plumbing', source: 'client', tokens: { firstname: 'Dana', lastname: 'Whitfield', company: 'Riverside Plumbing', city: 'Austin', companylogo: 'https://cdn.test/logo.png', role: '' }, email: 'dana@rp.test', business: { name: 'Riverside Plumbing' }, brand: { accent: '#ff8a1f', logoUrl: 'https://cdn.test/logo.png' } }
  const C2 = { id: 'c2', label: 'Acme Roofing', source: 'client', tokens: { firstname: 'Sam', lastname: 'Lee', company: 'Acme Roofing', city: 'Denver', companylogo: '', role: '' }, email: '', business: { name: 'Acme Roofing' }, brand: { accent: '', logoUrl: '' } }
  beforeEach(() => {
    document.body.innerHTML = ''; createPage.mockReset(); addContacts.mockReset(); puckProps.last = null
    customersState.value = { customers: [C1, C2], activeId: 'c1', loading: false }
    createPage.mockResolvedValue({ id: 'pg12345678', published: false, config: {} })
    addContacts.mockImplementation(async (_id: string, rows: any[]) => rows.map((r, i) => ({ id: `ct${i}abcdef`, fields: r.fields })))
  })
  const design = () => document.body.querySelector('div.grid button') as HTMLElement
  const saveBtn = () => Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent === 'Save as my page') as HTMLElement

  it('lists the customers with the active one selected', () => {
    mount(<Modal video={video} onClose={() => {}} />)
    const boxes = Array.from(document.body.querySelectorAll('[data-customer-id]')) as HTMLInputElement[]
    expect(boxes.map((b) => b.dataset.customerId)).toEqual(['c1', 'c2'])
    expect(boxes[0].checked).toBe(true); expect(boxes[1].checked).toBe(false)
    expect((document.body.querySelector('[data-customer-brand]') as HTMLInputElement).checked).toBe(true)
  })

  it('one customer: brand written into the page, preview tokens are theirs, a personal link is made', async () => {
    mount(<Modal video={video} onClose={() => {}} />)
    click(design()); await flush()
    expect(puckProps.last.data.root.props.accent).toBe('#ff8a1f')
    expect(document.body.querySelector('[data-personalized-note]')?.textContent).toContain('Personalized for Riverside Plumbing')
    click(saveBtn()); await flush(); await flush()
    expect(addContacts).toHaveBeenCalledTimes(1)
    expect(addContacts.mock.calls[0][0]).toBe('pg12345678')
    expect(addContacts.mock.calls[0][1]).toEqual([{ fields: expect.objectContaining({ firstname: 'Dana', company: 'Riverside Plumbing', email: 'dana@rp.test' }) }])
    expect(createPage.mock.calls[0][0].config.theme.accent).toBe('#ff8a1f')
    expect(document.body.querySelector('[data-personal-links]')?.textContent).toContain('/p/pg12345678?c=ct0abcdef')
  })

  it('several customers: one generic page and one personal link each', async () => {
    mount(<Modal video={video} onClose={() => {}} />)
    click(document.body.querySelector('[data-customer-id="c2"]')); await flush()
    expect((document.body.querySelector('[data-customer-brand]') as HTMLInputElement).disabled).toBe(true)
    click(design()); await flush()
    expect(puckProps.last.data.root.props.accent).not.toBe('#ff8a1f')
    click(saveBtn()); await flush(); await flush()
    expect(addContacts.mock.calls[0][1].length).toBe(2)
    expect(document.body.querySelector('[data-personal-links]')?.textContent).toContain('2 personal links')
  })

  it('nobody selected: plain design, no contacts', async () => {
    mount(<Modal video={video} onClose={() => {}} />)
    click(document.body.querySelector('[data-customer-none]')); await flush()
    click(design()); await flush()
    expect(document.body.querySelector('[data-personalized-note]')).toBeNull()
    click(saveBtn()); await flush(); await flush()
    expect(addContacts).not.toHaveBeenCalled()
  })

  it('keeps the page and says so when the personal links fail', async () => {
    addContacts.mockRejectedValue(new Error('no'))
    mount(<Modal video={video} onClose={() => {}} />)
    click(design()); await flush(); click(saveBtn()); await flush(); await flush()
    expect(document.body.textContent).toContain('The page is saved, but the personal links were not made')
    expect(document.body.textContent).toContain('Saved to Video Pages')
  })

  it('says so when there is no customer yet', () => {
    customersState.value = { customers: [], activeId: '', loading: false }
    mount(<Modal video={video} onClose={() => {}} />)
    expect(document.body.querySelector('[data-customer-panel]')?.textContent).toContain('No customer found yet')
  })

  it('puts the customer\'s personalized picture in the video slot, and lets you switch that off', async () => {
    customersState.value = { customers: [{ ...C1, image: 'https://cdn.test/personal.png' }, C2], activeId: 'c1', loading: false }
    mount(<Modal video={video} onClose={() => {}} />)
    expect((document.body.querySelector('[data-customer-image]') as HTMLInputElement).checked).toBe(true)
    click(design()); await flush()
    expect(JSON.stringify(puckProps.last.data)).toContain('"slotImage":"https://cdn.test/personal.png"')
    click(Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent?.includes('All pages')) as HTMLElement); await flush()
    click(document.body.querySelector('[data-customer-image]')); await flush()
    click(design()); await flush()
    expect(JSON.stringify(puckProps.last.data)).not.toContain('personal.png')
  })
})


describe('LandingPagePickerModal: My templates (VP-039)', () => {
  const puck = () => JSON.parse(JSON.stringify((TEMPLATES as any[])[0].puckData))
  const saveOne = (owner: string, name = 'Spring offer') => createLibraryStore(window.localStorage, owner).saveTemplate(makeSavedTemplate({ config: { template: (TEMPLATES as any[])[0].id, puck: puck(), publish: { slug: 'secret-slug' } }, name }).template)
  const chip = () => Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent === 'My templates') || null
  beforeEach(() => { document.body.innerHTML = ''; createPage.mockReset(); localStorage.clear(); clerk.user = null })

  it('shows no My templates tab to a signed-out visitor or an owner with none', async () => {
    saveOne('user_1')
    mount(<Modal video={video} onClose={() => {}} />); await flush()
    expect(chip()).toBeNull()
    document.body.innerHTML = ''; clerk.user = { id: 'user_2' }
    mount(<Modal video={video} onClose={() => {}} />); await flush()
    expect(chip()).toBeNull()
  })

  it("shows the owner's own templates only, and starts a draft from one", async () => {
    saveOne('user_1'); saveOne('user_2', 'Someone else')
    clerk.user = { id: 'user_1' }
    createPage.mockResolvedValue({ id: 'abcd1234', published: false, config: {} })
    mount(<Modal video={video} onClose={() => {}} />); await flush()
    click(chip())
    expect(document.body.textContent).toContain('Spring offer')
    expect(document.body.textContent).not.toContain('Someone else')
    click(document.body.querySelector('[data-my-templates] button'))
    expect(q('[data-testid=puck]')).not.toBeNull()
    click(Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent === 'Save as my page') || null)
    await flush()
    const cfg = createPage.mock.calls[0][0].config
    expect(createPage.mock.calls[0][0].videoUrl).toBe(video.url)
    expect(cfg.template).toBe((TEMPLATES as any[])[0].id)
    expect(cfg.puck.content.length).toBe(puck().content.length)
    expect(JSON.stringify(cfg)).not.toContain('secret-slug')
  })

  it('asks for a video first when none is chosen', async () => {
    saveOne('user_1'); clerk.user = { id: 'user_1' }
    mount(<Modal video={null} onClose={() => {}} />); await flush()
    click(chip()); click(document.body.querySelector('[data-my-templates] button'))
    expect(document.body.textContent).toContain('Choose a video or picture first')
    expect(q('[data-testid=puck]')).toBeNull()
  })
})

describe('LandingPagePickerModal: Use saved profile (no new read)', () => {
  const seed = async (owner: string) => {
    const { beamToVideoPages } = await import('@/src/shared/profileBridge/profileBridge')
    const { saveProfileToClients } = await import('@/src/shared/profileBridge/savedProfileStore')
    const { approveProfile } = await import('@/src/lib/landingPages/enhance/businessProfile.js')
    saveProfileToClients(owner, approveProfile(beamToVideoPages({ name: 'Acme Plumbing', products: [{ name: 'Faucet', source_url: 'https://acme.example/' }] }, { website: 'acme.example' }), ['business.name']))
  }
  const setUrl = (v: string) => act(() => { const i = q('[data-from-website] input') as HTMLInputElement; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })) })
  beforeEach(() => { document.body.innerHTML = ''; localStorage.clear(); clerk.user = { id: 'user_1' } })

  it('offers the saved profile for the same site, reuses it without fetching, and starts the normal review', async () => {
    const fetchSpy = vi.fn(); vi.stubGlobal('fetch', fetchSpy)
    await seed('user_1')
    mount(<Modal video={video} onClose={() => {}} />); await flush()
    click(q('[data-from-website-button]')); await flush()
    expect(q('[data-use-saved-profile]')).toBeNull()
    setUrl('acme.example')
    expect(q('[data-use-saved-profile]')).not.toBeNull()
    click(Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent === 'Use saved profile') || null); await flush()
    expect(q('[data-reused-profile]')?.textContent).toMatch(/approve/i)
    expect(Array.from(document.body.querySelectorAll('input')).some((i) => i.value === 'Acme Plumbing')).toBe(true)
    expect(Array.from(document.body.querySelectorAll('button')).some((b) => b.textContent === 'Approve and see designs')).toBe(true)
    // Only the owner's own account copies (saved clients, saved library) may be touched; no website is read.
    const urls = fetchSpy.mock.calls.map((c: any[]) => String(c[0]))
    expect(urls.every((u: string) => u.includes('/api/personalization/business-profiles') || u.includes('/api/landing-pages/library'))).toBe(true)
    vi.unstubAllGlobals()
  })
  it("never offers another user's profile or another site's", async () => {
    await seed('user_2')
    mount(<Modal video={video} onClose={() => {}} />); await flush()
    click(q('[data-from-website-button]')); await flush()
    setUrl('acme.example'); expect(q('[data-use-saved-profile]')).toBeNull()
  })
})

describe('a SmartReports audit seed', () => {
  const seed = {
    eyebrow: 'A review made for you', headline: 'A closer look at Acme Plumbing\'s online presence', subhead: 'What an audit found.', bullets: [],
    button: { label: 'Book a visit', url: 'https://acme.example/book' },
    sections: [{ eyebrow: 'Found on your website', title: 'What an audit of your site found', text: '• No video found on 6 pages read (seen on acme.example, 2026-06-01)' }],
    accent: '',
  }
  beforeEach(() => {
    document.body.innerHTML = ''; createPage.mockReset(); puckProps.last = null
    customersState.value = { customers: [], activeId: '', loading: false }
    createPage.mockResolvedValue({ id: 'pg12345678', published: false, config: {} })
  })
  const design = () => document.body.querySelector('div.grid button') as HTMLElement

  it('says the copy is ready, and puts it into the design the person picks (text only, nothing saved yet)', async () => {
    mount(<Modal video={video} auditSeed={seed} onClose={() => {}} />)
    expect(q('[data-audit-seed]')?.textContent).toMatch(/Nothing is saved or published until you press Save/)
    click(design()); await flush()
    const text = JSON.stringify(puckProps.last.data)
    expect(text).toContain('A closer look at Acme Plumbing')
    expect(text).toContain('seen on acme.example, 2026-06-01')
    expect(createPage).not.toHaveBeenCalled()
  })

  it('shows no notice and changes nothing without a seed', async () => {
    mount(<Modal video={video} onClose={() => {}} />)
    expect(q('[data-audit-seed]')).toBeNull()
    click(design()); await flush()
    expect(JSON.stringify(puckProps.last.data)).not.toContain('A closer look at')
  })
})
