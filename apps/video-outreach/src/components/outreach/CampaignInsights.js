// src/components/outreach/CampaignInsights.js
//
// Two cards for Generate & share, built on the pure modules (nothing here fetches on its own, sends, publishes or generates):
//   renderEngagementCard(...)  per-prospect and campaign engagement from what the pages recorded (lib/outreach/engagement.js)
//   renderBulkCard(...)        readiness of every prospect, the staged limit, and a links + readiness CSV (lib/outreach/bulkCampaign.js)

import { buildEngagement, rankEngagement, engagementCsv, summarizeEngagement } from '../../lib/outreach/engagement.js';
import { NOT_MEASURED, isMeasured } from '../../lib/outreach/campaignStats.js';
import { STAGES, planStage, readinessFor, readinessInputsFromDraft, summarizeReadiness, readinessCsv, READINESS_FIELDS } from '../../lib/outreach/bulkCampaign.js';

const el = (tag, cls = '', txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };
const btn = (label, onClick) => { // The studio's outlined pill button (same look as button() in OutreachStudio.js).
const b = el('button', 'rounded-full border border-white/[0.08] bg-transparent px-3 py-1.5 text-xs font-bold text-white/70 transition-colors hover:border-white/[0.18] hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-40', label); b.type = 'button'; b.addEventListener('click', onClick); return b; };
const shell = (title, sub, attr) => {
  // Same card as card() in OutreachStudio.js (rounded-3xl panel, title, tinted one-line intro).
  const card = el('section', 'flex flex-col gap-5 rounded-3xl border border-white/10 bg-panel-bg p-6 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.9)]');
  card.setAttribute(attr, '');
  card.append(el('h3', 'text-lg font-semibold text-white', title), el('p', 'rounded-2xl bg-white/[0.04] px-4 py-2.5 text-sm text-white/60 -mt-2', sub));
  return card;
};
// A null value is "Not measured" (the shared text); a real 0 shows as 0. `sub` carries the denominator ("of 12 prospects").
const stat = (label, value, sub) => { const d = el('div', 'rounded-xl border border-white/10 px-3 py-2'); const ok = isMeasured(value) || (typeof value === 'string' && value !== ''); d.append(el('div', ok ? 'text-lg font-extrabold tabular-nums' : 'text-sm font-bold text-white/60', ok ? String(value) : NOT_MEASURED), el('div', 'text-[11px] text-white/50', label)); if (sub && ok) d.appendChild(el('div', 'text-[10px] text-white/40', sub)); return d; };
const BAND_TONE = { none: 'text-white/40', low: 'text-white/70', medium: 'text-amber-300', high: 'text-emerald-300' };

/**
 * @param {{links:object[], contacts:object[], byContact:Record<string,object>|null, loading?:boolean,
 *   loadPageStats?:(pageId:string)=>Promise<object[]>, downloadText:(name:string,text:string,type?:string)=>void, rerender:()=>void}} o
 */
