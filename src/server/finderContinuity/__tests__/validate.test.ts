import { describe, expect, it } from 'vitest'
import { FEEDBACK_REASONS, businessProfileFromRow, validateBusinessProfile, mapRpcError, validateBusinessId, validateFeedback, validateReason, validateSavedSearch, validateUuid } from '../validate'

const good = { name: 'Tampa pizza', niche: 'restaurants-food', location: 'Tampa, FL', radiusMiles: 25, includeChains: false }

describe('validateSavedSearch', () => {
  it('accepts a good body and applies defaults', () => {
    expect(validateSavedSearch(good)).toEqual({ ok: true, value: good })
    const d = validateSavedSearch({ name: 'x', niche: 'beauty', location: 'Miami' })
    expect(d).toEqual({ ok: true, value: { name: 'x', niche: 'beauty', location: 'Miami', radiusMiles: 15, includeChains: false } })
  })
  it('trims and collapses whitespace', () => {
    const r = validateSavedSearch({ ...good, name: '  Tampa   pizza  ' })
    expect(r.ok && r.value.name).toBe('Tampa pizza')
  })
  it('rejects bad input with a specific message', () => {
    expect(validateSavedSearch(null).ok).toBe(false)
    expect(validateSavedSearch([]).ok).toBe(false)
    for (const bad of [
      { ...good, name: '' }, { ...good, name: 'a'.repeat(81) }, { ...good, name: 'bad\u0000name' }, { ...good, name: 5 },
      { ...good, niche: 'not-a-niche' }, { ...good, niche: undefined },
      { ...good, location: '' }, { ...good, location: 'x'.repeat(121) },
      { ...good, radiusMiles: 0 }, { ...good, radiusMiles: 51 }, { ...good, radiusMiles: 2.5 }, { ...good, radiusMiles: '15' },
      { ...good, includeChains: 'yes' },
    ]) expect(validateSavedSearch(bad).ok, JSON.stringify(bad)).toBe(false)
  })
})

describe('feedback validation', () => {
  it('accepts every fixed reason and rejects anything else', () => {
    for (const r of FEEDBACK_REASONS) expect(validateReason(r)).toBe(r)
    for (const bad of ['made_up', '', null, 5, undefined, 'IS_A_CHAIN']) expect(validateReason(bad as never)).toBeNull()
  })
  it('validates a feedback body, note optional and bounded', () => {
    expect(validateFeedback({ businessId: 'osm-node-1', reason: 'closed' })).toEqual({ ok: true, value: { businessId: 'osm-node-1', reason: 'closed', note: null } })
    const withNote = validateFeedback({ businessId: 'a', reason: 'other', note: ' permanently closed ' })
    expect(withNote.ok && withNote.value.note).toBe('permanently closed')
    expect(validateFeedback({ businessId: 'a', reason: 'other', note: 'x'.repeat(281) }).ok).toBe(false)
    expect(validateFeedback({ businessId: '', reason: 'other' }).ok).toBe(false)
    expect(validateFeedback({ businessId: 'a'.repeat(121), reason: 'other' }).ok).toBe(false)
    expect(validateFeedback({ businessId: 'a', reason: 'nope' }).ok).toBe(false)
    expect(validateFeedback('x').ok).toBe(false)
  })
  it('validates ids', () => {
    expect(validateBusinessId('  osm-way-9 ')).toBe('osm-way-9')
    expect(validateBusinessId('bad\nid')).toBeNull()
    expect(validateUuid('123E4567-E89B-12D3-A456-426614174000')).toBe('123e4567-e89b-12d3-a456-426614174000')
    expect(validateUuid('not-a-uuid')).toBeNull()
    expect(validateUuid(undefined)).toBeNull()
  })
})

describe('mapRpcError', () => {
  it('maps limits, bad values, auth, and everything else without leaking the raw message', () => {
    expect(mapRpcError({ code: '54000', message: 'limit of 25' })).toMatchObject({ status: 409, code: 'LIMIT_REACHED' })
    expect(mapRpcError({ code: '23514' }).status).toBe(422)
    expect(mapRpcError({ code: '22023' }).status).toBe(422)
    expect(mapRpcError({ code: '28000' }).status).toBe(401)
    const other = mapRpcError({ code: 'XX000', message: 'secret internal detail' })
    expect(other.status).toBe(502)
    expect(other.message).not.toContain('secret')
    expect(mapRpcError(null).status).toBe(502)
  })
})

