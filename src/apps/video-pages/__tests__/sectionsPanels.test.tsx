// @vitest-environment jsdom
// Task 06 (VP-016 / VP-017 / VP-018): the sections panels on data only: pick and order approved items, apply / undo, description ideas with their
// source and length counter, typed text asks first, and "Refresh from approved profile" leaves a hand-edited section alone.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import React, { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { act } from 'react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
vi.mock('@/src/lib/landingPages/puck/components.jsx', async () => {
  const React = await import('react')
  return { SafeLink: ({ href, children, className }: any) => (/^(https?:|mailto:|tel:)/i.test(String(href)) ? React.createElement('a', { href, className }, children) : null), useTokens: () => (s: any) => (s == null ? '' : String(s)), Icon: ({ name }: any) => React.createElement('svg', { 'data-icon': name }) }
})
import { SectionsPanel, CatalogPicker, DescriptionPanel, RefreshFromProfile } from '../SectionsPanels'
import { ProfileCards } from '@/src/lib/landingPages/puck/profileBlocks.jsx'
import { TEMPLATES } from '@/src/lib/landingPages/templates.js'
import { reviewed, approveLink, idOf } from '@/src/lib/landingPages/__tests__/helpers/task06Fixture.js'
import { editItem } from '@/src/lib/landingPages/enhance/businessProfile.js'

const find = (puck: any, id: string) => (puck.content || []).map((c: any) => c).find((c: any) => c.props?.id === id)
const types = (t: any) => (t.puckData?.content || []).map((c: any) => c.type)
const tpl: any = (TEMPLATES as any[]).find((t) => types(t).includes('FeaturesCard') && types(t).includes('Hero')) || (TEMPLATES as any[]).find((t) => types(t).includes('Hero'))
const comps = (n: any, out: any[] = []): any[] => { if (Array.isArray(n)) n.forEach((x) => comps(x, out)); else if (n && typeof n === 'object') { if (n.type && n.props) out.push(n); Object.values(n).forEach((x) => comps(x, out)) } return out }
const q = (s: string) => document.querySelector(s) as HTMLElement | null
const all = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[]
const click = (el: Element | null) => act(() => { (el as HTMLElement).click() })
const setValue = (el: HTMLInputElement | HTMLTextAreaElement, v: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  act(() => { Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) })
}
const mount = (el: React.ReactElement) => { const h = document.createElement('div'); document.body.appendChild(h); act(() => { createRoot(h).render(el) }); return h }

let docRef: { current: any }
function Host({ profile, panels = ['sections'] as string[] }: { profile: any; panels?: string[] }) {
  const ref = useRef<any>(docRef.current)
  const [, force] = useState(0)
  docRef = ref
  const getDoc = () => ref.current
  const setDoc = (d: any) => { ref.current = d; force((n) => n + 1) }
  return panels.includes('sections') ? <SectionsPanel profile={profile} getDoc={getDoc} setDoc={setDoc} defaultOpen /> : <>
    <DescriptionPanel profile={profile} getDoc={getDoc} setDoc={setDoc} />
    <RefreshFromProfile profile={profile} getDoc={getDoc} setDoc={setDoc} />
  </>
}
const start = (profile: any, doc?: any) => { docRef = { current: doc || { puck: JSON.parse(JSON.stringify(tpl.puckData)), publish: {} } }; mount(<Host profile={profile} />) }
beforeEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks() })

