import { describe, expect, it } from 'vitest';
import { sanitizeEvent, dedupeEvents, visitorSummary, funnel, mergeIntervals, watchedIntervals, retentionCurve, biggestDropOff, ctaPerformance, formReport, scrollDepth, deviceReport, sourceReport, assignVariant, wilson, abReport, recommendations, trackingAllowed, EVENT_KINDS, SERVER_ONLY_KINDS } from '../enhance/analyticsModel.js';

let n = 0;
const ev = (session, kind, ts, extra = {}) => ({ eventId: `e${(n += 1)}`, session, kind, ts, ...extra });

describe('events (VP-091, 092)', () => {
  it('accepts allow-listed browser events only; server-only kinds are refused', () => {
    expect(sanitizeEvent({ eventId: 'abcdef12', session: 'sess1234', kind: 'seek', value: 12.34, device: 'mobile', componentId: 'cta-1' })).toMatchObject({ kind: 'seek', value: 12.3, device: 'mobile' });
    ['booking_confirmed', 'purchase_confirmed', 'lead', 'view'].forEach((kind) => expect(sanitizeEvent({ eventId: 'abcdef12', session: 'sess1234', kind })).toBeNull());
    expect(sanitizeEvent({ eventId: 'x', session: 'sess1234', kind: 'seek' })).toBeNull();
    expect(sanitizeEvent({ eventId: 'abcdef12', session: 'sess1234', kind: 'seek', value: 'NaN', device: 'watch', source: '<script>' })).toMatchObject({ value: null, device: '', source: 'script' });
    expect(SERVER_ONLY_KINDS.every((k) => EVENT_KINDS.includes(k))).toBe(true);
  });
  it('de-duplicates by event id and counts eligible sessions separately from views', () => {
    const rows = [ev('a', 'view', 1), { ...ev('a', 'view', 1), eventId: 'dup' }, ev('b', 'play', 2), ev('c', 'view', 3)];
    const dup = [...rows, rows[0]];
    expect(dedupeEvents(dup)).toHaveLength(4);
    expect(visitorSummary(dup)).toEqual({ views: 3, eligibleSessions: 2, ignoredSessions: 1 });
  });
});

describe('funnel (VP-095, 102)', () => {
  const rows = [
    ev('a', 'view', 1), ev('a', 'play', 2), ev('a', 'progress_50', 3), ev('a', 'complete', 4), ev('a', 'cta_click', 5), ev('a', 'lead', 6),
    ev('b', 'view', 1), ev('b', 'play', 2), ev('b', 'cta_click', 3),
    ev('c', 'view', 1),
    ev('d', 'play', 2), ev('d', 'lead', 3),                       // never viewed: not in the cohort
    ev('e', 'lead', 1), ev('e', 'view', 5),                       // lead BEFORE the view: out of order
  ];
  it('uses one cohort and ordered events', () => {
    const f = funnel(rows);
    expect(f.cohort).toBe(4);
    expect(f.steps.map((s) => s.sessions)).toEqual([4, 2, 1, 1, 1, 1]);
    expect(f.steps[1]).toMatchObject({ rateOfPrevious: 50, rateOfFirst: 50 });
    expect(funnel([]).steps[0]).toMatchObject({ sessions: 0, rateOfFirst: null });
  });
  it('bookings count only integration-confirmed events', () => {
    const f = funnel([ev('a', 'view', 1), ev('a', 'booking_click', 2), ev('b', 'view', 1), ev('b', 'booking_confirmed', 3)], [{ kind: 'view', label: 'v' }, { kind: 'booking_confirmed', label: 'Booked' }]);
    expect(f.steps[1].sessions).toBe(1);
  });
});

