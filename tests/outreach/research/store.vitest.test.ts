import { describe, it, expect } from 'vitest'
import { createResearchStore, STORE_KEY, MAX_ENTRIES, MAX_BYTES, utf8Length } from '../../../apps/video-outreach/src/lib/outreach/research/store.js'
import { registerTokenSource, contactValues, defaultDraft, loadDraft, fillTemplate } from '../../../apps/video-outreach/src/lib/outreach/draft.js'
import { needsResearchAgain } from '../../../apps/video-outreach/src/lib/outreach/research/state.js'
import { researchValues } from '../../../apps/video-outreach/src/lib/outreach/research/personalize.js'

const memory = (initial: Record<string, string> = {}) => { const m = { ...initial }; return { m, getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = v }, removeItem: (k: string) => { delete m[k] } } }

describe('shared research store', () => {
  it('keeps one public result per business and reloads it', () => {
    const s = memory(); const a = createResearchStore(s as never)
    a.set('acme.example', { fetchedAt: '2026-12-01T00:00:00.000Z', profile: { n: 1 } })
    expect(createResearchStore(s as never).get('acme.example')).toMatchObject({ profile: { n: 1 } })
    expect(createResearchStore(s as never).get('nope.example')).toBeNull()
  })
  it('keeps the newest entries within the limit', () => {
    const s = memory(); const st = createResearchStore(s as never)
    for (let i = 0; i < MAX_ENTRIES + 10; i++) st.set(`s${i}.example`, { fetchedAt: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString() })
    expect(st.keys()).toHaveLength(MAX_ENTRIES); expect(st.get('s0.example')).toBeNull(); expect(st.get(`s${MAX_ENTRIES + 9}.example`)).not.toBeNull()
  })
  const at = (i: number) => new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString()
  it('holds the largest campaign tier (500), not 60, and drops the oldest only beyond it', () => {
    expect(MAX_ENTRIES).toBeGreaterThanOrEqual(500)
    const s = memory(); const st = createResearchStore(s as never)
    for (let i = 0; i < 100; i++) st.set(`s${i}.example`, { fetchedAt: at(i), profile: { n: i } })
    expect(st.keys()).toHaveLength(100); expect(st.get('s0.example')).not.toBeNull() // 100 businesses (a 100-contact campaign) all stay
    for (let i = 100; i < 500; i++) st.set(`s${i}.example`, { fetchedAt: at(i), profile: { n: i } })
    expect(st.keys()).toHaveLength(500); expect(st.get('s0.example')).not.toBeNull()
    for (let i = 500; i < 510; i++) st.set(`s${i}.example`, { fetchedAt: at(i), profile: { n: i } })
    expect(st.keys()).toHaveLength(500); expect(st.get('s0.example')).toBeNull(); expect(st.get('s9.example')).toBeNull(); expect(st.get('s10.example')).not.toBeNull(); expect(st.get('s509.example')).not.toBeNull()
    expect(JSON.parse(s.m[STORE_KEY])).toHaveProperty('s509.example') // and it is what reaches storage
  })
  it('never drops a business the current campaign uses before one it does not', () => {
    const st = createResearchStore(memory() as never)
    const mine = Array.from({ length: 10 }, (_, i) => `s${i}.example`) // the OLDEST ten
    st.protect(() => mine)
    for (let i = 0; i < MAX_ENTRIES + 30; i++) st.set(`s${i}.example`, { fetchedAt: at(i) })
    expect(st.keys()).toHaveLength(MAX_ENTRIES)
    for (const k of mine) expect(st.get(k)).not.toBeNull()
    expect(st.get('s10.example')).toBeNull(); expect(st.get('s39.example')).toBeNull(); expect(st.get('s40.example')).not.toBeNull()
  })
  it('protects a list too, and a failing source protects nothing', () => {
    const a = createResearchStore(memory() as never); a.protect(['s0.example'])
    for (let i = 0; i < MAX_ENTRIES + 5; i++) a.set(`s${i}.example`, { fetchedAt: at(i) })
    expect(a.get('s0.example')).not.toBeNull(); expect(a.get('s1.example')).toBeNull()
    const b = createResearchStore(memory() as never); b.protect(() => { throw new Error('boom') })
    for (let i = 0; i < MAX_ENTRIES + 5; i++) b.set(`s${i}.example`, { fetchedAt: at(i) })
    expect(b.keys()).toHaveLength(MAX_ENTRIES); expect(b.get('s0.example')).toBeNull()
  })
  it('stays within the byte budget: big entries push the oldest out, unprotected first', () => {
    const s = memory(); const st = createResearchStore(s as never)
    const big = (i: number) => ({ fetchedAt: at(i), profile: { pad: 'x'.repeat(100_000) } }) // 100 KB each: about 30 fit
    st.protect(() => ['s0.example'])
    for (let i = 0; i < 60; i++) st.set(`s${i}.example`, big(i))
    expect(utf8Length(s.m[STORE_KEY])).toBeLessThanOrEqual(MAX_BYTES)
    expect(st.keys().length).toBeGreaterThan(20); expect(st.keys().length).toBeLessThan(40)
    expect(st.get('s0.example')).not.toBeNull(); expect(st.get('s1.example')).toBeNull(); expect(st.get('s59.example')).not.toBeNull()
  })
  it('if the campaign alone is over the budget, it drops the oldest of its own rather than overflow or throw', () => {
    const s = memory(); const st = createResearchStore(s as never)
    const keys = Array.from({ length: 40 }, (_, i) => `s${i}.example`); st.protect(keys)
    for (let i = 0; i < 40; i++) st.set(keys[i], { fetchedAt: at(i), profile: { pad: 'x'.repeat(100_000) } })
    expect(utf8Length(s.m[STORE_KEY])).toBeLessThanOrEqual(MAX_BYTES); expect(st.get('s39.example')).not.toBeNull(); expect(st.get('s0.example')).toBeNull()
  })
  it('counts real UTF-8 bytes, not characters', () => {
    expect(utf8Length('abc')).toBe(3); expect(utf8Length('é')).toBe(2); expect(utf8Length('€')).toBe(3); expect(utf8Length('😀')).toBe(4)
    expect(MAX_BYTES).toBe(2_500_000)
    const s = memory(); const st = createResearchStore(s as never)
    for (let i = 0; i < 30; i++) st.set(`s${i}.example`, { fetchedAt: at(i), profile: { pad: '€'.repeat(100_000) } }) // 300 KB in bytes, 100 K characters
    expect(utf8Length(s.m[STORE_KEY])).toBeLessThanOrEqual(MAX_BYTES); expect(st.keys().length).toBeLessThanOrEqual(8)
  })
  it('skips an entry that does not fit instead of stopping there, and always keeps the newest', () => {
    const s = memory(); const st = createResearchStore(s as never)
    st.set('a.example', { fetchedAt: at(1), profile: { pad: 'x'.repeat(1_000_000) } })
    st.set('b.example', { fetchedAt: at(2), profile: { pad: 'x'.repeat(1_000_000) } })
    st.set('c.example', { fetchedAt: at(3), profile: { pad: 'x'.repeat(1_000_000) } }) // a, b, c cannot all fit: the oldest goes
    expect(st.keys().sort()).toEqual(['b.example', 'c.example'])
    st.protect(() => ['b.example'])
    st.set('d.example', { fetchedAt: at(4), profile: { pad: 'x'.repeat(1_400_000) } }) // too big beside b: b (protected) stays, d (just written) stays, c is skipped
    st.set('e.example', { fetchedAt: at(5), profile: { pad: 'tiny' } }) // small: fits after the big ones
    expect(st.get('e.example')).not.toBeNull(); expect(st.get('d.example')).not.toBeNull(); expect(st.get('b.example')).not.toBeNull()
    const big = createResearchStore(memory() as never)
    big.set('huge.example', { fetchedAt: at(1), profile: { pad: 'x'.repeat(3_000_000) } }) // alone over the budget: still kept (the newest)
    expect(big.get('huge.example')).not.toBeNull()
  })
  it('the entry just written is kept even when the campaign\'s protected entries fill the budget', () => {
    const st = createResearchStore(memory() as never)
    const mine = Array.from({ length: 30 }, (_, i) => `s${i}.example`); st.protect(() => mine)
    for (let i = 0; i < 30; i++) st.set(mine[i], { fetchedAt: at(i), profile: { pad: 'x'.repeat(100_000) } })
    st.set('new.example', { fetchedAt: at(100), profile: { pad: 'x'.repeat(100_000) } }) // a first-time scan, not yet protected
    expect(st.get('new.example')).not.toBeNull()
    st.set('newer.example', { fetchedAt: at(101), profile: { pad: 'x'.repeat(100_000) } }); expect(st.get('newer.example')).not.toBeNull()
  })
  it('full or blocked storage still works for this session with a protected list', () => {
    const full = { getItem: () => null, setItem: () => { throw new Error('quota') }, removeItem: () => { throw new Error('blocked') } }
    const st = createResearchStore(full as never); st.protect(() => ['a'])
    expect(() => st.set('a', { fetchedAt: 't' })).not.toThrow(); expect(st.get('a')).toMatchObject({ fetchedAt: 't' }); expect(st.stats().entries).toBe(1)
  })
  it('a record that says complete is not "done" when its stored profile is gone', () => {
    expect(needsResearchAgain({ status: 'complete' }, false)).toBe(true); expect(needsResearchAgain({ status: 'partial' }, false)).toBe(true)
    expect(needsResearchAgain({ status: 'complete' }, true)).toBe(false)
    for (const status of ['queued', 'running', 'failed', 'cancelled', 'resumable', 'blocked']) expect(needsResearchAgain({ status }, false)).toBe(false) // those already say what is wrong
    expect(needsResearchAgain(undefined, false)).toBe(false)
  })
  it('survives corrupt, blocked and full storage without throwing', () => {
    expect(createResearchStore(memory({ [STORE_KEY]: '{not json' }) as never).get('x')).toBeNull()
    expect(createResearchStore(memory({ [STORE_KEY]: '[1,2]' }) as never).keys()).toEqual([])
    const full = { getItem: () => null, setItem: () => { throw new Error('quota') }, removeItem: () => { throw new Error('blocked') } }
    const st = createResearchStore(full as never)
    expect(() => st.set('a', { fetchedAt: 't' })).not.toThrow()
    expect(st.get('a')).toMatchObject({ fetchedAt: 't' }) // a failed write still leaves it usable in this session
    expect(() => st.clear()).not.toThrow(); expect(st.get('a')).toBeNull()
    expect(createResearchStore(null as never).get('a')).toBeNull()
  })
})

