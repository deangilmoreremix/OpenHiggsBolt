import { describe, it, expect } from 'vitest'
import { buildProspectVariant, sameBusiness, contactIdFor, cleanProspectPage, attachPageLink, prospectPageColumns, pageFromRow, isMissingPageColumn, personalPageUrl, PAGE_COLUMNS } from '../../../apps/video-outreach/src/lib/outreach/prospectPage.js'
import { sanitizeVariant } from '../../../src/lib/landingPages/enhance/variants.js'
import { readFileSync } from 'node:fs'

const profile = () => ({
  website: 'https://joes.example', approvedFields: ['business.name', 'business.tagline'],
  business: { name: { value: 'Joe Plumbing' }, tagline: { value: 'Fast fixes' }, phone: { value: '555' }, email: { value: 'x@y.co' } },
  brand: { colors: ['#AA3300'], logoId: 'l' },
  assets: [{ id: 'l', url: 'https://joes.example/l.png', category: 'logo', approved: true, rights: 'owned' }, { id: 'a', url: 'https://joes.example/a.jpg', approved: true, rights: 'owned' }, { id: 'b', url: 'https://joes.example/b.jpg', approved: false, rights: 'owned' }, { id: 'c', url: 'https://joes.example/c.jpg', approved: true, rights: 'unreviewed' }],
  services: [{ name: 'Drains', description: 'Fast', approved: true }, { name: 'Secret', approved: false }],
  products: [{ name: 'Kit', image: 'http://insecure/x.png', approved: true }],
  offers: [{ name: 'Old', endsAt: '2001-01-01', approved: true }, { name: 'Now', terms: '10%', endsAt: '2099-01-01', approved: true }],
})
const prospect = { id: 'c1', company: 'Joe Plumbing', website: 'https://www.joes.example/contact', firstName: 'Joe' }

describe('buildProspectVariant', () => {
  it('transfers only approved items and reports what was left out', () => {
    const r = buildProspectVariant(prospect, profile(), { video: 'https://cdn.example/v.mp4', thumbnail: 'https://cdn.example/t.jpg', ctaLabel: 'Book now' })
    expect(r.ok).toBe(true)
    expect(r.variant).toMatchObject({ headline: 'Joe, a video for Joe Plumbing', subhead: 'Fast fixes', logo: 'https://joes.example/l.png', accent: '#aa3300', heroImage: 'https://joes.example/a.jpg', video: 'https://cdn.example/v.mp4', ctaLabel: 'Book now' })
    expect(r.variant.services).toEqual([{ name: 'Drains', description: 'Fast' }])
    expect(r.variant.offer.name).toBe('Now')
    expect(JSON.stringify(r.variant)).not.toMatch(/Secret|555|x@y|b\.jpg|c\.jpg|Old/)
    expect(r.transfer.omitted.map((o) => o.what).join('|')).toMatch(/services|picture|contact details/)
    expect(r.transfer.included).toContain('thumbnail')
  })
  it('drops an insecure product image rather than passing it on, and the result survives the server sanitiser unchanged', () => {
    const r = buildProspectVariant(prospect, profile(), { video: 'https://cdn.example/v.mp4' })
    expect(r.variant.products[0].image).toBe('')
    const clean = sanitizeVariant(r.variant)
    expect(clean.headline).toBe(r.variant.headline)
    expect(clean.logo).toBe(r.variant.logo)
    expect(clean.services.map((s: any) => s.name)).toEqual(r.variant.services.map((s: any) => s.name))
  })
  it('uses the picture made for this prospect as the page picture, https only, and never for another business', () => {
    const mine = buildProspectVariant(prospect, profile(), { video: 'https://cdn.example/v.mp4', personalImage: 'https://cdn.example/mine.png' })
    expect(mine.variant.heroImage).toBe('https://cdn.example/mine.png')
    expect(mine.transfer.included).toContain('personalized picture')
    const insecure = buildProspectVariant(prospect, profile(), { personalImage: 'http://cdn.example/mine.png' })
    expect(insecure.variant.heroImage).toBe('https://joes.example/a.jpg')
    const other = buildProspectVariant({ id: 'c2', company: 'Lee Electric', website: 'https://lee.example' }, profile(), { personalImage: 'https://cdn.example/mine.png' })
    expect(other.ok).toBe(false); expect(JSON.stringify(other.variant)).not.toContain('mine.png')
  })
  it('refuses another business’s profile (no cross-business leakage)', () => {
    const r = buildProspectVariant({ id: 'c2', company: 'Lee Electric', website: 'https://lee.example' }, profile())
    expect(r.ok).toBe(false)
    expect(r.variant).toEqual({})
    expect(r.reason).toMatch(/different business/)
  })
  it('matches by company name only when a website is missing on one side', () => {
    expect(sameBusiness({ company: 'Joe  Plumbing!' }, { business: { name: { value: 'joe plumbing' } } })).toBe(true)
    expect(sameBusiness({ company: 'A' }, { website: 'https://b.example', business: { name: { value: 'A' } } })).toBe(true)
    expect(sameBusiness({ company: '' }, { business: { name: { value: '' } } })).toBe(false)
  })
  it('does not use an unapproved name; says why nothing is there', () => {
    const p = profile(); p.approvedFields = []
    const r = buildProspectVariant(prospect, p)
    expect(r.variant.headline).toBeUndefined()
    expect(r.warnings.join(' ')).toMatch(/standard headline/)
    expect(buildProspectVariant(prospect, null).ok).toBe(false)
  })
  it('drops secrets in image links', () => {
    const p = profile(); p.assets[1].url = 'https://x.example/a.jpg?token=abc'
    expect(buildProspectVariant(prospect, p).variant.heroImage).toBeUndefined()
  })
})

