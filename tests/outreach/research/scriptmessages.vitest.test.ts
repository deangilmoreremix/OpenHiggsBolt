import { describe, expect, it } from 'vitest'
import { prepareScript, hasGaps } from '../../../apps/video-outreach/src/lib/outreach/research/scriptPrep.js'
import { buildMessages } from '../../../apps/video-outreach/src/lib/outreach/research/messagePack.js'
import { resolveFacts } from '../../../apps/video-outreach/src/lib/outreach/research/facts.js'
import { isItem, makeItem, gap } from '../../../apps/video-outreach/src/lib/outreach/research/itemShape.js'
import { proposeFollowUp } from '../../../apps/video-outreach/src/lib/outreach/followUpText.js'
import { rankProspects, scoreProspect } from '../../../apps/video-outreach/src/lib/outreach/followUp.js'
import { itemsToText, itemsToCsv, copyText } from '../../../apps/video-outreach/src/lib/outreach/research/exportItems.js'
import { T } from './fixtures'

const H = 'https://acme.example/'
const f = (value: unknown, sourceUrl = H) => ({ value, sourceUrl, method: 'test', discoveredAt: T })
const profile = {
  schemaVersion: 'vo-public-profile/1', website: H, businessName: f('Acme Plumbing'), locations: [], contacts: [f({ kind: 'phone', value: '1' }, 'https://acme.example/contact')],
  brand: { logos: [], colors: [], fonts: [], messaging: [f({ kind: 'headline', text: 'We fix pipes' })] },
  products: [f({ name: 'Water heater' }, 'https://acme.example/heaters')], services: [f({ name: 'Drain cleaning' }, 'https://acme.example/drains')],
  offers: [], testimonials: [], videos: [], faqs: [], jobs: [], menuItems: [], listings: [], credentials: [], pages: [], assets: [],
  coverage: { visited: [H], skipped: [], incomplete: false, known: true }, signals: { contactForm: { sourceUrl: 'https://acme.example/contact' } },
} as never
const contact = { id: 'c1', firstName: 'Sam', company: 'Acme Plumbing' }
const NOW = Date.parse('2026-12-01T12:00:00Z')
const rec = (approved = {}, overrides = {}) => ({ approved, overrides }) as never
const sender = { ctaLabel: 'Book a call', ctaUrl: 'https://cal.example/me' }

describe('item shape', () => {
  it('isItem recognises {text, sources, missing}', () => {
    expect(isItem(makeItem({ text: 'x', sources: [{ label: 'a', url: 'javascript:1' }], missing: ['y', 'y'] }))).toBe(true)
    expect(makeItem({ text: 'x', sources: [{ label: 'a', url: 'javascript:1' }] }).sources[0].url).toBe('')
    expect(isItem({ text: 1 })).toBe(false)
  })
})

describe('facts: approved only', () => {
  it('uses nothing that was not approved or typed', () => {
    const r = resolveFacts(contact, rec(), profile, { now: NOW })
    expect(Object.keys(r.facts).sort()).toEqual(['company', 'firstname'])
    expect(r.observations).toEqual([])
    expect(r.observationsLeft.length).toBeGreaterThan(0)
  })
  it('tracks where each approved fact came from', () => {
    const r = resolveFacts(contact, rec({ product: 'Water heater', service: 'Custom thing' }, { service: 'Custom thing' }), profile, { now: NOW })
    expect(r.facts.product.sources).toEqual([{ label: 'From their website', url: 'https://acme.example/heaters' }])
    expect(r.facts.service.sources).toEqual([{ label: 'Typed by you', url: '' }])
  })
})

