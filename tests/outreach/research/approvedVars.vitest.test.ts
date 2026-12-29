import { describe, it, expect } from 'vitest'
import { normalizeBeam } from '../../../apps/video-outreach/src/lib/outreach/research/profile.js'
import { begin } from '../../../apps/video-outreach/src/lib/outreach/research/state.js'
import { itemChoices, selectItem } from '../../../apps/video-outreach/src/lib/outreach/research/selectedItem.js'
import { researchValues, buildText } from '../../../apps/video-outreach/src/lib/outreach/research/personalize.js'
import { resolveFacts } from '../../../apps/video-outreach/src/lib/outreach/research/facts.js'
import { buildMessages } from '../../../apps/video-outreach/src/lib/outreach/research/messagePack.js'
import { approvedProfileFor, planPersonalPage } from '../../../apps/video-outreach/src/lib/outreach/personalPage.js'
import { buildProspectVariant } from '../../../apps/video-outreach/src/lib/outreach/prospectPage.js'
import {
  validateVar, varCandidates, approveVar, rejectVar, revokeVar, varTrail, varValues, varDrift, variantFields, cleanVariantFields, variableLines, dialOf, VAR_TRAIL_MAX, VAR_KEYS,
} from '../../../apps/video-outreach/src/lib/outreach/research/approvedVars.js'
import { BEAM_VO05, T5, NOW5 } from './vo05.fixtures'

// Approved business variables (VO-10 slice B). The profile is the VO-05 CONTRACT fixture, not worker output.
const profile = normalizeBeam(BEAM_VO05, { website: 'https://acme-plumbing.example' })
const cands = varCandidates(profile)
const base = () => ({ '7': { contactId: '7', identity: 'acme-plumbing.example', status: 'complete', depth: 'quick', approved: {}, overrides: {}, rejectedAssets: [], selectedBackground: null, snapshot: { ref: 'acme-plumbing.example', at: T5 } } }) as Record<string, any>
const contact = { id: '7', firstName: 'Dana', company: 'Acme Plumbing', website: 'https://acme-plumbing.example' }
const pick = (field: string, re: RegExp) => cands[field].find((c: any) => re.test(c.value))
const ok = (r: any) => { expect(r.ok, r.reason).toBe(true); return r.research }

describe('validation: strict, the same rules wherever a value is used', () => {
  it.each([
    ['price', '$1,200.00', true], ['price', 'free', false], ['price', '<b>$5</b>', true],
    ['headline', 'Plumbing done right', true], ['headline', 'ab', false],
    ['cta', 'Book online', true], ['cta', '', false],
    ['bookingLink', 'https://acme-plumbing.example/book', true], ['bookingLink', 'http://acme-plumbing.example/book', false], ['bookingLink', 'javascript:alert(1)', false],
    ['bookingLink', 'https://acme-plumbing.example/book?token=SECRET', false], ['bookingLink', 'https://x.example/a b', false], ['purchaseLink', 'data:text/html,<script>', false],
    ['phone', '+1 813 555 0100', true], ['phone', 'tel:+18135550100', false], ['phone', '12345', false], ['phone', '+1 813 555 0100 ext <b>', false],
    ['email', 'info@acme-plumbing.example', true], ['email', 'a@b', false], ['email', 'x@y.example?subject=hi', false], ['email', 'mailto:a@b.co', false],
    ['address', '12 Main St, Tampa FL', true], ['address', 'x', false],
    ['brandColor', '#1A2b3C', true], ['brandColor', 'red', false], ['brandColor', '#12345', false], ['brandColor', 'url(javascript:1)', false],
  ])('%s %j -> %s', (field, raw, good) => { expect(validateVar(field, raw).ok).toBe(good) })
  it('strips HTML, caps length and lowercases a colour', () => {
    expect(validateVar('price', '<script>x</script>$5').value).not.toMatch(/[<>]/)
    expect((validateVar('headline', 'h'.repeat(500)) as any).value).toHaveLength(160)
    expect((validateVar('address', `${'a'.repeat(400)}`) as any).value).toHaveLength(200)
    expect((validateVar('brandColor', '#ABCDEF') as any).value).toBe('#abcdef')
    expect(dialOf('+1 (813) 555-0100')).toBe('+18135550100')
  })
})

