import { describe, it, expect } from 'vitest'
import { rejectVar, revokeVar, approveVar } from '../../../apps/video-outreach/src/lib/outreach/research/approvedVars.js'
import { approve as approveResearch, setOverride } from '../../../apps/video-outreach/src/lib/outreach/research/state.js'
import { approve, override, revoke, statusOf } from '../../../apps/video-outreach/src/lib/outreach/review/approvals.js'
import { AUTO_NOTE, ownerFactsOf, approveFactsFromResearch } from '../../../apps/video-outreach/src/lib/outreach/review/researchFacts.js'

const NOW = '2026-12-31T10:00:00.000Z'
const ctx = (over: Record<string, any> = {}) => ({ present: true, revision: 'acme.com@r1', fingerprint: 'f1', ...over })
const typed = { overrides: { businessName: 'Stone Bakery' }, approved: {}, factsRevision: { businessName: 'acme.com@r1' } }

describe('ownerFactsOf: only what the owner approved or typed counts', () => {
  it('is false for nothing, for an approval stamp alone, and for empty values', () => {
    expect(ownerFactsOf(undefined)).toBe(false)
    expect(ownerFactsOf({ approved: {}, overrides: {} })).toBe(false)
    expect(ownerFactsOf({ approved: { approvedAt: NOW }, overrides: {} })).toBe(false)
    expect(ownerFactsOf({ approved: { vars: { a: '' }, testimonialPermission: false }, overrides: { businessName: '  ' } })).toBe(false)
  })
  it('is true for a typed value, an approved value and a nested approved value', () => {
    expect(ownerFactsOf(typed)).toBe(true)
    expect(ownerFactsOf({ approved: { service: 'Cakes' } })).toBe(true)
    expect(ownerFactsOf({ approved: { vars: { discount: { decision: 'approved', value: '10%' } } } })).toBe(true)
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
    const r = approveFactsFromResearch(auto, 'p1', ctx({ fingerprint: 'f2' }), { overrides: { businessName: 'Stone Bakery', city: 'Leeds' }, factsRevision: { businessName: 'acme.com@r1' } }, { now: NOW })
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

const REC = { id: 'c1', identity: 'acme.com', snapshot: { ref: 'acme.com', at: 'r1' }, approved: {}, overrides: {} }
const recs = (r: any) => ({ c1: r }) as any

describe('which Research decisions count', () => {
  it('a rejected or revoked business variable is not an approval', () => {
    const rej = rejectVar(recs(REC), 'c1', 'price', { value: '$10', typed: true }, { now: NOW })
    expect(rej.ok).toBe(true); expect(ownerFactsOf(rej.research.c1)).toBe(false)
    expect(approveFactsFromResearch({}, 'p1', ctx(), rej.research.c1, { now: NOW }).changed).toBe(false)
    const ok = approveVar(recs(REC), 'c1', 'price', { value: '$10', typed: true }, { now: NOW })
    expect(ownerFactsOf(ok.research.c1)).toBe(true)
    const back = revokeVar(ok.research, 'c1', 'price', { now: NOW })
    expect(back.ok).toBe(true); expect(ownerFactsOf(back.research.c1)).toBe(false)
    expect(approveFactsFromResearch({}, 'p1', ctx(), back.research.c1, { now: NOW }).changed).toBe(false)
  })
  it('an approved variable decided against this profile revision approves; one from an earlier profile does not', () => {
    const ok = approveVar(recs(REC), 'c1', 'price', { value: '$10', typed: true }, { now: NOW }).research.c1
    expect(approveFactsFromResearch({}, 'p1', ctx(), ok, { now: NOW }).changed).toBe(true)
    expect(approveFactsFromResearch({}, 'p1', ctx({ revision: 'acme.com@r2' }), ok, { now: NOW }).changed).toBe(false)
  })
  it('presentation settings are not business facts', () => {
    for (const overrides of [{ font: 'Arial' }, { thumbImage: 'https://x.example/a.png' }, { color: '#0a5cff', tone: 'Friendly', slogan: 'Fresh' }]) {
      expect(ownerFactsOf({ ...REC, overrides, factsRevision: { font: 'acme.com@r1' } })).toBe(false)
      expect(approveFactsFromResearch({}, 'p1', ctx(), { ...REC, overrides, factsRevision: { font: 'acme.com@r1' } }, { now: NOW }).changed).toBe(false)
    }
  })
  it('every business fact the page maker reads counts', () => {
    for (const k of ['businessName', 'product', 'service', 'offer']) {
      expect(ownerFactsOf({ ...REC, overrides: { [k]: 'x' }, factsRevision: { [k]: 'r' } }, 'r')).toBe(true)
      expect(ownerFactsOf({ ...REC, approved: { [k]: 'x' }, factsRevision: { [k]: 'r' } }, 'r')).toBe(true)
    }
  })
})

describe('a refreshed profile with old owner values', () => {
  it('stamps the revision when the owner decides a fact, not for a font', () => {
    const a = setOverride(recs(REC), 'c1', 'businessName', 'Stone Bakery').c1
    expect(a.factsRevision).toEqual({ businessName: 'acme.com@r1' })
    const f = setOverride(recs(REC), 'c1', 'font', 'Arial').c1; expect(f.factsRevision).toBeUndefined()
    const ap = approveResearch(recs(REC), 'c1', { service: 'Cakes' }).c1; expect(ap.factsRevision).toEqual({ service: 'acme.com@r1' })
  })
  it('approving a value that an override hides does not refresh that fact\'s stamp', () => {
    const typedFirst = setOverride(recs(REC), 'c1', 'product', 'Stone loaf').c1
    expect(typedFirst.factsRevision).toEqual({ product: 'acme.com@r1' })
    const refreshed = { ...typedFirst, snapshot: { ref: 'acme.com', at: 'r2' } }
    const hidden = approveResearch({ c1: refreshed }, 'c1', { product: 'Sourdough' }).c1
    expect(hidden.approved.product).toBe('Sourdough'); expect(hidden.overrides.product).toBe('Stone loaf')
    expect(hidden.factsRevision).toEqual({ product: 'acme.com@r1' })
    expect(ownerFactsOf(hidden, 'acme.com@r2')).toBe(false)
    // A fact that no override hides is still stamped, in the same call.
    const mixed = approveResearch({ c1: refreshed }, 'c1', { product: 'Sourdough', service: 'Cakes' }).c1
    expect(mixed.factsRevision).toEqual({ product: 'acme.com@r1', service: 'acme.com@r2' })
  })
  it('does not make the FIRST approval for a profile read after the owner decided', () => {
    const decided = setOverride(recs(REC), 'c1', 'businessName', 'Stone Bakery').c1
    expect(approveFactsFromResearch({}, 'p1', ctx(), decided, { now: NOW }).changed).toBe(true)
    const refreshed = ctx({ revision: 'acme.com@r2', fingerprint: 'f2' })
    expect(approveFactsFromResearch({}, 'p1', refreshed, { ...decided, snapshot: { ref: 'acme.com', at: 'r2' } }, { now: NOW }).changed).toBe(false)
  })
  it('clearing one fact after a refresh does not vouch for the facts the owner did not re-confirm', () => {
    let r = setOverride(recs(REC), 'c1', 'businessName', 'Stone Bakery'); r = { c1: { ...approveResearch(r, 'c1', { service: 'Cakes' }).c1 } }
    expect(r.c1.factsRevision).toEqual({ businessName: 'acme.com@r1', service: 'acme.com@r1' })
    const refreshed = { ...r.c1, snapshot: { ref: 'acme.com', at: 'r2' } }
    const cleared = setOverride({ c1: refreshed }, 'c1', 'businessName', '').c1
    expect(cleared.factsRevision).toEqual({ service: 'acme.com@r1' })
    expect(ownerFactsOf(cleared, 'acme.com@r2')).toBe(false)
    expect(approveFactsFromResearch({}, 'p1', ctx({ revision: 'acme.com@r2', fingerprint: 'f2' }), cleared, { now: NOW }).changed).toBe(false)
  })
  it('typing one fact after a refresh approves only because of that fact', () => {
    const base = { ...REC, overrides: { businessName: 'Stone Bakery' }, approved: { service: 'Cakes' }, factsRevision: { businessName: 'acme.com@r1', service: 'acme.com@r1' }, snapshot: { ref: 'acme.com', at: 'r2' } }
    expect(ownerFactsOf(base, 'acme.com@r2')).toBe(false)
    const typedAgain = setOverride({ c1: base }, 'c1', 'businessName', 'Stone Bakery Ltd').c1
    expect(typedAgain.factsRevision).toEqual({ businessName: 'acme.com@r2', service: 'acme.com@r1' })
    expect(ownerFactsOf(typedAgain, 'acme.com@r2')).toBe(true)
    // Only the re-confirmed fact counts: remove it and the old service alone does not.
    expect(ownerFactsOf({ ...typedAgain, overrides: {} }, 'acme.com@r2')).toBe(false)
  })
  it('does not trust an old single-value stamp', () => {
    expect(ownerFactsOf({ overrides: { businessName: 'Stone Bakery' }, approved: {}, factsRevision: 'acme.com@r1' }, 'acme.com@r1')).toBe(false)
  })
  it('does not trust an old decision that has no revision stamp', () => {
    expect(approveFactsFromResearch({}, 'p1', ctx(), { overrides: { businessName: 'Stone Bakery' }, approved: {} }, { now: NOW }).changed).toBe(false)
  })
})
