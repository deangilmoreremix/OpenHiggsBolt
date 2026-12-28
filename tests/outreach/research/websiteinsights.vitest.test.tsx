// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { renderWebsiteInsights } from '../../../apps/video-outreach/src/components/outreach/WebsiteInsights.js'

const H = 'https://acme.example/'
const f = (value: unknown, sourceUrl = H) => ({ value, sourceUrl, method: 't', discoveredAt: '2026-12-01T00:00:00Z' })
const profile = { website: H, businessName: f('Acme'), brand: { messaging: [f({ kind: 'headline', text: 'We fix pipes' })], logos: [], colors: [], fonts: [] }, products: [f({ name: 'Heater' }, 'https://acme.example/p')], services: [], testimonials: [], videos: [], contacts: [], assets: [], coverage: { visited: [H], known: true, incomplete: false }, signals: {} }
const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e }
const button = (label: string) => { const b = el('button', '', label); return b }

function setup(approved: Record<string, unknown> = {}) {
  const draft: Record<string, any> = { cta: { label: 'Book a call', url: 'https://cal.example/me' }, script: 'old' }
  const calls = { persist: vi.fn(), rerender: vi.fn(), msg: [] as string[], update: vi.fn() }
  const node = renderWebsiteInsights({ el, button } as never, { contact: { id: 'c1', firstName: 'Sam', company: 'Acme' }, rec: { approved, overrides: {} }, profile, draft, update: calls.update, persist: calls.persist, rerender: calls.rerender, setMessage: (t: string) => calls.msg.push(t), now: Date.now(), openState: { open: true } } as never)
  document.body.appendChild(node)
  return { node, draft, calls }
}

describe('WebsiteInsights card', () => {
  it('shows observations with sources, ideas, a script and drafts', () => {
    const { node } = setup()
    expect(node.querySelector('[data-outreach-observation="headline"]')!.textContent).toContain('We fix pipes')
    expect(node.querySelector('[data-outreach-observation="headline"] a')!.getAttribute('href')).toBe(H)
    expect(node.querySelectorAll('[data-outreach-draft]').length).toBeGreaterThan(8)
    expect(node.querySelector('[data-outreach-site-script]')!.textContent).toContain('Hi Sam, I made this short video for Acme.')
    expect(node.textContent).toContain('copy only, nothing is sent')
  })
  it('ticking an observation asks to approve it for this prospect', () => {
    const { node, calls } = setup()
    const cb = node.querySelector('[data-outreach-observation="headline"] input') as HTMLInputElement
    cb.checked = true; cb.dispatchEvent(new Event('change'))
    expect(calls.update).toHaveBeenCalledTimes(1)
  })
  it('puts the script into the teleprompter text only when asked', () => {
    const { node, draft, calls } = setup({ product: 'Heater' })
    expect(draft.script).toBe('old')
    ;(node.querySelector('[data-outreach-site-script-use]') as HTMLElement).click()
    expect(draft.script).toContain('Hi Sam, I made this short video for Acme.'); expect(draft.script).toContain('Heater')
    expect(calls.persist).toHaveBeenCalled()
  })
})
