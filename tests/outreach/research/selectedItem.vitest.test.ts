import { describe, it, expect } from 'vitest'
import { normalizeBeam } from '../../../apps/video-outreach/src/lib/outreach/research/profile.js'
import { itemChoices, selectItem, clearItem, itemDrift, itemValues, chosenItem, itemIdOf } from '../../../apps/video-outreach/src/lib/outreach/research/selectedItem.js'
import { researchValues, buildText, readiness } from '../../../apps/video-outreach/src/lib/outreach/research/personalize.js'
import { setOverride } from '../../../apps/video-outreach/src/lib/outreach/research/state.js'
import { resolveFacts } from '../../../apps/video-outreach/src/lib/outreach/research/facts.js'
import { approvedProfileFor, planPersonalPage } from '../../../apps/video-outreach/src/lib/outreach/personalPage.js'
import { BEAM_VO05, T5, NOW5 } from './vo05.fixtures'

const profile = normalizeBeam(BEAM_VO05, { website: 'https://acme-plumbing.example' })
const base = () => ({ '7': { contactId: '7', status: 'complete', approved: {}, overrides: {}, rejectedAssets: [], snapshot: { ref: 'acme-plumbing.example', at: T5 } } }) as Record<string, any>
const contact = { id: '7', firstName: 'Dana', company: 'Acme Plumbing', website: 'https://acme-plumbing.example' }
const choose = (r: any, kind: string, name: string, at = T5) => selectItem(r, '7', kind, itemChoices(profile, kind).find((c: any) => c.name === name), { now: at })

