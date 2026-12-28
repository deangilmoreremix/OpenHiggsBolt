import { describe, it, expect } from 'vitest'
import { KINDS, statusOf, approve, override, revoke, approveMany, statuses, staleKinds, isReady, summarize, contextFor, profileRevisionOf, fingerprint, dropRecords } from '../../../apps/video-outreach/src/lib/outreach/review/approvals.js'

const NOW = '2026-12-12T10:00:00.000Z'
const ctx = (over: Record<string, any> = {}) => ({ present: true, revision: 'acme.com@r1', fingerprint: 'f1', ...over })
const all = (over: Record<string, any> = {}) => Object.fromEntries(KINDS.map((k) => [k, ctx(over[k] || {})]))

describe('item status', () => {
  it('is needs_review when present and undecided, exception when missing', () => {
    expect(statusOf(undefined, ctx())).toBe('needs_review')
    expect(statusOf(undefined, ctx({ present: false }))).toBe('exception')
  })
  it('approving needs the item to be there; a missing one must be overridden with a reason', () => {
    const miss = approve({}, 'p1', 'thumbnail', ctx({ present: false }), { now: NOW })
    expect(miss.ok).toBe(false); expect(miss.reviews).toEqual({})
    expect(override({}, 'p1', 'thumbnail', ctx({ present: false }), { now: NOW, reason: ' ' }).ok).toBe(false)
    const o = override({}, 'p1', 'thumbnail', ctx({ present: false }), { now: NOW, reason: 'Logo only, no site screenshot' })
    expect(o.ok).toBe(true)
    expect(statusOf(o.reviews.p1.items.thumbnail, ctx({ present: false }))).toBe('overridden')
    expect(o.reviews.p1.items.thumbnail.note).toBe('Logo only, no site screenshot')
  })
  it('an unknown item kind is refused', () => {
    expect(approve({}, 'p1', 'nonsense', ctx()).ok).toBe(false)
    expect(override({}, 'p1', 'nonsense', ctx(), { reason: 'because' }).ok).toBe(false)
  })
  it('an approval of something that later goes missing becomes an exception', () => {
    const a = approve({}, 'p1', 'page', ctx(), { now: NOW }).reviews
    expect(statusOf(a.p1.items.page, ctx())).toBe('approved')
    expect(statusOf(a.p1.items.page, ctx({ present: false }))).toBe('exception')
  })
})

describe('revision-aware approvals', () => {
  it('a refreshed profile (new revision) turns approvals back into needs_review, without deleting them', () => {
    const a = approve({}, 'p1', 'facts', ctx(), { now: NOW }).reviews
    const later = ctx({ revision: 'acme.com@r2' })
    expect(statusOf(a.p1.items.facts, later)).toBe('needs_review')
    expect(a.p1.items.facts.decision).toBe('approved') // kept as history
    expect(staleKinds(a, 'p1', all({ facts: { revision: 'acme.com@r2' } }))).toEqual(['facts'])
    // approving again against the new revision restores it
    const again = approve(a, 'p1', 'facts', later, { now: NOW }).reviews
    expect(statusOf(again.p1.items.facts, later)).toBe('approved')
    expect(again.p1.rev).toBe(2)
  })
  it('an approval is tied to the exact text: editing the script needs a new approval', () => {
    const a = approve({}, 'p1', 'script', ctx({ fingerprint: fingerprint('Hi Mike') }), { now: NOW }).reviews
    expect(statusOf(a.p1.items.script, ctx({ fingerprint: fingerprint('Hi Mike') }))).toBe('approved')
    expect(statusOf(a.p1.items.script, ctx({ fingerprint: fingerprint('Hi Michael') }))).toBe('needs_review')
  })
  it('an override also expires with the revision', () => {
    const o = override({}, 'p1', 'assets', ctx({ present: false }), { now: NOW, reason: 'no logo exists' }).reviews
    expect(statusOf(o.p1.items.assets, ctx({ present: false, revision: 'acme.com@r2' }))).toBe('exception')
  })
  it('profileRevisionOf changes with a refresh and not with a cache hit', () => {
    const rec = (at: string) => ({ identity: 'acme.com', snapshot: { ref: 'acme.com', at } })
    expect(profileRevisionOf(rec('t1'))).toBe('acme.com@t1')
    expect(profileRevisionOf(rec('t1'))).toBe(profileRevisionOf({ ...rec('t1'), status: 'complete' }))
    expect(profileRevisionOf(rec('t2'))).not.toBe(profileRevisionOf(rec('t1')))
    expect(profileRevisionOf({})).toBe('')
  })
  it('revoking keeps a marker so a sync cannot revive the approval', () => {
    const a = approve({}, 'p1', 'message', ctx(), { now: NOW }).reviews
    const r = revoke(a, 'p1', 'message', { now: NOW })
    expect(statusOf(r.p1.items.message, ctx())).toBe('needs_review')
    expect(r.p1.items.message).toMatchObject({ decision: null }); expect(r.p1.rev).toBe(2)
    expect(revoke(r, 'p1', 'message')).toBe(r) // nothing to revoke: unchanged
  })
})

