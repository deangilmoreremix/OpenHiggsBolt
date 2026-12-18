import { describe, expect, it } from 'vitest'
import { observeSite } from '../../../apps/video-outreach/src/lib/outreach/research/siteObservations.js'
import { siteOpportunities } from '../../../apps/video-outreach/src/lib/outreach/research/siteOpportunities.js'
import { normalizeEnrichment, cleanSignals, mergeProfiles, validateProfile } from '../../../apps/video-outreach/src/lib/outreach/research/profile.js'
import { ENRICHMENT, T } from './fixtures'

const H = 'https://acme.example/'
const f = (value: unknown, sourceUrl = H) => ({ value, sourceUrl, method: 'test', discoveredAt: T })
const base = (over: Record<string, unknown> = {}) => ({
  schemaVersion: 'vo-public-profile/1', website: H, businessName: f('Acme'), locations: [], contacts: [], brand: { logos: [], colors: [], fonts: [], messaging: [] },
  products: [], services: [], offers: [], testimonials: [], videos: [], faqs: [], jobs: [], menuItems: [], listings: [], credentials: [], pages: [], assets: [],
  coverage: { visited: [H, 'https://acme.example/about'], skipped: [], incomplete: false, known: true }, ...over,
}) as never

describe('observeSite (Phase 14)', () => {
  it('returns nothing without a profile', () => {
    expect(observeSite(null as never).observations).toEqual([])
    expect(siteOpportunities(null as never)).toEqual([])
  })
  it('every observation has a source address', () => {
    const p = base({
      brand: { logos: [], colors: [], fonts: [], messaging: [f({ kind: 'headline', text: 'Plumbing done right' }), f({ kind: 'slogan', text: 'Since 1999' })] },
      products: [f({ name: 'Water heater' }, 'https://acme.example/heaters')], services: [f({ name: 'Drain cleaning' }, 'https://acme.example/drains')],
      testimonials: [f({ quote: 'Great' }, 'https://acme.example/reviews')], contacts: [f({ kind: 'email', value: 'a@acme.example' }, 'https://acme.example/contact')],
      assets: [{ id: '1', url: 'https://acme.example/a.jpg', sourceUrl: H, category: 'product' }],
      signals: { contactForm: { sourceUrl: 'https://acme.example/contact' }, booking: { sourceUrl: H, href: 'https://calendly.com/acme', provider: 'Calendly' }, rating: { value: 4.6, count: 12, best: 5, sourceUrl: H }, quality: { sourceUrl: H, mobileViewport: false, looksOutdated: true, copyrightYear: 2018 } },
    })
    const { observations } = observeSite(p)
    const ids = observations.map((o) => o.id)
    for (const id of ['headline', 'slogan', 'video-none', 'form', 'booking', 'testimonials', 'rating', 'products', 'services', 'imagery', 'contact', 'mobile', 'outdated']) expect(ids).toContain(id)
    for (const o of observations) { expect(o.sources.length).toBeGreaterThan(0); expect(o.sources.every((s) => /^https?:\/\//.test(s.url))).toBe(true) }
    expect(observations.find((o) => o.id === 'headline')!.text).toContain('Plumbing done right')
  })
  it('"no video" is only said when coverage is known; otherwise it is "not checked"', () => {
    const known = observeSite(base())
    expect(known.observations.map((o) => o.id)).toContain('video-none')
    const unknown = observeSite(base({ coverage: { visited: [], skipped: [], incomplete: true, known: false } }))
    expect(unknown.observations.map((o) => o.id)).not.toContain('video-none')
    expect(unknown.notChecked.some((n) => n.id === 'video')).toBe(true)
  })
  it('a partial scan says so', () => {
    const o = observeSite(base({ coverage: { visited: [H], skipped: [], incomplete: true, known: true } })).observations.find((x) => x.id === 'video-none')!
    expect(o.text).toMatch(/partial/)
  })
  it('a video that was found is reported and suppresses the no-video ideas', () => {
    const p = base({ videos: [f({ kinds: ['youtube'], onPage: H })], products: [f({ name: 'Heater' })], services: [f({ name: 'Drains' })] })
    expect(observeSite(p).observations.map((o) => o.id)).toContain('video')
    const ids = siteOpportunities(p).map((o) => o.id)
    expect(ids).not.toContain('video-intro'); expect(ids).not.toContain('product-demo'); expect(ids).not.toContain('service-explainer')
  })
  it('untrusted page text is cleaned and capped', () => {
    const p = base({ brand: { logos: [], colors: [], fonts: [], messaging: [f({ kind: 'headline', text: '<script>alert(1)</script>' + 'x'.repeat(500) })] } })
    const t = observeSite(p).observations.find((o) => o.id === 'headline')!.text
    expect(t).not.toMatch(/<script/); expect(t.length).toBeLessThan(260)
  })
})

describe('siteOpportunities (Phase 14)', () => {
  const rich = base({
    brand: { logos: [], colors: [], fonts: [], messaging: [f({ kind: 'headline', text: 'We fix pipes' })] },
    products: [f({ name: 'Heater' }, 'https://acme.example/p')], services: [f({ name: 'Drains' }, 'https://acme.example/s')],
    contacts: [f({ kind: 'phone', value: '1' }, 'https://acme.example/c')],
    assets: [{ id: '1', url: 'https://acme.example/a.jpg', sourceUrl: H, category: 'logo' }],
    signals: { contactForm: { sourceUrl: 'https://acme.example/c' } },
  })
  it('suggests each idea with the source addresses of its observations', () => {
    const o = siteOpportunities(rich)
    expect(o.map((x) => x.id)).toEqual(['video-intro', 'product-demo', 'service-explainer', 'personalized-website-video', 'video-lead-capture', 'branded-landing-page', 'personalized-proposal'])
    for (const x of o) { expect(x.sources.length).toBeGreaterThan(0); expect(x.sources.every((s) => /^https?:\/\//.test(s.url))).toBe(true); expect(x.limitations.join(' ')).toMatch(/not a forecast/) }
  })
  it('never invents traffic, sales, revenue or conversion numbers', () => {
    const all = JSON.stringify(siteOpportunities(rich))
    expect(all).not.toMatch(/\d+\s?%/)
    expect(all).not.toMatch(/\b(revenue|conversion rate|traffic|sales will|increase)\b/i)
  })
  it('without known coverage the video ideas are "unknown", not "supported"', () => {
    const p = base({ products: [f({ name: 'Heater' })], coverage: { visited: [], skipped: [], incomplete: true, known: false } })
    const o = siteOpportunities(p)
    expect(o.find((x) => x.id === 'product-demo')!.status).toBe('unknown')
  })
  it('the proposal leaves price and scope to you', () => {
    expect(siteOpportunities(rich).find((x) => x.id === 'personalized-proposal')!.missing).toContain('your price and scope')
  })
})

describe('site signals reach the profile', () => {
  it('normalizeEnrichment keeps safe signals with their pages', () => {
    const p = normalizeEnrichment({ ...ENRICHMENT, siteSignals: { video: ENRICHMENT.siteSignals.video, contactForm: { sourceUrl: 'https://www.acme-plumbing.example/contact' }, booking: { sourceUrl: 'https://www.acme-plumbing.example/', href: 'https://calendly.com/acme', provider: 'Calendly' } } } as never)
    expect(p.signals.contactForm.sourceUrl).toBe('https://www.acme-plumbing.example/contact')
    expect(p.signals.booking.provider).toBe('Calendly')
    expect(validateProfile(p)).toEqual([])
    const ids = observeSite(p).observations.map((o) => o.id)
    expect(ids).toEqual(expect.arrayContaining(['video', 'form', 'booking']))
  })
  it('drops unsafe addresses and survives a merge', () => {
    expect(cleanSignals({ contactForm: { sourceUrl: 'javascript:alert(1)' }, booking: { sourceUrl: 'http://169.254.169.254/', href: 'https://x.example/' } })).toEqual({})
    const a = normalizeEnrichment({ ...ENRICHMENT, siteSignals: { contactForm: { sourceUrl: 'https://www.acme-plumbing.example/c' } } } as never)
    const b = normalizeEnrichment({ ...ENRICHMENT, siteSignals: {} } as never)
    expect(mergeProfiles(b, a).signals.contactForm).toBeTruthy()
  })
})