describe('watching (VP-092, 093)', () => {
  it('counts watched time, not seeks', () => {
    const trace = [{ type: 'play', t: 0 }, { type: 'tick', t: 1 }, { type: 'tick', t: 2 }, { type: 'seek', t: 40 }, { type: 'tick', t: 41 }, { type: 'tick', t: 42 }, { type: 'pause', t: 43 }];
    expect(watchedIntervals(trace)).toEqual([{ from: 0, to: 2 }, { from: 41, to: 43 }]);          // 3..40 was skipped, not watched
    expect(watchedIntervals([{ type: 'play', t: 0 }, { type: 'tick', t: 1 }, { type: 'tick', t: 30 }, { type: 'tick', t: 31 }])).toEqual([{ from: 0, to: 1 }, { from: 30, to: 31 }]);
    expect(watchedIntervals([{ type: 'play', t: 5 }, { type: 'tick', t: 6 }, { type: 'seek', t: 0 }, { type: 'play', t: 0 }, { type: 'tick', t: 1 }, { type: 'tick', t: 2 }, { type: 'tick', t: 3 }, { type: 'tick', t: 4 }, { type: 'tick', t: 5 }, { type: 'tick', t: 5.5 }, { type: 'ended', t: 6 }])).toEqual([{ from: 0, to: 6 }]); // replay merges
    expect(watchedIntervals(null)).toEqual([]);
    expect(mergeIntervals([{ from: 0, to: 5 }, { from: 4, to: 9 }, { from: 20, to: 22 }, { from: 3, to: 3 }])).toEqual([{ from: 0, to: 9 }, { from: 20, to: 22 }]);
  });
  it('builds a retention curve and finds the drop only with enough sessions', () => {
    const full = [{ from: 0, to: 30 }]; const early = [{ from: 0, to: 10 }];
    const sessions = [...Array(15).fill(full), ...Array(15).fill(early)].map((x) => x);
    const curve = retentionCurve(sessions, 30, 10);
    expect(curve.points.map((p) => p.percent)).toEqual([100, 50, 50]);
    expect(biggestDropOff(curve)).toEqual({ at: 10, drop: 50 });
    expect(biggestDropOff(retentionCurve(sessions.slice(0, 5), 30, 10))).toBeNull();
    expect(retentionCurve([], 30)).toEqual({ sessions: 0, points: [] });
  });
});

describe('buttons, forms, scroll, device, source (VP-094..100)', () => {
  it('buttons by stable id and page revision, duplicates removed', () => {
    const rows = [ev('a', 'cue_shown', 1, { componentId: 'b1', revision: 2 }), ev('a', 'cue_click', 2, { componentId: 'b1', revision: 2 }), { ...ev('a', 'cue_click', 2, { componentId: 'b1', revision: 2 }), eventId: rows0 }, ev('b', 'cue_shown', 1, { componentId: 'b1', revision: 2 }), ev('a', 'cta_click', 3, { revision: 1 })];
    const p = ctaPerformance(rows);
    expect(p.find((x) => x.componentId === 'b1')).toMatchObject({ clicks: 2, uniqueSessions: 1, shownSessions: 2, clickRate: 50, revision: 2 });
    expect(p.find((x) => x.componentId === 'page-button').revision).toBe(1);
  });
  it('form conversion uses accepted submissions; abandonment needs a start; no answers anywhere', () => {
    const rows = [ev('a', 'view', 1), ev('a', 'form_start', 2), ev('a', 'lead', 3), ev('b', 'view', 1), ev('b', 'form_start', 2), ev('c', 'view', 1), ev('d', 'view', 1), ev('d', 'form_start', 2)];
    expect(formReport(rows)).toMatchObject({ viewers: 4, started: 3, completed: 1, abandoned: 2, conversionOfViewers: 25, completionOfStarted: 33.3, abandonmentOfStarted: 66.7 });
    expect(JSON.stringify(formReport(rows))).not.toMatch(/@|email/i);
    expect(formReport([])).toMatchObject({ conversionOfViewers: null });
  });
  it('scroll depth over viewers, device and source buckets', () => {
    const rows = [ev('a', 'view', 1, { device: 'mobile', source: 'news / email' }), ev('a', 'scroll_25', 2), ev('a', 'scroll_50', 3), ev('b', 'view', 1, { device: 'desktop' }), ev('c', 'view', 1, { device: 'mobile' })];
    expect(scrollDepth(rows).map((s) => s.percent)).toEqual([33.3, 33.3, 0, 0]);
    expect(deviceReport(rows)).toEqual([{ name: 'mobile', sessions: 2 }, { name: 'desktop', sessions: 1 }]);
    expect(sourceReport(rows)[0]).toEqual({ name: 'Direct or unknown', sessions: 2 });
  });
});

