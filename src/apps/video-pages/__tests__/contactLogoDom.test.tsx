// @vitest-environment jsdom
// Task 08 (VP-022 / VP-023 / VP-024) on the screen: the contact section and the page logos as visitors see them, and the owner's logo panel.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React, { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { act } from 'react'

vi.hoisted(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
  ;(globalThis as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
})
const save = vi.fn(async (f: File) => ({ url: `https://store.example.com/${f.name}` }))
vi.mock('studio/src/lib/assetStore.js', () => ({ saveUploadedFile: (f: File) => save(f) }))
import LogoVariants from '../LogoVariants'
import { CatalogPicker, SectionsPanel } from '../SectionsPanels'
import { ContactDetails } from '@/src/lib/landingPages/puck/profileBlocks.jsx'
import * as pageComponents from '@/src/lib/landingPages/puck/components.jsx'
import { PageContext } from '@/src/lib/landingPages/puck/context.js'
import { applyExtra, contactJsonLd } from '@/src/lib/landingPages/enhance/extraSections.js'
import { protectContactEmails } from '@/src/lib/landingPages/enhance/contactSections.js'
import { approvedView } from '@/src/lib/landingPages/enhance/approvedView.js'
import { TEMPLATES, defaultConfig } from '@/src/lib/landingPages/templates.js'
import { reviewed, measured, IMG, RAW } from '@/src/lib/landingPages/__tests__/helpers/task08Fixture.js'

const { NavBar, Hero, Footer } = pageComponents as any
const q = (s: string) => document.querySelector(s) as HTMLElement | null
const all = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[]
const click = (el: Element | null) => act(() => { (el as HTMLElement).click() })
const select = (el: HTMLSelectElement, v: string) => act(() => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('change', { bubbles: true })) })
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
const mount = (el: React.ReactElement) => { const h = document.createElement('div'); document.body.appendChild(h); act(() => { createRoot(h).render(el) }); return h }
const page = { id: 'abc12345', title: 'T', video_url: '', poster_url: null }
const wrap = (el: React.ReactElement) => renderToStaticMarkup(<PageContext.Provider value={{ page, tokens: {}, handlers: {}, preview: false } as any}>{el}</PageContext.Provider>)
const tpl: any = (TEMPLATES as any[]).find((t) => ['NavBar', 'Hero', 'Footer'].every((ty) => (t.puckData.content || []).some((c: any) => c.type === ty)))
const section = (extra: any = {}, p: any = reviewed()) => {
  const r: any = applyExtra(JSON.parse(JSON.stringify(tpl.puckData)), approvedView(p), 'contact', extra)
  return { data: r.data, props: (r.data.content as any[]).find((c) => c.type === 'ContactDetails').props }
}
// jsdom never loads pictures: make an <img> with a permission request fail at once, like a website that does not allow other sites to read it.
const failImages = () => { const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, set() { setTimeout(() => (this as any).onerror?.(new Event('error')), 0) }, get() { return '' } }); return () => { if (d) Object.defineProperty(HTMLImageElement.prototype, 'src', d) } }
let restoreImages: (() => void) | null = null
beforeEach(() => { document.body.innerHTML = ''; save.mockClear(); vi.restoreAllMocks(); restoreImages = failImages() })
afterEach(() => { restoreImages?.() })

describe('VP-022 the contact section on the page', () => {
  it('shows name, tel and mailto links, hours, directions as plain links (no embedded map) and a safe new-tab link', () => {
    const { props } = section()
    const out = wrap(<ContactDetails {...props} />)
    expect(out).toContain('data-contact-details'); expect(out).toContain('Acme Plumbing')
    expect(out).toMatch(/href="tel:\+1\d{10}"/); expect(out).toMatch(/href="mailto:hello@acme\.example"/)
    expect(out).toContain('Our locations'); expect(out).toMatch(/Mon-Fri 9am-5pm/)
    expect(out).toMatch(/href="https:\/\/www\.google\.com\/maps\/search\/[^"]+"[^>]*rel="noopener noreferrer"/)
    expect(out).not.toMatch(/<iframe|<script|javascript:/i)
  })
  it('shows nothing when there are no rows, and plain text for a hostile name', () => {
    expect(wrap(<ContactDetails title="Contact" items={[]} />)).not.toContain('data-contact-details')
    const out = wrap(<ContactDetails title="Contact" name={'</script><img src=x onerror=alert(1)> مطعم'} items={[{ kind: 'phone', label: 'Phone', text: '(512) 555-0199', to: 'tel:+15125550199' }, { kind: 'social', label: 'X', text: 'X', to: 'javascript:alert(1)' }]} />)
    expect(out).not.toMatch(/<img|<\/script/); expect(out).toContain('&lt;/script&gt;'); expect(out).not.toContain('javascript:')
  })
  it('a protected email has no address in the page the visitor receives; the button reveals it', () => {
    const { data } = section({ protect: 'yes' })
    const pub: any = protectContactEmails(data)
    const props = pub.content.find((c: any) => c.type === 'ContactDetails').props
    const out = wrap(<ContactDetails {...props} />)
    expect(out).not.toMatch(/hello@acme\.example|sales@acme\.example|mailto:/); expect(out).toContain('data-contact-reveal')
    mount(<ContactDetails {...props} />)
    click(q('[data-contact-reveal]'))
    expect(q('[data-contact-details]')!.innerHTML).toMatch(/mailto:[a-z]+@acme\.example/)
  })
  it('the JSON-LD is only the visible data', () => {
    const { data } = section()
    const ld = JSON.parse(contactJsonLd(data))
    const text = wrap(<ContactDetails {...(data.content.find((c: any) => c.type === 'ContactDetails').props)} />)
    ld['@graph'].forEach((n: any) => { if (n.telephone) expect(text).toContain(`tel:${n.telephone}`) })
  })
})

