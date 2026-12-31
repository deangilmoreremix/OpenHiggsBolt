// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createReviewPanel } from '../../../apps/video-outreach/src/components/outreach/ReviewPanel.js'
import { createReviewSync } from '../../../apps/video-outreach/src/lib/outreach/review/sync.js'
import { SyncError } from '../../../apps/video-outreach/src/lib/outreach/review/remote.js'
import { defaultDraft, siteKey, fillTemplate, contactValues } from '../../../apps/video-outreach/src/lib/outreach/draft.js'
import { emailFor } from '../../../apps/video-outreach/src/lib/outreach/email.js'

const el = (tag: string, cls?: string, text?: string) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n }
const ui = {
  el, button: (label: string) => { const b = el('button', '', label) as HTMLButtonElement; b.type = 'button'; return b },
  card: (title?: string) => { const c = el('section'); if (title) c.appendChild(el('h2', '', title)); return c },
  field: (_l: string, i: HTMLElement) => i, textInput: () => el('input'),
}
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms))
const flush = async () => { for (let i = 0; i < 15; i++) await tick(2) }
const mem = () => { const m = new Map<string, any>(); return { get: async (k: string) => m.get(k), set: async (k: string, v: any) => { m.set(k, v) }, del: async (k: string) => { m.delete(k) } } }
const c = (id: string, site: string, o: any = {}) => ({ id, firstName: `P${id}`, lastName: '', email: `${id}@x.example`, company: `Co${id}`, website: site, address: '', ...o })

let draft: any; let mount: HTMLElement; let panel: any; let saves = 0; let remote: any; let user: string | null
const redraw = () => { mount.replaceChildren(panel.duplicateNotice() || el('i'), panel.render()) }
const $ = (s: string) => mount.querySelector(s) as HTMLElement
const click = (n: Element) => n.dispatchEvent(new MouseEvent('click', { bubbles: true }))

beforeEach(() => {
  user = 'user_1'; saves = 0
  draft = defaultDraft(); draft.contacts = [c('1', 'https://acme.example'), c('2', 'https://www.acme.example/x'), c('3', 'https://other.example')]
  draft.research = { '1': { contactId: '1', identity: 'acme.example', status: 'complete', approved: {}, overrides: {}, snapshot: { ref: 'acme.example', at: 't1' } } }
  remote = { pullReviews: vi.fn(async () => { throw new SyncError('missing-table', 'no table') }), pushReviews: vi.fn(), pullBusinesses: vi.fn(async () => ({})), pushBusinesses: vi.fn() }
  mount = document.body.appendChild(el('div'))
  const research = { runner: { profileOf: () => ({ businessName: { value: 'Acme' } }) }, selected: new Set<string>(), approvedLogoFor: () => '' }
  panel = createReviewPanel({
    getDraft: () => draft, persist: () => { saves++ }, rerender: redraw, ui: ui as any, research: research as any,
    helpers: { siteKey, fillTemplate, contactValues, emailFor, listLibrary: () => [], libraryDraft: () => null },
    userId: () => user, getDb: async () => ({}), sync: createReviewSync({ userId: () => user, idb: mem(), remote }),
  })
  redraw()
})
afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks() })

describe('duplicate notice', () => {
  it('shows a non-blocking notice for two prospects on one website, with merge / skip / keep', () => {
    expect($('[data-outreach-duplicates]')).toBeTruthy()
    expect($('[data-outreach-duplicates]').textContent).toMatch(/2 prospects in this campaign share a business/)
    expect($('[data-outreach-dup-merge]')).toBeTruthy(); expect($('[data-outreach-dup-skip]')).toBeTruthy(); expect($('[data-outreach-dup-keep]')).toBeTruthy()
  })
  it('Keep both dismisses the notice and leaves the prospects alone', () => {
    click($('[data-outreach-dup-keep]'))
    expect($('[data-outreach-duplicates]')).toBeNull(); expect(draft.contacts).toHaveLength(3); expect(draft.dupDismissed).toEqual(['d:acme.example'])
  })
  it('Merge keeps one prospect and clears the removed one\'s research and generated campaign', () => {
    draft.research['2'] = { contactId: '2' }; draft.campaign = { id: 'v1', links: [] }
    click($('[data-outreach-dup-merge]'))
    expect(draft.contacts.map((x: any) => x.id)).toEqual(['1', '3']); expect(draft.research['2']).toBeUndefined(); expect(draft.campaign).toBeNull()
  })
  it('Skip removes the extra prospect only', () => {
    click($('[data-outreach-dup-skip]'))
    expect(draft.contacts.map((x: any) => x.id)).toEqual(['1', '3'])
  })
})