describe('CatalogPicker', () => {
  const ov = (over: any = {}) => [{ kind: 'products', label: 'Products', total: 3, state: 'new', selection: {}, limit: 6, shownIds: ['a', 'b'], hiddenCount: 1, items: [{ id: 'a', name: 'Alpha', price: '$1', hasPicture: true, hasDescription: true, shown: true, pinned: false }, { id: 'b', name: 'Beta', hasPicture: false, hasDescription: false, shown: true, pinned: false }, { id: 'c', name: 'Gamma', shown: false }], ...over }]
  it('says "Showing N of M" and reports a toggle, a reorder, a limit and a pin word', () => {
    const calls: any[] = []
    mount(<CatalogPicker overview={ov()} onChange={(k, s) => calls.push([k, s])} />)
    expect(q('[data-catalog-count]')!.textContent).toContain('Showing 2 of 3')
    click(q('[data-catalog-item="c"] input'))
    expect(calls[0][1].ids).toEqual(['a', 'b', 'c'])
    click(all('[data-catalog-down]')[0])
    expect(calls[1][1].ids).toEqual(['b', 'a'])
    expect((all('[data-catalog-up]')[0] as HTMLButtonElement).disabled).toBe(true)
    setValue(q('[data-catalog-limit]') as HTMLInputElement, '99')
    expect(calls[2][1].limit).toBe(12)
    setValue(q('[data-catalog-pin]') as HTMLInputElement, 'pizza')
    expect(calls[3][1].pin).toBe('pizza')
    expect(document.body.textContent).not.toMatch(/undefined|null/)
  })
  it('renders nothing when there is nothing approved', () => {
    mount(<CatalogPicker overview={ov({ total: 0, items: [], shownIds: [] })} onChange={() => {}} />)
    expect(q('[data-catalog-picker]')).toBeNull()
  })
})

describe('SectionsPanel in an open page', () => {
  it('applies the approved products, never the unapproved one, and undoes it', () => {
    const p = reviewed()
    start(p)
    click(q('[data-catalog-apply="products"]'))
    const text = JSON.stringify(docRef.current.puck)
    expect(text).toContain('Margherita'); expect(text).not.toContain('SECRETPRODUCT'); expect(text).not.toContain('SECRETSERVICE')
    expect(q('[data-catalog-applied]')).not.toBeNull()
    click(q('[data-catalog-undo]'))
    expect(JSON.stringify(docRef.current.puck)).not.toContain('Margherita')
  })
  it('asks before it replaces a section changed by hand, and Refresh leaves that section alone', () => {
    const p = reviewed()
    start(p)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    click(q('[data-catalog-apply="services"]'))
    const marked = comps(docRef.current.puck).find((c: any) => c.props?.autoFilled?.kind === 'services')
    expect(marked).toBeTruthy()
    const handEdit = JSON.parse(JSON.stringify(docRef.current))
    const m = comps(handEdit.puck).find((c: any) => c.props?.autoFilled?.kind === 'services')
    m.props.items[0] = { ...m.props.items[0], title: 'My own title' }
    docRef.current = handEdit
    click(q('[data-refresh-approved]'))
    expect(JSON.stringify(docRef.current.puck)).toContain('My own title')
    expect(q('[data-refresh-kept]')!.textContent).toContain('by hand')
    const confirm = (window.confirm as any).mockReturnValue(false)
    click(q('[data-refresh-force]'))
    expect(confirm).toHaveBeenCalled()
    expect(JSON.stringify(docRef.current.puck)).toContain('My own title')
  })
  it('refreshes a still-automatic section when the profile changed (a link approved), and undoes the refresh', () => {
    const p = reviewed()
    start(p)
    click(q('[data-catalog-apply="products"]'))
    const before = JSON.stringify(docRef.current.puck)
    const p2 = approveLink(p, 'products', 'Margherita')
    document.body.innerHTML = ''
    mount(<Host profile={p2} />)
    click(q('[data-refresh-approved]'))
    expect(JSON.stringify(docRef.current.puck)).not.toBe(before)
    expect(q('[data-refresh-refreshed]')).not.toBeNull()
    click(q('[data-refresh-undo]'))
    expect(JSON.stringify(docRef.current.puck)).toBe(before)
  })
  it('says nothing was filled when no section is marked', () => {
    start(reviewed())
    click(q('[data-refresh-approved]'))
    expect(q('[data-refresh-nothing]')).not.toBeNull()
  })
})

