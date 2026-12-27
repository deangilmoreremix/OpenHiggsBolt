// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { recordInteractions, listInteractions } from '../server/interactions.js';
import { submitLead } from '../server/pages.js';
import { storeLead } from '../server/leadStore.js';
import { assertNoNewCritical } from '../server/publishGate.js';
import { createTracker } from '../tracker.js';
import { funnel, scrollDepth, deviceReport, sourceReport, formReport } from '../enhance/analyticsModel.js';
import { defaultConfig } from '../templates.js';
import { fakeDb } from './helpers/fakeLandingDb.js';

const page = (publish) => ({ id: 'Page12345A', clerk_user_id: 'user_a', published: true, title: 'T', video_url: 'https://x.io/v.mp4', poster_url: null, duration: null, source: {}, config: publish ? { publish } : {}, view_count: 0 });
const SESSION = 'sess12345678';

/** A database whose interaction RPCs really store and return rows, so events go in and come out as the owner would read them. */
function storingDb(p) {
  const store = [];
  const db = fakeDb({
    pages: [p],
    rpc: {
      record_page_interaction: ({ p_session, p_events }) => {
        const fresh = p_events.filter((e) => !store.some((r) => r.event_id === e.eventId));
        fresh.forEach((e) => store.push({ event_id: e.eventId, session_id: p_session, kind: e.kind, detail: { componentId: e.componentId, value: e.value, from: e.from, to: e.to }, device: e.device || null, source: e.source || null, variant: e.variant || null, ts: new Date(Date.now() - (e.ago || 0)).toISOString() }));
        return { data: fresh.map((e) => e.eventId), error: null };
      },
      landing_page_interactions_for_owner_for: () => ({ data: store, error: null }),
    },
  });
  return { db, store };
}
const ev = (kind, i, extra = {}) => ({ kind, eventId: `evt${i}abcdef`, ...extra });

describe('visit events: stored and aggregated (VP-091..100)', () => {
  it('controlled events become stored rows and the aggregates the Analytics tab shows; no fake numbers', async () => {
    const { db, store } = storingDb(page());
    await recordInteractions(db, 'Page12345A', { session: SESSION, events: [ev('view', 1, { device: 'mobile', source: 'newsletter / email' }), ev('scroll_25', 2), ev('scroll_50', 3), ev('form_start', 4, { componentId: 'form-1' })] });
    await recordInteractions(db, 'Page12345A', { session: 'sessOTHER001', events: [ev('view', 5, { device: 'desktop' }), ev('cta_click', 6, { componentId: 'button-1' })] });
    // a retry of the same batch (keepalive resend) is stored once
    await recordInteractions(db, 'Page12345A', { session: SESSION, events: [ev('view', 1, { device: 'mobile', source: 'newsletter / email' })] });
    expect(store.map((r) => r.kind)).toEqual(['view', 'scroll_25', 'scroll_50', 'form_start', 'view', 'cta_click']);
    const { available, rows } = await listInteractions(db, 'user_a', 'Page12345A');
    expect(available).toBe(true);
    expect(funnel(rows).steps[0].sessions).toBe(2);
    expect(scrollDepth(rows).find((s) => s.milestone === 50).sessions).toBe(1);
    expect(deviceReport(rows).map((d) => [d.name, d.sessions]).sort()).toEqual([['desktop', 1], ['mobile', 1]]);
    expect(sourceReport(rows).find((s) => s.name === 'newsletter / email').sessions).toBe(1);
    expect(formReport(rows)).toMatchObject({ started: 1, completed: 0, abandoned: 1 });
  });
  it('a private, scheduled or ended page stores nothing', async () => {
    for (const publish of [{ visibility: 'private' }, { publishAt: new Date(Date.now() + 864e5).toISOString() }, { expiresAt: new Date(Date.now() - 864e5).toISOString() }]) {
      const { db, store } = storingDb(page(publish));
      expect(await recordInteractions(db, 'Page12345A', { session: SESSION, events: [ev('view', 1)] })).toMatchObject({ accepted: 0, stored: false });
      expect(store).toEqual([]);
    }
  });
  it('rejects a malformed batch before it reaches the database', async () => {
    const { db, store } = storingDb(page());
    await expect(recordInteractions(db, 'Page12345A', { session: 'x', events: [ev('view', 1)] })).rejects.toMatchObject({ status: 400 });
    await expect(recordInteractions(db, 'Page12345A', { session: SESSION, events: [{ kind: 'lead' }] })).rejects.toMatchObject({ status: 400 });
    expect(store).toEqual([]);
  });
});