describe('review card', () => {
  it('shows missing items as exceptions and present ones as needing review', () => {
    const row = $('[data-outreach-review-row="1"]')
    expect(row.textContent).toMatch(/Business facts: Needs review/)
    expect(row.textContent).toMatch(/Thumbnail: Exception/); expect(row.textContent).toMatch(/Page: Exception/)
  })
  it('clicking approves, clicking again takes it back', () => {
    click($('[data-outreach-review-item="1:facts"]'))
    expect($('[data-outreach-review-item="1:facts"]').textContent).toMatch(/Approved/)
    expect(draft.reviews['e:1@x.example'].items.facts.decision).toBe('approved')
    click($('[data-outreach-review-item="1:facts"]'))
    expect($('[data-outreach-review-item="1:facts"]').textContent).toMatch(/Needs review/)
  })
  it('a missing item needs a reason to override, and "Approve everything" never approves a missing one', () => {
    const prompt = vi.spyOn(window, 'prompt').mockReturnValueOnce('no site screenshot exists')
    click($('[data-outreach-review-item="1:thumbnail"]'))
    expect($('[data-outreach-review-item="1:thumbnail"]').textContent).toMatch(/Overridden/)
    expect(prompt).toHaveBeenCalled()
    click($('[data-outreach-review-approve-all]'))
    expect($('[data-outreach-review-item="1:page"]').textContent).toMatch(/Exception/)
    expect($('[data-outreach-review-item="1:message"]').textContent).toMatch(/Approved/)
  })
  it('a refreshed profile revision turns an approval back into needs review without deleting it', () => {
    click($('[data-outreach-review-item="1:facts"]'))
    draft.research['1'].snapshot.at = 't2'; redraw()
    expect($('[data-outreach-review-item="1:facts"]').textContent).toMatch(/Needs review/)
    expect($('[data-outreach-review]').textContent).toMatch(/need a second look/)
    expect(draft.reviews['e:1@x.example'].items.facts.decision).toBe('approved')
  })
})

describe('persistence is fail-soft', () => {
  it('says "Not synced yet" when the account tables are missing, and keeps the approval on this device', async () => {
    click($('[data-outreach-review-item="1:facts"]'))
    await panel.flush(); await flush()
    expect($('[data-outreach-review-sync]').getAttribute('data-outreach-review-sync')).toBe('not-synced-table-missing')
    expect($('[data-outreach-review-sync]').textContent).toMatch(/Not synced yet/)
    const local = await panel.store.load(draft.reviewKey)
    expect(local.records['e:1@x.example'].items.facts.decision).toBe('approved')
    expect(draft.reviews['e:1@x.example'].items.facts.decision).toBe('approved')
  })
  it('signed out: no device copy is written for anyone, and the status says so', async () => {
    await flush(); remote.pullReviews.mockClear(); user = null; click($('[data-outreach-review-item="1:facts"]')); await panel.flush(); await flush()
    expect($('[data-outreach-review-sync]').getAttribute('data-outreach-review-sync')).toBe('signed-out')
    expect(remote.pullReviews).not.toHaveBeenCalled()
  })
})

describe('row badges', () => {
  it('shows duplicate and review progress chips', () => {
    const b = panel.rowBadges(draft.contacts[0])
    expect(b.textContent).toMatch(/Duplicate business/); expect(b.textContent).toMatch(/0\/6 reviewed/)
    expect(panel.rowBadges(draft.contacts[2])).toBeNull()
  })
})

describe('what the owner approved or typed in Research counts for Business facts', () => {
  const typedName = () => { draft.research['1'].overrides = { businessName: 'Acme Bakery' } }
  const item = () => draft.reviews['e:1@x.example']?.items?.facts
  it('a found profile alone stays "needs review"', () => {
    redraw()
    expect(panel.factsStatusOf(draft.contacts[0])).toBe('needs_review'); expect(item()).toBeUndefined()
  })
  it('a typed business name approves Business facts when the card is drawn, with a note, saved and without drawing again', () => {
    typedName(); const before = saves; redraw()
    expect($('[data-outreach-review-item="1:facts"]').textContent).toMatch(/Approved/)
    expect(item().decision).toBe('approved'); expect(item().note).toBe('Approved in Research')
    expect(saves).toBeGreaterThan(before)
  })
  it('the page maker\'s status is "approved" at once, even when the card was never drawn', () => {
    typedName()
    expect(panel.factsStatusOf(draft.contacts[0])).toBe('approved')
    expect(item().note).toBe('Approved in Research')
  })
  it('only the prospect that has Research decisions is approved', () => {
    typedName(); redraw()
    expect(panel.factsStatusOf(draft.contacts[2])).not.toBe('approved')
    expect(draft.reviews['e:3@x.example']).toBeUndefined()
  })
  it('taking the approval back sticks: it is not approved again by itself', () => {
    typedName(); redraw()
    click($('[data-outreach-review-item="1:facts"]'))
    expect($('[data-outreach-review-item="1:facts"]').textContent).toMatch(/Needs review/)
    redraw(); expect($('[data-outreach-review-item="1:facts"]').textContent).toMatch(/Needs review/)
    expect(panel.factsStatusOf(draft.contacts[0])).toBe('needs_review')
  })
  it('a refreshed profile asks for a second look and is not approved again by itself', () => {
    typedName(); redraw()
    draft.research['1'].snapshot = { ref: 'acme.example', at: 't2' }; redraw()
    expect($('[data-outreach-review-item="1:facts"]').textContent).toMatch(/Needs review/)
    expect($('[data-outreach-review]').textContent).toMatch(/need a second look/)
  })
  it('typing more in Research keeps the automatic approval current', () => {
    typedName(); redraw()
    draft.research['1'].overrides = { businessName: 'Acme Bakery', city: 'Leeds' }; redraw()
    expect($('[data-outreach-review-item="1:facts"]').textContent).toMatch(/Approved/)
  })
})
