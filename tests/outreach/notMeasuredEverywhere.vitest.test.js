// @vitest-environment jsdom
// VO-10: "Not measured" is ONE rule on every surface (library cards, totals row, reach card, results table and drawer, prospect rows,
// engagement report, prospect engagement card, CSV exports). All data below is SYNTHETIC. A measured zero shows 0; an unloaded or failed
// campaign shows "Not measured" and is never counted as 0.
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../apps/video-outreach/src/lib/editor/publish/publishClient.js', () => ({
  fetchVideoStats: vi.fn(async (_c, id) => {
    if (id === 'v1') return [{ contactId: 'a', views: 2, plays: 1, completes: 0, ctaClicks: 3, leads: 1, progress: 40 }];
    if (id === 'v3') return []; // loaded, nobody opened: a measured zero
    throw new Error('network'); // v2 failed to load: not measured
  }),
}));
vi.mock('../../apps/video-outreach/src/lib/hybrid-supabase.js', () => {
  const rows = [{ id: 'v1', title: 'Loaded', updated_at: '2026-12-01', campaign: { name: 'Loaded', contacts: 3 } }, { id: 'v2', title: 'Failed', updated_at: '2026-12-02', campaign: { name: 'Failed', contacts: 5 } }, { id: 'v3', title: 'Empty', updated_at: '2026-12-03', campaign: { name: 'Empty', contacts: 1 } }];
  const q = { select: () => q, eq: () => q, order: () => q, limit: async () => ({ data: globalThis.__voRows ?? rows, error: null }) };
  return { supabase: { supabase: { from: () => q }, refreshUserHeader: async () => {} } };
});

import { OutreachStudio } from '../../apps/video-outreach/src/components/OutreachStudio.js';
import { saveToLibrary } from '../../apps/video-outreach/src/lib/outreach/draft.js';
import { isMeasured, measuredText, summarizeLoaded, combineMeasured, ownGet, dataMap, NOT_MEASURED } from '../../apps/video-outreach/src/lib/outreach/campaignStats.js';
import { renderProspectTable } from '../../apps/video-outreach/src/components/outreach/ProspectTable.js';
import { renderBulkCard, renderEngagementCard } from '../../apps/video-outreach/src/components/outreach/CampaignInsights.js';
import { reportRows, reportCsv, reportTotals, mapEngagement, countText, campaignsForReport, compareCampaigns, rateText } from '../../apps/video-outreach/src/lib/outreach/engagementReport.js';
import { recomputeEngagement, reconcileEngagement } from '../../apps/video-outreach/src/lib/outreach/engagementReconcile.js';
import { buildEngagement, rankEngagement, engagementCsv } from '../../apps/video-outreach/src/lib/outreach/engagement.js';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('the shared rule', () => {
  it('whitespace-only, hex and exponent strings are not measured; "0" and plain decimals are', () => {
    expect(['   ', '\t', '0x10', '1e3', '0b1', 'N/A', '—', '1,5'].map(isMeasured)).toEqual(Array(8).fill(false));
    expect(['0', '12', '-3.5', '.5', 7, 0].map(isMeasured)).toEqual(Array(6).fill(true));
    expect(measuredText('   ')).toBe(NOT_MEASURED);
  });
  it('measured means a finite number (0 included); null, undefined, "", NaN, text and booleans are not measured', () => {
    expect([0, '0', 5].map(isMeasured)).toEqual([true, true, true]);
    expect([null, undefined, '', NaN, 'x', true, false].map(isMeasured)).toEqual([false, false, false, false, false, false, false]);
    expect(measuredText(0)).toBe('0'); expect(measuredText(null)).toBe(NOT_MEASURED); expect(NOT_MEASURED).toBe('Not measured');
  });
  it('the report and the studio use the same words (one constant, no second spelling)', () => {
    expect(countText(undefined)).toBe(NOT_MEASURED); expect(rateText(null, null, 3)).toBe(NOT_MEASURED); expect(rateText(null, 0, 0)).toBe('— (0 of 0)');
  });
  it('summarizeLoaded: unloaded/failed stats are null, a loaded empty list is a real zero summary', () => {
    expect(summarizeLoaded(undefined)).toBeNull(); expect(summarizeLoaded(null)).toBeNull();
    expect(summarizeLoaded([])).toMatchObject({ watched: 0, clicks: 0 });
  });
  it('combineMeasured skips unmeasured campaigns and says how many were measured; none measured gives null, not 0', () => {
    const a = summarizeLoaded([{ contactId: 'a', views: 1, plays: 1, ctaClicks: 2 }]);
    expect(combineMeasured([a, null, summarizeLoaded([])])).toMatchObject({ watched: 1, clicks: 2, measuredCampaigns: 2, totalCampaigns: 3 });
    expect(combineMeasured([null, undefined])).toMatchObject({ watched: null, clicks: null, opened: null, measuredCampaigns: 0, totalCampaigns: 2, reach: null });
  });
  it('ownGet reads own keys of a plain object or a Map only', () => {
    expect(ownGet({ a: 1 }, 'a')).toBe(1); expect(ownGet({}, 'constructor')).toBeUndefined(); expect(ownGet({}, '__proto__')).toBeUndefined();
    expect(ownGet(dataMap([['__proto__', 5]]), '__proto__')).toBe(5); expect(ownGet(new Map([['constructor', 2]]), 'constructor')).toBe(2); expect(ownGet(null, 'x')).toBeUndefined();
  });
});