describe('prepareScript (Phase 16)', () => {
  it('leaves visible gaps and lists them when facts are missing', () => {
    const s = prepareScript({ contact: { id: 'x' }, rec: rec(), profile, sender: {}, now: NOW })
    expect(isItem(s)).toBe(true)
    expect(s.text).toContain(gap('first name')); expect(s.text).toContain(gap('company name'))
    expect(s.text).toContain('[add: a product or service to talk about]'); expect(s.text).toContain('[add: your call to action]')
    expect(s.missing).toEqual(expect.arrayContaining(['first name', 'company name', 'a product or service', 'a website observation', 'your call to action']))
    expect(hasGaps(s)).toBe(true)
  })
  it('fills only approved facts and cites their sources', () => {
    const s = prepareScript({ contact, rec: rec({ product: 'Water heater', service: 'Drain cleaning', observations: ['headline', 'form'], industry: 'plumbing' }), profile, sender, now: NOW })
    expect(s.text).toContain('Hi Sam, I made this short video for Acme Plumbing.')
    expect(s.text).toContain('“We fix pipes”')
    expect(s.text).toContain('Water heater'); expect(s.text).toContain('Drain cleaning'); expect(s.text).toContain('you can book a call')
    expect(hasGaps(s)).toBe(false); expect(s.missing).toEqual([])
    const urls = s.sources.map((x) => x.url)
    expect(urls).toEqual(expect.arrayContaining(['https://acme.example/heaters', 'https://acme.example/drains', H, 'https://acme.example/contact']))
  })
  it('does not use an unticked observation, an unapproved offer, or an ended offer', () => {
    const s = prepareScript({ contact, rec: rec({ product: 'Water heater', offer: '10% off', offerExpiresAt: '2026-01-01T00:00:00Z' }), profile, sender, now: NOW })
    expect(s.text).not.toContain('pipes'); expect(s.text).not.toContain('10% off')
  })
  it('never speaks a negative judgement about their site', () => {
    const p = { ...(profile as object), signals: { quality: { sourceUrl: H, mobileViewport: false, looksOutdated: true, copyrightYear: 2015 } } } as never
    const s = prepareScript({ contact, rec: rec({ product: 'x', observations: ['mobile', 'outdated'] }), profile: p, sender, now: NOW })
    expect(s.text).not.toMatch(/mobile|copyright|outdated/i)
  })
  it('has a follow-up variant', () => {
    const s = prepareScript({ contact, rec: rec({ product: 'Water heater' }), profile, sender, now: NOW, kind: 'followup' })
    expect(s.text).toContain('following up on the video I made for Acme Plumbing'); expect(s.kind).toBe('script-followup')
  })
  it('needs no network and no model (works with fetch removed)', () => {
    const real = globalThis.fetch; (globalThis as any).fetch = () => { throw new Error('network used') }
    try { expect(() => prepareScript({ contact, rec: rec(), profile, sender, now: NOW })).not.toThrow() } finally { globalThis.fetch = real }
  })
})

describe('buildMessages (Phase 20)', () => {
  const approved = { product: 'Water heater', service: 'Drain cleaning', industry: 'plumbing', city: 'Tampa', observations: ['headline'] }
  it('every draft has {text, sources, missing}', () => {
    for (const d of buildMessages({ contact, rec: rec(approved), profile, sender, now: NOW })) { expect(isItem(d)).toBe(true); expect(d.text.length).toBeGreaterThan(0) }
  })
  it('covers every message kind', () => {
    const kinds = new Set(buildMessages({ contact, rec: rec(approved), profile, sender, now: NOW }).map((d) => d.kind))
    for (const k of ['subject', 'opener', 'intro', 'product', 'service', 'video-intro', 'website-observation', 'cta', 'proposal', 'appointment', 'follow-up']) expect(kinds.has(k)).toBe(true)
  })
  it('gaps are visible and listed instead of made-up text', () => {
    const d = buildMessages({ contact: { id: 'x' }, rec: rec(), profile, sender: {}, now: NOW })
    const product = d.find((x) => x.kind === 'product')!
    expect(product.text).toContain('[add: a product]'); expect(product.missing).toContain('a product')
    expect(d.find((x) => x.kind === 'appointment')!.missing).toContain('your booking link')
    expect(d.find((x) => x.kind === 'cta')!.missing).toContain('your booking or contact link')
  })
  it('the website-observation message carries the page the observation came from', () => {
    const d = buildMessages({ contact, rec: rec(approved), profile, sender, now: NOW }).find((x) => x.kind === 'website-observation')!
    expect(d.text).toContain('We fix pipes'); expect(d.sources.map((s) => s.url)).toContain(H)
  })
  it('the proposal uses evidence-backed ideas and only your price, never an invented one', () => {
    const none = buildMessages({ contact, rec: rec(approved), profile, sender, now: NOW }).find((x) => x.kind === 'proposal')!
    expect(none.text).toContain('Price: [add: your price]')
    const priced = buildMessages({ contact, rec: rec(approved), profile, sender: { ...sender, offerTitle: 'Intro video', offerPrice: '$300' }, now: NOW }).find((x) => x.kind === 'proposal')!
    expect(priced.text).toContain('Price: $300'); expect(priced.text).toMatch(/Video introduction/)
    expect(priced.sources.length).toBeGreaterThan(0)
  })
  it('makes no promise of results', () => {
    const all = buildMessages({ contact, rec: rec(approved), profile, sender, now: NOW }).map((d) => d.text).join('\n')
    expect(all).not.toMatch(/guarantee|increase your|boost|double|\d+\s?%|revenue|more sales/i)
  })
  it('keeps the link token for the email step', () => {
    expect(buildMessages({ contact, rec: rec(approved), profile, sender, now: NOW }).find((x) => x.kind === 'video-intro')!.text).toContain('{{link}}')
  })
})