describe('closed pages take no leads (VP-111..113)', () => {
  it('refuses a lead for a private, scheduled or ended page; accepts one for a live page', async () => {
    for (const publish of [{ visibility: 'private' }, { publishAt: new Date(Date.now() + 864e5).toISOString() }, { expiresAt: new Date(Date.now() - 864e5).toISOString() }]) {
      const db = fakeDb({ pages: [page(publish)] });
      await expect(submitLead(db, 'Page12345A', null, { EMAIL: 'a@b.co' })).rejects.toMatchObject({ status: 404 });
      expect(db.tables.landing_page_leads).toEqual([]);
    }
    const live = fakeDb({ pages: [page({ expiresAt: new Date(Date.now() + 864e5).toISOString() })] });
    expect((await submitLead(live, 'Page12345A', null, { EMAIL: 'a@b.co' })).status).toBe('stored');
  });
});

describe('lead de-duplication (VP-078)', () => {
  const clean = { EMAIL: 'Ann@Example.com', 'FIRST NAME': 'Ann' };
  it('an identical resend by the same e-mail within minutes is one lead, even with a new submission id', async () => {
    const db = fakeDb({ pages: [page()] });
    const a = await storeLead(db, { pageId: 'Page12345A', contact: null, clean, kind: 'lead-form', submissionId: 'submission-1' });
    const b = await storeLead(db, { pageId: 'Page12345A', contact: null, clean: { ...clean, EMAIL: 'ann@example.com' }, kind: 'lead-form', submissionId: 'submission-2' });
    expect([a.status, b.status]).toEqual(['stored', 'duplicate']);
    expect(db.tables.landing_page_leads).toHaveLength(1);
  });
  it('different answers from the same e-mail are a new inquiry and are stored', async () => {
    const db = fakeDb({ pages: [page()] });
    await storeLead(db, { pageId: 'Page12345A', contact: null, clean, kind: 'lead-form', submissionId: 'submission-1' });
    const c = await storeLead(db, { pageId: 'Page12345A', contact: null, clean: { ...clean, 'FIRST NAME': 'Anna' }, kind: 'lead-form', submissionId: 'submission-3' });
    expect(c.status).toBe('stored');
    expect(db.tables.landing_page_leads).toHaveLength(2);
  });
});

describe('live page publish gate (VP-134)', () => {
  const broken = (cfg) => ({ ...cfg, puck: { ...cfg.puck, content: cfg.puck.content.map((c, i) => (i === 0 ? { ...c, props: { ...c.props, headline: 'Hello {{firstname' } } : c)) } });
  const good = defaultConfig('puck-starter');
  it('a save that adds a critical problem to a live page is refused; one that was already there is not', () => {
    expect(() => assertNoNewCritical({ before: good, after: broken(good), page: { video_url: 'https://x.io/v.mp4', title: 'T' } })).toThrowError(/live page/);
    expect(() => assertNoNewCritical({ before: broken(good), after: broken(good), page: { video_url: 'https://x.io/v.mp4', title: 'T' } })).not.toThrow();
    expect(() => assertNoNewCritical({ before: good, after: good, page: { video_url: 'https://x.io/v.mp4', title: 'T' } })).not.toThrow();
  });
});

describe('scroll depth through IntersectionObserver (VP-098)', () => {
  beforeEach(() => { vi.useFakeTimers(); sessionStorage.clear(); document.body.innerHTML = ''; });
  it('records each milestone once when its marker enters the viewport (a lower milestone the visitor jumped past is recorded with it)', () => {
    const observers = [];
    window.IntersectionObserver = class { constructor(cb) { this.cb = cb; this.targets = []; observers.push(this); } observe(t) { this.targets.push(t); } unobserve() {} disconnect() {} };
    const sent = [];
    const tr = createTracker({ pageId: 'Page12345A', send: (b) => sent.push(...b.events), win: window, doc: document, setTimer: () => 0, clearTimer: () => {} });
    vi.advanceTimersByTime(2100);
    const io = observers[0];
    expect(io.targets.map((t) => t.getAttribute('data-vp-depth'))).toEqual(['25', '50', '75', '100']);
    io.cb([{ isIntersecting: true, target: io.targets[1] }]);
    io.cb([{ isIntersecting: true, target: io.targets[1] }, { isIntersecting: false, target: io.targets[2] }]);
    tr.flush();
    expect(sent.filter((e) => e.kind.startsWith('scroll_')).map((e) => e.kind)).toEqual(['scroll_25', 'scroll_50']);
    tr.stop();
    expect(document.querySelector('[data-vp-depth]')).toBeNull();
    delete window.IntersectionObserver; vi.useRealTimers();
  });
});