export function renderEngagementCard(o) {
  const card = shell('Engagement', 'Counts of what each prospect did on their video and page. Visitors who opted out or send Do Not Track are not counted, and form contents are never shown.', 'data-outreach-engagement');
  if (!o.byContact) { card.appendChild(el('p', 'text-sm text-white/55', o.loading ? 'Loading activity…' : `${NOT_MEASURED}: this campaign's activity has not loaded, which is not the same as nobody opening their link.`)); return card; }
  const contacts = o.contacts || [];
  const pageContactToProspect = Object.fromEntries(contacts.filter((c) => c.page?.contactId).map((c) => [c.page.contactId, String(c.id)]));
  const pageIds = [...new Set(contacts.map((c) => c.page?.pageId).filter(Boolean))];
  const pageByContact = Object.create(null); // keyed by a contact id from the data
  (o.pageRows || []).forEach((r) => { if (r?.contactId) pageByContact[r.contactId] = r; });
  const ix = o.interactions || null;
  // Product and service clicks cannot be told apart yet (the page's components are not read), so componentKinds stays empty.
  const { records } = buildEngagement({ videoByContact: o.byContact, pageByContact, pageContactToProspect, events: ix?.status === 'ready' ? ix.events : [] });
  const prospects = (o.links || []).map((l) => { const c = contacts.find((x) => String(x.id) === String(l.contactId)) || {}; return { id: String(l.contactId), firstName: c.firstName || '', lastName: c.lastName || '', company: c.company || '', name: l.name || '' }; });
  const sum = summarizeEngagement(Object.values(records), { total: prospects.length, eventsMeasured: ix?.status === 'ready' });
  const grid = el('div', 'grid grid-cols-2 gap-2 sm:grid-cols-4');
  const of = `of ${sum.prospects} prospect${sum.prospects === 1 ? '' : 's'}`;
  [['Opened', sum.opened, of], ['Played', sum.played, of], ['Finished', sum.completed, of], ['Clicked the button', sum.clicked, of], ['Sent the form', sum.formSubmitted, of], ['Came back', sum.returned, of], ['Clicked to book (not a booking)', sum.bookingClicked, of], ['Booking confirmed', sum.bookingConfirmed, of], ['Scrolled most of the page', sum.scrolled75, of], ['Prospects', sum.prospects]].forEach(([l, v, sub]) => grid.appendChild(stat(l, v, sub)));
  card.appendChild(grid);
  const ranked = rankEngagement(prospects, records);
  const list = el('div', 'flex max-h-80 flex-col divide-y divide-white/5 overflow-y-auto');
  ranked.slice(0, 50).forEach(({ prospect: p, rec }) => {
    const row = el('div', 'flex flex-wrap items-center gap-3 py-2 text-sm');
    row.setAttribute('data-engagement-row', p.id);
    const who = el('div', 'min-w-0 flex-1');
    who.append(el('div', 'truncate font-semibold', [p.firstName, p.lastName].filter(Boolean).join(' ') || p.name || 'Prospect'), el('div', 'text-xs text-white/50', rec.reasons.join(' · ')));
    row.append(el('span', `w-24 shrink-0 text-xs font-bold ${BAND_TONE[rec.band]}`, rec.bandLabel), el('span', 'w-10 shrink-0 text-right text-base font-extrabold tabular-nums', String(rec.score)), who);
    list.appendChild(row);
  });
  card.appendChild(list);
  if (ranked.length > 50) card.appendChild(el('p', 'text-xs text-white/45', `Showing 50 of ${ranked.length}. Download the CSV for everyone.`));
  card.appendChild(el('p', 'text-[11px] text-white/45', `${sum.note} "${NOT_MEASURED}" means no data was read for that number (for example the page visit events were not read yet); 0 means measured and nothing happened. In the CSV, a blank cell is ${NOT_MEASURED} and 0 is a measured zero.`));
  const row = el('div', 'flex flex-wrap gap-2');
  row.appendChild(btn('Download engagement (CSV)', () => o.downloadText(`engagement-${new Date().toISOString().slice(0, 10)}.csv`, engagementCsv(ranked, { eventsMeasured: ix?.status === 'ready', kindsMeasured: false }))));
  if (pageIds.length && o.loadPageStats && !o.pageRows) {
    const more = btn('Add personal page activity', async () => { more.disabled = true; try { o.setPageRows((await Promise.all(pageIds.map((id) => o.loadPageStats(id).catch(() => [])))).flat()); } finally { o.rerender(); } });
    row.appendChild(more);
  }
  card.appendChild(row);
  if (ix) card.appendChild(interactionsBlock(ix, pageIds, o));
  return card;
}

/** Scroll depth, booking and product/service clicks come from the page's recorded visit events. Shown only when the host can read them; otherwise it says so. */
function interactionsBlock(ix, pageIds, o) {
  const box = el('div', 'flex flex-col gap-2 rounded-xl border border-white/10 p-3');
  box.setAttribute('data-outreach-interactions', ix.status);
  box.appendChild(el('h4', 'text-xs font-bold uppercase tracking-wide text-white/60', 'Page visit events'));
  if (ix.status === 'unavailable') { box.appendChild(el('p', 'text-xs text-amber-200', `Not available yet: ${ix.reason || 'scroll depth, booking clicks and product or service clicks cannot be read here.'}`)); return box; }
  if (!pageIds.length) { box.appendChild(el('p', 'text-xs text-white/55', 'Scroll depth and booking clicks appear here once prospects have personal pages and open them.')); return box; }
  if (ix.status === 'ready') box.appendChild(el('p', 'text-xs text-white/70', `${ix.events.length} visit event${ix.events.length === 1 ? '' : 's'} read (scroll depth, booking clicks, form starts, repeat visits). Product and service clicks are not told apart yet.`));
  else box.appendChild(el('p', 'text-xs text-white/55', ix.status === 'loading' ? 'Reading visit events…' : 'Read how far each prospect scrolled and whether they clicked to book.'));
  if (ix.status !== 'loading' && o.loadInteractions) box.appendChild(btn(ix.status === 'ready' ? 'Refresh visit events' : 'Read visit events', () => o.loadInteractions(pageIds)));
  return box;
}

