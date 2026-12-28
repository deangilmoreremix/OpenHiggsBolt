// apps/video-outreach/src/components/outreach/WebsiteInsights.js
//
// The "Website insights and drafts" block inside a prospect's Research detail: what their own pages show (each with its page), video ideas from
// those observations, a personalized recording script for the teleprompter, and message drafts to copy or export. Everything is built by pure
// modules in lib/outreach/research; this file only draws it. Copy and download only: nothing here sends anything or contacts a mail service.
import { observeSite } from '../../lib/outreach/research/siteObservations.js';
import { siteOpportunities } from '../../lib/outreach/research/siteOpportunities.js';
import { prepareScript, hasGaps } from '../../lib/outreach/research/scriptPrep.js';
import { buildMessages } from '../../lib/outreach/research/messagePack.js';
import { itemsToText, itemsToCsv, copyText } from '../../lib/outreach/research/exportItems.js';
import { approve } from '../../lib/outreach/research/state.js';
import { safeUrl } from '../../lib/outreach/research/profile.js';

function download(name, mime, text) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * @param {{ el:Function, button:Function }} ui
 * @param {{ contact:object, rec:object, profile:object, draft:object, update:Function, persist:Function, rerender:Function, setMessage:(t:string)=>void, now:number, openState:{open:boolean} }} ctx
 */