describe('Campaigns step in the mounted studio: library cards, totals, reach card, results table and drawer', () => {
  beforeEach(() => {
    document.body.innerHTML = ''; localStorage.clear();
    globalThis.window.Clerk = { user: { id: 'u1' } };
    for (const [id, n] of [['v1', 'Loaded'], ['v2', 'Failed'], ['v3', 'Empty']]) saveToLibrary({ name: n, contacts: [{ id: 'c' }], campaign: { id, links: [] } }, localStorage, Date.now() - (id === 'v1' ? 3 : id === 'v2' ? 2 : 1));
  });
  it('shows Not measured for the failed campaign and 0 for the loaded empty one, everywhere', async () => {
    const root = OutreachStudio(); document.body.appendChild(root);
    await tick(100); await tick(100); // the Videos home loads the campaigns when shown
    const card = (id) => root.querySelector(`[data-library-item="${id}"]`).textContent;
    expect(card('v2')).toContain(NOT_MEASURED); expect(card('v2')).not.toMatch(/\b0 watched|\b0 click/);
    expect(root.querySelector('[data-library-item="v2"] [data-library-stats]').getAttribute('data-library-stats')).toBe('not-measured');
    expect(card('v3')).toMatch(/0 watched/); expect(card('v3')).not.toContain(NOT_MEASURED);
    expect(card('v1')).toMatch(/1 watched/);
    const total = (l) => root.querySelector(`[data-outreach-total="${l}"]`);
    expect(total('Watched').textContent).toMatch(/^1/); // only the measured campaigns are summed; v2 is not a 0 in the sum
    expect(total('Button clicks').textContent).toMatch(/^3/);
    expect(total('Watched').textContent).toMatch(/2 of 3 campaigns measured/);
    const reach = root.querySelector('[data-outreach-reach]').textContent;
    expect(reach).toMatch(/Counts only the 2 of 3 campaigns/);
    // results table: the failed row says Not measured twice (watched, clicks); the empty one shows 0 and 0
    const tableCells = [...root.querySelectorAll('button')].filter((b) => ['Loaded', 'Failed', 'Empty'].includes(b.textContent));
    const cellsOf = (name) => { const kids = [...tableCells.find((b) => b.textContent === name).parentElement.children]; const i = kids.findIndex((k) => k.textContent === name); return kids.slice(i + 2, i + 5).map((c) => c.textContent); }; // Videos, Watched, Clicks
    expect(cellsOf('Failed')).toEqual(['5', NOT_MEASURED, NOT_MEASURED]);
    expect(cellsOf('Empty')).toEqual(['1', '0', '0']);
    expect(cellsOf('Loaded')).toEqual(['3', '1', '3']);
    // the drawer of the failed campaign does not claim nobody opened a link
    tableCells.find((b) => b.textContent === 'Failed').click(); await tick(10);
    const drawerText = root.textContent;
    expect(drawerText).toContain("this campaign's numbers did not load");
    expect(drawerText).not.toMatch(/Nobody has opened a personal link yet\.[\s\S]*Failed/);
  });
});

describe('readiness card: only a measured number renders as a value', () => {
  it('the Average tile is a number with a % unit, never free text', () => {
    const c = renderBulkCard({ draft: {}, contacts: [], links: [], stage: 30, setStage() {}, downloadText() {} });
    const tiles = [...c.querySelectorAll('div')].filter((d) => d.children.length === 2 && d.children[1].textContent === 'Average');
    expect(tiles[0].children[0].textContent).toBe('0%');
  });
});

