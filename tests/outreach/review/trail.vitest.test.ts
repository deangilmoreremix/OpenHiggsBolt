// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { approve, override, revoke, approveMany, trailOf, TRAIL_MAX, contextFor } from '../../../apps/video-outreach/src/lib/outreach/review/approvals.js'
import { mergeRecord } from '../../../apps/video-outreach/src/lib/outreach/review/merge.js'
import { approvalTrail, describeEntry, revisionDay } from '../../../apps/video-outreach/src/lib/outreach/review/trail.js'
import { approveVar, rejectVar } from '../../../apps/video-outreach/src/lib/outreach/research/approvedVars.js'
import { createReviewPanel } from '../../../apps/video-outreach/src/components/outreach/ReviewPanel.js'
import { createReviewSync } from '../../../apps/video-outreach/src/lib/outreach/review/sync.js'
import { SyncError } from '../../../apps/video-outreach/src/lib/outreach/review/remote.js'
import { defaultDraft, siteKey, fillTemplate, contactValues } from '../../../apps/video-outreach/src/lib/outreach/draft.js'
import { emailFor } from '../../../apps/video-outreach/src/lib/outreach/email.js'

const ctx = (rev = 'acme.example@2026-12-01T10:00:00Z', fp = 'f1') => ({ present: true, revision: rev, fingerprint: fp })
const at = (i: number) => `2026-12-01T10:${String(i).padStart(2, '0')}:00.000Z`

describe('per-item approval history (stamp keeps a short, capped list)', () => {
  it('records approve, take back, override and re-approve, newest first, with revision and note', () => {
    let r: any = {}
    r = approve(r, 'k', 'script', ctx(), { now: at(1), note: 'first look' }).reviews
    r = revoke(r, 'k', 'script', { now: at(2) })
    r = override(r, 'k', 'script', ctx('acme.example@2026-12-02T09:00:00Z'), { reason: 'client asked', now: at(3) }).reviews
    r = approve(r, 'k', 'script', ctx('acme.example@2026-12-03T09:00:00Z'), { now: at(4) }).reviews
    const t = trailOf(r.k.items.script)
    expect(t.map((e: any) => e.decision)).toEqual(['approved', 'overridden', 'revoked', 'approved'])
    expect(t[1]).toMatchObject({ note: 'client asked', profileRevision: 'acme.example@2026-12-02T09:00:00Z' }); expect(t[3].note).toBe('first look')
    // the stored record still has latest decision, revision, fingerprint, time
    expect(r.k.items.script).toMatchObject({ decision: 'approved', profileRevision: 'acme.example@2026-12-03T09:00:00Z', fingerprint: 'f1', at: at(4) })
  })
  it('is capped at 10 entries per item', () => {
    let r: any = {}
    for (let i = 0; i < 25; i++) r = (i % 3 === 2 ? { reviews: revoke(r, 'k', 'facts', { now: at(i) }) } : approve(r, 'k', 'facts', ctx(), { now: at(i) })).reviews
    expect(TRAIL_MAX).toBe(10); expect(trailOf(r.k.items.facts)).toHaveLength(10)
    expect(r.k.items.facts.history.length).toBeLessThanOrEqual(9)
  })
  it('approveMany adds to the trail too, and an item nobody touched has none', () => {
    const t = [{ ck: 'k', ctx: { facts: ctx(), assets: ctx(), script: ctx(), thumbnail: ctx(), message: ctx(), page: ctx() } }]
    let r: any = approveMany({}, t, ['facts'], { now: at(1) }).reviews
    r = revoke(r, 'k', 'facts', { now: at(2) }); r = approveMany(r, t, ['facts'], { now: at(3) }).reviews
    expect(trailOf(r.k.items.facts).map((e: any) => e.decision)).toEqual(['approved', 'revoked', 'approved'])
    expect(trailOf(undefined)).toEqual([]); expect(trailOf(r.k.items.script)).toEqual([])
  })
  it('an old record without history still reads (the trail is just its latest stamp)', () => {
    expect(trailOf({ decision: 'approved', profileRevision: 'r', fingerprint: '', at: at(1) })).toEqual([{ decision: 'approved', at: at(1), profileRevision: 'r' }])
  })
  it('a sync conflict is shown as a conflict entry in the trail', () => {
    const a: any = { contactKey: 'k', businessKey: '', rev: 3, updatedAt: at(5), items: { facts: { decision: 'approved', profileRevision: 'r', fingerprint: '', at: at(5) } } }
    const b: any = { contactKey: 'k', businessKey: '', rev: 3, updatedAt: at(6), items: { facts: { decision: 'overridden', profileRevision: 'r', fingerprint: '', at: at(6), note: 'x' } } }
    const m = mergeRecord(a, b, { syncedRev: 1 }).record
    expect(trailOf(m.items.facts)[0].decision).toBe('conflict')
  })
})