describe('validateBusinessProfile', () => {
  const stamp = '2026-12-05T00:00:00.000Z'
  const src = { source_url: 'https://acme.example/p' }
  const base = { clientId: 'client-1-abc', client: { businessName: 'Acme', website: 'https://www.acme.example', audience: 'customer', evil: 'x' }, clientUpdatedAt: stamp }
  it('keeps only known client fields and derives the host', () => {
    const r = validateBusinessProfile(base)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.host).toBe('acme.example')
      expect(r.value.client).toEqual({ businessName: 'Acme', website: 'https://www.acme.example', audience: 'customer' })
      expect(r.value.savedProfile).toBeNull()
    }
  })
  it('keeps a saved palette of valid hex colours and drops anything else in it', () => {
    const r = validateBusinessProfile({ ...base, client: { ...base.client, brandColors: { primary: '#8B272D', accent: 'red; drop table', extra: '#fff' } } })
    expect(r.ok && r.value.client.brandColors).toEqual({ primary: '#8B272D' })
    const none = validateBusinessProfile({ ...base, client: { ...base.client, brandColors: { primary: 'not a colour' } } })
    expect(none.ok && 'brandColors' in none.value.client).toBe(false)
  })
  it('rejects a bad id, body, or clock', () => {
    expect(validateBusinessProfile(null).ok).toBe(false)
    expect(validateBusinessProfile({ ...base, clientId: '' }).ok).toBe(false)
    expect(validateBusinessProfile({ ...base, clientId: 'a\nb' }).ok).toBe(false)
    expect(validateBusinessProfile({ ...base, clientUpdatedAt: 'nope' }).ok).toBe(false)
    expect(validateBusinessProfile({ ...base, client: 'x' }).ok).toBe(false)
  })
  it('clamps a clock set in the future so it cannot win every later save', () => {
    const r = validateBusinessProfile({ ...base, clientUpdatedAt: '2099-01-01T00:00:00.000Z' })
    expect(r.ok && Date.parse(r.value.clientUpdatedAt) <= Date.now()).toBe(true)
  })
  it('accepts a saved profile for the same site and drops unsourced facts', () => {
    const saved = { schemaVersion: 1, savedAt: stamp, depth: 'deep', host: 'acme.example', profile: { name: 'Acme', offers: [{ text: '20% off', ...src }, { text: 'no source' }] } }
    const r = validateBusinessProfile({ ...base, savedProfile: saved })
    expect(r.ok).toBe(true)
    if (r.ok) expect((r.value.savedProfile!.profile as { offers: unknown[] }).offers).toHaveLength(1)
  })
  it('keeps the Video Pages origin marker (VP-012) but never an owner id or any other origin sent by the browser', () => {
    const saved = { schemaVersion: 1, savedAt: stamp, depth: 'deep', host: 'acme.example', profile: { name: 'Acme' } }
    const vp = validateBusinessProfile({ ...base, savedProfile: { ...saved, origin: 'video-pages', ownerId: 'user_someone' } })
    expect(vp.ok && vp.value.savedProfile!.origin).toBe('video-pages')
    expect(vp.ok && 'ownerId' in vp.value.savedProfile!).toBe(false)
    const other = validateBusinessProfile({ ...base, savedProfile: { ...saved, origin: 'something-else' } })
    expect(other.ok && 'origin' in other.value.savedProfile!).toBe(false)
  })
  it('keeps only safe photo references with a saved profile, and an empty list when that is what was sent', () => {
    const good = { id: 'a', category: 'logo', url: 'https://acme.example/l.svg', sourcePage: 'https://acme.example/' }
    const saved = { schemaVersion: 1, savedAt: stamp, depth: 'deep', host: 'acme.example', profile: { name: 'Acme' }, assets: [good, { ...good, id: 'b', url: 'http://acme.example/x.png' }, { ...good, id: 'c', category: 'nope' }] }
    const r = validateBusinessProfile({ ...base, savedProfile: saved })
    expect(r.ok && (r.value.savedProfile!.assets as unknown[]).length).toBe(1)
    const empty = validateBusinessProfile({ ...base, savedProfile: { ...saved, assets: [] } })
    expect(empty.ok && empty.value.savedProfile!.assets).toEqual([])
    const none = validateBusinessProfile({ ...base, savedProfile: { ...saved, assets: undefined } })
    expect(none.ok && 'assets' in none.value.savedProfile!).toBe(false)
  })
  it('keeps what a filtered run asked for, so it is not mistaken for a full profile after a round trip', () => {
    const saved = { schemaVersion: 1, savedAt: stamp, depth: 'complete_profile', host: 'acme.example', profile: { name: 'Acme' }, assets: [], sections: ['products', '<x>'], categories: ['product'] }
    const r = validateBusinessProfile({ ...base, savedProfile: saved })
    expect(r.ok && r.value.savedProfile!.sections).toEqual(['products'])
    expect(r.ok && r.value.savedProfile!.categories).toEqual(['product'])
    const full = validateBusinessProfile({ ...base, savedProfile: { ...saved, sections: undefined, categories: undefined } })
    expect(full.ok && 'sections' in full.value.savedProfile!).toBe(false)
  })
  it('refuses a saved profile for another site, another version, or a quick depth', () => {
    const saved = { schemaVersion: 1, savedAt: stamp, depth: 'deep', host: 'acme.example', profile: { name: 'Acme' } }
    expect(validateBusinessProfile({ ...base, savedProfile: { ...saved, host: 'other.example' } }).ok).toBe(false)
    expect(validateBusinessProfile({ ...base, savedProfile: { ...saved, schemaVersion: 9 } }).ok).toBe(false)
    expect(validateBusinessProfile({ ...base, savedProfile: { ...saved, depth: 'quick' } }).ok).toBe(false)
  })
  it('maps a stored row to the browser shape', () => {
    const out = businessProfileFromRow({ client_id: 'c1', host: 'acme.example', client: { a: 1 }, saved_profile: null, client_updated_at: stamp })
    expect(out).toEqual({ clientId: 'c1', host: 'acme.example', client: { a: 1 }, savedProfile: null, clientUpdatedAt: stamp })
  })
})