describe('every campaign unloaded: totals and reach say Not measured, not 0', () => {
  it('with no saved campaigns the reach card says so, not that numbers failed to load', async () => {
    document.body.innerHTML = ''; localStorage.clear(); globalThis.window.Clerk = { user: { id: 'u1' } }; globalThis.__voRows = [];
    try {
      const root = OutreachStudio(); document.body.appendChild(root);
      await tick(100); await tick(100);
      const reach = root.querySelector('[data-outreach-reach]').textContent;
      expect(reach).toContain('No campaigns yet.'); expect(reach).not.toMatch(/have not loaded/);
    } finally { delete globalThis.__voRows; }
  });
  it('combined.watched / clicks are null and display as Not measured', () => {
    const c = combineMeasured([null, null]);
    expect([c.watched, c.clicks].map(measuredText)).toEqual([NOT_MEASURED, NOT_MEASURED]);
  });
  it('campaignsForReport: unloaded or failed gets summary null; a loaded empty list is summarised (a measured zero); prototype names are ignored', () => {
    const rows = [{ id: 'a', title: 'A' }, { id: 'constructor', title: 'C' }, { id: 'e', title: 'E' }];
    const stats = dataMap([['e', []]]);
    const out = campaignsForReport(rows, stats, summarizeLoaded);
    expect(out.map((o) => o.summary === null)).toEqual([true, true, false]);
    const cmp = compareCampaigns(out);
    expect(cmp.rows.map((r) => r.measured)).toEqual([false, false, true]);
    expect(cmp.rows[2].watched).toBe(0); expect(cmp.rows[0].watched).toBeNull();
  });
});

describe('prospect rows (watched column and tab)', () => {
  const links = [{ contactId: 'a', name: 'Ann', link: 'https://x/a' }];
  const mount = (stats) => { document.body.replaceChildren(renderProspectTable({ links, contacts: [{ id: 'a' }], stats })); return document.querySelector('[data-outreach-watch]'); };
  it('stats not loaded: Not measured; loaded with no row for the prospect: a measured 0%; loaded row: its percentage', () => {
    expect(mount(null).textContent).toBe(NOT_MEASURED);
    expect(mount(Object.create(null)).textContent).toBe('0%');
    expect(mount({ a: { progress: 40, plays: 1 } }).textContent).toBe('40%');
  });
  it('the Watched tab is not a 0 when nothing loaded', () => {
    mount(null);
    expect(document.querySelector('[data-prospect-filter="watched"]').textContent).toBe(`Watched (${NOT_MEASURED})`);
    mount({});
    expect(document.querySelector('[data-prospect-filter="watched"]').textContent).toBe('Watched 0');
  });
  it('a contact id like constructor or __proto__ is not read from the object prototype', () => {
    document.body.replaceChildren(renderProspectTable({ links: [{ contactId: 'constructor', name: 'C', link: 'x' }, { contactId: '__proto__', name: 'P', link: 'x' }], contacts: [], stats: {} }));
    expect([...document.querySelectorAll('[data-outreach-status]')].map((x) => x.getAttribute('data-outreach-status'))).toEqual(['generated', 'generated']);
    expect([...document.querySelectorAll('[data-outreach-watch]')].map((x) => x.textContent)).toEqual(['0%', '0%']);
  });
});

describe('prospect engagement card and its CSV', () => {
  const base = (over) => ({ links: [{ contactId: 'p1', name: 'Ann' }], contacts: [{ id: 'p1', firstName: 'Ann' }], byContact: { p1: { views: 1, plays: 1 } }, downloadText() {}, rerender() {}, ...over });
  const tile = (card, label) => [...card.querySelectorAll('div')].find((d) => d.children.length >= 2 && d.children[1].textContent === label && d.children[0].children.length === 0)?.children[0].textContent;
  it('activity not loaded says Not measured instead of implying nobody opened a link', () => {
    const c = renderEngagementCard(base({ byContact: null }));
    expect(c.textContent).toContain(NOT_MEASURED); expect(c.textContent).not.toMatch(/once prospects open/);
    expect(renderEngagementCard(base({ byContact: null, loading: true })).textContent).toContain('Loading activity');
  });
  it('tiles: events not read -> Not measured; read -> a measured 0', () => {
    expect(tile(renderEngagementCard(base()), 'Came back')).toBe(NOT_MEASURED);
    expect(tile(renderEngagementCard(base()), 'Opened')).toBe('1');
    expect(tile(renderEngagementCard(base({ interactions: { status: 'ready', events: [] }, pageRows: [] })), 'Came back')).toBe('0');
  });
  it('CSV: event-only columns are blank until the events were read; then a measured 0; product/service stay blank (not told apart)', () => {
    const parse = (csv) => csv.split('\r\n').map((l) => l.split(','));
    const prospects = [{ id: 'p1', name: 'Ann' }];
    const { records } = buildEngagement({ videoByContact: { p1: { views: 1, plays: 1 } } });
    const ranked = rankEngagement(prospects, records);
    const [head, notRead] = parse(engagementCsv(ranked, { eventsMeasured: false, kindsMeasured: false }));
    const at = (r, h) => r[head.indexOf(h)];
    for (const h of ['booking_clicks', 'bookings_confirmed', 'product_clicks', 'service_clicks', 'form_started', 'repeat_visits', 'max_scroll']) expect(at(notRead, h)).toBe('');
    expect(at(notRead, 'views')).toBe('1'); expect(at(notRead, 'form_sent')).toBe('0'); // recorded by the video itself: a measured 0
    const [, read] = parse(engagementCsv(ranked, { eventsMeasured: true, kindsMeasured: false }));
    expect(at(read, 'booking_clicks')).toBe('0'); expect(at(read, 'repeat_visits')).toBe('0'); expect(at(read, 'product_clicks')).toBe('');
  });
  it('contact ids named constructor / __proto__ build their own records and never touch Object.prototype', () => {
    const before = Object.getOwnPropertyNames(Object.prototype).sort().join();
    const { records } = buildEngagement({ videoByContact: dataMap([['constructor', { views: 2, plays: 1 }], ['__proto__', { views: 1 }]]), pageContactToProspect: { pc: 'constructor' }, events: [{ eventId: 'e', session: 's', kind: 'view', ts: 1, contactId: 'pc' }] });
    expect(records.constructor.views).toBe(2); expect(Object.keys(records).sort()).toEqual(['__proto__', 'constructor']);
    expect(typeof Object.prototype.views).toBe('undefined'); expect(Object.getOwnPropertyNames(Object.prototype).sort().join()).toBe(before);
    const ranked = rankEngagement([{ id: 'constructor', name: 'C' }, { id: 'toString', name: 'T' }], records);
    expect(ranked[0].rec.views).toBe(2); expect(ranked.find((r) => r.prospect.id === 'toString').rec.score).toBe(0);
    const c = renderEngagementCard({ links: [{ contactId: 'constructor', name: 'C' }], contacts: [{ id: 'constructor' }], byContact: dataMap([['constructor', { views: 2, plays: 1 }]]), downloadText() {}, rerender() {} });
    expect(c.querySelector('[data-engagement-row="constructor"]')).toBeTruthy();
  });
});

