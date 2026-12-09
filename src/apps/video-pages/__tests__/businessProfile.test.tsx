// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
vi.mock('@puckeditor/core', () => ({ Render: () => null, Puck: () => <div data-testid="puck" /> }))
vi.mock('@clerk/nextjs', () => ({ useUser: () => ({ user: null }) }))
vi.mock('../useCustomers', () => ({ useCustomers: () => ({ customers: [], activeId: '', loading: false }) }))
vi.mock('@puckeditor/core/no-external.css', () => ({}))
vi.mock('@/src/lib/landingPages/puck/designCss.js', () => ({}))
vi.mock('@/src/styles/landing-pages/studio-puck-theme.css', () => ({}))
vi.mock('@/src/lib/landingPages/puck/config.jsx', () => ({ puckConfig: {} }))
vi.mock('@/src/lib/landingPages/api.js', () => ({ createPage: vi.fn(), updatePage: vi.fn(), addContacts: vi.fn() }))
import { useBusinessDiscovery, clearDiscoveryCache } from '../useBusinessDiscovery'
import BusinessProfileReview, { approvedView } from '../BusinessProfileReview'
import BusinessProfilePanel from '../BusinessProfilePanel'
import Modal from '../LandingPagePickerModal'
import { normalizeDiscovery, approveProfile, publishable } from '@/src/lib/landingPages/enhance/businessProfile.js'
import { TEMPLATES } from '@/src/lib/landingPages/templates.js'

const flush = async () => { await act(async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve() }) }
const answer = (body: any, status = 200) => ({ ok: status < 400, status, json: async () => body }) as any
const asset = (n: number) => ({ url: `https://acme.test/img${n}.jpg`, category: 'product', altText: `pic ${n}` })
const raw = (extra: any = {}) => ({ discoveredAssets: [asset(1), asset(2)], business_profile: { name: 'Acme Plumbing', tagline: 'Fast fixes', phone: '555 123 4567' }, ...extra })

let probe: any
function Probe({ pollMs = 5 }: { pollMs?: number }) { probe = useBusinessDiscovery({ pollMs }); return null }
const mount = (el: React.ReactElement) => { const h = document.createElement('div'); document.body.appendChild(h); act(() => { createRoot(h).render(el) }); return h }

beforeEach(() => { document.body.innerHTML = ''; clearDiscoveryCache(); vi.stubGlobal('fetch', vi.fn()) })
afterEach(() => { vi.unstubAllGlobals() })

describe('useBusinessDiscovery', () => {
  it('reuses a fresh cached profile for the same website', async () => {
    ;(fetch as any).mockResolvedValue(answer(raw()))
    mount(<Probe />)
    await act(async () => { await probe.start('acme.test') }); await flush()
    expect(probe.status).toBe('reviewing'); expect(fetch).toHaveBeenCalledTimes(1)
    expect(JSON.parse((fetch as any).mock.calls[0][1].body)).toEqual({ websiteUrl: 'https://acme.test' })
    await act(async () => { await probe.start('https://www.acme.test/') }); await flush()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(probe.profile.business.name.value).toBe('Acme Plumbing')
  })

  it('cancel stops polling and a late answer is ignored', async () => {
    let release: any
    ;(fetch as any).mockImplementation(() => new Promise((r) => { release = r }))
    mount(<Probe />)
    act(() => { void probe.start('acme.test') }); await flush()
    expect(probe.status).toBe('discovering')
    act(() => probe.cancel()); await flush()
    expect(probe.status).toBe('idle')
    await act(async () => { release(answer(raw())) }); await flush()
    expect(probe.status).toBe('idle'); expect(probe.profile).toBeNull()
  })

  it('ignores the answer of an older request when a newer one started', async () => {
    const pending: any[] = []
    ;(fetch as any).mockImplementation(() => new Promise((r) => { pending.push(r) }))
    mount(<Probe />)
    act(() => { void probe.start('one.test') }); await flush()
    act(() => { void probe.start('two.test') }); await flush()
    await act(async () => { pending[0](answer({ discoveredAssets: [], business_profile: { name: 'One' } })) }); await flush()
    expect(probe.profile).toBeNull()
    await act(async () => { pending[1](answer({ discoveredAssets: [], business_profile: { name: 'Two' } })) }); await flush()
    expect(probe.profile.business.name.value).toBe('Two')
  })

  it('shows partial results while polling, then the final profile; maps 403', async () => {
    ;(fetch as any)
      .mockResolvedValueOnce(answer({ ...raw(), jobId: 'j1', status: 'processing' }, 202))
      .mockResolvedValueOnce(answer({ status: 'complete', result: { discoveredAssets: [asset(1), asset(2), asset(3)] } }))
    mount(<Probe pollMs={60} />)
    act(() => { void probe.start('acme.test') }); await flush()
    expect(probe.partial).toBe(true); expect(probe.profile.assets.length).toBe(2)
    await act(async () => { await new Promise((r) => setTimeout(r, 120)) }); await flush()
    expect(probe.partial).toBe(false); expect(probe.profile.assets.length).toBe(3)
    ;(fetch as any).mockResolvedValueOnce(answer({}, 403))
    await act(async () => { await probe.start('other.test') }); await flush()
    expect(probe.status).toBe('error'); expect(probe.error).toMatch(/access/i)
  })
})