describe('approved research reaches the {{tokens}}', () => {
  const contact = { id: '1', firstName: 'Sam', company: 'Acme', website: 'https://acme.example' }
  it('with no source registered the values are exactly the contact’s own', () => {
    registerTokenSource(null)
    expect(contactValues(contact)).toMatchObject({ firstname: 'Sam', company: 'Acme' }); expect(contactValues(contact)).not.toHaveProperty('product')
  })
  it('adds approved facts, never overrides what the contact already has, and ignores a failing source', () => {
    registerTokenSource(() => ({ product: 'water heaters', company: 'WRONG Co' }))
    expect(contactValues(contact)).toMatchObject({ firstname: 'Sam', company: 'Acme', product: 'water heaters' })
    expect(fillTemplate('Hi {{firstname}}, about {{product}} at {{company}}', contactValues(contact), {})).toBe('Hi Sam, about water heaters at Acme')
    expect(contactValues({ ...contact, company: '' }).company).toBe('WRONG Co') // an empty contact field may be filled by an approved fact
    registerTokenSource(() => { throw new Error('boom') })
    expect(contactValues(contact)).toMatchObject({ firstname: 'Sam', company: 'Acme' })
    registerTokenSource(null)
  })
  it('the spoken greeting and the written text come from the same values', () => {
    const rec = { approved: { product: 'water heaters' }, overrides: {} }
    registerTokenSource(() => researchValues(rec).values)
    const t = 'Hi {{firstname}}, I noticed {{product}}.'
    expect(fillTemplate(t, contactValues(contact), {})).toBe('Hi Sam, I noticed water heaters.')
    registerTokenSource(null)
  })
  it('a saved draft keeps its research records, and an old draft loads with none', () => {
    const d = { ...defaultDraft(), research: { 1: { status: 'complete', overrides: { a: 'b' } } } }
    const mem = memory({ 'outreach-draft-v1': JSON.stringify(d) })
    expect(loadDraft(mem as never).research).toEqual({ 1: { status: 'complete', overrides: { a: 'b' } } })
    const old = { ...d }; delete (old as Record<string, unknown>).research
    expect(loadDraft(memory({ 'outreach-draft-v1': JSON.stringify(old) }) as never).research).toEqual({})
    expect(loadDraft(memory({ 'outreach-draft-v1': JSON.stringify({ ...d, research: [1] }) }) as never).research).toEqual({})
  })
})
