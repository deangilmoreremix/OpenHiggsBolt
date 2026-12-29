// apps/video-outreach/src/lib/outreach/engagement.js
//
// Per-prospect and campaign engagement (Phase 23), pure logic. Combines what the campaign video recorded (fetchVideoStats rows),
// what a prospect's Video Page recorded (page_events_by_contact rows and, when loaded, interaction events: scroll depth, booking
// and product/service clicks, form starts, repeat visits) and an optional heat summary into one record per prospect, then scores
// it with FIXED RULES from activity that actually happened.
//
// What this is not: no purchase or reply probability, no guessing from absence. A prospect with no recorded activity scores 0 and
// says so. Visitors who opted out or send Do Not Track never reach these numbers (consent is applied to every row), and form
// events carry no field values: only the fact that a form was started or submitted.
//
//   buildEngagement({ videoByContact, pageByContact, events, heat, componentKinds, pageContactToProspect })  { records, summary }
//   scoreEngagement(rec)             { score, band, reasons }   the rules are WEIGHTS below
//   allowedEvents(events)            drops opted-out and Do-Not-Track rows, repeats and every non-allow-listed field

import { ownGet } from './campaignStats.js';

export const WEIGHTS = Object.freeze({ view: 2, play: 6, watch50: 6, watch90: 8, complete: 6, cta: 14, booking: 20, productOrService: 8, formStart: 4, formSubmit: 24, repeat: 8, scroll75: 3, heat: 2 });
export const BANDS = Object.freeze([{ id: 'none', label: 'No activity', min: 0 }, { id: 'low', label: 'Light', min: 1 }, { id: 'medium', label: 'Engaged', min: 15 }, { id: 'high', label: 'Highly engaged', min: 40 }]);
export const NOTE = 'Scores add up what was recorded (opens, plays, clicks, forms). They say nothing about whether someone will buy or reply.';

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const pct = (v) => Math.max(0, Math.min(100, Math.round(n(v))));

// Only these keys of an event are ever read. Form field values, free text, emails, IPs and user agents are never carried.
const KEEP = ['eventId', 'session', 'kind', 'ts', 'contactId', 'componentId', 'value'];
const KINDS = new Set(['view', 'play', 'progress_25', 'progress_50', 'progress_75', 'complete', 'cta_click', 'lead', 'booking_click', 'booking_confirmed', 'form_start', 'scroll_25', 'scroll_50', 'scroll_75', 'scroll_100', 'cue_click']);

/** Consent first: an opted-out or Do-Not-Track row is dropped before anything is counted. Same eventId twice counts once. */
export function allowedEvents(events) {
  const seen = new Set();
  const out = [];
  (Array.isArray(events) ? events : []).forEach((e) => {
    if (!e || typeof e !== 'object' || e.optedOut === true || e.doNotTrack === true || e.dnt === true || e.consent === false) return;
    if (!KINDS.has(e.kind)) return;
    const key = e.eventId || `${e.session}|${e.kind}|${e.componentId || ''}|${e.ts}`;
    if (seen.has(key)) return;
    seen.add(key);
    const row = {};
    KEEP.forEach((k) => { if (e[k] !== undefined) row[k] = e[k]; });
    // A form event never carries what was typed.
    if (e.kind === 'form_start' || e.kind === 'lead') delete row.value;
    out.push(row);
  });
  return out;
}

const blank = (id) => ({ prospectId: id, views: 0, plays: 0, watchPercent: 0, completes: 0, ctaClicks: 0, bookingClicks: 0, bookingsConfirmed: 0, productClicks: 0, serviceClicks: 0, formStarts: 0, formSubmits: 0, visits: 0, repeatVisits: 0, maxScroll: 0, heatClicks: 0, watchSeconds: 0, lastSeen: '', sources: [] });
const later = (a, b) => (!a || Date.parse(b) > Date.parse(a) ? b : a);

/**
 * @param {{videoByContact?:Record<string,object>|null, pageByContact?:Record<string,object>|null, events?:object[], heat?:Record<string,number>,
 *   componentKinds?:Record<string,'product'|'service'>, pageContactToProspect?:Record<string,string>}} input
 *   videoByContact: fetchVideoStats rows keyed by contact id (the video campaign's contact ids ARE the prospect ids)
 *   pageByContact:  fetchContactStats rows keyed by Video Pages contact id; mapped to prospects through pageContactToProspect
 *   events:         interaction rows (analyticsModel shape); their contactId is a Video Pages contact id
 *   heat:           { [prospectId]: number of recorded heat clicks }
 * @returns {{records:Record<string,object>, summary:object}}
 */
