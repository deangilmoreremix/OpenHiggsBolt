import { describe, it, expect } from 'vitest'
import { entryFromContext, withSavedBusinesses, savedFor, hostGetters } from '../../../apps/video-outreach/src/lib/outreach/review/savedBusiness.js'
import { recordBusiness, seedFromBusiness, factsOf } from '../../../apps/video-outreach/src/lib/outreach/review/registry.js'
import { cacheSatisfies, validateProfile } from '../../../apps/video-outreach/src/lib/outreach/research/profile.js'
import { createResearchStore } from '../../../apps/video-outreach/src/lib/outreach/research/store.js'

const NOW = Date.parse('2026-12-12T12:00:00Z')
const ctx = (o: any = {}) => ({ host: 'acme.com', website: 'https://acme.com/', fields: { my_company: 'Acme Plumbing', my_phone: '+1 555 010 2030', my_email: 'hi@acme.com' }, brand: { colors: ['#112233'], logoUrl: 'https://acme.com/logo.png', tagline: 'Fast fixes' }, offers: [], freshness: '', savedAt: '2026-12-10T12:00:00Z', stale: false, deviceLocal: false, ...o })
const memStorage = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, removeItem: (k: string) => { m.delete(k) } } }

describe('saved business -> research entry', () => {
  it('builds a valid quick-depth profile with provenance on every fact', () => {
    const e = entryFromContext(ctx())!
    expect(e.depth).toBe('quick'); expect(e.fromSavedProfile).toBe(true)
    expect(validateProfile(e.profile)).toEqual([])
    expect(e.profile.businessName.value).toBe('Acme Plumbing')
    expect(e.profile.brand.logos[0].value).toBe('https://acme.com/logo.png')
    expect(e.profile.coverage).toMatchObject({ incomplete: true, known: false })
  })
  it('satisfies a Quick request when fresh, never a deeper one, and is not used once stale', () => {
    const e = entryFromContext(ctx())!
    expect(cacheSatisfies(e, { website: 'https://www.acme.com', depth: 'quick' }, { now: NOW }).ok).toBe(true)
    expect(cacheSatisfies(e, { website: 'acme.com', depth: 'deep' }, { now: NOW }).ok).toBe(false)
    expect(cacheSatisfies(e, { website: 'acme.com', depth: 'quick' }, { now: NOW + 30 * 86400000 }).ok).toBe(false)
    expect(cacheSatisfies(e, { website: 'other.com', depth: 'quick' }, { now: NOW }).ok).toBe(false)
  })
  it('refuses device-local profiles (they may belong to another account), missing dates, empty and unsafe ones', () => {
    expect(entryFromContext(ctx({ deviceLocal: true }))).toBeNull()
    expect(entryFromContext(ctx({ savedAt: '' }))).toBeNull()
    expect(entryFromContext(ctx({ website: 'http://localhost/' }))).toBeNull()
    expect(entryFromContext(ctx({ fields: {}, brand: { colors: [], logoUrl: '', tagline: '' } }))).toBeNull()
    expect(entryFromContext(null)).toBeNull()
    const e = entryFromContext(ctx({ brand: { colors: [], logoUrl: 'javascript:alert(1)', tagline: '' } }))!
    expect(e.profile.brand.logos).toEqual([])
  })
})

describe('research once: the store answers from the saved business', () => {
  it('uses the saved profile when nothing is stored, and the researched result when it is deeper or newer', () => {
    const store = withSavedBusinesses(createResearchStore(memStorage()), (id: string) => (id === 'acme.com' ? ctx() : null))
    expect(store.get('acme.com')?.fromSavedProfile).toBe(true)
    expect(store.get('other.com')).toBeNull()
    const deep = { website: 'https://acme.com', depth: 'deep', categories: [], fetchedAt: '2026-12-01T00:00:00Z', profile: {} }
    store.set('acme.com', deep)
    expect(store.get('acme.com')).toEqual(deep)
  })
  it('asks the host every time, so a different signed-in user never sees the previous one\'s profile', () => {
    let current: any = ctx()
    const store = withSavedBusinesses(createResearchStore(memStorage()), () => current)
    expect(store.get('acme.com')).toBeTruthy()
    current = null
    expect(store.get('acme.com')).toBeNull()
  })
  it('survives a host getter that throws', () => {
    const store = withSavedBusinesses(createResearchStore(memStorage()), () => { throw new Error('host gone') })
    expect(store.get('acme.com')).toBeNull()
  })
  it('lists which prospects have a saved business', () => {
    const r = savedFor([{ id: '1', website: 'https://www.acme.com/x' }, { id: '2', website: '' }, { id: '3', website: 'zzz.com' }], (h: string) => (h === 'acme.com' ? ctx() : null))
    expect(r).toEqual({ '1': { host: 'acme.com', stale: false } })
  })
  it('finds the host getters on this window or its parent only', () => {
    const one = () => null
    expect(hostGetters({ __ovSavedBusiness: one } as any)).toBeTruthy()
    const parent = { __ovSavedBusiness: one }; expect(hostGetters({ parent } as any)).toBeTruthy()
    expect(hostGetters({} as any)).toBeNull(); expect(hostGetters(undefined as any)).toBeNull()
  })
})

describe('business registry (one reusable approved profile per business)', () => {
  const contact = { id: '1', company: 'Acme', website: 'https://www.acme.com' }
  const rec = { snapshot: { ref: 'acme.com', at: 't1' }, approved: { city: 'Leeds', approvedAt: 'x' }, overrides: { service: 'Drains', branch: '2', 'slot:logo': 'u' } }
  it('records only the owner\'s decisions, not timestamps, branch picks or picture slots', () => {
    expect(factsOf(rec)).toEqual({ approved: { city: 'Leeds' }, overrides: { service: 'Drains' } })
  })
  it('starts a business once, bumps the revision only when decisions change, and tracks where it was seen', () => {
    const a = recordBusiness({}, contact, rec, { campaignKey: 'c1', campaignName: 'Nov', now: 'n1' })
    expect(a['d:acme.com']).toMatchObject({ rev: 1, domain: 'acme.com', profileRevision: 'acme.com@t1' })
    const same = recordBusiness(a, contact, rec, { campaignKey: 'c1', campaignName: 'Nov', now: 'n2' })
    expect(same).toBe(a)
    const other = recordBusiness(a, contact, rec, { campaignKey: 'c2', campaignName: 'Dec', now: 'n3' })
    expect(other['d:acme.com'].rev).toBe(1); expect(other['d:acme.com'].seenIn.map((s: any) => s.campaignKey)).toEqual(['c1', 'c2'])
    const edited = recordBusiness(other, contact, { ...rec, overrides: { service: 'Boilers' } }, { campaignKey: 'c2', now: 'n4' })
    expect(edited['d:acme.com'].rev).toBe(2)
  })
  it('records nothing for a prospect with no business identity or nothing decided', () => {
    expect(recordBusiness({}, { id: '1', company: 'Acme' }, rec)).toEqual({})
    expect(recordBusiness({}, contact, { snapshot: { ref: 'acme.com', at: 't1' } })).toEqual({})
  })
  it('seeds a new prospect from the business without replacing anything it already has', () => {
    const biz = recordBusiness({}, contact, rec)['d:acme.com']
    const r = seedFromBusiness({ approved: { city: 'York' }, overrides: { service: '' } }, biz)
    expect(r.rec.approved).toEqual({ city: 'York' })
    expect(r.rec.overrides).toEqual({ service: 'Drains' }); expect(r.applied).toEqual(['service'])
    expect(seedFromBusiness(null as any, biz).applied).toEqual([])
  })
})