describe('only approved facts fill; nothing unapproved appears', () => {
  it('the scan offers candidates with their page and read time, but uses none of them until approved', () => {
    expect(pick('price', /1,200/)).toMatchObject({ sourceUrl: 'https://acme-plumbing.example/products/tankless', readAt: T5 })
    expect(cands.phone.length).toBeGreaterThan(0)
    const v = researchValues(base()['7'], { now: NOW5 })
    for (const t of ['price', 'headline', 'ctatext', 'bookinglink', 'purchaselink', 'businessphone', 'businessemail', 'businessaddress', 'brandcolor']) expect(v.values[t]).toBeUndefined()
    expect(v.left.find((l: any) => l.token === 'price')?.reason).toMatch(/no approved price/)
  })
  it('approving one value fills its token, keeps its page and read time, and nothing else changes', () => {
    const r = ok(approveVar(base(), '7', 'price', pick('price', /1,200/), { now: '2026-12-01T11:00:00.000Z', note: 'checked the page' }))
    const { values } = researchValues(r['7'], { now: NOW5 })
    expect(values.price).toBe('$1,200.00')
    expect(values.headline).toBeUndefined()
    const f = resolveFacts(contact, r['7'], profile, { now: NOW5 }).facts.price
    expect(f.sources[0]).toMatchObject({ url: 'https://acme-plumbing.example/products/tankless' }); expect(f.sources[0].label).toMatch(/read 2026-12-01/)
    expect(buildText('Only {{price}} today.', contact, r['7'], { now: NOW5 }).text).toBe('Only $1,200.00 today.')
  })
  it('a missing value drops its sentence in a script and shows the existing [add: ...] gap in a draft', () => {
    const r = base()
    expect(buildText('Hi {{firstName}}. Call {{businessPhone}}.', contact, r['7'], { now: NOW5 }).text).toBe('Hi Dana.')
    const details = buildMessages({ contact, rec: r['7'], profile, now: NOW5 }).find((i: any) => i.kind === 'details')!
    expect(details.text).toContain('Price: [add: a price]'); expect(details.text).toContain('Phone: [add: a phone number]')
    expect(details.missing).toContain('a price'); expect(details.sources).toEqual([])
  })
  it('a rejected, taken-back or invalid value is absent and says why', () => {
    let r = ok(rejectVar(base(), '7', 'phone', pick('phone', /0100/)))
    expect(researchValues(r['7'], { now: NOW5 }).values.businessphone).toBeUndefined()
    expect(researchValues(r['7'], { now: NOW5 }).left.find((l: any) => l.token === 'businessphone')?.reason).toMatch(/rejected/)
    r = ok(approveVar(r, '7', 'phone', pick('phone', /0100/)))
    expect(researchValues(r['7'], { now: NOW5 }).values.businessphone).toBe('+1 813 555 0100')
    r = ok(revokeVar(r, '7', 'phone'))
    expect(researchValues(r['7'], { now: NOW5 }).values.businessphone).toBeUndefined()
    expect(approveVar(base(), '7', 'email', { value: 'not-an-email', typed: true }).ok).toBe(false)
    expect(approveVar(base(), '7', 'bookingLink', { value: 'http://acme.example/book', sourceUrl: 'https://acme-plumbing.example/', readAt: T5 }).ok).toBe(false)
    expect(approveVar(base(), '7', 'price', { value: '$5' }).reason).toMatch(/page it was read from/) // researched but no page: refused
    expect(approveVar(base(), '7', 'nope', { value: 'x', typed: true }).ok).toBe(false)
    expect(revokeVar(base(), '7', 'price').ok).toBe(false)
  })
  it('a researched price older than a day is not used; a typed one does not expire', () => {
    const r = ok(approveVar(base(), '7', 'price', pick('price', /1,200/)))
    expect(varValues(r['7'], { now: NOW5 }).values.price).toBe('$1,200.00')
    const later = NOW5 + 2 * 86400000
    expect(varValues(r['7'], { now: later }).values.price).toBeUndefined()
    expect(varValues(r['7'], { now: later }).left[0].reason).toMatch(/more than a day/)
    const t = ok(approveVar(base(), '7', 'price', { value: '$99', typed: true }))
    expect(varValues(t['7'], { now: later }).values.price).toBe('$99')
    expect(varValues(t['7'], { now: later }).sources.price).toMatchObject({ typed: true })
  })
  it('an approved booking link beats the chosen service\u2019s own link of the same token', () => {
    let r = selectItem(base(), '7', 'service', itemChoices(profile, 'service').find((c: any) => c.name === 'Leak repair'), { now: T5 })
    expect(researchValues(r['7'], { now: NOW5 }).values.bookinglink).toBe('https://acme-plumbing.example/book/leaks')
    r = ok(approveVar(r, '7', 'bookingLink', pick('bookingLink', /book$/) || { value: 'https://acme-plumbing.example/book', sourceUrl: 'https://acme-plumbing.example/', readAt: T5 }))
    expect(researchValues(r['7'], { now: NOW5 }).values.bookinglink).toMatch(/\/book$/)
  })
})