describe('VP-023 the page logos', () => {
  const logo = { logo: `${IMG}acme-logo.svg`, logoAlt: 'Acme Plumbing', logoW: 600, logoH: 150, logoMax: 44, logoMaxW: 200 }
  it('the header shows the logo as a picture with the business name as its alternative, never stretched', () => {
    const out = wrap(<NavBar brand="Acme Plumbing" {...logo} logoBacking="dark" links={[]} />)
    expect(out).toMatch(/<img[^>]*src="https:\/\/img\.t8\.test\/acme-logo\.svg"[^>]*alt="Acme Plumbing"/)
    expect(out).toMatch(/width:auto;height:auto|height:auto;width:auto/); expect(out).toMatch(/max-height:44px/); expect(out).toContain('pk-logo-chip--dark')
    expect(out).not.toMatch(/<svg|<object|<embed/)
  })
  it('with no logo, or an unsafe one, the business name shows as text and there is no image', () => {
    const none = wrap(<NavBar brand="Acme Plumbing" links={[]} />)
    expect(none).toContain('Acme Plumbing'); expect(none).not.toContain('<img')
    expect(wrap(<NavBar brand="Acme" {...logo} logo="javascript:alert(1)" links={[]} />)).not.toContain('<img')
    expect(wrap(<NavBar brand="Acme" {...logo} logo="http://x.test/a.png" links={[]} />)).not.toContain('<img')
  })
  it('the hero and the footer logos are pictures with the business name as the alternative', () => {
    expect(wrap(<Hero {...logo} headline="Hi" />)).toMatch(/pk-hero-logo[\s\S]*<img[^>]*alt="Acme Plumbing"/)
    expect(wrap(<Footer {...logo} text="Acme" />)).toMatch(/pk-footer-logo[\s\S]*<img[^>]*alt="Acme Plumbing"/)
    expect(wrap(<Hero headline="Hi" />)).not.toContain('pk-hero-logo')
  })
})

describe('VP-022 the picker for the contact section', () => {
  it('shows the sender note and the email option, and reports the choice', () => {
    const calls: any[] = []
    const ov = [{ kind: 'contact', label: 'Contact details', total: 2, state: 'new', selection: {}, limit: 14, maxLimit: 20, shownIds: ['ph-1'], items: [{ id: 'ph-1', name: 'Phone' }, { id: 'em-1', name: 'Email' }], protect: false, senderNote: 'These are the business\u2019s own details.' }]
    mount(<CatalogPicker overview={ov as any} onChange={(k, s) => calls.push([k, s])} />)
    expect(q('[data-contact-sender-note]')!.textContent).toMatch(/business/)
    expect(q('[data-catalog-layout]')).toBeNull()
    click(q('[data-contact-protect]'))
    expect(calls[0]).toEqual(['contact', { protect: 'yes' }])
  })
})

let current: any
function Host({ start, doc }: { start: any; doc?: boolean }) {
  const [p, setP] = useState(start)
  const ref = useRef<any>({ puck: JSON.parse(JSON.stringify(tpl.puckData)), publish: {} })
  current = { profile: p, doc: ref }
  return <LogoVariants profile={p} onProfile={(n) => { setP(n); current.profile = n }} defaultOpen {...(doc ? { getDoc: () => ref.current, setDoc: (d: any) => { ref.current = d } } : {})} />
}