describe('page link on the prospect', () => {
  it('keeps valid prospect ids as contact ids and pads short ones deterministically', () => {
    expect(contactIdFor('c1abcdef')).toBe('c1abcdef')
    expect(contactIdFor('c1')).toBe(contactIdFor('c1'))
    expect(contactIdFor('c1')).toMatch(/^[A-Za-z0-9_-]{6,40}$/)
    expect(contactIdFor('')).toMatch(/^[A-Za-z0-9_-]{6,40}$/)
  })
  it('cleans the stored link', () => {
    expect(cleanProspectPage({ pageId: 'abcdefgh12', contactId: 'ct1234', url: 'https://smartvid.app/p/abcdefgh12?c=ct1234', status: 'published' })).toMatchObject({ status: 'published' })
    expect(cleanProspectPage({ pageId: 'x', contactId: 'ct1234', url: 'https://a.b' })).toBeNull()
    expect(cleanProspectPage({ pageId: 'abcdefgh12', contactId: 'ct1234', url: 'javascript:alert(1)' })).toBeNull()
    expect(cleanProspectPage({ pageId: 'abcdefgh12', contactId: 'ct1234', url: 'https://a.b/x', status: 'weird' }).status).toBe('draft')
    expect(cleanProspectPage('x')).toBeNull()
  })
  it('attaches links to contacts without changing ids or other fields', () => {
    const contacts = [{ id: 'c1', firstName: 'A', email: 'a@b.co' }, { id: 'c2', firstName: 'B' }, { id: 'c3' }]
    const r = attachPageLink(contacts, { c1: { pageId: 'abcdefgh12', contactId: 'ct1234' }, c2: { pageId: 'bad', contactId: 'ct1234' } }, { origin: 'https://smartvid.app/', now: 'T' })
    expect(r).toMatchObject({ attached: 1, skipped: 1 })
    expect(r.contacts[0]).toMatchObject({ id: 'c1', email: 'a@b.co', page: { url: 'https://smartvid.app/p/abcdefgh12?c=ct1234', status: 'draft', updatedAt: 'T' } })
    expect(r.contacts[1].page).toBeUndefined()
    expect(contacts[0]).not.toHaveProperty('page')
  })
  it('round-trips Supabase columns and detects a missing migration', () => {
    const c = { page: { pageId: 'abcdefgh12', contactId: 'ct1234', url: 'https://a.example/p/abcdefgh12?c=ct1234', status: 'approved', updatedAt: '2026-12-13T00:00:00Z' } }
    const cols = prospectPageColumns(c)
    expect(Object.keys(cols).sort()).toEqual([...PAGE_COLUMNS].sort())
    expect(pageFromRow(cols)).toMatchObject({ pageId: 'abcdefgh12', status: 'approved' })
    expect(prospectPageColumns({})).toEqual({})
    expect(isMissingPageColumn({ code: '42703' })).toBe(true)
    expect(isMissingPageColumn({ message: 'column "page_url" does not exist' })).toBe(true)
    expect(isMissingPageColumn({ message: 'network' })).toBe(false)
    expect(personalPageUrl('p', 'c d', 'https://x/')).toBe('https://x/p/p?c=c%20d')
  })
  it('the migration adds exactly those columns and is additive', () => {
    const sql = readFileSync('supabase/migrations/20261213000000_outreach_prospect_page_link.sql', 'utf8')
    PAGE_COLUMNS.forEach((col) => expect(sql).toContain(`add column if not exists ${col}`))
    expect(sql).not.toMatch(/drop (table|column)|delete from|truncate/i)
  })
})