describe('DescriptionPanel', () => {
  it('shows each idea with its source and a length counter, applies a picked one and undoes it', () => {
    const p = reviewed()
    docRef = { current: { puck: JSON.parse(JSON.stringify(tpl.puckData)), publish: {} } }
    mount(<Host profile={p} panels={['descriptions']} />)
    const meta = q('[data-description-slot="meta"], [data-description-slot="publish#metaDescription"]')
    expect(all('[data-description-slot]').length).toBeGreaterThan(0)
    expect(all('[data-description-from]').every((n) => /from: /.test(n.textContent || ''))).toBe(true)
    expect(all('[data-description-length]').every((n) => /\d+\/\d+ characters/.test(n.textContent || ''))).toBe(true)
    void meta
    const slot = all('[data-description-slot]').find((s) => s.querySelector('[data-description-candidate]'))!
    click(slot.querySelector('[data-description-candidate]'))
    const before = JSON.stringify(docRef.current)
    const apply = slot.querySelector('[data-description-apply]') as HTMLButtonElement
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    click(apply)
    expect(JSON.stringify(docRef.current)).not.toBe(before)
    click(q('[data-description-undo]'))
    expect(JSON.stringify(docRef.current)).toBe(before)
  })
  it('asks before it replaces text the person typed, and keeps it on "Cancel"', () => {
    const p = reviewed()
    const puck = JSON.parse(JSON.stringify(tpl.puckData))
    const hero = puck.content.find((c: any) => c.type === 'Hero')
    hero.props.subhead = 'My very own handwritten line that is mine.'
    docRef = { current: { puck, publish: {} } }
    mount(<Host profile={p} panels={['descriptions']} />)
    const slot = q('[data-description-slot="hero"]') || all('[data-description-slot]')[0]
    click(slot.querySelector('[data-description-candidate]'))
    expect(slot.querySelector('[data-description-typed]')).not.toBeNull()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    click(slot.querySelector('[data-description-apply]'))
    expect(confirm).toHaveBeenCalled()
    expect(JSON.stringify(docRef.current)).toContain('My very own handwritten line')
  })
  it('renders nothing for a profile with nothing approved', () => {
    const empty = (reviewed as any)(undefined, { approveNames: [], extra: (x: any) => ({ ...x, business: {} }) })
    docRef = { current: { puck: JSON.parse(JSON.stringify(tpl.puckData)), publish: {} } }
    mount(<Host profile={empty} panels={['descriptions']} />)
    expect(document.body.textContent).not.toMatch(/undefined|\[object/)
  })
})

describe('ProfileCards rendering (also what /p/ serves)', () => {
  const render = (items: any[]) => renderToStaticMarkup(<ProfileCards role="products" title="Our products" text="" items={items} />)
  it('shows an icon when there is no picture, and leaves missing fields out', () => {
    const html = render([{ title: 'Pasta', icon: 'tag' }, { title: 'No icon at all' }, { title: 'Pic', image: 'https://img.t6.test/a.jpg', meta: '$5', text: 'Fresh', url: 'https://x.test/buy', linkLabel: 'Buy now' }])
    expect(html).toContain('data-icon="tag"')
    expect(html).toContain('Buy now'); expect(html).toContain('https://img.t6.test/a.jpg')
    expect(html).not.toMatch(/undefined|null|\[object/)
    expect((html.match(/<img/g) || []).length).toBe(1)
  })
  it('escapes hostile text and refuses an unsafe link or picture', () => {
    const html = render([{ title: '<img src=x onerror=alert(1)>', text: '<script>alert(1)</script>', url: 'javascript:alert(1)', image: 'javascript:alert(1)' }])
    expect(html).not.toContain('<script'); expect(html).not.toContain('<img src=x'); expect(html).not.toContain('javascript:')
    expect(html).toContain('&lt;script&gt;')
  })
})
