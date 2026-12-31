import { describe, it, expect } from 'vitest'
import { approve, override, revoke, statusOf } from '../../../apps/video-outreach/src/lib/outreach/review/approvals.js'
import { AUTO_NOTE, ownerFactsOf, approveFactsFromResearch } from '../../../apps/video-outreach/src/lib/outreach/review/researchFacts.js'

const NOW = '2026-12-31T10:00:00.000Z'
const ctx = (over: Record<string, any> = {}) => ({ present: true, revision: 'acme.com@r1', fingerprint: 'f1', ...over })
const typed = { overrides: { businessName: 'Stone Bakery' }, approved: {} }

describe('ownerFactsOf: only what the owner approved or typed counts', () => {
  it('is false for nothing, for an approval stamp alone, and for empty values', () => {
    expect(ownerFactsOf(undefined)).toBe(false)
    expect(ownerFactsOf({ approved: {}, overrides: {} })).toBe(false)
    expect(ownerFactsOf({ approved: { approvedAt: NOW }, overrides: {} })).toBe(false)
    expect(ownerFactsOf({ approved: { vars: { a: '' }, testimonialPermission: false }, overrides: { city: '  ' } })).toBe(false)
  })
  it('is true for a typed value, an approved value and a nested approved value', () => {
    expect(ownerFactsOf(typed)).toBe(true)
    expect(ownerFactsOf({ approved: { service: 'Cakes' } })).toBe(true)
    expect(ownerFactsOf({ approved: { vars: { discount: '10%' } } })).toBe(true)
  })
})

describe('approveFactsFromResearch', () => {
  it('approves Business facts once the owner typed or approved something in Research, and says so', () => {
    const r = approveFactsFromResearch({}, 'p1', ctx(), typed, { now: NOW, businessKey: 'b1' })
    expect(r.changed).toBe(true)
    const item = r.reviews.p1.items.facts
    expect(item.decision).toBe('approved'); expect(item.note).toBe(AUTO_NOTE); expect(item.profileRevision).toBe('acme.com@r1')
    expect(statusOf(item, ctx())).toBe('approved')
    expect(r.reviews.p1.businessKey).toBe('b1')
  })
  it('does nothing when research only found something: a found profile is not the owner\'s approval', () => {
    const r = approveFactsFromResearch({}, 'p1', ctx(), { approved: {}, overrides: {}, snapshot: { at: 't1' } }, { now: NOW })
    expect(r.changed).toBe(false); expect(r.reviews).toEqual({})
  })
  it('does nothing when the facts are missing (that needs a reason, an override)', () => {
    expect(approveFactsFromResearch({}, 'p1', ctx({ present: false }), typed, { now: NOW }).changed).toBe(false)
  })
  it('leaves a manual approval and a manual override exactly as they are', () => {
    const a = approve({}, 'p1', 'facts', ctx(), { now: NOW, note: 'Checked the site' }).reviews
    const r1 = approveFactsFromResearch(a, 'p1', ctx(), typed, { now: NOW }); expect(r1.changed).toBe(false); expect(r1.reviews).toBe(a)
    const o = override({}, 'p1', 'facts', ctx({ present: false }), { now: NOW, reason: 'Sole trader, no site' }).reviews
    expect(approveFactsFromResearch(o, 'p1', ctx({ present: false }), typed, { now: NOW }).changed).toBe(false)
  })
  it('does not undo a decision the owner took back', () => {
    const auto = approveFactsFromResearch({}, 'p1', ctx(), typed, { now: NOW }).reviews
    const back = revoke(auto, 'p1', 'facts', { now: NOW })
    expect(statusOf(back.p1.items.facts, ctx())).toBe('needs_review')
    expect(approveFactsFromResearch(back, 'p1', ctx(), typed, { now: NOW }).changed).toBe(false)
  })
  it('keeps its own approval up to date when only what the owner typed changed', () => {
    const auto = approveFactsFromResearch({}, 'p1', ctx(), typed, { now: NOW }).reviews
    expect(statusOf(auto.p1.items.facts, ctx({ fingerprint: 'f2' }))).toBe('needs_review')
    const r = approveFactsFromResearch(auto, 'p1', ctx({ fingerprint: 'f2' }), { overrides: { businessName: 'Stone Bakery', city: 'Leeds' } }, { now: NOW })
    expect(r.changed).toBe(true); expect(statusOf(r.reviews.p1.items.facts, ctx({ fingerprint: 'f2' }))).toBe('approved')
    expect(r.reviews.p1.items.facts.history.length).toBe(1)
  })
  it('does not skip the second look when the research was refreshed', () => {
    const auto = approveFactsFromResearch({}, 'p1', ctx(), typed, { now: NOW }).reviews
    const refreshed = ctx({ revision: 'acme.com@r2', fingerprint: 'f2' })
    const r = approveFactsFromResearch(auto, 'p1', refreshed, typed, { now: NOW })
    expect(r.changed).toBe(false); expect(statusOf(auto.p1.items.facts, refreshed)).toBe('needs_review')
  })
  it('does not refresh a manual approval that went stale', () => {
    const manual = approve({}, 'p1', 'facts', ctx(), { now: NOW, note: 'Checked the site' }).reviews
    const r = approveFactsFromResearch(manual, 'p1', ctx({ fingerprint: 'f2' }), typed, { now: NOW })
    expect(r.changed).toBe(false); expect(statusOf(manual.p1.items.facts, ctx({ fingerprint: 'f2' }))).toBe('needs_review')
  })
  it('is idempotent: a second pass changes nothing', () => {
    const once = approveFactsFromResearch({}, 'p1', ctx(), typed, { now: NOW })
    const twice = approveFactsFromResearch(once.reviews, 'p1', ctx(), typed, { now: NOW })
    expect(twice.changed).toBe(false); expect(twice.reviews).toBe(once.reviews)
  })
  it('only touches Business facts, and only for that prospect', () => {
    const r = approveFactsFromResearch({}, 'p1', ctx(), typed, { now: NOW }).reviews
    expect(Object.keys(r)).toEqual(['p1']); expect(Object.keys(r.p1.items)).toEqual(['facts'])
  })
})
