import { describe, it, expect } from 'vitest'
import { validateSharedPayload, contactFieldsFrom, primaryLocation, readSharedProfile, profileSignature, SHARED_KIND } from '../../../apps/video-outreach/src/lib/outreach/review/sharedProfile.js'

const good = (over: Record<string, any> = {}) => ({
  kind: SHARED_KIND, v: 1, host: 'acme.example', website: 'https://acme.example', revision: 1, updatedAt: '2026-12-01T00:00:00.000Z',
  business: { name: 'Acme', phone: '+1 555 0100', email: 'hi@acme.example', address: '1 Main St' },
  locations: [
    { id: 'a', name: 'Austin', approved: true, address: '9 Congress Ave', city: 'Austin', phone: '+1 512 555 0111' },
    { id: 'd', name: 'Dallas', approved: true, address: '4 Elm St', city: 'Dallas', phone: '+1 214 555 0122' },
    { id: 'x', name: 'Hidden', approved: false, address: '7 Secret Rd' },
  ],
  testimonials: [
    { id: 't1', approved: true, quote: 'Great work', by: 'Jane', permission: 'granted' },
    { id: 't2', approved: true, quote: 'No permission', by: 'Bob', permission: 'unconfirmed' },
    { id: 't3', approved: true, quote: 'Google review', by: 'G', platform: 'google', permission: 'granted', platformPermission: 'unconfirmed' },
  ],
  assets: [
    { id: 'a1', approved: true, url: 'https://acme.example/logo.png', category: 'logo', rights: 'owned', isLogo: true },
    { id: 'a2', approved: true, url: 'https://acme.example/p.jpg', category: 'product', rights: 'unreviewed' },
    { id: 'a3', approved: true, url: 'http://acme.example/insecure.jpg', category: 'product', rights: 'owned' },
  ],
  offers: [], brand: { colors: [], fonts: [] },
  ...over,
})

describe('Outreach reads the shared profile', () => {
  it('keeps only approved locations, permitted quotes and rights-cleared https pictures; drops unknown keys', () => {
    const v: any = validateSharedPayload({ ...good(), secret: 'x', ownerId: 'user_a' })
    expect(v.locations.map((l: any) => l.name)).toEqual(['Austin', 'Dallas'])
    expect(v.testimonials.map((t: any) => t.id)).toEqual(['t1'])
    expect(v.assets.map((a: any) => a.url)).toEqual(['https://acme.example/logo.png'])
    expect(JSON.stringify(v)).not.toMatch(/secret|ownerId|user_a/)
  })
  it('refuses a wrong kind, a missing host and non-objects', () => {
    expect(validateSharedPayload({ ...good(), kind: 'x' })).toBeNull()
    expect(validateSharedPayload({ ...good(), website: '' })).toBeNull()
    expect(validateSharedPayload({ ...good(), v: 2 })).toBeNull()
    expect(validateSharedPayload('nope')).toBeNull()
  })
  it('the prospect city picks the primary branch; no match means none', () => {
    const v: any = validateSharedPayload(good())
    expect(primaryLocation(v, { city: 'Dallas' })?.name).toBe('Dallas')
    expect(primaryLocation(v, { city: 'Boise' })).toBeNull()
    const f: any = contactFieldsFrom(v, { city: 'Dallas' })
    expect(f).toMatchObject({ company: 'Acme', locationName: 'Dallas', phone: '+1 214 555 0122', isPrimaryBranch: true })
    expect(f.quote).toMatchObject({ text: 'Great work' })
  })
  it('never offers a destination (call to action, link, sender email)', () => {
    const f: any = contactFieldsFrom(good(), {})
    expect(Object.keys(f).filter((k) => /cta|href|sender|link/i.test(k))).toEqual([])
  })
  it('readSharedProfile asks the host for that website and refuses another business', () => {
    const asked: string[] = []
    const win: any = { __ovSharedProfile: (w: string) => { asked.push(w); return good() } }
    expect(readSharedProfile('https://www.acme.example/x', win)).toBeTruthy()
    expect(asked).toEqual(['https://www.acme.example/x'])
    expect(readSharedProfile('other.example', win)).toBeNull()
    expect(readSharedProfile('acme.example', {} as any)).toBeNull()
    expect(readSharedProfile('acme.example', { __ovSharedProfile: () => { throw new Error('boom') } } as any)).toBeNull()
  })
  it('the signature changes only when what the owner approved changes', () => {
    const a = profileSignature(validateSharedPayload(good()) as any); const b = profileSignature(validateSharedPayload(good({ revision: 1 })) as any)
    expect(a).toBe(b)
    expect(profileSignature(validateSharedPayload(good({ business: { name: 'Acme 2' } })) as any)).not.toBe(a)
  })
})