describe('A/B testing (VP-103)', () => {
  const arms = [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }];
  it('assignment is stable and roughly follows the weights', () => {
    expect(assignVariant('s1', 'exp', arms)).toBe(assignVariant('s1', 'exp', arms));
    const counts = { a: 0, b: 0 }; for (let i = 0; i < 2000; i += 1) counts[assignVariant(`s${i}`, 'exp', arms)] += 1;
    expect(counts.a).toBeGreaterThan(850); expect(counts.a).toBeLessThan(1150);
    expect(assignVariant('s', 'x', [])).toBeNull();
    const skew = { a: 0, b: 0 }; for (let i = 0; i < 2000; i += 1) skew[assignVariant(`s${i}`, 'exp', [{ id: 'a', weight: 9 }, { id: 'b', weight: 1 }])] += 1;
    expect(skew.a).toBeGreaterThan(1700);
  });
  const mk = (arm, exposures, conversions, prefix) => Array.from({ length: exposures }, (_, i) => [ev(`${prefix}${i}`, 'ab_exposure', 1, { variant: arm }), ...(i < conversions ? [ev(`${prefix}${i}`, 'lead', 2)] : [])]).flat();
  it('names no winner on a small sample', () => {
    const r = abReport([...mk('a', 20, 5, 'x'), ...mk('b', 20, 1, 'y')], { experimentId: 'exp', arms });
    expect(r.winner).toBeNull(); expect(r.note).toMatch(/Not enough data/);
  });
  it('names a winner only when intervals separate with enough data', () => {
    const r = abReport([...mk('a', 400, 120, 'x'), ...mk('b', 400, 40, 'y')], { experimentId: 'exp', arms });
    expect(r.winner).toBe('a'); expect(r.arms[0].interval.low).toBeGreaterThan(r.arms[1].interval.high);
    const close = abReport([...mk('a', 400, 52, 'x'), ...mk('b', 400, 44, 'y')], { experimentId: 'exp', arms });
    expect(close.winner).toBeNull(); expect(close.note).toMatch(/too close/);
    expect(abReport([], { experimentId: 'e', arms: [{ id: 'a', weight: 1 }] }).note).toMatch(/two variants/);
    expect(wilson(0, 0)).toEqual({ low: null, high: null }); expect(wilson(50, 100).low).toBeLessThan(50);
  });
  it('keys the report by experiment: reused arm ids are not pooled, legacy events only when unambiguous', () => {
    const two = [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }];
    const tag = (rows, experimentId) => rows.map((r) => (r.kind === 'ab_exposure' ? { ...r, experimentId } : r));
    const rows = [...tag(mk('a', 30, 3, 'p'), 'e1'), ...tag(mk('a', 50, 5, 'q'), 'e2'), ...tag(mk('b', 40, 4, 'r'), 'e1')];
    const e1 = abReport(rows, { experimentId: 'e1', arms: two });
    expect(e1.arms.find((a) => a.id === 'a').exposures).toBe(30); expect(e1.arms.find((a) => a.id === 'b').exposures).toBe(40);
    expect(abReport(rows, { experimentId: 'e2', arms: two }).arms.find((a) => a.id === 'a').exposures).toBe(50);
    const legacy = mk('a', 10, 1, 'l');
    const shared = [{ id: 'e1', arms: two }, { id: 'e2', arms: two }];
    expect(abReport(legacy, { experimentId: 'e1', arms: two, experiments: shared }).arms[0].exposures).toBe(0);   // ambiguous: dropped
    const distinct = [{ id: 'e1', arms: two }, { id: 'e2', arms: [{ id: 'x' }, { id: 'y' }] }];
    expect(abReport(legacy, { experimentId: 'e1', arms: two, experiments: distinct }).arms[0].exposures).toBe(10);  // unambiguous: attributed
    expect(abReport(legacy, { experimentId: 'e1', arms: two }).arms[0].exposures).toBe(10);                          // no other experiments known
    expect(sanitizeEvent({ eventId: 'abcdef12', session: 'sess1234', kind: 'ab_exposure', variant: 'a', experimentId: 'e1' }).experimentId).toBe('e1');
  });
  it('conversions before the exposure do not count', () => {
    const rows = [ev('s', 'lead', 0), ev('s', 'ab_exposure', 5, { variant: 'a' })];
    expect(abReport(rows, { experimentId: 'e', arms }).arms.find((a) => a.id === 'a').conversions).toBe(0);
  });
});

describe('recommendations (VP-104) and consent', () => {
  it('says so when there is too little data; never invents a lift', () => {
    expect(recommendations({ funnelReport: { cohort: 5, steps: [] } })[0].id).toBe('sample');
  });
  it('words the play observation as plays per 100 views when only totals exist', () => {
    const f = { cohort: 200, steps: [{ kind: 'play', sessions: 20, rateOfFirst: 10 }] };
    const t = recommendations({ funnelReport: f, totalsOnly: true }).find((x) => x.id === 'low-play').text;
    expect(t).toMatch(/Only 10 plays per 100 views/); expect(t).not.toMatch(/visitors/);
    expect(recommendations({ funnelReport: f }).find((x) => x.id === 'low-play').text).toMatch(/10% of visitors/);
  });
  it('explains observations with their evidence', () => {
    const f = { cohort: 100, steps: [{ kind: 'view', sessions: 100, rateOfFirst: 100 }, { kind: 'play', sessions: 20, rateOfFirst: 20 }] };
    const r = recommendations({ funnelReport: f, forms: { started: 20, abandonmentOfStarted: 70 }, scroll: [{ milestone: 50, percent: 10 }], devices: [{ name: 'mobile', sessions: 80 }, { name: 'desktop', sessions: 20 }] });
    expect(r.map((x) => x.id)).toEqual(expect.arrayContaining(['low-play', 'form-abandon', 'low-scroll', 'mobile-heavy']));
    expect(JSON.stringify(r)).not.toMatch(/increase|lift|%\s*more revenue/i);
    r.forEach((x) => expect(x.evidence).toBeTruthy());
  });
  it('honours Do Not Track and opt-out', () => {
    expect(trackingAllowed({})).toBe(true); expect(trackingAllowed({ doNotTrack: true })).toBe(false); expect(trackingAllowed({ optedOut: true })).toBe(false);
  });
});
const rows0 = 'e-dup-click';