describe('BusinessProfileReview rights gating', () => {
  it('only approved and rights-cleared pictures are usable', () => {
    let p: any = normalizeDiscovery(raw(), { websiteUrl: 'https://acme.test' })
    const id = p.assets[0].id
    const h = document.createElement('div'); document.body.appendChild(h); const root = createRoot(h)
    const render = () => act(() => { root.render(<BusinessProfileReview profile={p} onChange={(n: any) => { p = n; render() }} />) })
    render()
    expect(document.body.textContent).toContain('Nothing is added to your page until you approve it')
    const card = () => document.querySelector(`[data-asset="${id}"]`) as HTMLElement
    act(() => { (Array.from(card().querySelectorAll('button')).find((b) => b.textContent?.includes('Approve')) as HTMLElement).click() })
    expect(publishable(p).assets.length).toBe(0); expect(card().dataset.usable).toBe('false')
    act(() => { const s = card().querySelector('select') as HTMLSelectElement; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(s, 'owned'); s.dispatchEvent(new Event('change', { bubbles: true })) })
    expect(publishable(p).assets.length).toBe(1); expect(card().dataset.usable).toBe('true')
    expect(approvedView(p).assets.length).toBe(1)
    act(() => { (Array.from(card().querySelectorAll('button')).find((b) => b.textContent?.includes('Reject')) as HTMLElement).click() })
    expect(publishable(p).assets.length).toBe(0)
  })
})

describe('BusinessProfilePanel', () => {
  it('applies the approved profile and undoes it in one step', () => {
    let page: any = { root: { props: { background: '#ffffff' } }, content: [{ type: 'Hero', props: { id: 'h1', headline: 'Old headline', subhead: 'x' } }] }
    let profile: any = normalizeDiscovery(raw(), { websiteUrl: 'https://acme.test' })
    profile = approveProfile(profile, ['business.name', 'business.tagline'])
    const original = JSON.stringify(page)
    mount(<BusinessProfilePanel defaultOpen getData={() => page} applyData={(n: any) => { page = n }} profile={profile} onProfile={() => {}} />)
    expect(document.body.textContent).toContain('never changed automatically')
    const btn = (t: string) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes(t)) as HTMLElement
    act(() => btn('Apply selected').click())
    expect(page.content[0].props.headline).toBe('Fast fixes')
    act(() => btn('Undo last apply').click())
    expect(JSON.stringify(page)).toBe(original)
  })
})

describe('picker', () => {
  it('still lists every design and offers Create from website', () => {
    mount(<Modal video={{ url: 'https://cdn.test/a.mp4', posterUrl: null, title: 'Hi', source: {} } as any} onClose={() => {}} />)
    expect(document.body.querySelectorAll('div.grid button').length).toBe(TEMPLATES.length)
    const b = document.querySelector('[data-from-website-button]') as HTMLElement
    act(() => b.click())
    expect(document.querySelector('[data-from-website]')).not.toBeNull()
    expect(document.body.textContent).toContain('Read my website')
  })
})