describe('the trail', () => {
  it('keeps when, what, revision, note and source, newest first, at most 10 per field', () => {
    let r: any = base()
    for (let i = 0; i < 14; i++) r = ok(i % 2 ? rejectVar(r, '7', 'headline', pick('headline', /Plumbing/), { now: `2026-12-01T10:${String(i).padStart(2, '0')}:00.000Z`, note: `n${i}` }) : approveVar(r, '7', 'headline', pick('headline', /Plumbing/), { now: `2026-12-01T10:${String(i).padStart(2, '0')}:00.000Z`, note: `n${i}` }))
    const t = varTrail(r['7'], 'headline')
    expect(VAR_TRAIL_MAX).toBe(10); expect(t).toHaveLength(10)
    expect(t[0]).toMatchObject({ decision: 'rejected', note: 'n13', revision: `acme-plumbing.example@${T5}`, sourceUrl: 'https://acme-plumbing.example/' }); expect(t[1].decision).toBe('approved'); expect(t[9].note).toBe('n4')
  })
})

describe('survives a new scan of the same website', () => {
  it('begin() keeps approved variables, the trail and the chosen product (nothing is lost), and a different website drops them', () => {
    let r: any = selectItem(base(), '7', 'product', itemChoices(profile, 'product')[0], { now: T5 })
    r = ok(approveVar(r, '7', 'price', pick('price', /1,200/))); r = ok(approveVar(r, '7', 'email', { value: 'info@acme-plumbing.example', typed: true }))
    const again = begin(r, { ...contact, id: '7' }, { jobId: 'j2', depth: 'quick', now: '2026-12-01T11:30:00.000Z' }).research['7']
    expect(again.approved.vars.price.decision).toBe('approved'); expect(varTrail(again, 'price')).toHaveLength(1)
    const v = researchValues(again, { now: NOW5 }).values
    expect(v).toMatchObject({ price: '$1,200.00', businessemail: 'info@acme-plumbing.example', productprice: '$1,200.00', productlink: 'https://acme-plumbing.example/cart/add/tankless' })
    const other = begin(r, { ...contact, id: '7', website: 'https://other.example' }, { jobId: 'j3', depth: 'quick' }).research['7']
    expect(researchValues(other, { now: NOW5 }).values.price).toBeUndefined()
  })
  it('a later scan that no longer shows an approved value is flagged, not applied', () => {
    const r = ok(approveVar(base(), '7', 'headline', pick('headline', /Plumbing/)))
    expect(varDrift(r['7'], profile)).toEqual([])
    expect(varDrift(r['7'], { ...profile, headlines: [] })).toEqual([{ field: 'headline', value: 'Plumbing done right' }])
    expect(researchValues(r['7'], { now: NOW5 }).values.headline).toBe('Plumbing done right')
  })
})

