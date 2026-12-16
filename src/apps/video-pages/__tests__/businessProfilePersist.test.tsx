// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; (globalThis as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } })
vi.mock('@puckeditor/core', () => ({ Render: () => null, Puck: () => <div data-testid="puck" /> }))
vi.mock('@puckeditor/core/no-external.css', () => ({}))
vi.mock('@clerk/nextjs', () => ({ useUser: () => ({ user: null }) }))
vi.mock('@/src/lib/landingPages/puck/designCss.js', () => ({}))
vi.mock('@/src/styles/landing-pages/studio-puck-theme.css', () => ({}))
vi.mock('@/src/lib/landingPages/puck/config.jsx', () => ({ puckConfig: {} }))
vi.mock('@/src/lib/landingPages/api.js', () => ({ updatePage: vi.fn(), deletePage: vi.fn(), listContacts: vi.fn(async () => []), createPage: vi.fn(), addContacts: vi.fn() }))
import PageEditor from '../PageEditor'
import { updatePage } from '@/src/lib/landingPages/api.js'
import { sanitizeConfig, defaultConfig } from '@/src/lib/landingPages/templates.js'
import { normalizeDiscovery, approveProfile, setTestimonialPermission, editBusinessField } from '@/src/lib/landingPages/enhance/businessProfile.js'

const flush = async () => { await act(async () => { for (let i = 0; i < 15; i += 1) await Promise.resolve(); await new Promise((r) => setTimeout(r, 10)) }) }
const mount = (el: React.ReactElement) => { const h = document.createElement('div'); document.body.appendChild(h); const root = createRoot(h); act(() => { root.render(el) }); return { h, root } }

const reviewed = () => {
  let p: any = normalizeDiscovery({ discoveredAssets: [{ url: 'https://img.test/logo.png', category: 'logo', isSiteLogo: true }, { url: 'https://img.test/room.jpg', category: 'storefront' }], businessProfile: { name: 'Disc Bistro', tagline: 'Handmade pasta', services: [{ name: 'Catering' }], testimonials: [{ quote: 'Best pasta in Austin.', by: 'Maya C.' }] } }, { websiteUrl: 'https://disc-bistro.test', now: '2026-12-01T00:00:00.000Z' })
  p = approveProfile(p, ['business.name', p.services[0].id, p.assets[0].id, p.testimonials[0].id])
  p = setTestimonialPermission(p, p.testimonials[0].id, true)
  p.assets = p.assets.map((a: any) => ({ ...a, rights: 'owned' }))
  p = editBusinessField(p, 'tagline', 'My own tagline')
  return { ...p, revision: 3 }
}
const row = (config: any): any => ({ id: 'pg1', title: 'My page', video_url: 'https://cdn.test/v.mp4', poster_url: null, duration: 4, source: {}, config, published: false, view_count: 0, created_at: 't', updated_at: 't' })
const editor = (config: any) => mount(<PageEditor page={row(config)} onBack={() => {}} onChanged={() => {}} />)
const openPanel = async (h: HTMLElement) => { await flush(); await act(async () => { (h.querySelector('[data-business-profile-panel] > button') as HTMLButtonElement).click() }); await flush() }
const clickText = async (h: HTMLElement, sel: string, text: RegExp) => { const b = [...h.querySelectorAll(sel)].find((x) => text.test(x.textContent || '')) as HTMLElement; await act(async () => { b.click() }); await flush() }

beforeEach(() => { document.body.innerHTML = ''; vi.mocked(updatePage).mockReset(); localStorage.clear() })

describe('the saved business profile comes back when the editor is opened again', () => {
  it('reads config.businessProfile: facts, approvals, quote permission and the website to refresh from', async () => {
    const config = sanitizeConfig({ ...defaultConfig('puck-starter'), businessProfile: reviewed() })
    const { h } = editor(config)
    await openPanel(h)
    const panel = h.querySelector('[data-business-profile-panel]') as HTMLElement
    expect(panel.textContent).toContain('Disc Bistro')
    expect(panel.textContent).toContain('Saved profile for https://disc-bistro.test (version 3)')
    const refresh = [...panel.querySelectorAll('button')].find((b) => /Refresh from website/.test(b.textContent || '')) as HTMLButtonElement
    expect(refresh).toBeTruthy(); expect(refresh.disabled).toBe(false)
    const quote = panel.querySelector('[data-testimonial]') as HTMLElement
    expect(quote.getAttribute('data-usable')).toBe('true')
    expect((quote.querySelector('input[aria-label="I have permission to show this quote"]') as HTMLInputElement).checked).toBe(true)
    expect((quote.querySelector('input[aria-label="Use this quote"]') as HTMLInputElement).checked).toBe(true)
    expect(panel.textContent).not.toContain('Not added yet')
  })

  it('still reads the object an older editor left on config.imports.profile', async () => {
    const { h } = editor({ ...defaultConfig('puck-starter'), imports: { profile: reviewed() } })
    await openPanel(h)
    expect(h.querySelector('[data-business-profile-panel]')!.textContent).toContain('Saved profile for https://disc-bistro.test')
  })

  it('a page with no saved profile offers to read a website', async () => {
    const { h } = editor(sanitizeConfig(defaultConfig('puck-starter')))
    await openPanel(h)
    expect(h.querySelector('[data-business-profile-panel]')!.textContent).toContain('Not added yet')
    expect(h.querySelector('input[aria-label="Business website"]')).toBeTruthy()
  })

  it('saves the profile under config.businessProfile (not inside imports), the revision with it, and a reload restores it', async () => {
    const start = sanitizeConfig({ ...defaultConfig('puck-starter'), businessProfile: reviewed(), imports: [{ path: 'x#src', type: 'image', rights: 'owned', url: 'https://cdn.test/a.png' }] })
    // the server answers with what it saved: the sanitized config
    vi.mocked(updatePage).mockImplementation(async (_id: string, patch: any) => row(sanitizeConfig(patch.config)) as any)
    const { h } = editor(start)
    await openPanel(h)
    // take the quote permission away in the panel, then save
    await act(async () => { (h.querySelector('input[aria-label="I have permission to show this quote"]') as HTMLInputElement).click() }); await flush()
    expect((h.querySelector('[data-testimonial]') as HTMLElement).getAttribute('data-usable')).toBe('false')
    await clickText(h, 'button', /^\s*Save\s*$/)
    expect(updatePage).toHaveBeenCalledTimes(1)
    const sent = vi.mocked(updatePage).mock.calls[0][1] as any
    expect(sent.config.businessProfile.testimonials[0]).toMatchObject({ permission: 'unconfirmed', approved: false })
    expect(sent.config.businessProfile.revision).toBeGreaterThan(3)
    expect(sent.config.profileRevision).toBe(sent.config.businessProfile.revision)
    expect(Array.isArray(sent.config.imports)).toBe(true)            // imports stays the asset list
    expect(sent.config.imports).toEqual(start.imports)
    // reload with what the server stored
    const stored = (await vi.mocked(updatePage).mock.results[0].value).config
    document.body.innerHTML = ''
    const again = editor(stored)
    await openPanel(again.h)
    const panel = again.h.querySelector('[data-business-profile-panel]') as HTMLElement
    expect(panel.textContent).toContain(`(version ${stored.businessProfile.revision})`)
    const q = panel.querySelector('[data-testimonial]') as HTMLElement
    expect(q.getAttribute('data-usable')).toBe('false')
    expect((q.querySelector('input[aria-label="I have permission to show this quote"]') as HTMLInputElement).checked).toBe(false)
    expect(panel.textContent).toContain('Disc Bistro')
  })
})