export function renderWebsiteInsights({ el, button }, { contact, rec, profile, draft, update, persist, rerender, setMessage, now, openState }) {
  const sender = { ctaLabel: draft.cta?.label, ctaUrl: draft.cta?.url };
  const box = el('details', 'rounded-lg border border-white/10 p-3 flex flex-col gap-3'); box.setAttribute('data-outreach-site-insights', String(contact.id));
  box.open = !!openState.open; box.addEventListener('toggle', () => { openState.open = box.open; });
  box.appendChild(el('summary', 'cursor-pointer text-sm font-bold', 'Website insights, script and message drafts'));
  const sources = (list) => { const row = el('span', 'inline-flex flex-wrap gap-2'); for (const s of list || []) { const u = safeUrl(s.url); if (u) { const a = el('a', 'text-[11px] text-primary/80 underline'); a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = s.label; row.appendChild(a); } else row.appendChild(el('span', 'text-[11px] text-white/45', s.label)); } return row; };
  const chip = (t) => el('span', 'rounded-full border border-amber-300/40 px-2 py-0.5 text-[11px] font-semibold text-amber-200', t);
  const copyButton = (getText, label = 'Copy') => { const b = button(label, { small: true }); b.addEventListener('click', async () => { setMessage((await copyText(getText())) ? 'Copied. Paste it where you want it; nothing was sent.' : 'Your browser did not allow copying. Select the text and copy it yourself.'); rerender(); }); return b; };

  // 1. Observations
  const { observations, notChecked } = observeSite(profile);
  const ticked = new Set(Array.isArray(rec.approved?.observations) ? rec.approved.observations : []);
  const ob = el('div', 'flex flex-col gap-1'); ob.appendChild(el('h4', 'text-xs font-bold uppercase tracking-wide text-white/60', 'What their pages show'));
  if (!observations.length) ob.appendChild(el('p', 'text-xs text-white/50', 'Nothing observable was read from their pages yet.'));
  for (const o of observations) {
    const row = el('label', 'flex flex-wrap items-center gap-2 text-xs'); row.setAttribute('data-outreach-observation', o.id);
    const cb = el('input'); cb.type = 'checkbox'; cb.checked = ticked.has(o.id); cb.setAttribute('aria-label', `Use in messages: ${o.text}`);
    cb.addEventListener('change', () => { const next = new Set(ticked); if (cb.checked) next.add(o.id); else next.delete(o.id); update((all) => approve(all, contact.id, { observations: [...next] })); });
    row.append(cb, el('span', 'text-white/90', o.text), sources(o.sources)); ob.appendChild(row);
  }
  if (observations.length) ob.appendChild(el('p', 'text-[11px] text-white/45', 'Tick what you want your script and messages to mention. Unticked observations are never used.'));
  for (const n of notChecked) ob.appendChild(el('p', 'text-[11px] text-white/45', `Not checked: ${n.text}`));
  box.appendChild(ob);

  // 2. Video ideas from the observations
  const ideas = siteOpportunities(profile);
  const ib = el('div', 'flex flex-col gap-2'); ib.appendChild(el('h4', 'text-xs font-bold uppercase tracking-wide text-white/60', 'Video ideas from these observations'));
  if (!ideas.length) ib.appendChild(el('p', 'text-xs text-white/50', 'Nothing observed points to a clear idea.'));
  for (const o of ideas) {
    const row = el('div', 'rounded-lg border border-white/10 p-2 text-xs flex flex-col gap-1'); row.setAttribute('data-outreach-site-opportunity', o.id);
    row.append(el('span', 'font-bold text-white', `${o.title}${o.status === 'unknown' ? ' (not checked)' : ''}`), el('p', 'text-white/70', o.text), sources(o.sources));
    for (const m of o.missing) row.appendChild(chip(`needs: ${m}`));
    for (const l of o.limitations) row.appendChild(el('p', 'text-white/45', `Limit: ${l}`));
    ib.appendChild(row);
  }
  box.appendChild(ib);

  // 3. Script for the teleprompter
  const script = prepareScript({ contact, rec, profile, sender, now });
  const sb = el('div', 'flex flex-col gap-2'); sb.appendChild(el('h4', 'text-xs font-bold uppercase tracking-wide text-white/60', 'Personalized recording script'));
  const pre = el('pre', 'whitespace-pre-wrap rounded-lg border border-white/10 bg-white/[0.03] p-2 text-xs text-white/90'); pre.textContent = script.text; pre.setAttribute('data-outreach-site-script', ''); sb.appendChild(pre);
  if (hasGaps(script)) sb.appendChild(el('p', 'text-xs text-amber-200', `Fill the [add: ...] gaps before you record: ${script.missing.join(', ')}.`));
  const sr = el('div', 'flex flex-wrap items-center gap-2'); sr.appendChild(sources(script.sources));
  const put = button('Put in my recording script (teleprompter)', { small: true }); put.setAttribute('data-outreach-site-script-use', '');
  put.addEventListener('click', () => { draft.script = script.text; persist(); setMessage(hasGaps(script) ? 'Your recording script was replaced. It still has [add: ...] gaps to fill in before you record.' : 'Your recording script was replaced with this one.'); rerender(); });
  sr.append(put, copyButton(() => script.text, 'Copy script')); sb.appendChild(sr); box.appendChild(sb);

  // 4. Message drafts
  const drafts = buildMessages({ contact, rec, profile, sender, now });
  const mb = el('div', 'flex flex-col gap-2'); mb.appendChild(el('h4', 'text-xs font-bold uppercase tracking-wide text-white/60', 'Message drafts (copy only, nothing is sent)'));
  for (const d of drafts) {
    const row = el('div', 'rounded-lg border border-white/10 p-2 text-xs flex flex-col gap-1'); row.setAttribute('data-outreach-draft', d.kind);
    const head = el('div', 'flex flex-wrap items-center gap-2'); head.append(el('span', 'font-bold text-white', d.label), ...d.missing.map((m) => chip(`needs: ${m}`)), copyButton(() => d.text));
    row.append(head, el('p', 'whitespace-pre-wrap text-white/80', d.text), sources(d.sources)); mb.appendChild(row);
  }
  const name = [contact.firstName, contact.lastName].filter(Boolean).join(' ') || contact.company || String(contact.id);
  const bar = el('div', 'flex flex-wrap gap-2');
  const dl = (label, file, mime, make) => { const b = button(label, { small: true }); b.addEventListener('click', () => download(file, mime, make())); return b; };
  bar.append(copyButton(() => itemsToText([script, ...drafts]), 'Copy all'), dl('Download text', 'drafts.txt', 'text/plain;charset=utf-8', () => itemsToText([script, ...drafts])),
    dl('Download CSV', 'drafts.csv', 'text/csv;charset=utf-8', () => itemsToCsv([{ prospect: name, items: [script, ...drafts] }])));
  mb.appendChild(bar); box.appendChild(mb);
  return box;
}
