// apps/video-outreach/src/components/outreach/PersonalPages.js
//
// The "Personal pages" card: one "Create personal page" button per prospect. The studio has no page builder of its own: the button asks the host
// (Video Pages) to make the page, using only facts approved in the Review card. A page is always a DRAFT here; nothing is published or sent.
import { describePage } from '../../lib/outreach/personalPage.js';

const el = (tag, cls = '', txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };
const ROWS = 50;

/**
 * @param {{ contacts:object[], available:boolean, unavailableReason?:string, factsStatusOf:(c:object)=>string, factsHintOf?:(c:object)=>'review'|'research'|'research-first', busy:Set<string>, messages:Record<string,{ok:boolean,text:string}>,
 *   create:(c:object)=>void, showAll?:boolean, setShowAll?:()=>void, labelOf?:(c:object)=>string }} o
 */
export function renderPersonalPagesCard(o) {
  const card = el('section', 'flex flex-col gap-5 rounded-3xl border border-white/10 bg-panel-bg p-6 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.9)]');
  card.setAttribute('data-outreach-personal-pages', '');
  card.append(el('h3', 'text-lg font-semibold text-white', 'Personal pages'), el('p', 'rounded-2xl bg-white/[0.04] px-4 py-2.5 text-sm text-white/60 -mt-2', 'A personal page for a prospect is made in Video Pages from the facts you approved in the Review card. It is saved as a draft: nothing is published or sent from here. To publish it, open it in Video Pages.'));
  if (!o.available) card.appendChild(el('p', 'text-xs text-amber-200', o.unavailableReason || 'Personal pages need the Video Pages tools of the app and are not available here.'));
  const contacts = o.contacts || [];
  if (!contacts.length) { card.appendChild(el('p', 'text-sm text-white/55', 'Add prospects first.')); return card; }
  const list = el('div', 'flex max-h-80 flex-col divide-y divide-white/5 overflow-y-auto');
  contacts.slice(0, o.showAll ? contacts.length : ROWS).forEach((c) => {
    const id = String(c.id); const row = el('div', 'flex flex-wrap items-center gap-2 py-2 text-xs'); row.setAttribute('data-personal-page-row', id);
    row.appendChild(el('span', 'w-40 shrink-0 truncate font-semibold text-white/90', o.labelOf ? o.labelOf(c) : [c.firstName, c.lastName].filter(Boolean).join(' ') || c.company || 'Prospect'));
    const has = !!c.page?.url; const approved = ['approved', 'overridden'].includes(o.factsStatusOf(c)); const busy = o.busy.has(id);
    const status = el('span', `min-w-0 flex-1 ${has ? 'text-emerald-200' : 'text-white/55'}`, describePage(c.page)); row.appendChild(status);
    if (has) { const a = el('a', 'text-primary underline', 'Open'); a.href = c.page.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; row.appendChild(a); }
    const b = el('button', 'rounded-full border border-white/[0.08] bg-transparent px-3 py-1.5 text-xs font-bold text-white/70 transition-colors hover:border-white/[0.18] hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-40', busy ? 'Making…' : has ? 'Update personal page' : 'Create personal page');
    b.type = 'button'; b.setAttribute('data-create-personal-page', id); b.disabled = busy || !o.available || !approved;
    const inReview = !approved && o.factsHintOf?.(c) === 'review';
    const first = !approved && o.factsHintOf?.(c) === 'research-first';
    b.title = !approved ? (inReview ? 'Approve Business facts in the Review card first' : first ? 'Research this prospect first, then approve or type the business name' : 'Approve or type this prospect’s business name in Research (or approve Business facts in the Review card) first') : 'Makes a draft page; nothing is published or sent';
    b.addEventListener('click', () => o.create(c)); row.appendChild(b);
    if (!approved && o.available) row.appendChild(el('span', 'w-full text-[11px] text-amber-200', inReview ? 'Facts not approved yet: approve Business facts in the Review card (they were taken back or the research was refreshed)' : first ? 'Facts not approved yet: research this prospect first, then approve or type the business name in Research' : 'Facts not approved yet: approve or type the business name in Research, or approve Business facts in the Review card'));
    const m = o.messages[id]; if (m) { const t = el('span', `w-full text-[11px] ${m.ok ? 'text-emerald-200' : 'text-red-300'}`, m.text); t.setAttribute('data-personal-page-message', id); row.appendChild(t); }
    list.appendChild(row);
  });
  card.appendChild(list);
  if (contacts.length > ROWS && !o.showAll && o.setShowAll) { const more = el('button', 'self-start text-xs font-bold text-primary', `Show all ${contacts.length}`); more.type = 'button'; more.addEventListener('click', o.setShowAll); card.appendChild(more); }
  return card;
}
