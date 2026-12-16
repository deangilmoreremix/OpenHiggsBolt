// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import CustomerPanel from '../CustomerPanel'
import { normalizeCustomer } from '../../../lib/landingPages/customerProfile.js'

const S = 'https://acme.example/offers'
const saved = { savedAt: '2026-12-01T00:00:00Z', profile: { offers: [{ text: '10% off', source_url: S }], ctas: [{ text: 'Book', url: 'https://acme.example/book', intent: 'booking', source_url: S }], testimonials: [{ text: 'Secret quote', source_url: S }] } }
const base = { id: 'c1', name: 'Dana Lee', businessName: 'Acme', website: 'acme.example' }
const choiceFor = (c: any) => ({ chosen: new Set([c.id]), selected: [c], brand: true, brandOn: true, setBrandOn() {}, image: true, imageOn: true, setImageOn() {}, clear() {}, toggle() {} }) as any

afterEach(cleanup)

describe('CustomerPanel "From their website"', () => {
  it('shows sourced suggestions for one selected customer, never testimonials', () => {
    const c = normalizeCustomer({ ...base, savedProfile: saved }, 'client') as any
    const { container } = render(<CustomerPanel customers={[c]} loading={false} choice={choiceFor(c)} />)
    const box = container.querySelector('[data-from-website]')!
    expect(box.textContent).toMatch(/10% off/)
    expect(box.textContent).toMatch(/acme\.example/)
    expect(box.textContent).toMatch(/Your own call to action is not replaced/)
    expect(container.textContent).not.toMatch(/Secret quote/)
  })
  it('shows nothing when the customer has no saved profile', () => {
    const c = normalizeCustomer(base, 'client') as any
    const { container } = render(<CustomerPanel customers={[c]} loading={false} choice={choiceFor(c)} />)
    expect(container.querySelector('[data-from-website]')).toBeNull()
  })
})