export function buildEngagement({ videoByContact = null, pageByContact = null, events = [], heat = {}, componentKinds = {}, pageContactToProspect = {} } = {}) {
  const records = Object.create(null); // keyed by data (contact ids): prototype-free, so "constructor" or "__proto__" is just an id
  const get = (id) => (records[id] ||= blank(id));
  const mark = (r, src) => { if (!r.sources.includes(src)) r.sources.push(src); };

  Object.entries(videoByContact || {}).forEach(([id, s]) => {
    const r = get(String(id)); mark(r, 'video');
    r.views += n(s.views); r.plays += n(s.plays); r.completes += n(s.completes); r.ctaClicks += n(s.ctaClicks); r.formSubmits += n(s.leads);
    r.watchPercent = Math.max(r.watchPercent, n(s.completes) > 0 ? 100 : pct(s.progress)); r.watchSeconds += n(s.watchSeconds);
    if (s.lastSeen) r.lastSeen = later(r.lastSeen, s.lastSeen);
  });
  Object.entries(pageByContact || {}).forEach(([cid, s]) => {
    const pid = ownGet(pageContactToProspect, cid); if (!pid) return;       // a visitor nobody was named for is not attributed
    const r = get(String(pid)); mark(r, 'page');
    r.views += n(s.views); r.plays += n(s.plays); r.completes += n(s.completes); r.ctaClicks += n(s.ctaClicks); r.formSubmits += n(s.leads);
    r.watchPercent = Math.max(r.watchPercent, n(s.completes) > 0 ? 100 : pct(s.maxProgress));
    if (s.lastSeen) r.lastSeen = later(r.lastSeen, s.lastSeen);
  });

  // Interaction events add what the counters above cannot see: scroll, bookings, product and service clicks, form starts, repeat visits.
  const visitsBy = Object.create(null);
  allowedEvents(events).forEach((e) => {
    const pid = ownGet(pageContactToProspect, e.contactId); if (!pid) return;
    const r = get(String(pid)); mark(r, 'events');
    if (e.kind === 'view') { (visitsBy[pid] ||= new Set()).add(e.session); }
    else if (e.kind === 'booking_click') r.bookingClicks += 1;
    else if (e.kind === 'booking_confirmed') r.bookingsConfirmed += 1; // only a recorded confirmation is a booking; a click is only a click
    else if (e.kind === 'form_start') r.formStarts += 1;
    else if (e.kind.startsWith('scroll_')) r.maxScroll = Math.max(r.maxScroll, n(e.kind.slice(7)));
    else if (e.kind === 'cue_click') { const k = ownGet(componentKinds, e.componentId); if (k === 'product') r.productClicks += 1; else if (k === 'service') r.serviceClicks += 1; }
  });
  Object.entries(visitsBy).forEach(([pid, set]) => { const r = records[pid]; r.visits = set.size; r.repeatVisits = Math.max(0, set.size - 1); });
  Object.entries(heat || {}).forEach(([pid, c]) => { if (n(c) > 0) { const r = get(String(pid)); r.heatClicks = Math.round(n(c)); mark(r, 'heat'); } });

  Object.values(records).forEach((r) => { Object.assign(r, scoreEngagement(r)); });
  return { records, summary: summarizeEngagement(Object.values(records)) };
}

/** @returns {{score:number, band:string, bandLabel:string, reasons:string[]}} every point has a reason; zero activity scores 0. */
export function scoreEngagement(rec) {
  const r = rec || {};
  let score = 0; const reasons = [];
  const add = (pts, why) => { score += pts; reasons.push(why); };
  if (n(r.views) > 0) add(WEIGHTS.view, 'Opened the page');
  if (n(r.plays) > 0) add(WEIGHTS.play, 'Played the video');
  if (n(r.completes) > 0 || n(r.watchPercent) >= 100) add(WEIGHTS.complete, 'Watched to the end');
  if (n(r.watchPercent) >= 90) add(WEIGHTS.watch90, 'Watched at least 90%');
  else if (n(r.watchPercent) >= 50) add(WEIGHTS.watch50, 'Watched at least half');
  if (n(r.ctaClicks) > 0) add(WEIGHTS.cta, 'Clicked the button');
  if (n(r.bookingsConfirmed) > 0) add(WEIGHTS.booking, 'Booking confirmed');
  else if (n(r.bookingClicks) > 0) add(WEIGHTS.booking, 'Clicked to book');
  if (n(r.productClicks) + n(r.serviceClicks) > 0) add(WEIGHTS.productOrService, 'Clicked a product or service');
  if (n(r.formStarts) > 0 && n(r.formSubmits) === 0) add(WEIGHTS.formStart, 'Started the form');
  if (n(r.formSubmits) > 0) add(WEIGHTS.formSubmit, 'Sent the form');
  if (n(r.repeatVisits) > 0) add(WEIGHTS.repeat, `Came back ${n(r.repeatVisits)} time${n(r.repeatVisits) === 1 ? '' : 's'}`);
  if (n(r.maxScroll) >= 75) add(WEIGHTS.scroll75, 'Scrolled most of the page');
  if (n(r.heatClicks) > 0) add(WEIGHTS.heat, 'Clicked on the page');
  score = Math.min(100, score);
  const band = [...BANDS].reverse().find((b) => score >= b.min) || BANDS[0];
  if (!reasons.length) reasons.push('No activity recorded yet');
  return { score, band: band.id, bandLabel: band.label, reasons };
}

