/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment jsdom
// VO-10 gap fix (slow approval step): one studio render read every prospect's review context twice (row chip, then the Review card), and each read builds the
// script and the email text. With beginRender() the Review card shares the context for that one render. SYNTHETIC prospects; nothing is contacted.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createReviewPanel } from '../../../apps/video-outreach/src/components/outreach/ReviewPanel.js'
import { createReviewSync } from '../../../apps/video-outreach/src/lib/outreach/review/sync.js'
import { SyncError } from '../../../apps/video-outreach/src/lib/outreach/review/remote.js'
import { defaultDraft, siteKey, fillTemplate, contactValues } from '../../../apps/video-outreach/src/lib/outreach/draft.js'
import { emailFor } from '../../../apps/video-outreach/src/lib/outreach/email.js'

const el = (tag: string, cls?: string, text?: string) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n }
const ui = { el, button: (l: string) => { const b = el('button', '', l) as HTMLButtonElement; b.type = 'button'; return b }, card: (t?: string) => { const c = el('section'); if (t) c.appendChild(el('h2', '', t)); return c }, field: (_l: string, i: HTMLElement) => i, textInput: () => el('input') }
const mem = () => { const m = new Map<string, any>(); return { get: async (k: string) => m.get(k), set: async (k: string, v: any) => { m.set(k, v) }, del: async (k: string) => { m.delete(k) } } }
const N = 100

function setup() {
  const draft: any = defaultDraft()
  draft.contacts = Array.from({ length: N }, (_, i) => ({ id: `p${i}`, firstName: `P${i}`, lastName: '', email: `p${i}@biz${i}.example`, company: `Co${i}`, website: `https://biz${i}.example`, address: '' }))
  const emails = vi.fn(emailFor as any)
  const remote: any = { pullReviews: vi.fn(async () => { throw new SyncError('missing-table', 'no table') }), pushReviews: vi.fn(), pullBusinesses: vi.fn(async () => ({})), pushBusinesses: vi.fn() }
  const panel = createReviewPanel({
    getDraft: () => draft, persist: () => {}, rerender: () => {}, ui: ui as any, research: { runner: { profileOf: () => null }, selected: new Set<string>(), approvedLogoFor: () => '' } as any,
    helpers: { siteKey, fillTemplate, contactValues, emailFor: emails as any, listLibrary: () => [], libraryDraft: () => null },
    userId: () => 'u1', getDb: async () => ({}), sync: createReviewSync({ userId: () => 'u1', idb: mem(), remote }),
  })
  // what the studio's Prospects page does in one render: a chip on every prospect row, then the Review card
  const studioRender = (begin: boolean) => { if (begin) panel.beginRender?.(); draft.contacts.forEach((c: any) => panel.rowBadges(c)); return panel.render() }
  return { draft, emails, panel, studioRender }
}
afterEach(() => { document.body.replaceChildren() })

describe('the Review card shares each prospect\u2019s context with the row chips within one render', () => {
  it('builds the script and email text once per prospect per render, not twice', () => {
    const s = setup()
    s.studioRender(true); s.emails.mockClear()
    s.studioRender(true)
    expect(s.emails.mock.calls.length).toBeLessThanOrEqual(N)   // before: 2 x N
  })
  it('without beginRender nothing is shared, so any other caller keeps the old behaviour exactly', () => {
    const s = setup()
    s.studioRender(false); s.emails.mockClear()
    s.studioRender(false)
    expect(s.emails.mock.calls.length).toBe(2 * N)
  })
  it('the shared context never outlives the render: the next render sees a changed prospect', () => {
    const s = setup()
    s.studioRender(true)
    s.draft.contacts[0].company = 'Renamed Co'
    s.emails.mockClear()
    s.studioRender(true)
    expect(s.emails.mock.calls.length).toBeGreaterThan(0)
  })
})