describe('cue click rate when shown and field-level form drop-off', () => {
  let k = 0;
  const e = (session, kind, ts, extra = {}) => ({ eventId: `z${(k += 1)}`, session, kind, ts, ...extra });
  it('divides the visits that clicked a shown cue by the visits it was shown to; null when it was never recorded as shown', async () => {
    const { ctaPerformance } = await import('../enhance/analyticsModel.js');
    const rows = [
      e('s1aaaaaa', 'cue_shown', 1, { componentId: 'cue-c1' }), e('s2aaaaaa', 'cue_shown', 1, { componentId: 'cue-c1' }), e('s3aaaaaa', 'cue_shown', 1, { componentId: 'cue-c1' }), e('s4aaaaaa', 'cue_shown', 1, { componentId: 'cue-c1' }),
      e('s1aaaaaa', 'cue_click', 2, { componentId: 'cue-c1' }), e('s1aaaaaa', 'cue_click', 3, { componentId: 'cue-c1' }), e('s2aaaaaa', 'cue_click', 2, { componentId: 'cue-c1' }),
      e('s9aaaaaa', 'cta_click', 2, { componentId: 'button-1' }),
    ];
    const out = ctaPerformance(rows);
    expect(out.find((x) => x.componentId === 'cue-c1')).toMatchObject({ clicks: 3, uniqueSessions: 2, shownSessions: 4, clickRate: 50 });
    expect(out.find((x) => x.componentId === 'button-1')).toMatchObject({ shownSessions: 0, clickRate: null });
    expect(ctaPerformance([e('s1aaaaaa', 'cue_shown', 1, { componentId: 'cue-z' })])[0]).toMatchObject({ clicks: 0, shownSessions: 1, clickRate: 0 });
  });
  it('reports how far visitors got in each form and where they stopped, counting a sent form as finished', async () => {
    const { formFieldReport } = await import('../enhance/analyticsModel.js');
    const fs = (s, v, ts = 1) => e(s, 'form_start', ts, { componentId: 'form-1', value: v });
    const rows = [
      fs('a1aaaaaa', 1), fs('a2aaaaaa', 1), fs('a2aaaaaa', 2, 2), fs('a3aaaaaa', 1), fs('a3aaaaaa', 2, 2), fs('a3aaaaaa', 3, 3), e('a3aaaaaa', 'lead', 9),
      fs('a4aaaaaa', 1), fs('a4aaaaaa', 2, 2), fs('a4aaaaaa', 3, 3),
      e('b1aaaaaa', 'form_start', 1, { componentId: 'video-form-x', value: 1 }),   // not a page form: left out
    ];
    const r = formFieldReport(rows);
    expect(r.forms).toHaveLength(1);
    expect(r.forms[0]).toMatchObject({ componentId: 'form-1', started: 4, sent: 1, stopped: 3 });
    expect(r.forms[0].fields.map((f) => [f.field, f.reached, f.stoppedHere])).toEqual([[1, 4, 1], [2, 3, 1], [3, 2, 1]]);
    expect(r.forms[0].fields[0].reachedRate).toBe(100);
    // a lead dated a fraction of a second before the first form start (arrival skew) still finishes the form
    const skew = formFieldReport([e('c1aaaaaa', 'form_start', 1000, { componentId: 'form-1', value: 1 }), e('c1aaaaaa', 'lead', 400)]);
    expect(skew.forms[0]).toMatchObject({ sent: 1, stopped: 0 });
    expect(formFieldReport([e('c2aaaaaa', 'form_start', 9000, { componentId: 'form-1', value: 1 }), e('c2aaaaaa', 'lead', 1000)]).forms[0]).toMatchObject({ sent: 0, stopped: 1 });
    expect(formFieldReport([]).forms).toEqual([]);
  });
});