describe('personal page variant: approved fields only', () => {
  const approveAll = (r: any) => { for (const [f, c] of [['price', pick('price', /1,200/)], ['headline', pick('headline', /Plumbing/)], ['cta', pick('cta', /Book/)], ['phone', pick('phone', /0100/)], ['brandColor', cands.brandColor[0]], ['address', cands.address[0]]] as any) if (c) r = ok(approveVar(r, '7', f, c)); r = ok(approveVar(r, '7', 'email', { value: 'info@acme-plumbing.example', typed: true })); r = ok(approveVar(r, '7', 'bookingLink', { value: 'https://cal.com/acme/intro', typed: true })); return r }
  it('carries every approved field, validated, into the variant, and lists them in the transfer', () => {
    const r = approveAll(ok(approveVar(base(), '7', 'purchaseLink', { value: 'https://buy.stripe.com/test_abc', typed: true })))
    const p = approvedProfileFor(contact, r['7'], profile, { now: NOW5 })
    const out = buildProspectVariant(contact, { ...p, approvedFields: ['business.name'], business: { name: { value: 'Acme Plumbing' } } }, { now: NOW5 })
    expect(out.ok).toBe(true)
    expect(out.variant).toMatchObject({ price: '$1,200.00', subhead: 'Plumbing done right', ctaLabel: 'Book online', bookingUrl: 'https://cal.com/acme/intro', purchaseUrl: 'https://buy.stripe.com/test_abc' })
    expect(out.variant.contact).toMatchObject({ phone: '+1 813 555 0100', email: 'info@acme-plumbing.example' })
    expect(out.variant.accent).toMatch(/^#[0-9a-f]{6}$/)
    expect(out.transfer.included).toEqual(expect.arrayContaining(['price', 'booking link', 'purchase link', 'brand colour']))
  })
  it('an unapproved, rejected, taken-back or stale fact never reaches the variant', () => {
    let r: any = base()
    r = ok(rejectVar(r, '7', 'phone', pick('phone', /0100/)))
    r = ok(approveVar(r, '7', 'email', { value: 'info@acme-plumbing.example', typed: true })); r = ok(revokeVar(r, '7', 'email'))
    r = ok(approveVar(r, '7', 'price', pick('price', /1,200/)))
    expect(variantFields(r['7'], { now: NOW5 + 3 * 86400000 }).fields).toEqual({}) // price went stale
    const p = approvedProfileFor(contact, { ...r['7'], approved: { ...r['7'].approved, businessName: 'Acme Plumbing' } }, profile, { now: NOW5 })
    const v = buildProspectVariant(contact, p, { now: NOW5 }).variant
    expect(v.contact).toBeUndefined(); expect(v.price).toBe('$1,200.00')
    expect(JSON.stringify(v)).not.toMatch(/555 0100|info@acme/)
    // no approved variable at all -> the variant carries none of the new keys
    const none = buildProspectVariant(contact, approvedProfileFor(contact, { ...base()['7'], approved: { businessName: 'Acme Plumbing' } }, profile, { now: NOW5 }), { now: NOW5 }).variant
    for (const k of ['price', 'contact', 'bookingUrl', 'purchaseUrl', 'accent', 'ctaLabel']) expect(none[k]).toBeUndefined()
  })
  it('hand-made, invalid values passed to the builder are dropped (checked again there)', () => {
    const forged = { website: 'https://acme-plumbing.example', approvedFields: ['business.name'], business: { name: { value: 'Acme Plumbing' } }, brand: {}, assets: [], services: [], products: [], offers: [],
      approvedVars: { price: 'free', bookingUrl: 'javascript:alert(1)', purchaseUrl: 'http://x.example', accent: 'red', ctaLabel: '<img onerror=1>', contact: { phone: 'tel:+1', email: 'a@b', address: '<b>x</b>' } } }
    const v = buildProspectVariant(contact, forged, { now: NOW5 }).variant
    expect(Object.keys(v).sort()).toEqual(['headline'])
    expect(cleanVariantFields({ contact: { phone: '+1 813 555 0100' } })).toEqual({ contact: { phone: '+1 813 555 0100' } })
  })
  it('never puts one business\u2019s variables on another business\u2019s prospect', () => {
    const r = approveAll(base())
    const p = approvedProfileFor(contact, r['7'], profile, { now: NOW5 })
    const other = { id: '8', firstName: 'Lee', company: 'Other Co', website: 'https://other.example' }
    const out = buildProspectVariant(other, p, { now: NOW5 })
    expect(out.ok).toBe(false); expect(out.variant).toEqual({})
    expect(planPersonalPage({ prospect: other, rec: r['7'], profile, factsStatus: 'approved', now: NOW5 }).variant).toEqual({})
  })
  it('the sender\u2019s own button wording wins over an approved call-to-action text', () => {
    const r = approveAll(base())
    const p = approvedProfileFor(contact, r['7'], profile, { now: NOW5 })
    expect(buildProspectVariant(contact, p, { now: NOW5, ctaLabel: 'Book a call' }).variant.ctaLabel).toBe('Book a call')
  })
})

describe('shape', () => {
  it('has the nine fields and a line each for the message pack', () => {
    expect(VAR_KEYS).toHaveLength(9)
    expect(variableLines(base()['7'], { now: NOW5 }).missing).toHaveLength(9)
  })
})

// ---- review round: client and server agree on links and on price expiry
import { sanitizeVariant, applyVariantToPuck } from '../../../src/lib/landingPages/enhance/variants.js'
describe('links: the client reports what the page will really do', () => {
  const mk = (b: string, p: string) => {
    let r: any = base()
    r = ok(approveVar(r, '7', 'bookingLink', { value: b, typed: true })); r = ok(approveVar(r, '7', 'purchaseLink', { value: p, typed: true }))
    return buildProspectVariant(contact, approvedProfileFor(contact, { ...r['7'], approved: { ...r['7'].approved, businessName: 'Acme Plumbing' } }, profile, { now: NOW5 }), { now: NOW5 })
  }
  const page = () => ({ content: [{ type: 'Hero', props: { id: 'h', headline: 'G' } }, { type: 'CtaBar', props: { id: 'c', url: 'https://calendly.com/sender/intro' } }, { type: 'Band', props: { id: 'b', url: 'https://buy.stripe.com/sender' } }], root: { props: {} } })
  it('a business-hosted booking or purchase link is not put in the variant, and the transfer says why', () => {
    const out = mk('https://acme.example/book', 'https://acme.example/cart')
    expect(out.variant.bookingUrl).toBeUndefined(); expect(out.variant.purchaseUrl).toBeUndefined()
    expect(out.transfer.included).not.toContain('booking link'); expect(out.transfer.included).not.toContain('purchase link')
    expect(out.transfer.omitted.map((o: any) => o.what)).toEqual(expect.arrayContaining(['booking link', 'purchase link']))
    expect(out.transfer.omitted.find((o: any) => o.what === 'booking link').why).toMatch(/calendar service/)
    // end to end: the server would have dropped them anyway
    const s = sanitizeVariant({ headline: 'h', bookingUrl: 'https://acme.example/book', purchaseUrl: 'https://acme.example/cart' })
    expect(s.bookingUrl).toBeUndefined(); expect(s.purchaseUrl).toBeUndefined()
  })
  it('a supported calendar / hosted-checkout link is included and the server swaps it', () => {
    const out = mk('https://cal.com/acme/intro', 'https://buy.stripe.com/test_abc')
    expect(out.variant).toMatchObject({ bookingUrl: 'https://cal.com/acme/intro', purchaseUrl: 'https://buy.stripe.com/test_abc' })
    expect(out.transfer.included).toEqual(expect.arrayContaining(['booking link', 'purchase link']))
    const r = applyVariantToPuck(page(), sanitizeVariant(out.variant))
    expect(r.data.content[1].props.url).toBe('https://cal.com/acme/intro'); expect(r.data.content[2].props.url).toBe('https://buy.stripe.com/test_abc')
    expect(r.applied).toEqual(expect.arrayContaining(['booking link', 'purchase link']))
  })
})

describe('a researched price expires in the stored variant too; a typed one does not', () => {
  const DAY = 86400000
  const variantAt = (typed: boolean) => {
    let r: any = base()
    r = ok(typed ? approveVar(r, '7', 'price', { value: '$99', typed: true }) : approveVar(r, '7', 'price', pick('price', /1,200/)))
    return buildProspectVariant(contact, approvedProfileFor(contact, { ...r['7'], approved: { ...r['7'].approved, businessName: 'Acme Plumbing' } }, profile, { now: NOW5 }), { now: NOW5 }).variant
  }
  const page = () => ({ content: [{ type: 'Hero', props: { id: 'h', headline: 'G' } }], root: { props: {} } })
  it('keeps method and read time on the stored variant', () => {
    expect(variantAt(false)).toMatchObject({ price: '$1,200.00', priceMethod: 'researched', priceReadAt: T5 })
    expect(variantAt(true)).toMatchObject({ price: '$99', priceMethod: 'typed' })
    expect(variantAt(true).priceReadAt).toBeUndefined()
  })
  it('server: fresh passes, after the TTL dropped, typed stays; a researched price with no read time is dropped', () => {
    const fresh = sanitizeVariant(variantAt(false)); const typed = sanitizeVariant(variantAt(true))
    expect(applyVariantToPuck(page(), fresh, { now: NOW5 }).data.content[0].props.chip).toBe('$1,200.00')
    const late = applyVariantToPuck(page(), fresh, { now: NOW5 + 2 * DAY })
    expect(late.data.content[0].props.chip).toBeUndefined(); expect(late.fallbacks.join('|')).toMatch(/price.*(old|expired)/)
    expect(applyVariantToPuck(page(), typed, { now: NOW5 + 30 * DAY }).data.content[0].props.chip).toBe('$99')
    expect(sanitizeVariant({ headline: 'h', price: '$5', priceMethod: 'researched' }).price).toBeUndefined()
    expect(sanitizeVariant({ headline: 'h', price: '$5' }).price).toBeUndefined() // unknown provenance is not trusted
  })
})