/** Campaign view: counts of prospects (not events) at each step, plus the average of the scores. Rates divide by prospects with a link. */
export function summarizeEngagement(list, { total, eventsMeasured = true } = {}) {
  const rows = Array.isArray(list) ? list : [];
  const count = (f) => rows.filter(f).length;
  const base = Math.max(n(total), rows.length);
  const rate = (x) => (base > 0 ? Math.round((x / base) * 1000) / 10 : null);
  const s = {
    prospects: base, withActivity: count((r) => r.score > 0), opened: count((r) => r.views > 0), played: count((r) => r.plays > 0), watched50: count((r) => r.watchPercent >= 50), completed: count((r) => r.completes > 0 || r.watchPercent >= 100),
    clicked: count((r) => r.ctaClicks > 0), bookingClicked: count((r) => r.bookingClicks > 0 || r.bookingsConfirmed > 0), bookingConfirmed: count((r) => r.bookingsConfirmed > 0), productOrService: count((r) => r.productClicks + r.serviceClicks > 0), formStarted: count((r) => r.formStarts > 0 || r.formSubmits > 0), formSubmitted: count((r) => r.formSubmits > 0), returned: count((r) => r.repeatVisits > 0),
    scrolled75: count((r) => r.maxScroll >= 75), avgScore: rows.length ? Math.round(rows.reduce((a, r) => a + n(r.score), 0) / rows.length) : 0,
    bands: Object.fromEntries(BANDS.map((b) => [b.id, count((r) => r.band === b.id)])), note: NOTE,
  };
  s.rates = { opened: rate(s.opened), played: rate(s.played), completed: rate(s.completed), clicked: rate(s.clicked), formSubmitted: rate(s.formSubmitted) };
  // Numbers that only the page's visit events can show are not measured when those events were not read: null, never 0.
  if (!eventsMeasured) ['returned', 'scrolled75', 'bookingClicked', 'bookingConfirmed', 'productOrService'].forEach((k) => { s[k] = null; });
  s.eventsMeasured = !!eventsMeasured;
  if (total != null && n(total) > rows.length) s.bands.none += n(total) - rows.length;
  return s;
}

/** Prospects with activity first (highest score, then most recent), then the rest in their given order. `prospects` gives the order and names. */
export function rankEngagement(prospects, records) {
  return (Array.isArray(prospects) ? prospects : []).map((p, order) => ({ prospect: p, order, rec: ownGet(records, String(p.id ?? p.contactId)) || { ...blank(String(p.id ?? p.contactId)), ...scoreEngagement(null) } }))
    .sort((a, b) => (b.rec.score - a.rec.score) || (Date.parse(b.rec.lastSeen || '') || 0) - (Date.parse(a.rec.lastSeen || '') || 0) || a.order - b.order);
}

const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/**
 * CSV of the engagement counts and score per prospect (no emails, no form content). A number nothing measured is a BLANK cell, never 0:
 * the numbers only the page's visit events can show (`eventsMeasured` false: those events were not read) and the product/service clicks
 * (`kindsMeasured` false: the page's components are not read, so the two cannot be told apart). A measured zero is the digit 0.
 */
export function engagementCsv(ranked, { eventsMeasured = true, kindsMeasured = true } = {}) {
  const head = ['name', 'company', 'score', 'band', 'views', 'plays', 'watch_percent', 'completed', 'button_clicks', 'booking_clicks', 'bookings_confirmed', 'product_clicks', 'service_clicks', 'form_started', 'form_sent', 'repeat_visits', 'max_scroll', 'last_seen', 'why'];
  const lines = [head.join(',')];
  const ev = (v) => (eventsMeasured ? v : null);
  const kind = (v) => (eventsMeasured && kindsMeasured ? v : null);
  (ranked || []).forEach(({ prospect: p, rec }) => lines.push([[p.firstName, p.lastName].filter(Boolean).join(' ') || p.name || '', p.company || '', rec.score, rec.bandLabel, rec.views, rec.plays, rec.watchPercent, rec.completes, rec.ctaClicks, ev(rec.bookingClicks), ev(rec.bookingsConfirmed), kind(rec.productClicks), kind(rec.serviceClicks), ev(rec.formStarts), rec.formSubmits, ev(rec.repeatVisits), ev(rec.maxScroll), rec.lastSeen, rec.reasons.join('; ')].map(cell).join(',')));
  return lines.join('\r\n');
}