describe('campaign-wide approval and individual overrides', () => {
  const targets = [
    { ck: 'a', ctx: all() },
    { ck: 'b', ctx: all({ thumbnail: { present: false } }) },
    { ck: 'c', ctx: all() },
  ]
  it('approves everything that is there, never a missing item, and reports the skipped ones', () => {
    const r = approveMany({}, targets, KINDS, { now: NOW })
    expect(r.approved).toBe(17)
    expect(r.skipped).toEqual([{ ck: 'b', kind: 'thumbnail', reason: 'missing' }])
    expect(statuses(r.reviews, 'b', targets[1].ctx).thumbnail).toBe('exception')
    expect(isReady(statuses(r.reviews, 'a', targets[0].ctx))).toBe(true)
    expect(isReady(statuses(r.reviews, 'b', targets[1].ctx))).toBe(false)
  })
  it('can approve one kind for everyone, and leaves valid decisions (and their revision count) alone', () => {
    const first = approveMany({}, targets, ['script'], { now: NOW })
    expect(first.approved).toBe(3)
    const second = approveMany(first.reviews, targets, ['script'], { now: NOW })
    expect(second.approved).toBe(0); expect(second.reviews.a.rev).toBe(1)
  })
  it('an override on one prospect does not touch another prospect or another item', () => {
    const base = approveMany({}, targets, KINDS, { now: NOW }).reviews
    const o = override(base, 'b', 'thumbnail', targets[1].ctx.thumbnail, { reason: 'ok without a thumbnail', now: NOW }).reviews
    expect(statuses(o, 'b', targets[1].ctx)).toMatchObject({ thumbnail: 'overridden', page: 'approved' })
    expect(isReady(statuses(o, 'b', targets[1].ctx))).toBe(true)
    expect(o.a).toBe(base.a); expect(o.c).toBe(base.c)
  })
  it('summarizes from the real records', () => {
    const base = approveMany({}, targets, KINDS, { now: NOW }).reviews
    const s = summarize(base, targets)
    expect(s).toMatchObject({ prospects: 3, ready: 2 })
    expect(s.byKind.thumbnail).toEqual({ needs_review: 0, approved: 2, exception: 1, overridden: 0 })
    expect(s.total.approved).toBe(17)
  })
  it('does not mutate its input and can drop records of removed prospects', () => {
    const base = approveMany({}, targets, KINDS, { now: NOW }).reviews; const snap = JSON.stringify(base)
    approve(base, 'a', 'page', ctx({ fingerprint: 'zz' }), { now: NOW }); override(base, 'a', 'page', ctx(), { reason: 'xyz' }); revoke(base, 'a', 'page')
    expect(JSON.stringify(base)).toBe(snap)
    expect(Object.keys(dropRecords(base, ['a']))).toEqual(['b', 'c'])
  })
})

describe('what is there for a prospect (contextFor)', () => {
  it('marks each kind present only when it really is, and ties assets/text/links to a fingerprint', () => {
    const none = contextFor({})
    expect(KINDS.every((k) => none[k].present === false)).toBe(true)
    const full = contextFor({ researchRec: { snapshot: { ref: 'acme.com', at: 't1' }, approved: { city: 'Leeds', approvedAt: 'x' } }, profile: { businessName: { value: 'Acme' } }, hasLogo: true, scriptText: ' Hi ', messageText: 'Body', thumbnailUrl: 'https://t/1.jpg', pageUrl: 'https://p/1' })
    expect(KINDS.every((k) => full[k].present)).toBe(true)
    expect(full.facts.revision).toBe('acme.com@t1')
    // approvedAt is a timestamp, not a decision about the facts: it must not change the fingerprint
    const other = contextFor({ researchRec: { snapshot: { ref: 'acme.com', at: 't1' }, approved: { city: 'Leeds', approvedAt: 'y' } }, profile: { businessName: { value: 'Acme' } } })
    expect(other.facts.fingerprint).toBe(full.facts.fingerprint)
    expect(contextFor({ thumbnailUrl: 'a' }).thumbnail.fingerprint).not.toBe(contextFor({ thumbnailUrl: 'b' }).thumbnail.fingerprint)
  })
})