describe('proposeFollowUp from observed engagement', () => {
  const ctx = { firstName: 'Sam', company: 'Acme', link: 'https://page.example/p/1', now: NOW }
  it('picks the nudge from the strongest recorded signal and cites the recorded reasons', () => {
    const lead = proposeFollowUp({ leads: 1, views: 1 }, ctx); expect(lead.tier).toBe('lead'); expect(lead.reasons).toContain('Sent the form')
    expect(proposeFollowUp({ ctaClicks: 1 }, ctx).tier).toBe('cta')
    expect(proposeFollowUp({ completes: 1 }, ctx).tier).toBe('watched')
    expect(proposeFollowUp({ plays: 2 }, ctx).tier).toBe('opened')
    const idle = proposeFollowUp(null, ctx); expect(idle.tier).toBe('idle'); expect(idle.reasons).toEqual(['No activity recorded yet'])
    expect(lead.sources.every((s) => s.label.startsWith('Recorded on the video page'))).toBe(true)
    expect(lead.sources[0].url).toBe(ctx.link)
    expect(isItem(lead)).toBe(true)
  })
  it('never tells the prospect they were watched', () => {
    for (const st of [{ leads: 1 }, { ctaClicks: 1 }, { completes: 1 }, { views: 1 }, null]) expect(proposeFollowUp(st as never, ctx).text).not.toMatch(/\bI saw you\b|noticed you|watched|clicked|tracked/i)
  })
  it('shows a gap for a missing link and does not change ranking', () => {
    const d = proposeFollowUp({ views: 1 }, { firstName: 'Sam', company: 'Acme' }); expect(d.missing).toContain('the prospect’s video link')
    const links = [{ contactId: 'a' }, { contactId: 'b' }]; const stats = { a: { views: 1 }, b: { ctaClicks: 1 } }
    const before = rankProspects(links as never, stats as never, { now: NOW }).map((r) => [r.link.contactId, r.score])
    proposeFollowUp(stats.b, ctx)
    expect(rankProspects(links as never, stats as never, { now: NOW }).map((r) => [r.link.contactId, r.score])).toEqual(before)
    expect(scoreProspect(stats.b, { now: NOW }).score).toBe(50)
  })
})

describe('export', () => {
  const items = buildMessages({ contact, rec: rec({ product: 'Water heater', observations: ['headline'] }), profile, sender, now: NOW })
  it('plain text includes the text, sources and what is missing', () => {
    const t = itemsToText(items)
    expect(t).toContain('Subject: the company'); expect(t).toContain('Sources:'); expect(t).toContain('Still missing:')
  })
  it('CSV has a header, one row per item, quotes cells and neutralises formulas', () => {
    const csv = itemsToCsv([{ prospect: '=HYPERLINK("x")', items: [makeItem({ kind: 'k', label: 'l', text: 'a, "b"\nc', sources: [{ label: 'S', url: H }], missing: ['m'] })] }])
    const lines = csv.trim().split('\r\n')
    expect(lines[0]).toBe('prospect,kind,label,text,sources,missing')
    expect(csv).toContain("\"'=HYPERLINK(\"\"x\"\")\""); expect(csv).toContain('"a, ""b""\nc"'); expect(csv).toContain('S: https://acme.example/')
  })
  it('copyText uses the clipboard when allowed and returns false when not', async () => {
    let got = ''
    expect(await copyText('hi', { clipboard: { writeText: async (t: string) => { got = t } } } as never)).toBe(true); expect(got).toBe('hi')
    expect(await copyText('hi', { clipboard: { writeText: async () => { throw new Error('denied') } } } as never)).toBe(false)
    expect(await copyText('hi', null)).toBe(false)
  })
})
