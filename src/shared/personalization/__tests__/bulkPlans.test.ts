import { describe, expect, it } from 'vitest'
import { plansToCsv, summarizeBusinessPlan } from '../bulkPlans'
import { deriveVideoRoles } from '../roleSuggestions'
import type { BeamBusinessProfile } from '../beamProfileContent'

const roles = deriveVideoRoles({ layers: [{ kind: 'logo' }, { kind: 'productImage' }, { kind: 'headline' }, { kind: 'offer' }, { kind: 'cta' }], showEndCard: true, hasVoiceover: false })
const A: BeamBusinessProfile = {
  name: 'Alpha Tea', phone: { value: '555 0100', source_url: 'https://alpha.test/contact' } as never,
  products: [{ name: 'Green tea', image_url: 'https://alpha.test/g.jpg', source_url: 'https://alpha.test/shop' }],
  ctas: [{ text: 'Order online', url: 'https://alpha.test/order', intent: 'purchase', source_url: 'https://alpha.test/' }],
  offers: [{ text: '10% off first order', valid_until: '2999-01-01', source_url: 'https://alpha.test/' }],
}
const B: BeamBusinessProfile = { name: 'Beta Garage', services: [{ name: 'Brake repair', source_url: 'https://beta.test/services' }] }

describe('summarizeBusinessPlan', () => {
  it('builds each plan from that business only, so nothing leaks between businesses', () => {
    const a = summarizeBusinessPlan({ name: 'Alpha Tea', website: 'https://alpha.test' }, A, roles)
    const b = summarizeBusinessPlan({ name: 'Beta Garage', website: 'https://beta.test' }, B, roles)
    expect(a.headline).toBe('Explore Green tea')
    expect(a.cta).toBe('Order online')
    expect(a.offer).toBe('10% off first order')
    expect(a.productsWithPhoto).toBe(1)
    expect(b.headline).toBe('Learn more about Brake repair')
    for (const v of [b.cta, b.offer, b.phone, b.product]) expect(v ?? '').not.toMatch(/Order online|10% off|555|Green tea|Alpha/)
    expect(b.sources.every((s) => s.includes('beta.test'))).toBe(true)
  })
  it('an empty profile yields no invented text', () => {
    const p = summarizeBusinessPlan({ name: 'Gamma', website: 'https://gamma.test' }, null, roles)
    expect(p.offer).toBeUndefined()
    expect(p.phone).toBeUndefined()
    expect(p.readiness.found).toBe(0)
  })
  it('exports a CSV with one row per business', () => {
    const csv = plansToCsv([summarizeBusinessPlan({ name: 'Alpha, Tea', website: 'https://alpha.test' }, A, roles)])
    expect(csv.split('\r\n')[1]).toContain('"Alpha, Tea"')
    expect(csv.trim().split('\r\n')).toHaveLength(2)
  })
})
