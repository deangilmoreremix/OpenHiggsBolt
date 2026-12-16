// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
const measureMock = vi.hoisted(() => vi.fn())
vi.mock('@/src/lib/landingPages/enhance/assetIntel.js', async (orig) => ({ ...(await orig<any>()), measureAssets: measureMock }))
import BusinessProfileReview from '../BusinessProfileReview'
import QualityPanel from '../QualityPanel'
import { normalizeDiscovery } from '@/src/lib/landingPages/enhance/businessProfile.js'

const flush = async () => { await act(async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve() }) }
const mount = (el: React.ReactElement) => { const h = document.createElement('div'); document.body.appendChild(h); act(() => { createRoot(h).render(el) }); return h }
const raw = { discoveredAssets: [
  { url: 'https://acme.test/logo.png', category: 'logo', isSiteLogo: true },
  { url: 'https://acme.test/a.jpg', category: 'product', altText: 'A', width: 300, height: 200 },
  { url: 'https://acme.test/b.jpg', category: 'product', altText: 'B' },
  { url: 'https://acme.test/c.jpg', category: 'product', altText: 'C' },
] }
const ok = (extra: any) => ({ ok: true, width: 1600, height: 1200, aspectLabel: 'landscape', hasTransparency: false, meanLuminance: 0.5, palette: [], hash: '', ...extra })

beforeEach(() => { document.body.innerHTML = ''; measureMock.mockReset() })
afterEach(() => { vi.unstubAllGlobals() })

describe('Check pictures in the business profile review', () => {
  it('shows size, see-through logo, best logo, duplicates, unreadable pictures and colour suggestions, and adds a colour on request', async () => {
    const profile: any = normalizeDiscovery(raw, { websiteUrl: 'https://acme.test' })
    const ids = Object.fromEntries(profile.assets.map((a: any) => [a.url.split('/').pop(), a.id]))
    measureMock.mockResolvedValue({
      [ids['logo.png']]: ok({ width: 400, height: 120, hasTransparency: true, meanLuminance: 0.2, palette: [{ hex: '#e11d1d', share: 0.5, neutral: false }] }),
      [ids['a.jpg']]: ok({ width: 300, height: 200, hash: '70707070f0f0f0f0' }),
      [ids['b.jpg']]: ok({ hash: '70707070f0f0f0f1', palette: [{ hex: '#2563eb', share: 0.4, neutral: false }] }),
      [ids['c.jpg']]: { ok: false, reason: 'cors' },
    })
    let current = profile; const onChange = vi.fn((p: any) => { current = p })
    const host = mount(<BusinessProfileReview profile={profile} onChange={onChange} />)
    expect(host.querySelector('[data-asset-notes]')).toBeNull()
    const btn = [...host.querySelectorAll('button')].find((b) => /Check pictures/.test(b.textContent || ''))!
    await act(async () => { btn.click() }); await flush()
    const note = (name: string) => host.querySelector(`[data-asset-notes="${ids[name]}"]`)?.textContent || ''
    expect(note('logo.png')).toContain('400×120')
    expect(note('logo.png')).toContain('see-through background')
    expect(note('logo.png')).toMatch(/Best logo for/)
    expect(note('a.jpg')).toMatch(/Too small|Small for this use/)
    expect([note('a.jpg'), note('b.jpg')].filter((t) => /Looks the same/.test(t))).toHaveLength(1)
    expect(note('c.jpg')).toContain('Could not read')
    expect(host.querySelector('[data-testid=asset-check-summary]')?.textContent).toMatch(/1 set.*look the same.*1 could not be read/)
    const add = host.querySelector('[data-colour-suggestions] button') as HTMLButtonElement
    expect(add.getAttribute('aria-label')).toMatch(/#e11d1d.*logo/)
    await act(async () => { add.click() })
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ brand: expect.objectContaining({ colors: expect.arrayContaining(['#e11d1d']) }) }))
  })
})

describe('Speed panel uses PerformanceObserver vitals', () => {
  it('shows LCP, layout shift and slowest reaction with a rating after Measure', async () => {
    const entries: Record<string, any[]> = { 'largest-contentful-paint': [{ startTime: 3000 }], 'layout-shift': [{ startTime: 10, value: 0.3, hadRecentInput: false }], event: [{ interactionId: 1, duration: 250 }] }
    class PO { static supportedEntryTypes = Object.keys(entries); type = ''; constructor(_cb: any) {} observe(o: any) { this.type = o.type } takeRecords() { return entries[this.type] } disconnect() {} }
    vi.stubGlobal('PerformanceObserver', PO)
    const host = mount(<QualityPanel getData={() => ({ content: [], root: { props: {} } })} page={{}} templateId="" />)
    await flush()
    const m = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Measure')!
    await act(async () => { m.click() })
    const t = host.querySelector('[data-testid=diagnostics]')?.textContent || ''
    expect(t).toContain('3000 ms (could be better)')
    expect(t).toContain('0.3 (poor)')
    expect(t).toContain('250 ms (could be better)')
  })
  it('shows only the measured values that moved since the previous measurement', async () => {
    const entries: Record<string, any[]> = { 'largest-contentful-paint': [{ startTime: 3000 }], 'layout-shift': [], event: [] }
    class PO { static supportedEntryTypes = Object.keys(entries); type = ''; constructor(_cb: any) {} observe(o: any) { this.type = o.type } takeRecords() { return entries[this.type] } disconnect() {} }
    vi.stubGlobal('PerformanceObserver', PO)
    const host = mount(<QualityPanel getData={() => ({ content: [], root: { props: {} } })} page={{}} templateId="" />)
    await flush()
    const m = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Measure')!
    await act(async () => { m.click() })
    expect(host.querySelector('[data-testid=diagnostics-changes]')).toBeNull()   // nothing to compare on the first run
    entries['largest-contentful-paint'] = [{ startTime: 3000 }, { startTime: 2200 }]
    await act(async () => { m.click() })
    const t = host.querySelector('[data-testid=diagnostics-changes]')?.textContent || ''
    expect(t).toContain('Largest paint (ms) (since last time)')
    expect(t).toContain('3000 to 2200 (-800)')
  })
  it('lists the new accessibility rules with a how-to-fix hint', async () => {
    const { FIX_HINTS } = await import('../QualityPanel')
    for (const r of ['anchor-missing', 'form-no-submit', 'reduced-motion-missing', 'text-clipped', 'low-resolution', 'duplicate-picture', 'not-keyboard-reachable']) expect(FIX_HINTS[r]).toBeTruthy()
  })
})
