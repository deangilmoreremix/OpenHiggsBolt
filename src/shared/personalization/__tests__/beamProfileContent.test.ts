import { describe, expect, it } from 'vitest'
import { businessContentFromBeamProfile } from '../beamProfileContent'
import { mergeAutoFilledContent } from '../businessContentFromResearch'

describe('businessContentFromBeamProfile', () => {
  const profile = {
    name: 'Acme Plumbing', category: 'Plumber', address: '1 Main St, Austin',
    phone: { value: '555-0100' }, email: { value: 'hi@acme.example' },
    social_profiles: { facebook: 'https://facebook.com/acme', instagram: 'javascript:alert(1)' },
    products: [{ name: 'Faucet' }], services: [{ name: 'Drain cleaning' }, { name: 'Faucet' }],
    brand: { messaging: 'Fast, honest plumbing.' },
    offers: [{ text: '20% off' }], ctas: [{ text: 'Book online' }],
  }
  it('fills only extracted facts, never offers or CTAs, and rejects non-http links', () => {
    const out = businessContentFromBeamProfile(profile)
    expect(out).toMatchObject({ businessName: 'Acme Plumbing', phone: '555-0100', productService: 'Faucet, Drain cleaning', facebook: 'https://facebook.com/acme' })
    expect(out.instagram).toBeUndefined()
    expect(out.offer).toBeUndefined()
    expect(out.callToAction).toBeUndefined()
  })
  it('returns nothing for a missing profile', () => {
    expect(businessContentFromBeamProfile(null)).toEqual({})
  })
  it('does not overwrite what the user typed', () => {
    const merged = mergeAutoFilledContent({ businessName: 'My Own Name', phone: '' }, businessContentFromBeamProfile(profile), {})
    expect(merged.form.businessName).toBe('My Own Name')
    expect(merged.form.phone).toBe('555-0100')
  })
})
