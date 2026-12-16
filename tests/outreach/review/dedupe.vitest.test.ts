import { describe, it, expect } from 'vitest'
import { normalizeDomain, businessKey, contactKey } from '../../../apps/video-outreach/src/lib/outreach/review/business.js'
import { findDuplicates, mergeProspects, skipProspects, describeDuplicate } from '../../../apps/video-outreach/src/lib/outreach/review/dedupe.js'
import { knownFromLibrary, knownFromRegistry } from '../../../apps/video-outreach/src/lib/outreach/review/registry.js'

const c = (id: string, o: Record<string, string> = {}) => ({ id, firstName: 'A', lastName: id, email: `${id}@x.example`, company: 'Acme', website: '', address: '', ...o })

describe('business identity', () => {
  it('normalizes the domain: scheme, www, case, path and port do not matter', () => {
    for (const w of ['acme.com', 'https://www.Acme.com/about?x=1', 'HTTP://ACME.COM:8080/', 'www.acme.com']) expect(normalizeDomain(w)).toBe('acme.com')
  })
  it('refuses social pages, private hosts and junk', () => {
    for (const w of ['https://facebook.com/acme', 'instagram.com/acme', 'http://localhost', 'http://192.168.1.4', '', 'not a url']) expect(normalizeDomain(w)).toBe('')
  })
  it('keys by domain, else by name AND address (never name alone)', () => {
    expect(businessKey(c('1', { website: 'https://www.acme.com' }))).toBe('d:acme.com')
    expect(businessKey(c('1', { address: '1 Main St.' }))).toBe('n:acme|1 main st')
    expect(businessKey(c('1', { company: 'Acme' }))).toBe('')
    expect(businessKey(c('1', { company: '', address: '1 Main St' }))).toBe('')
  })
  it('keys a person by email, else name and company, else the id', () => {
    expect(contactKey(c('1', { email: 'Mike@X.com' }))).toBe('e:mike@x.com')
    expect(contactKey({ id: 'z', firstName: 'Mike', lastName: 'R', company: 'Acme' })).toBe('n:mike r|acme')
    expect(contactKey({ id: 'z' })).toBe('id:z')
  })
})

describe('finding duplicate businesses', () => {
  it('flags two prospects on one website inside the draft, and not unrelated ones', () => {
    const g = findDuplicates({ contacts: [c('1', { website: 'acme.com' }), c('2', { website: 'https://www.acme.com/x' }), c('3', { website: 'other.com' })] })
    expect(g).toHaveLength(1)
    expect(g[0]).toMatchObject({ key: 'd:acme.com', reason: 'same website', within: ['1', '2'], elsewhere: [], dismissed: false })
  })
  it('uses name + address when there is no site, and does not flag name alone', () => {
    const same = findDuplicates({ contacts: [c('1', { address: '1 Main St' }), c('2', { address: '1  main st.' })] })
    expect(same[0]).toMatchObject({ reason: 'same name and address', within: ['1', '2'] })
    expect(findDuplicates({ contacts: [c('1'), c('2')] })).toEqual([])
    expect(findDuplicates({ contacts: [c('1', { address: '1 Main St' }), c('2', { address: '9 Other Rd' })] })).toEqual([])
  })
  it('finds a business already in a saved campaign or the account registry', () => {
    const lib = knownFromLibrary([{ id: 'v1', name: 'November', contacts: [c('9', { website: 'acme.com' })] }, { id: 'v2', name: 'This one', contacts: [c('8', { website: 'acme.com' })] }], { exceptCampaignId: 'v2' })
    expect(lib).toHaveLength(1)
    const g = findDuplicates({ contacts: [c('1', { website: 'acme.com' })], known: [...lib, ...knownFromRegistry({ 'd:acme.com': { businessKey: 'd:acme.com', name: 'Acme Inc', seenIn: [{ campaignKey: 'old' }] } }, { exceptCampaignKey: 'now' })] })
    expect(g).toHaveLength(1)
    expect(g[0].within).toEqual([])
    expect(g[0].elsewhere.map((e) => e.source).sort()).toEqual(['account', 'campaign'])
    expect(describeDuplicate(g[0], [c('1')])).toMatch(/already in November and 1 more/)
  })
  it('a business seen only in THIS campaign is not "already saved"', () => {
    const reg = { 'd:acme.com': { businessKey: 'd:acme.com', name: 'Acme', seenIn: [{ campaignKey: 'now' }] } }
    expect(findDuplicates({ contacts: [c('1', { website: 'acme.com' })], known: knownFromRegistry(reg, { exceptCampaignKey: 'now' }) })).toEqual([])
    expect(findDuplicates({ contacts: [c('1', { website: 'acme.com' })], known: knownFromRegistry(reg, { exceptCampaignKey: 'other' }) })).toHaveLength(1)
  })
  it('does not call a business a duplicate of an unrelated known one, and counts a source once', () => {
    const known = [{ source: 'campaign', sourceId: 'v1', sourceName: 'A', contacts: [c('9', { website: 'acme.com' }), c('10', { website: 'acme.com' })] }]
    const g = findDuplicates({ contacts: [c('1', { website: 'acme.com' }), c('2', { website: 'zzz.com' })], known })
    expect(g).toHaveLength(1); expect(g[0].elsewhere).toHaveLength(1)
  })
  it('marks a dismissed group (non-blocking: it stays listed, flagged)', () => {
    const g = findDuplicates({ contacts: [c('1', { website: 'acme.com' }), c('2', { website: 'acme.com' })], dismissed: ['d:acme.com'] })
    expect(g[0].dismissed).toBe(true)
  })
})

describe('merge and skip', () => {
  it('merges into the first prospect, filling only its EMPTY fields, and reports who was removed', () => {
    const list = [c('1', { website: 'acme.com', jobTitle: '' }), c('2', { website: 'acme.com', jobTitle: 'CEO', company: 'Other name', address: '1 Main' }), c('3', { website: 'acme.com' })]
    const r = mergeProspects(list, ['1', '2'])
    expect(r.keptId).toBe('1'); expect(r.removedIds).toEqual(['2'])
    expect(r.contacts.map((x) => x.id)).toEqual(['1', '3'])
    expect(r.contacts[0]).toMatchObject({ jobTitle: 'CEO', address: '1 Main', company: 'Acme', email: '1@x.example' })
  })
  it('does nothing with fewer than two real prospects, and never mutates its input', () => {
    const list = [c('1')]; const copy = JSON.stringify(list)
    expect(mergeProspects(list, ['1', 'nope'])).toMatchObject({ removedIds: [] })
    mergeProspects([c('1'), c('2')], ['1', '2']); expect(JSON.stringify(list)).toBe(copy)
  })
  it('skips (removes) the chosen prospects only', () => {
    const r = skipProspects([c('1'), c('2'), c('3')], ['2'])
    expect(r.contacts.map((x) => x.id)).toEqual(['1', '3']); expect(r.removedIds).toEqual(['2'])
  })
})