const LABEL_STATE = { queued: 'waiting', running: 'working', done: 'done', failed: 'failed', cancelled: 'stopped' };

/**
 * The run buttons. `b` = { snapshot, actions:{ start, continueRun, cancel, retry, raise }, options:{ thumbnails, pages }, setOption(name, on), pagesReason }.
 * Everything a run does is local: script and message drafts are checked, thumbnails are drawn here, and personal pages are made as DRAFTS.
 */
function bulkRunBlock(b, plan) {
  const snap = b.snapshot; const box = el('div', 'flex flex-col gap-2 rounded-xl border border-white/10 p-3');
  box.setAttribute('data-outreach-bulk-run', snap.running ? 'running' : snap.run?.state || 'idle');
  box.appendChild(el('h4', 'text-xs font-bold uppercase tracking-wide text-white/60', 'Prepare prospects in bulk'));
  box.appendChild(el('p', 'text-xs text-white/55', 'For each prospect: the script and message drafts are checked for gaps, then the steps below run. Nothing is sent, published or paid for, and no voice or video is generated.'));
  const opts = el('div', 'flex flex-wrap gap-4 text-xs text-white/80');
  [['thumbnails', 'Make thumbnails (drawn in this browser)', true], ['pages', 'Make personal pages (drafts only)', !b.pagesReason]].forEach(([name, label, enabled]) => {
    const l = el('label', `inline-flex items-center gap-1.5 ${enabled ? '' : 'opacity-50'}`); const c = el('input'); c.type = 'checkbox'; c.checked = enabled && !!b.options[name]; c.disabled = snap.running || !enabled;
    c.setAttribute('data-bulk-option', name); c.addEventListener('change', () => b.setOption(name, c.checked)); l.append(c, el('span', '', label)); opts.appendChild(l);
  });
  box.appendChild(opts);
  if (b.pagesReason) box.appendChild(el('p', 'text-[11px] text-white/45', `Personal pages: ${b.pagesReason}`));
  if (snap.interrupted) box.appendChild(el('p', 'text-xs text-amber-200', 'A bulk run was interrupted (the page was closed or reloaded). Continue picks up where it stopped; finished prospects are not redone.'));
  if (snap.run) {
    const c = snap.counts;
    const line = el('p', 'text-xs text-white/80', `${c.done} of ${c.total} done${c.failed ? `, ${c.failed} failed` : ''}${c.running ? `, ${c.running} working` : ''}${c.cancelled ? `, ${c.cancelled} stopped` : ''}${c.deferred ? `. ${c.deferred} wait for the next stage` : ''}.`);
    line.setAttribute('data-bulk-progress', ''); box.appendChild(line);
    const bar = el('div', 'h-1.5 w-full overflow-hidden rounded-full bg-white/10'); const fill = el('div', 'h-full bg-emerald-400'); fill.style.width = `${c.total ? Math.round((c.done / c.total) * 100) : 0}%`; bar.appendChild(fill); box.appendChild(bar);
  }
  const bar = el('div', 'flex flex-wrap gap-2');
  const add = (label, enabled, fn, attr) => { const x = btn(label, fn); x.disabled = !enabled; x.setAttribute(attr, ''); if (!enabled) x.classList.add('opacity-40'); bar.appendChild(x); };
  const hasRun = !!snap.run;
  add(hasRun ? `Start over (${plan.run.length})` : `Start (${plan.run.length})`, snap.canStart && plan.run.length > 0, () => b.actions.start(plan.stage), 'data-bulk-start');
  if (snap.canContinue) add('Continue', true, () => b.actions.continueRun(), 'data-bulk-continue');
  if (snap.running) add('Cancel', true, () => b.actions.cancel(), 'data-bulk-cancel');
  if (snap.canRetry) add(`Retry failed (${snap.counts.failed})`, true, () => b.actions.retry(), 'data-bulk-retry');
  if (snap.canRaise) add(`Add the next stage (up to ${snap.nextStage})`, true, () => b.actions.raise(), 'data-bulk-raise');
  box.appendChild(bar);
  const failed = (snap.run?.items || []).filter((i) => i.status === 'failed').slice(0, 10);
  if (failed.length) {
    const ul = el('div', 'flex flex-col gap-0.5 text-[11px] text-red-300'); ul.setAttribute('data-bulk-failures', '');
    failed.forEach((i) => ul.appendChild(el('span', '', `${b.nameOf?.(i.id) || i.id}: ${i.error || LABEL_STATE.failed}`)));
    box.appendChild(ul);
  }
  return box;
}