describe('engagement report CSV round trip: blank = not measured, 0 = measured zero', () => {
  const parse = (csv) => csv.trim().split('\r\n').map((l) => l.split(','));
  it('a missing column exports blank, a measured 0 exports 0, and the two read back differently', () => {
    const eng = mapEngagement([{ contact_id: 'a', sessions: 2, plays: 0, pauses: null, max_progress: null, watch_seconds: 0, cta_clicks: 0, leads: 0, thumbnail_clicks: 0 }]);
    const rows = reportRows(eng, [{ contactId: 'a', name: 'Ann' }, { contactId: 'z', name: 'Zed' }], {});
    const [head, ann, zed] = parse(reportCsv(rows));
    const at = (r, h) => r[head.findIndex((x) => x.startsWith(h))];
    expect(at(ann, 'Pauses')).toBe(''); expect(at(ann, 'Furthest point')).toBe('');
    expect(at(ann, 'Plays')).toBe('0'); expect(at(ann, 'Button clicks')).toBe('0');
    expect(at(zed, 'Sessions')).toBe('0'); // loaded report, no row: a measured zero
    expect(reportCsv(rows)).not.toMatch(/Not measured,|—/);
  });
  it('the totals line a column nobody reported as Not measured, not 0', () => {
    const rows = reportRows(mapEngagement([{ contact_id: 'a', sessions: 1, plays: 1, pauses: null }]), [{ contactId: 'a' }], {});
    const t = reportTotals(rows);
    expect(t.pauses).toBeNull(); expect(countText(t.pauses)).toBe(NOT_MEASURED); expect(t.opened).toBe(1);
  });
});

describe('prototype-free maps keyed by data (report and reconcile)', () => {
  it('reconcile handles session ids like __proto__ and constructor', () => {
    const range = { from: '2026-12-01', to: '2026-12-31' };
    const raw = {
      sessions: [{ id: '__proto__', contact_id: 'a', played: true, max_progress: 0.5, watch_seconds: 3, started_at: '2026-12-02T10:00:00Z' }, { id: 'constructor', contact_id: 'a', played: false, max_progress: 0, watch_seconds: 0, started_at: '2026-12-03T10:00:00Z' }],
      events: [{ session_id: '__proto__', type: 'pause' }, { session_id: 'constructor', type: 'cta_click' }, { session_id: 'toString', type: 'pause' }], clicks: [],
    };
    const a = mapEngagement(recomputeEngagement(raw, range)).find((r) => r.contactId === 'a');
    expect(a).toMatchObject({ sessions: 2, pauses: 1, ctaClicks: 1 });
    expect(reconcileEngagement(mapEngagement(recomputeEngagement(raw, range)), raw, range).ok).toBe(true);
  });
  it('a contact named constructor / __proto__ is not read from the prototype in the report rows', () => {
    const rows = reportRows([], [{ contactId: 'constructor', name: 'C' }, { contactId: '__proto__', name: 'P' }], {});
    expect(rows.map((r) => r.business)).toEqual(['', '']);
    expect(rows.map((r) => r.email)).toEqual(['', '']);
  });
});
