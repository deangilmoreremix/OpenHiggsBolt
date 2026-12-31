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

describe('changes made while a sync runs', () => {
  it('keeps another device\'s approval and the owner\'s newer one, and the next push carries both', async () => {
    await flush()
    const ck = 'e:1@x.example'; const asset = (at: string) => ({ decision: 'approved', profileRevision: 'p', fingerprint: 'fa', at })
    // Local revision 1, in step with the store.
    draft.reviews = { [ck]: { contactKey: ck, businessKey: '', rev: 1, updatedAt: 'T1', items: {} } }
    panel.store.sync = vi.fn(async (_k: string, st: any) => ({ status: 'synced', conflicts: {}, message: '', state: { ...st, synced: { [ck]: 1 } } }))
    await panel.flush(); await flush()
    // The next sync pulls revision 2 with an asset approval from another device; during that request the owner approves the script.
    const remoteRec = { contactKey: ck, businessKey: '', rev: 2, updatedAt: 'T2', items: { assets: asset('T2') } }
    const pushed: any[] = []
    let calls = 0
    panel.store.sync = vi.fn(async (_k: string, st: any) => {
      pushed.push(st)
      if (++calls > 1) return { status: 'synced', conflicts: {}, message: '', state: { ...st, synced: { [ck]: st.records[ck].rev } } }
      draft.reviews = { [ck]: { ...draft.reviews[ck], rev: 2, updatedAt: 'T3', items: { ...draft.reviews[ck].items, script: asset('T3') } } }
      return { status: 'synced', conflicts: {}, message: '', state: { ...st, records: { [ck]: remoteRec }, synced: { [ck]: 2 } } }
    })
    draft.reviews = { [ck]: { ...draft.reviews[ck] } }
    await panel.flush(); await flush()
    const now = draft.reviews[ck]
    expect(Object.keys(now.items).sort()).toEqual(['assets', 'script'])
    // The follow-up round compared against the store's revision 2 and pushed the record that holds both.
    const last = pushed[pushed.length - 1]
    expect(last.synced[ck]).toBe(2); expect(last.records[ck].rev).toBeGreaterThan(2)
    expect(Object.keys(last.records[ck].items).sort()).toEqual(['assets', 'script'])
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
  const REV = 'acme.example@t1'
  const typedName = () => { draft.research['1'].overrides = { businessName: 'Acme Bakery' }; draft.research['1'].factsRevision = { businessName: REV } }
  const item = () => draft.reviews['e:1@x.example']?.items?.facts
  it('the hint says to research first when the prospect has no research yet', async () => {
    await flush(); expect(panel.factsHintOf(draft.contacts[1])).toBe('research-first'); expect(panel.factsHintOf(draft.contacts[0])).toBe('research')
  })
  it('a found profile alone stays "needs review"', async () => {
    await flush(); redraw()
    expect(panel.factsStatusOf(draft.contacts[0])).toBe('needs_review'); expect(item()).toBeUndefined()
  })
  it('a typed business name approves Business facts when the card is drawn, with a note, saved and without drawing again', async () => {
    await flush(); typedName(); const before = saves; redraw()
    expect($('[data-outreach-review-item="1:facts"]').textContent).toMatch(/Approved/)
    expect(item().decision).toBe('approved'); expect(item().note).toBe('Approved in Research')
    expect(saves).toBeGreaterThan(before)
  })
  it('the page maker\'s status is "approved" at once, even when the card was never drawn', async () => {
    await flush(); typedName()
    expect(panel.factsStatusOf(draft.contacts[0])).toBe('approved')
    expect(item().note).toBe('Approved in Research')
  })
  it('only the prospect that has Research decisions is approved', async () => {
    await flush(); typedName(); redraw()
    expect(panel.factsStatusOf(draft.contacts[2])).not.toBe('approved')
    expect(draft.reviews['e:3@x.example']).toBeUndefined()
  })
  it('taking the approval back sticks: it is not approved again by itself', async () => {
    await flush(); typedName(); redraw()
    click($('[data-outreach-review-item="1:facts"]'))
    expect($('[data-outreach-review-item="1:facts"]').textContent).toMatch(/Needs review/)
    redraw(); expect($('[data-outreach-review-item="1:facts"]').textContent).toMatch(/Needs review/)
    expect(panel.factsStatusOf(draft.contacts[0])).toBe('needs_review')
    expect(panel.factsHintOf(draft.contacts[0])).toBe('review')
  })
  it('a refreshed profile asks for a second look and is not approved again by itself', async () => {
    await flush(); typedName(); redraw()
    draft.research['1'].snapshot = { ref: 'acme.example', at: 't2' }; redraw()
    expect($('[data-outreach-review-item="1:facts"]').textContent).toMatch(/Needs review/)
    expect($('[data-outreach-review]').textContent).toMatch(/need a second look/)
    expect(panel.factsHintOf(draft.contacts[0])).toBe('review')
  })
  it('an old owner value does not approve a refreshed profile the first time either', async () => {
    await flush(); typedName(); draft.research['1'].snapshot = { ref: 'acme.example', at: 't2' }; redraw()
    expect(item()).toBeUndefined(); expect(panel.factsStatusOf(draft.contacts[0])).toBe('needs_review'); expect(panel.factsHintOf(draft.contacts[0])).toBe('research')
  })
  it('typing more in Research keeps the automatic approval current', async () => {
    await flush(); typedName(); redraw()
    draft.research['1'].overrides = { businessName: 'Acme Bakery', city: 'Leeds' }; redraw()
    expect($('[data-outreach-review-item="1:facts"]').textContent).toMatch(/Approved/)
  })
  it('a font choice alone is not an approval of Business facts', async () => {
    await flush(); draft.research['1'].overrides = { font: 'Arial' }; draft.research['1'].factsRevision = { font: REV }; redraw()
    expect(item()).toBeUndefined(); expect(panel.factsStatusOf(draft.contacts[0])).toBe('needs_review')
  })
  it('does nothing until the saved reviews are loaded, then approves once and redraws', async () => {
    await flush() // the panel made in beforeEach finishes its own first load first, so only the panel below is under test
    document.body.replaceChildren(); mount = document.body.appendChild(el('div'))
    let release: () => void = () => {}; const gate = new Promise<void>((r) => { release = r })
    const slow = createReviewSync({ userId: () => user, idb: { ...mem(), get: async () => { await gate; return undefined } }, remote })
    const research = { runner: { profileOf: () => ({ businessName: { value: 'Acme' } }) }, selected: new Set<string>(), approvedLogoFor: () => '' }
    panel = createReviewPanel({ getDraft: () => draft, persist: () => { saves++ }, rerender: redraw, ui: ui as any, research: research as any,
      helpers: { siteKey, fillTemplate, contactValues, emailFor, listLibrary: () => [], libraryDraft: () => null }, userId: () => user, getDb: async () => ({}), sync: slow })
    typedName(); redraw()
    expect(item()).toBeUndefined(); expect(panel.factsStatusOf(draft.contacts[0])).toBe('needs_review'); expect(item()).toBeUndefined()
    expect(remote.pushReviews).not.toHaveBeenCalled()
    release(); await flush()
    expect(item().decision).toBe('approved'); expect($('[data-outreach-review-item="1:facts"]').textContent).toMatch(/Approved/)
  })
  it('never runs two saves and syncs at once', async () => {
    await flush(); let active = 0; let most = 0; const orig = panel.store.sync
    panel.store.sync = async (...a: any[]) => { active++; most = Math.max(most, active); await tick(5); try { return await orig(...a) } finally { active-- } }
    typedName(); redraw(); const p1 = panel.flush(); const p2 = panel.flush(); await Promise.all([p1, p2]); await flush()
    expect(most).toBe(1)
  })
  it('asks the store for one save and one sync per drawing, however many prospects have decisions', async () => {
    await flush(); draft.research['3'] = { contactId: '3', identity: 'other.example', status: 'complete', approved: {}, overrides: { businessName: 'Other' }, factsRevision: { businessName: 'other.example@t9' }, snapshot: { ref: 'other.example', at: 't9' } }
    typedName(); const before = saves
    for (const x of draft.contacts) panel.factsStatusOf(x)
    expect(saves).toBe(before + 1); expect(draft.reviews['e:3@x.example'].items.facts.decision).toBe('approved')
  })
})

describe('first load: stale reads and the account before automatic approvals', () => {
  const REV = 'acme.example@t1'
  beforeEach(async () => { await flush() }) // let the outer panel's own first load finish, so only the panel made below is under test
  const empty = () => ({ records: {}, synced: {}, businesses: {}, bsynced: {} })
  const make = (storeOver: any) => {
    document.body.replaceChildren(); mount = document.body.appendChild(el('div'))
    const real = createReviewSync({ userId: () => user, idb: mem(), remote })
    const store = { ...real, load: vi.fn(async () => empty()), save: vi.fn(async () => true), sync: vi.fn(async (_k: string, st: any) => ({ status: 'synced', conflicts: {}, message: '', state: st })), ...storeOver }
    const research = { runner: { profileOf: () => ({ businessName: { value: 'Acme' } }) }, selected: new Set<string>(), approvedLogoFor: () => '' }
    panel = createReviewPanel({ getDraft: () => draft, persist: () => { saves++ }, rerender: redraw, ui: ui as any, research: research as any,
      helpers: { siteKey, fillTemplate, contactValues, emailFor, listLibrary: () => [], libraryDraft: () => null }, userId: () => user, getDb: async () => ({}), sync: store as any })
    draft.research['1'].overrides = { businessName: 'Acme Bakery' }; draft.research['1'].factsRevision = { businessName: REV }; draft.research['1'].snapshot = { ref: 'acme.example', at: 't1' }
    return store
  }
  const item = () => draft.reviews['e:1@x.example']?.items?.facts

  it('a load that resolves after the campaign changed writes nothing into the new campaign', async () => {
    draft.campaign = { id: 'A' }
    let release: (v: any) => void = () => {}
    const stale = { records: { 'e:9@x.example': { contactKey: 'e:9@x.example', businessKey: '', rev: 1, updatedAt: 'T', items: {} } }, synced: { 'e:9@x.example': 1 }, businesses: { 'd:old.example': { rev: 1 } }, bsynced: { 'd:old.example': 1 } }
    const store = make({ load: vi.fn(() => new Promise((r) => { release = r })) })
    redraw(); draft.campaign = { id: 'B' }
    release(stale); await flush()
    expect(draft.reviews['e:9@x.example']).toBeUndefined()
    expect(panel.state.synced).toEqual({}); expect(panel.state.businesses).toEqual({}); expect(panel.state.bsynced).toEqual({})
    expect(store.save).not.toHaveBeenCalled(); expect(store.sync).not.toHaveBeenCalled()
    expect(panel.state.loaded).not.toBe('user_1|A')
  })
  it('the account reviews arrive before the approval pass: a decision taken back on another device is not overridden by an automatic approval', async () => {
    const ck = 'e:1@x.example'; const calls: string[] = []
    const store = make({ sync: vi.fn(async (_k: string, st: any) => {
      calls.push(item() ? 'approved-before-sync' : 'sync')
      return { status: 'synced', conflicts: {}, message: '', state: { ...st, records: { [ck]: { contactKey: ck, businessKey: '', rev: 2, updatedAt: 'T2', items: { facts: { decision: null, profileRevision: '', fingerprint: '', at: 'T2' } } } }, synced: { [ck]: 2 } } }
    }) })
    redraw(); await flush()
    expect(calls[0]).toBe('sync')
    expect(item().decision).toBeNull(); expect(item().note).toBeUndefined()
    expect(panel.factsStatusOf(draft.contacts[0])).toBe('needs_review')
    expect(store.sync).toHaveBeenCalled()
  })
  it.each([
    ['offline', async (_k: string, st: any) => ({ status: 'offline', conflicts: {}, message: '', state: st })],
    ['signed out', async (_k: string, st: any) => ({ status: 'signed-out', conflicts: {}, message: '', state: st })],
    ['an error', async () => { throw new Error('boom') }],
  ])('%s: the automatic approval still happens, once', async (_n, sync) => {
    const store = make({ sync: vi.fn(sync) })
    redraw(); await flush()
    expect(item().decision).toBe('approved'); expect(item().note).toBe('Approved in Research')
    const rev = draft.reviews['e:1@x.example'].rev
    redraw(); await flush(); expect(draft.reviews['e:1@x.example'].rev).toBe(rev)
    expect(store.load).toHaveBeenCalledTimes(1)
  })
  const pending = () => { let resolve: (v: any) => void = () => {}; let reject: (e: any) => void = () => {}; const p = new Promise((res, rej) => { resolve = res; reject = rej }); return { p, resolve, reject } }
  const pushedApproval = (store: any) => store.save.mock.calls.some((a: any[]) => a[1]?.records?.['e:1@x.example']?.items?.facts?.decision === 'approved')
  it('a pull still in flight at 5 seconds is not raced: the card is usable, but nothing is approved at 5 s or 30 s', async () => {
    vi.useFakeTimers()
    try {
      const g = pending(); const store = make({ sync: vi.fn(() => g.p) })
      redraw(); await vi.advanceTimersByTimeAsync(4900)
      expect(item()).toBeUndefined()
      await vi.advanceTimersByTimeAsync(200)
      expect(item()).toBeUndefined(); expect(panel.state.ready).toBe(false)
      await vi.advanceTimersByTimeAsync(25000)
      expect(item()).toBeUndefined(); expect(store.sync).toHaveBeenCalledTimes(1) // no second request
      // the owner can still act meanwhile (manual approval in the Review card)
      click($('[data-outreach-review-item="1:facts"]')); expect(item().decision).toBe('approved'); expect(item().note).toBeUndefined()
    } finally { vi.useRealTimers() }
  })
  it('the pending pull later returns a facts revocation: it stays revoked and no approval is pushed back', async () => {
    vi.useFakeTimers()
    try {
      const ck = 'e:1@x.example'; const g = pending(); const store = make({ sync: vi.fn(() => g.p) })
      redraw(); await vi.advanceTimersByTimeAsync(30000)
      g.resolve({ status: 'synced', conflicts: {}, message: '', state: { records: { [ck]: { contactKey: ck, businessKey: '', rev: 2, updatedAt: 'T2', items: { facts: { decision: null, profileRevision: '', fingerprint: '', at: '2026-12-12T10:05:00.000Z' } } } }, synced: { [ck]: 2 }, businesses: {}, bsynced: {} } })
      await vi.advanceTimersByTimeAsync(2000)
      expect(item().decision).toBeNull(); expect(item().note).toBeUndefined()
      expect(pushedApproval(store)).toBe(false)
      expect(panel.factsStatusOf(draft.contacts[0])).toBe('needs_review')
    } finally { vi.useRealTimers() }
  })
  it('the pending pull later returns without a revocation: the automatic approval happens once, after it settled', async () => {
    vi.useFakeTimers()
    try {
      const g = pending(); const store = make({ sync: vi.fn(() => g.p) })
      redraw(); await vi.advanceTimersByTimeAsync(30000)
      expect(item()).toBeUndefined()
      g.resolve({ status: 'synced', conflicts: {}, message: '', state: { records: {}, synced: {}, businesses: {}, bsynced: {} } })
      await vi.advanceTimersByTimeAsync(2000)
      expect(item().decision).toBe('approved'); expect(item().note).toBe('Approved in Research')
      const rev = draft.reviews['e:1@x.example'].rev
      redraw(); await vi.advanceTimersByTimeAsync(2000); expect(draft.reviews['e:1@x.example'].rev).toBe(rev)
      expect(store.load).toHaveBeenCalledTimes(1)
    } finally { vi.useRealTimers() }
  })
  it('the pending pull later fails: the automatic approval happens once', async () => {
    vi.useFakeTimers()
    try {
      const g = pending(); make({ sync: vi.fn(() => g.p) })
      redraw(); await vi.advanceTimersByTimeAsync(30000)
      expect(item()).toBeUndefined()
      g.reject(new Error('boom')); await vi.advanceTimersByTimeAsync(2000)
      expect(item().decision).toBe('approved'); expect(item().note).toBe('Approved in Research')
      const rev = draft.reviews['e:1@x.example'].rev
      redraw(); await vi.advanceTimersByTimeAsync(2000); expect(draft.reviews['e:1@x.example'].rev).toBe(rev)
    } finally { vi.useRealTimers() }
  })
})
