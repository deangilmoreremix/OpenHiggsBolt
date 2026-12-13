// src/components/outreach/CampaignInsights.js
//
// Two cards for Generate & share, built on the pure modules (nothing here fetches on its own, sends, publishes or generates):
//   renderEngagementCard(...)  per-prospect and campaign engagement from what the pages recorded (lib/outreach/engagement.js)
//   renderBulkCard(...)        readiness of every prospect, the staged limit, and a links + readiness CSV (lib/outreach/bulkCampaign.js)

import { buildEngagement, rankEngagement, engagementCsv, summarizeEngagement } from '../../lib/outreach/engagement.js';
import { STAGES, planStage, readinessFor, readinessInputsFromDraft, summarizeReadiness, readinessCsv, READINESS_FIELDS } from '../../lib/outreach/bulkCampaign.js';

const el = (tag, cls = '', txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };
const btn = (label, onClick) => { const b = el('button', 'rounded-[10px] border border-white/[0.08] px-3 py-1.5 text-xs font-bold text-white/70 hover:bg-white/[0.06] hover:text-white', label); b.type = 'button'; b.addEventListener('click', onClick); return b; };
const shell = (title, sub, attr) => {
  const card = el('section', 'flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-5');
  card.setAttribute(attr, '');
  card.append(el('h3', 'text-base font-extrabold', title), el('p', 'text-xs text-white/50', sub));
  return card;
};
const stat = (label, value) => { const d = el('div', 'rounded-xl border border-white/10 px-3 py-2'); d.append(el('div', 'text-lg font-extrabold tabular-nums', String(value)), el('div', 'text-[11px] text-white/50', label)); return d; };
const BAND_TONE = { none: 'text-white/40', low: 'text-white/70', medium: 'text-amber-300', high: 'text-emerald-300' };

/**
 * @param {{links:object[], contacts:object[], byContact:Record<string,object>|null, loading?:boolean,
 *   loadPageStats?:(pageId:string)=>Promise<object[]>, downloadText:(name:string,text:string,type?:string)=>void, rerender:()=>void}} o
 */
export function renderEngagementCard(o) {
  const card = shell('Engagement', 'Counts of what each prospect did on their video and page. Visitors who opted out or send Do Not Track are not counted, and form contents are never shown.', 'data-outreach-engagement');
  if (!o.byContact) { card.appendChild(el('p', 'text-sm text-white/55', o.loading ? 'Loading activity…' : 'Activity appears here once prospects open their links.')); return card; }
  const contacts = o.contacts || [];
  const pageContactToProspect = Object.fromEntries(contacts.filter((c) => c.page?.contactId).map((c) => [c.page.contactId, String(c.id)]));
  const pageIds = [...new Set(contacts.map((c) => c.page?.pageId).filter(Boolean))];
  const pageByContact = {};
  (o.pageRows || []).forEach((r) => { if (r?.contactId) pageByContact[r.contactId] = r; });
  const { records } = buildEngagement({ videoByContact: o.byContact, pageByContact, pageContactToProspect });
  const prospects = (o.links || []).map((l) => { const c = contacts.find((x) => String(x.id) === String(l.contactId)) || {}; return { id: String(l.contactId), firstName: c.firstName || '', lastName: c.lastName || '', company: c.company || '', name: l.name || '' }; });
  const sum = summarizeEngagement(Object.values(records), { total: prospects.length });
  const grid = el('div', 'grid grid-cols-2 gap-2 sm:grid-cols-4');
  [['Opened', sum.opened], ['Played', sum.played], ['Finished', sum.completed], ['Clicked', sum.clicked], ['Sent the form', sum.formSubmitted], ['Came back', sum.returned], ['Booked', sum.booked], ['Prospects', sum.prospects]].forEach(([l, v]) => grid.appendChild(stat(l, v)));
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
  card.appendChild(el('p', 'text-[11px] text-white/45', sum.note));
  const row = el('div', 'flex flex-wrap gap-2');
  row.appendChild(btn('Download engagement (CSV)', () => o.downloadText(`engagement-${new Date().toISOString().slice(0, 10)}.csv`, engagementCsv(ranked))));
  if (pageIds.length && o.loadPageStats && !o.pageRows) {
    const more = btn('Add personal page activity', async () => { more.disabled = true; try { o.setPageRows((await Promise.all(pageIds.map((id) => o.loadPageStats(id).catch(() => [])))).flat()); } finally { o.rerender(); } });
    row.appendChild(more);
  }
  card.appendChild(row);
  return card;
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
  const links = Object.fromEntries((o.links || []).map((l) => [String(l.contactId), { link: l.link || '', pageUrl: contacts.find((c) => String(c.id) === String(l.contactId))?.page?.url || '' }]));
  card.appendChild(btn('Download links and readiness (CSV)', () => o.downloadText(`readiness-${new Date().toISOString().slice(0, 10)}.csv`, readinessCsv(rows, { links, contacts }))));
  return card;
}