/** @param {{draft:object, contacts:object[], links:object[], origin?:string, stage:number, setStage:(n:number)=>void, downloadText:Function}} o */
export function renderBulkCard(o) {
  const card = shell('Campaign readiness', 'What each prospect has so far. This is completeness only; it does not predict replies. Nothing is sent or published from here.', 'data-outreach-bulk');
  const contacts = o.contacts || [];
  const plan = planStage(contacts, o.stage);
  const rows = contacts.slice(0, 500).map((c) => readinessFor(c, readinessInputsFromDraft(o.draft, c)));
  const sum = summarizeReadiness(rows);
  const head = el('div', 'flex flex-wrap items-center gap-2 text-xs text-white/70');
  head.appendChild(el('span', '', 'Work on up to'));
  const sel = el('select', 'rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white');
  sel.setAttribute('aria-label', 'Prospects per stage');
  STAGES.forEach((s) => { const op = el('option', 'bg-neutral-900', `${s} prospects`); op.value = String(s); op.selected = s === plan.stage; sel.appendChild(op); });
  sel.addEventListener('change', () => o.setStage(Number(sel.value)));
  head.append(sel, el('span', '', plan.deferred.length ? `${plan.deferred.length} more wait for the next stage (${plan.nextStage}).` : 'Everyone fits in this stage.'));
  card.appendChild(head);
  const grid = el('div', 'grid grid-cols-2 gap-2 sm:grid-cols-4');
  [['Ready', sum.ready], ['Missing something', sum.partial], ['Blocked', sum.blocked], ['Average', `${sum.averageScore}%`]].forEach(([l, v]) => grid.appendChild(stat(l, v)));
  card.appendChild(grid);
  const bars = el('div', 'flex flex-wrap gap-1.5 text-[11px]');
  READINESS_FIELDS.forEach((f) => bars.appendChild(el('span', `rounded-full border px-2 py-0.5 ${sum.byField[f] === sum.total && sum.total ? 'border-emerald-400/30 text-emerald-200' : 'border-white/15 text-white/60'}`, `${f}: ${sum.byField[f]}/${sum.total}`)));
  card.appendChild(bars);
  const list = el('div', 'flex max-h-64 flex-col divide-y divide-white/5 overflow-y-auto');
  rows.filter((r) => r.state !== 'ready').slice(0, 40).forEach((r) => {
    const line = el('div', 'flex flex-wrap items-center gap-3 py-1.5 text-xs');
    line.setAttribute('data-readiness-row', r.id);
    line.append(el('span', 'w-40 shrink-0 truncate font-semibold', r.name), el('span', `w-16 shrink-0 ${r.state === 'blocked' ? 'text-red-300' : 'text-amber-300'}`, r.state), el('span', 'min-w-0 flex-1 text-white/55', `Missing: ${r.missing.join(', ')}`));
    list.appendChild(line);
  });
  card.appendChild(list);
  if (o.bulk) card.appendChild(bulkRunBlock(o.bulk, plan));
  const links = Object.fromEntries((o.links || []).map((l) => [String(l.contactId), { link: l.link || '', pageUrl: contacts.find((c) => String(c.id) === String(l.contactId))?.page?.url || '' }]));
  card.appendChild(btn('Download links and readiness (CSV)', () => o.downloadText(`readiness-${new Date().toISOString().slice(0, 10)}.csv`, readinessCsv(rows, { links, contacts }))));
  return card;
}
