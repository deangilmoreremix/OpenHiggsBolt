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
import { createPage } from '@/src/lib/landingPages/api.js'
import { sanitizeSavedProfile } from '@/src/lib/landingPages/enhance/savedProfile.js'
import { normalizeDiscovery, approveProfile, publishable, mergeRefresh } from '@/src/lib/landingPages/enhance/businessProfile.js'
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
    expect(JSON.parse((fetch as any).mock.calls[0][1].body)).toEqual({ websiteUrl: 'https://acme.test', depth: 'complete_profile', maxPages: 4, maxAssets: 40 })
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

  it('cancel also tells the server to stop the job once its id is known (fire and forget)', async () => {
    ;(fetch as any).mockImplementation(async (url: string) => {
      if (String(url).endsWith('/cancel')) return answer({ status: 'error', errorCode: 'CANCELLED' })
      if (String(url).includes('/status')) return answer({ status: 'processing' })
      return answer({ status: 'pending', jobId: 'job-42', discoveredAssets: [] }, 202)
    })
    mount(<Probe pollMs={50} />)
    act(() => { void probe.start('acme.test') }); await flush()
    act(() => probe.cancel()); await flush()
    const calls = (fetch as any).mock.calls.filter((c: any[]) => String(c[0]).endsWith('/discover-assets/cancel'))
    expect(calls).toHaveLength(1)
    expect(calls[0][1]).toMatchObject({ method: 'POST', credentials: 'same-origin' })
    expect(JSON.parse(calls[0][1].body)).toEqual({ jobId: 'job-42' })
    act(() => probe.cancel()); await flush()   // a second cancel has no job left to stop
    expect((fetch as any).mock.calls.filter((c: any[]) => String(c[0]).endsWith('/cancel'))).toHaveLength(1)
  })

  it('cancel without a known job id only aborts locally, and a failing cancel call never surfaces', async () => {
    let release: any
    ;(fetch as any).mockImplementation(() => new Promise((r) => { release = r }))
    mount(<Probe />)
    act(() => { void probe.start('acme.test') }); await flush()
    act(() => probe.cancel()); await flush()
    expect((fetch as any).mock.calls.some((c: any[]) => String(c[0]).endsWith('/cancel'))).toBe(false)
    await act(async () => { release(answer(raw())) }); await flush()
    ;(fetch as any).mockImplementation(async (url: string) => { if (String(url).endsWith('/cancel')) throw new Error('offline'); return answer({ status: 'pending', jobId: 'j9' }, 202) })
    act(() => { void probe.start('other.test') }); await flush()
    act(() => probe.cancel()); await flush()
    expect(probe.status).toBe('idle'); expect(probe.error).toBe('')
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

const setValue = (el: HTMLInputElement | HTMLSelectElement, v: string) => {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v); el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
}
const richRaw = () => raw({
  business_profile: {
    name: 'Acme Plumbing', description: 'A friendly family business where the community comes together. Welcome, friendly neighbours.', phone: '555 123 4567',
    services: [{ name: 'Drain cleaning' }],
    offers: [{ name: 'Spring check-up', terms: 'Free call-out' }],
    locations: [{ name: 'Downtown', address: '1 Main St' }, { name: 'Airport', address: 'Terminal 2' }],
    testimonials: [{ quote: 'Best plumber ever.', by: 'Ann' }],
  },
})
const stateful = (initial: any, props: any = {}) => {
  const cur = { p: initial }
  const h = document.createElement('div'); document.body.appendChild(h); const root = createRoot(h)
  const render = () => act(() => { root.render(<BusinessProfileReview profile={cur.p} onChange={(n: any) => { cur.p = n; render() }} {...props} />) })
  render(); return cur
}
const box = (label: string) => document.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement

describe('useBusinessDiscovery: refresh and cache', () => {
  it('refresh works from a saved profile address after a reload (no earlier start)', async () => {
    ;(fetch as any).mockResolvedValue(answer(raw()))
    mount(<Probe />)
    await act(async () => { await probe.refresh() }); await flush()
    expect(fetch).not.toHaveBeenCalled()
    await act(async () => { await probe.refresh({ website: 'https://acme.test', scope: 'quick' }) }); await flush()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(JSON.parse((fetch as any).mock.calls[0][1].body)).toEqual({ websiteUrl: 'https://acme.test', depth: 'complete_profile', maxPages: 4, maxAssets: 40 })
    expect(probe.status).toBe('reviewing')
  })

  it('a cached result is handed out as a new object so the screen shows it again', async () => {
    ;(fetch as any).mockResolvedValue(answer(raw()))
    mount(<Probe />)
    await act(async () => { await probe.start('acme.test') }); await flush()
    const first = probe.profile
    await act(async () => { await probe.start('acme.test') }); await flush()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(probe.profile).not.toBe(first); expect(probe.profile).toEqual(first)
  })
})

describe('BusinessProfileReview sections', () => {
  it('shows offers, branches and customer quotes; nothing is ticked and a quote stays unusable until permission', () => {
    const p0 = normalizeDiscovery(richRaw(), { websiteUrl: 'https://acme.test' })
    const cur = stateful(p0)
    const text = document.body.textContent || ''
    expect(text).toContain('Offers'); expect(text).toContain('Branches'); expect(text).toContain('Customer quotes')
    expect(text).toContain('Free call-out'); expect(text).toContain('No end date published'); expect(text).not.toMatch(/[$€£]\s?\d|\b[A-Z]{3}\s\d|\d+\.\d\d/)   // no amount is shown (the empty Price field and its "No price was published" note are fine)
    expect(document.querySelector('input[value="Downtown"]')).not.toBeNull(); expect(document.querySelector('input[value="Airport"]')).not.toBeNull()
    expect(text).toContain('Best plumber ever.')
    expect(Array.from(document.querySelectorAll('input[type=checkbox]')).every((c) => !(c as HTMLInputElement).checked)).toBe(true)
    // quote: cannot be used before permission
    expect(box('Use this quote').disabled).toBe(true)
    act(() => { box('Use Spring check-up').click(); box('Use Downtown').click() })
    expect(publishable(cur.p).offers).toHaveLength(1); expect(publishable(cur.p).locations).toHaveLength(1)
    act(() => { box('I have permission to show this quote').click() })
    expect(cur.p.testimonials[0].permission).toBe('granted'); expect(publishable(cur.p).testimonials).toHaveLength(0)
    act(() => { box('Use this quote').click() })
    expect(publishable(cur.p).testimonials).toHaveLength(1); expect(approvedView(cur.p).testimonials).toHaveLength(1)
    act(() => { box('I have permission to show this quote').click() })
    expect(publishable(cur.p).testimonials).toHaveLength(0); expect(cur.p.testimonials[0].approved).toBe(false)
  })

  it('"Approve all text" never approves a quote', () => {
    const cur = stateful(normalizeDiscovery(richRaw(), { websiteUrl: 'https://acme.test' }))
    act(() => { (Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Approve all text')) as HTMLElement).click() })
    expect(cur.p.testimonials[0].approved).toBe(false); expect(cur.p.offers[0].approved).toBe(true)
  })

  it('a picture that fails to load is flagged, un-approved and cannot be approved', async () => {
    const p0 = approveProfile(normalizeDiscovery(raw(), { websiteUrl: 'https://acme.test' }), [])
    const [a1, a2] = p0.assets.map((a: any) => a.id)
    const cur = stateful({ ...p0, assets: p0.assets.map((a: any) => ({ ...a, approved: true, rights: 'owned' })) })
    const img = (id: string) => document.querySelector(`[data-asset="${id}"] img`) as HTMLElement
    expect(publishable(cur.p).assets).toHaveLength(2)
    act(() => { img(a1).dispatchEvent(new Event('error')); img(a2).dispatchEvent(new Event('error')) })   // both fail in the same moment
    await act(async () => {}); await flush()
    expect(cur.p.assets.every((a: any) => a.broken && !a.approved)).toBe(true)
    expect(publishable(cur.p).assets).toHaveLength(0)
    const card = document.querySelector(`[data-asset="${a1}"]`) as HTMLElement
    expect(card.textContent).toMatch(/unavailable/i); expect(card.textContent).toMatch(/Could not load/i)
    expect((Array.from(card.querySelectorAll('button')).find((b) => b.textContent?.includes('Approve')) as HTMLButtonElement).disabled).toBe(true)
  })

  it('picture tiles use a fluid grid that cannot overflow a narrow screen', () => {
    stateful(normalizeDiscovery(raw(), { websiteUrl: 'https://acme.test' }))
    const ul = document.querySelector('[data-asset]')!.parentElement!
    expect(ul.className).toContain('auto-fill'); expect(ul.className).not.toMatch(/(^| )grid-cols-2( |$)/)
    expect(document.querySelector('[data-asset]')!.className).toContain('min-w-0')
    expect(ul.closest('fieldset')!.className).toContain('min-w-0')
  })
})

describe('BusinessProfilePanel: saved profile', () => {
  const saved = () => {
    let p: any = normalizeDiscovery(richRaw(), { websiteUrl: 'https://acme.test' })
    p = approveProfile(p, ['business.name', 'business.description'])
    return p
  }
  it('Refresh from website works with only the saved address and lists changes in plain words', async () => {
    const prev = saved()
    ;(fetch as any).mockResolvedValue(answer({ ...richRaw(), business_profile: { ...richRaw().business_profile, phone: '555 999 0000', services: [{ name: 'Drain cleaning' }, { name: 'Wine pairing' }] } }))
    mount(<BusinessProfilePanel defaultOpen getData={() => ({ root: { props: {} }, content: [] })} applyData={() => {}} profile={prev} onProfile={() => {}} />)
    const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Refresh from website')) as HTMLElement
    await act(async () => { btn.click() }); await flush()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(JSON.parse((fetch as any).mock.calls[0][1].body)).toEqual({ websiteUrl: 'https://acme.test', depth: 'complete_profile', maxPages: 4, maxAssets: 40 })
    const diff = (document.querySelector('[data-refresh-changes]') as HTMLElement).textContent || ''
    expect(diff).toContain('Changed: phone (555 123 4567 to 555 999 0000)')
    expect(diff).toContain('New: service "Wine pairing"')
    expect(diff).not.toMatch(/svc-|nothing to/)
  })

  it('the chosen tone is saved in the page brand kit; a guess is offered but never applied by itself', () => {
    const kits: any[] = []
    mount(<BusinessProfilePanel defaultOpen getData={() => ({ root: { props: {} }, content: [] })} applyData={() => {}} profile={saved()} onProfile={() => {}} onBrandKit={(k: any) => kits.push(k)} />)
    const scope = document.querySelector('[data-business-profile-panel]') as HTMLElement
    expect(kits).toHaveLength(0)
    expect(scope.querySelector('[data-tone-suggestion]')!.textContent).toMatch(/Our guess from your website: friendly/)
    expect((scope.querySelector('select[aria-label="Tone of voice"]') as HTMLSelectElement).value).toBe('')
    act(() => { setValue(scope.querySelector('select[aria-label="Tone of voice"]') as HTMLSelectElement, 'calm') })
    expect(kits.at(-1)).toMatchObject({ version: 1, tone: 'calm', name: 'Acme Plumbing' })
    act(() => { (Array.from(scope.querySelectorAll('button')).find((b) => b.textContent?.includes('Use friendly')) as HTMLElement).click() })
    expect(kits.at(-1).tone).toBe('friendly')
  })

  it('the brand kit holds only approved details (no unapproved tagline or logo)', () => {
    const kits: any[] = []
    const p = saved()
    mount(<BusinessProfilePanel defaultOpen getData={() => ({ root: { props: {} }, content: [] })} applyData={() => {}} profile={{ ...p, business: { ...p.business, tagline: { ...p.business.name, value: 'Secret tagline' } } }} onProfile={() => {}} onBrandKit={(k: any) => kits.push(k)} />)
    act(() => { setValue(document.querySelector('select[aria-label="Tone of voice"]') as HTMLSelectElement, 'calm') })
    expect(kits.at(-1).tagline).toBe(''); expect(kits.at(-1).logoUrl).toBe('')
  })

  it('a saved tone is shown again after reload', () => {
    mount(<BusinessProfilePanel defaultOpen getData={() => ({ root: { props: {} }, content: [] })} applyData={() => {}} profile={saved()} onProfile={() => {}} brandKit={{ version: 1, tone: 'premium' }} />)
    expect((document.querySelector('select[aria-label="Tone of voice"]') as HTMLSelectElement).value).toBe('premium')
  })

  it('permission for a quote can be given from the editor panel and is saved through onProfile', () => {
    let p = saved()
    const h = document.createElement('div'); document.body.appendChild(h); const root = createRoot(h)
    const render = () => act(() => { root.render(<BusinessProfilePanel defaultOpen getData={() => ({ root: { props: {} }, content: [] })} applyData={() => {}} profile={p} onProfile={(n: any) => { p = n; render() }} />) })
    render()
    act(() => { box('I have permission to show this quote').click() })
    expect(p.testimonials[0].permission).toBe('granted')
    expect(document.querySelector('[data-business-profile-panel] fieldset [aria-label*="permission"]')).toBeNull()   // not in a fieldset: bulk ticking cannot grant it
  })

  it('a refresh keeps the owner\'s rejection and typed names', () => {
    const prev = saved()
    const rejected = { ...prev, assets: prev.assets.map((a: any, i: number) => (i === 0 ? { ...a, rejected: true, rights: 'rejected' } : a)) }
    const next = normalizeDiscovery(richRaw(), { websiteUrl: 'https://acme.test' })
    expect(mergeRefresh(rejected, next).assets[0]).toMatchObject({ rejected: true, rights: 'rejected', approved: false })
  })
})

describe('Create from website in the picker', () => {
  const video = { url: 'https://cdn.test/a.mp4', posterUrl: null, title: 'Hi', source: {} } as any
  const btn = (t: string) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes(t)) as HTMLElement
  const readSite = async () => {
    act(() => { (document.querySelector('[data-from-website-button]') as HTMLElement).click() })
    act(() => { setValue(document.querySelector('[data-from-website] input[inputmode=url]') as HTMLInputElement, 'acme.test') })
    await act(async () => { btn('Read my website').click() }); await flush()
  }
  const toGrid = () => { act(() => { btn('All pages').click() }) }

  it('reading the same website again shows the cached review, not a blank screen', async () => {
    ;(fetch as any).mockResolvedValue(answer(richRaw()))
    mount(<Modal video={video} onClose={() => {}} />)
    await readSite()
    expect(document.querySelector('[data-business-profile-review]')).not.toBeNull()
    toGrid(); await readSite()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[data-business-profile-review]')).not.toBeNull()
  })

  it('keeps the progress banner while a job is polled and keeps the owner\'s choices when it finishes', async () => {
    vi.useFakeTimers()
    try {
      ;(fetch as any)
        .mockResolvedValueOnce(answer({ ...richRaw(), jobId: 'j1', status: 'processing' }, 202))
        .mockResolvedValueOnce(answer({ status: 'complete', jobId: 'j1', result: { discoveredAssets: [asset(1), asset(2), asset(3)], business_profile: richRaw().business_profile } }))
      mount(<Modal video={video} onClose={() => {}} />)
      await readSite()
      const review = () => document.querySelector('[data-business-profile-review]') as HTMLElement
      expect(review()).not.toBeNull()
      expect(document.querySelector('[data-from-website] [role=status]')!.textContent).toMatch(/Reading your website[\s\S]*Pictures found: 2/)
      act(() => { box('Use business name').click() })
      act(() => { const sel = review().querySelector('[data-asset] select') as HTMLSelectElement; setValue(sel, 'owned') })
      act(() => { box('Use Spring check-up').click() })
      await act(async () => { await vi.advanceTimersByTimeAsync(2100) }); await flush()
      expect(document.querySelectorAll('[data-asset]').length).toBe(3)
      expect(document.querySelector('[data-reading]')).toBeNull()
      expect(box('Use business name').checked).toBe(true)
      expect(box('Use Spring check-up').checked).toBe(true)
      expect((review().querySelector('[data-asset] select') as HTMLSelectElement).value).toBe('owned')
    } finally { vi.useRealTimers() }
  })

  it('saves the chosen tone in config.brandKit', async () => {
    ;(fetch as any).mockResolvedValue(answer(richRaw()))
    ;(createPage as any).mockResolvedValue({ id: 'p1', published: false, config: {} })
    mount(<Modal video={video} onClose={() => {}} />)
    await readSite()
    act(() => { box('Use business name').click() })
    act(() => { btn('Approve and see designs').click() })
    expect(document.querySelector('[data-site-tone]')!.textContent).toMatch(/Our guess from your website: friendly/)
    act(() => { setValue(document.querySelector('[data-site-tone] select') as HTMLSelectElement, 'premium') })
    act(() => { (document.querySelector('[data-recommended]') as HTMLElement).click() })
    act(() => { (document.querySelector('[data-create-page]') as HTMLElement).click() })   // the summary step: what will be filled, then create
    await act(async () => { btn('Save as my page').click() }); await flush()
    const cfg = (createPage as any).mock.calls.at(-1)[0].config
    expect(cfg.brandKit).toMatchObject({ version: 1, tone: 'premium', name: 'Acme Plumbing' })
    expect(JSON.stringify(cfg.brandKit)).not.toContain('Fast fixes')
  })

  it('seeds the new page with the reviewed profile on config.businessProfile (not on config.imports)', async () => {
    ;(fetch as any).mockResolvedValue(answer(richRaw()))
    ;(createPage as any).mockResolvedValue({ id: 'p1', published: false, config: {} })
    mount(<Modal video={video} onClose={() => {}} />)
    await readSite()
    act(() => { box('Use business name').click() })
    act(() => { btn('Approve and see designs').click() })
    act(() => { (document.querySelector('[data-recommended]') as HTMLElement).click() })
    act(() => { (document.querySelector('[data-create-page]') as HTMLElement).click() })   // the summary step: what will be filled, then create
    await act(async () => { btn('Save as my page').click() }); await flush()
    const cfg = (createPage as any).mock.calls.at(-1)[0].config
    expect(cfg.imports?.profile).toBeUndefined()
    expect(cfg.businessProfile).toMatchObject({ schemaVersion: 1, website: expect.stringMatching(/^https:\/\//) })
    expect(cfg.businessProfile.business.name).toMatchObject({ value: 'Acme Plumbing' })
    expect(sanitizeSavedProfile(cfg.businessProfile)).toEqual(sanitizeSavedProfile(sanitizeSavedProfile(cfg.businessProfile)))
  })
})

import { discoveryRequestBody } from '../useBusinessDiscovery'
describe('discoveryRequestBody', () => {
  it('always asks for the complete profile (the only depth that returns business facts) with a bounded page budget', () => {
    expect(discoveryRequestBody('https://a.test', 'quick')).toEqual({ websiteUrl: 'https://a.test', depth: 'complete_profile', maxPages: 4, maxAssets: 40 })
    expect(discoveryRequestBody('https://a.test', 'deep')).toEqual({ websiteUrl: 'https://a.test', depth: 'complete_profile', maxPages: 15, maxAssets: 100 })
    expect(discoveryRequestBody('https://a.test', 'complete_profile')).toEqual({ websiteUrl: 'https://a.test', depth: 'complete_profile', maxPages: 30, maxAssets: 200 })
  })
  it('never sends anything but the website address, depth and a page and picture budget', () => {
    for (const scope of ['quick', 'deep', 'complete_profile'] as const) {
      expect(Object.keys(discoveryRequestBody('https://a.test', scope)).every((k) => ['websiteUrl', 'depth', 'maxPages', 'maxAssets'].includes(k))).toBe(true)
    }
  })
})