describe('VP-023 / VP-024 the owner\u2019s logo panel', () => {
  it('says so when the website has no logo, and offers an upload', () => {
    mount(<Host start={reviewed({ ...RAW, discoveredAssets: [] })} />)
    expect(q('[data-logo-empty]')).not.toBeNull(); expect(q('[data-logo-upload]')).not.toBeNull()
  })
  it('a logo that is not approved is not offered for a slot', () => {
    mount(<Host start={reviewed(RAW, { approve: () => [] })} />)
    expect(q('[data-logo-none-approved]')).not.toBeNull(); expect(all('[data-logo-candidate]')).toHaveLength(0)
  })
  it('lists each approved logo with its kind and why, previews on three backgrounds with a contrast reading, a hotlink warning and a Keep a copy button', () => {
    mount(<Host start={measured(reviewed())} />)
    expect(all('[data-logo-candidate]')).toHaveLength(5)
    const head = q('[data-logo-candidate="lg-head"]')!
    expect(head.textContent).toContain('Dark logo, for light backgrounds'); expect(head.querySelector('[data-logo-why]')!.textContent).toMatch(/Measured here/)
    expect(head.querySelectorAll('[data-logo-preview]')).toHaveLength(2)
    expect(head.querySelector('[data-logo-hotlink]')).not.toBeNull(); expect(head.querySelector('[data-logo-keep]')).not.toBeNull()
    expect(head.querySelector('[data-logo-contrast="dark"]')!.textContent).toMatch(/Hard to read/)
    head.querySelectorAll('[data-logo-preview] img').forEach((i) => expect((i as HTMLImageElement).alt).toMatch(/Acme Plumbing logo on/))
  })
  it('the brand colour is a third background', () => {
    const p = measured(reviewed()); p.brand = { ...(p.brand || {}), colors: ['#e11d48'] }
    mount(<Host start={p} />)
    expect(q('[data-logo-candidate="lg-head"]')!.querySelectorAll('[data-logo-preview]')).toHaveLength(3)
  })
  it('shows a suggestion with its reason per slot, uses it on request, and keeps an assignment in the profile; hero is never filled alone', () => {
    mount(<Host start={measured(reviewed())} />)
    expect(q('[data-logo-slot-reason="header"]')!.textContent).toMatch(/Suggested/)
    expect(q('[data-logo-slot-reason="hero"]')!.textContent).toMatch(/only used if you assign it/)
    click(q('[data-logo-use-suggestion="hero"]'))
    expect(current.profile.brand.logoSlots).toEqual({ hero: 'lg-white' })
    select(q('[data-logo-slot-select="header"]') as HTMLSelectElement, 'lg-touch')
    expect(current.profile.brand.logoSlots).toEqual({ hero: 'lg-white', header: 'lg-touch' }); expect(current.profile.brand.logoId).toBe('lg-touch')
    expect(q('[data-logo-slot-reason="header"]')!.textContent).toMatch(/You assigned/)
    select(q('[data-logo-slot-select="hero"]') as HTMLSelectElement, '')
    expect(current.profile.brand.logoSlots).toEqual({ header: 'lg-touch' })
  })
  it('the owner can overrule what a logo is', () => {
    mount(<Host start={measured(reviewed())} />)
    select(q('[data-logo-candidate="lg-head"] [data-logo-role]') as HTMLSelectElement, 'primary')
    expect(current.profile.assets.find((a: any) => a.id === 'lg-head').logoRole).toBe('primary')
  })
  it('Check logos writes what it measured and reports a logo it could not read with the reason, not a guess', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => { if (/acme-white/.test(u)) throw new TypeError('blocked'); throw new TypeError('blocked') }))
    mount(<Host start={reviewed()} />)
    click(q('[data-logo-check]')); await flush(); await flush()
    expect(all('[data-logo-unreadable]').length).toBe(5)
    expect(q('[data-logo-unreadable]')!.textContent).toMatch(/does not allow other sites to read it/)
    expect(q('[data-logo-message]')!.textContent).toMatch(/0 of 5/)
    expect(current.profile.assets.find((a: any) => a.id === 'lg-head').meanLuminance).toBeUndefined()
    vi.unstubAllGlobals()
  })
  it('Keep a copy stores the logo with the owner (an SVG only after it is cleaned) and then uses the copy; a site that blocks the copy says so', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><path d="M0 0L5 5"/></svg>'
    vi.stubGlobal('fetch', vi.fn(async () => new Response(svg, { headers: { 'content-type': 'image/svg+xml' } })))
    mount(<Host start={measured(reviewed())} />)
    click(q('[data-logo-candidate="lg-head"] [data-logo-keep]')); await flush(); await flush()
    expect(save).toHaveBeenCalledTimes(1)
    const sent = save.mock.calls[0][0]
    const text = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsText(sent) })
    expect(text).not.toMatch(/script/); expect(text).toMatch(/<path/); expect(sent.type).toBe('image/svg+xml')
    expect(current.profile.assets.find((a: any) => a.id === 'lg-head').localUrl).toMatch(/^https:\/\/store\.example\.com\//)
    expect(q('[data-logo-candidate="lg-head"] [data-logo-hotlink]')).toBeNull()
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('cors') }))
    click(q('[data-logo-candidate="lg-white"] [data-logo-keep]')); await flush(); await flush()
    expect(q('[data-logo-message]')!.textContent).toMatch(/cannot be copied/); expect(save).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })
  it('apply to the page fills the header and footer logos, undo puts the page back, and the tab icon / share image follow the owner\u2019s assignment', () => {
    const p = measured(reviewed()); p.brand = { ...(p.brand || {}), logoSlots: { favicon: 'lg-icon', share: 'lg-og' } }
    mount(<Host start={p} doc />)
    click(q('[data-logo-apply]'))
    const puck = current.doc.current.puck
    const nav = puck.content.find((c: any) => c.type === 'NavBar')
    expect(nav.props.logo).toBe(`${IMG}acme-logo.svg`); expect(nav.props.logoAlt).toBe('Acme Plumbing')
    expect(current.doc.current.publish.favicon).toBe(`${IMG}favicon-32.png`); expect(current.doc.current.publish.ogImage).toBe(`${IMG}og.jpg`)
    click(q('[data-logo-apply-undo]'))
    expect(current.doc.current.puck.content.find((c: any) => c.type === 'NavBar').props.logo || '').not.toBe(`${IMG}acme-logo.svg`)
    expect(current.doc.current.publish.favicon).toBeUndefined()
  })
  it('the one-colour version is offered only for a see-through logo, previewed on three backgrounds, labelled, kept only on request, and can be removed again', async () => {
    mount(<Host start={measured(reviewed())} />)
    expect((q('[data-logo-candidate="lg-touch"] [data-logo-onecolour="white"]') as HTMLButtonElement).disabled).toBe(true)
    expect((q('[data-logo-candidate="lg-head"] [data-logo-onecolour="white"]') as HTMLButtonElement).disabled).toBe(false)
    const logos = await import('@/src/lib/landingPages/enhance/logos.js')
    vi.spyOn(logos as any, 'renderOneColour').mockResolvedValue({ ok: true, blob: new Blob(['x'], { type: 'image/png' }), dataUrl: 'data:image/png;base64,AAAA', width: 600, height: 150, colour: '#ffffff' } as any)
    click(q('[data-logo-candidate="lg-head"] [data-logo-onecolour="white"]')); await flush()
    expect(q('[data-logo-made]')).not.toBeNull(); expect(q('[data-logo-made]')!.textContent).toMatch(/Nothing is saved until you keep it/)
    expect(save).not.toHaveBeenCalled()
    click(q('[data-logo-made-discard]')); expect(q('[data-logo-made]')).toBeNull(); expect(current.profile.assets.some((a: any) => a.generated)).toBe(false)
    click(q('[data-logo-candidate="lg-head"] [data-logo-onecolour="white"]')); await flush()
    click(q('[data-logo-made-keep]')); await flush(); await flush()
    const made = current.profile.assets.find((a: any) => a.generated)
    expect(made).toMatchObject({ generated: { from: 'lg-head', kind: 'one-colour', colour: '#ffffff' }, approved: true })
    expect(q(`[data-logo-candidate="${made.id}"] [data-logo-generated]`)!.textContent).toMatch(/Made from your logo/)
    click(q(`[data-logo-candidate="${made.id}"] [data-logo-undo-made]`))
    expect(current.profile.assets.some((a: any) => a.generated)).toBe(false)
  })
  it('an uploaded SVG is cleaned first; one with nothing safe is refused; a non-picture is refused', async () => {
    mount(<Host start={measured(reviewed())} />)
    const input = q('input[type="file"]') as HTMLInputElement
    const pick = async (file: File) => { Object.defineProperty(input, 'files', { value: [file], configurable: true }); await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) }); await flush() }
    await pick(new File(['<svg xmlns="http://www.w3.org/2000/svg"><script>x</script></svg>'], 'bad.svg', { type: 'image/svg+xml' }))
    expect(save).not.toHaveBeenCalled(); expect(q('[data-logo-message]')!.textContent).toMatch(/nothing safe/i)
    await pick(new File(['hello'], 'x.txt', { type: 'text/plain' }))
    expect(save).not.toHaveBeenCalled()
    await pick(new File(['<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>'], 'mine.svg', { type: 'image/svg+xml' }))
    expect(save).toHaveBeenCalledTimes(1)
    expect(current.profile.assets.find((a: any) => a.logoSource === 'upload')).toMatchObject({ rights: 'owned', approved: true })
  })
})