describe('the product or service a video is about (VO-05, contract fixture; not worker output)', () => {
  it('lists the items a profile offers, each with the page it was read from, and no link the page did not publish', () => {
    const prods = itemChoices(profile, 'product'); const svcs = itemChoices(profile, 'service')
    expect(prods.map((c: any) => c.id)).toEqual(['tankless-water-heater', 'pipe-wrap'])
    expect(prods[0]).toMatchObject({ price: '$1,200.00', link: 'https://acme-plumbing.example/cart/add/tankless', sourceUrl: 'https://acme-plumbing.example/products/tankless' })
    expect(prods[1]).toMatchObject({ price: '', link: '' })
    expect(svcs[1]).toMatchObject({ bookingLink: 'https://acme-plumbing.example/book/leaks' })
    expect(svcs[0].bookingLink).toBe('') // an address carrying a secret is never used
    expect(itemIdOf('  Leak  Repair!')).toBe('leak-repair')
  })
  it('nothing about an item is used until it is chosen', () => {
    const v = researchValues(base()['7'], { now: NOW5 })
    for (const t of ['productprice', 'productdescription', 'productlink', 'servicedescription', 'bookinglink']) expect(v.values[t]).toBeUndefined()
    expect(v.left.find((l: any) => l.token === 'productprice')?.reason).toMatch(/no product chosen/)
  })
  it('choosing a product approves it with its description, price and buy link, and fills the tokens', () => {
    const r = choose(base(), 'product', 'Tankless water heater')
    const { values } = researchValues(r['7'], { now: NOW5 })
    expect(values).toMatchObject({ product: 'Tankless water heater', productdescription: 'Gas tankless unit, 199,000 BTU.', productprice: '$1,200.00', productlink: 'https://acme-plumbing.example/cart/add/tankless' })
    const t = buildText('Hi {{firstName}}, {{product}} is {{productPrice}}: {{productLink}}', contact, r['7'], { now: NOW5 })
    expect(t.text).toBe('Hi Dana, Tankless water heater is $1,200.00: https://acme-plumbing.example/cart/add/tankless')
    expect(t.used.map((u: any) => u.token)).toEqual(expect.arrayContaining(['product', 'productprice', 'productlink']))
  })
  it('a service brings its description and booking link; one with no booking link leaves that token out and says why', () => {
    const r = choose(base(), 'service', 'Drain cleaning')
    const { values, left } = researchValues(r['7'], { now: NOW5 })
    expect(values.servicedescription).toBe('Camera inspection and jetting.'); expect(values.serviceprice).toBe('From $149'); expect(values.bookinglink).toBeUndefined()
    expect(left.find((l: any) => l.token === 'bookinglink')?.reason).toMatch(/did not publish a booking link/)
    expect(researchValues(choose(base(), 'service', 'Leak repair')['7'], { now: NOW5 }).values.bookinglink).toBe('https://acme-plumbing.example/book/leaks')
  })
  it('an item whose page published no price gets no price: nothing is guessed', () => {
    const r = choose(base(), 'product', 'Pipe wrap'); const { values, left } = researchValues(r['7'], { now: NOW5 })
    expect(values.product).toBe('Pipe wrap'); expect(values.productprice).toBeUndefined()
    expect(left.find((l: any) => l.token === 'productprice')?.reason).toMatch(/did not publish a price/)
  })
  it('a price read more than a day ago is left out unless the user types it', () => {
    const r = choose(base(), 'product', 'Tankless water heater'); const later = NOW5 + 26 * 3600 * 1000
    const stale = researchValues(r['7'], { now: later })
    expect(stale.values.productprice).toBeUndefined(); expect(stale.left.find((l: any) => l.token === 'productprice')?.reason).toMatch(/more than a day ago/)
    expect(stale.values.productdescription).toBeTruthy() // text that does not go stale quickly is still used
    const typed = setOverride(r, '7', 'productPrice', '$1,150')
    expect(researchValues(typed['7'], { now: later }).values.productprice).toBe('$1,150')
  })
  it('a different product name typed by the user disconnects the chosen item\'s details', () => {
    const r = setOverride(choose(base(), 'product', 'Tankless water heater'), '7', 'product', 'Something else')
    expect(chosenItem(r['7'], 'product')).toBeNull()
    const v = researchValues(r['7'], { now: NOW5 }).values
    expect(v.product).toBe('Something else'); expect(v.productprice).toBeUndefined(); expect(v.productlink).toBeUndefined()
  })
  it('clearing the choice removes the item and its name; choosing again replaces it', () => {
    let r = choose(base(), 'product', 'Tankless water heater'); r = clearItem(r, '7', 'product')
    expect(researchValues(r['7'], { now: NOW5 }).values.product).toBeUndefined()
    r = choose(choose(base(), 'product', 'Tankless water heater'), 'product', 'Pipe wrap')
    expect(researchValues(r['7'], { now: NOW5 }).values.product).toBe('Pipe wrap')
  })
  it('a rescan that changes the price is shown, not applied; the saved details stay until the user chooses again', () => {
    const r = choose(base(), 'product', 'Tankless water heater')
    const cheaper = normalizeBeam({ ...BEAM_VO05, business_profile: { ...BEAM_VO05.business_profile, products: [{ ...BEAM_VO05.business_profile.products[0], price: '$999.00' }] } }, { website: 'https://acme-plumbing.example' })
    expect(itemDrift(r['7'], cheaper, 'product')).toEqual({ gone: false, changed: ['price'] })
    expect(itemDrift(r['7'], profile, 'product')).toBeNull()
    expect(itemDrift(r['7'], { products: [] }, 'product')).toEqual({ gone: true, changed: [] })
    expect(itemValues(r['7'], { now: NOW5 }).values.productprice).toBe('$1,200.00')
  })
  it('keeps the page each value came from, so the script shows where it was read', () => {
    const r = choose(base(), 'product', 'Tankless water heater')
    const { facts } = resolveFacts(contact, r['7'], profile, { now: NOW5 })
    expect(facts.productprice.sources).toEqual([{ label: 'From their website', url: 'https://acme-plumbing.example/products/tankless' }])
    const typed = setOverride(r, '7', 'productPrice', '$1,150')
    expect(resolveFacts(contact, typed['7'], profile, { now: NOW5 }).facts.productprice.sources[0].label).toBe('Typed by you')
  })
  it('readiness counts the new tokens as missing until the item is chosen', () => {
    const tpl = 'Your {{product}} costs {{productPrice}}.'
    expect(readiness(tpl, contact, base()['7'], { now: NOW5 }).missing.map((m: any) => m.field)).toEqual(expect.arrayContaining(['product', 'productprice']))
    expect(readiness(tpl, contact, choose(base(), 'product', 'Tankless water heater')['7'], { now: NOW5 }).complete).toBe(true)
  })
  it('hands the page only the chosen item\'s name and description: no price, no buy or booking link, no picture', () => {
    const r = choose(choose(base(), 'product', 'Tankless water heater'), 'service', 'Leak repair')
    const ap = approvedProfileFor(contact, r['7'], profile, { now: NOW5 })
    expect(ap.products).toEqual([{ name: 'Tankless water heater', approved: true, description: 'Gas tankless unit, 199,000 BTU.' }])
    expect(ap.services[0]).toEqual({ name: 'Leak repair', approved: true, description: 'Same-day leak repair.' })
    const plan = planPersonalPage({ prospect: contact, rec: r['7'], profile, factsStatus: 'approved', now: NOW5 })
    expect(plan.ok).toBe(true)
    const json = JSON.stringify(plan.variant)
    expect(json).not.toMatch(/1,200|cart\/add|book\/leaks|heater\.jpg/)
    expect(plan.variant.products[0]).toMatchObject({ name: 'Tankless water heater', description: 'Gas tankless unit, 199,000 BTU.' })
    expect(plan.variant.purchaseUrl).toBeUndefined(); expect(plan.variant.bookingUrl).toBeUndefined() // the sender's own links are never replaced by the prospect's
  })
})