describe('approvalTrail: review items and approved business variables together, compact', () => {
  it('lists only what has a trail, with date, research day, note and source', () => {
    let reviews: any = approve({}, 'k', 'facts', ctx(), { now: at(1), note: 'looks right' }).reviews
    let research: any = { 7: { contactId: '7', status: 'complete', approved: {}, overrides: {}, snapshot: { ref: 'acme.example', at: '2026-12-01T10:00:00Z' } } }
    research = approveVar(research, '7', 'price', { value: '$1,200.00', sourceUrl: 'https://acme.example/p', readAt: '2026-12-01T09:00:00Z' }, { now: at(2), note: 'matches the page' }).research
    research = rejectVar(research, '7', 'price', { value: '$1,300.00', sourceUrl: 'https://acme.example/p2', readAt: '2026-12-01T09:30:00Z' }, { now: at(3) }).research
    const g = approvalTrail({ record: reviews.k, rec: research['7'] })
    expect(g.map((x: any) => x.key)).toEqual(['facts', 'var:price'])
    expect(g[0].lines[0]).toBe('Approved 2026-12-01 · research of 2026-12-01 · note: looks right')
    expect(g[1].entries).toHaveLength(2)
    expect(g[1].lines[0]).toMatch(/^Rejected 2026-12-01 · research of 2026-12-01 · “\$1,300\.00” · from https:\/\/acme\.example\/p2 \(read 2026-12-01\)/)
    expect(g[1].lines[1]).toMatch(/note: matches the page/)
    expect(approvalTrail({})).toEqual([]); expect(revisionDay('a@2026-12-05T00:00:00Z')).toBe('2026-12-05'); expect(describeEntry({ decision: 'approved', method: 'typed', value: 'x' })).toMatch(/typed by you/)
  })
})

// ---- the real Review card shows it inside the prospect's row
const el = (tag: string, cls?: string, text?: string) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n }
const ui = { el, button: (l: string) => { const b = el('button', '', l) as HTMLButtonElement; b.type = 'button'; return b }, card: (t?: string) => { const c = el('section'); if (t) c.appendChild(el('h2', '', t)); return c }, field: (_l: string, i: HTMLElement) => i, textInput: () => el('input') }
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms))
const mem = () => { const m = new Map<string, any>(); return { get: async (k: string) => m.get(k), set: async (k: string, v: any) => { m.set(k, v) }, del: async (k: string) => { m.delete(k) } } }
let draft: any; let mount: HTMLElement; let panel: any
const redraw = () => { mount.replaceChildren(panel.render()) }
const $ = (s: string) => mount.querySelector(s) as HTMLElement
const click = (n: Element) => n.dispatchEvent(new MouseEvent('click', { bubbles: true }))
beforeEach(() => {
  draft = defaultDraft(); draft.contacts = [{ id: '1', firstName: 'Ann', lastName: '', email: 'a@x.example', company: 'Acme', website: 'https://acme.example', address: '' }]
  draft.research = { 1: { contactId: '1', identity: 'acme.example', status: 'complete', approved: { product: 'Heater' }, overrides: {}, snapshot: { ref: 'acme.example', at: '2026-12-01T10:00:00Z' } } }
  const remote = { pullReviews: vi.fn(async () => { throw new SyncError('missing-table', 'no table') }), pushReviews: vi.fn(), pullBusinesses: vi.fn(async () => ({})), pushBusinesses: vi.fn() }
  mount = document.body.appendChild(el('div'))
  panel = createReviewPanel({ getDraft: () => draft, persist: () => {}, rerender: redraw, ui: ui as any, research: { runner: { profileOf: () => ({ businessName: { value: 'Acme' } }) }, selected: new Set(), approvedLogoFor: () => '' } as any,
    helpers: { siteKey, fillTemplate, contactValues, emailFor, listLibrary: () => [], libraryDraft: () => null }, userId: () => 'u1', getDb: async () => ({}), sync: createReviewSync({ userId: () => 'u1', idb: mem(), remote }) })
  redraw()
})
afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks() })

describe('the Review card shows the approval history in the prospect row', () => {
  it('has none until something is decided, then lists review items and approved variables', async () => {
    await tick(40); redraw()
    expect($('[data-outreach-review-trail]')).toBeNull()
    click($('[data-outreach-review-item="1:facts"]')); await tick(5); redraw()
    expect($('[data-outreach-review-trail="1"] summary').textContent).toBe('Approval history (1)')
    draft.research['1'] = approveVar(draft.research, '1', 'headline', { value: 'Plumbing done right', sourceUrl: 'https://acme.example/', readAt: '2026-12-01T09:00:00Z' }, { now: '2026-12-01T11:00:00.000Z' }).research['1']; redraw()
    const box = $('[data-outreach-review-trail="1"]')
    expect(box.querySelector('[data-outreach-review-trail-field="facts"]')!.textContent).toMatch(/Business facts.*Approved/)
    expect(box.querySelector('[data-outreach-review-trail-field="var:headline"]')!.textContent).toMatch(/Headline.*Approved 2026-12-01.*Plumbing done right.*https:\/\/acme\.example\//)
    click($('[data-outreach-review-item="1:facts"]')); await tick(5); redraw()   // take back: the history keeps both
    expect($('[data-outreach-review-trail-field="facts"]').querySelectorAll('li').length).toBe(3)
  })
})
