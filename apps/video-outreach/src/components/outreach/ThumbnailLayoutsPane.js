// src/components/outreach/ThumbnailLayoutsPane.js
//
// The "Layouts" tab of the thumbnail designer: product / service / website pictures, brand fonts, variations, the quality check, bulk check
// and download. All the logic lives in src/lib/outreach/thumb/*; this only shows it. Settings are saved on the dynamic video (draft.email.thumb.composed).
import * as T from '../../lib/outreach/thumbnail.js';
import { LAYOUTS, LAYOUT_IDS } from '../../lib/outreach/thumb/layouts.js';
import { FONT_CATALOG, mapBrandFont } from '../../lib/outreach/thumb/fonts.js';
import { composedSettings } from '../../lib/outreach/thumb/settings.js';
import { planCampaign } from '../../lib/outreach/thumb/studioBridge.js';
import { qualitySummary } from '../../lib/outreach/thumb/quality.js';
import { drawFitted } from '../../lib/outreach/thumb/cropMath.js';

const el = (tag, cls = '', txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };
const PILL = (on) => `rounded-[10px] border px-3 py-1.5 text-xs font-bold transition-colors ${on ? 'border-primary/45 bg-primary/[0.08] text-white' : 'border-white/10 text-white/70 hover:border-white/20 hover:text-white'}`;
const PLAIN = 'rounded-[10px] border border-white/10 bg-transparent px-3 py-1.5 text-xs font-bold text-white/80 hover:border-white/20 hover:text-white disabled:opacity-40';
const section = (label, ...kids) => { const s = el('div', 'flex flex-col gap-2'); s.appendChild(el('div', 'text-xs font-bold uppercase tracking-wider text-white/50', label)); s.append(...kids); return s; };
const row = () => el('div', 'flex flex-wrap items-center gap-2');
const SELECT = 'rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white';

/** Plain-language list of a quality result's warnings. */
function issueList(result) {
  const ul = el('ul', 'flex flex-col gap-1 text-[11px]');
  ul.setAttribute('role', 'list');
  if (!result?.issues?.length) { ul.appendChild(el('li', 'text-emerald-300/90', 'Looks good: readable, fits, and every picture loaded.')); return ul; }
  for (const i of result.issues) ul.appendChild(el('li', i.level === 'error' ? 'text-red-300' : 'text-amber-200/90', `${i.level === 'error' ? 'Fix: ' : 'Tip: '}${i.message}`));
  return ul;
}

/**
 * @param {object} o
 *   draft, setThumb(patch), getWho() -> the prospect shown, contacts, assetsFor(contact), getVideo() -> your video element (or null),
 *   onChange() redraw the designer's picture.
 */
export function createLayoutsPane({ draft, setThumb, getWho, contacts, assetsFor, getVideo, onChange = () => {} }) {
  // A 960×540 picture of the current video frame (cover), or null when the video is not ready.
  const getFrame = () => {
    const v = getVideo?.();
    if (!v || v.readyState < 2) return null;
    const cv = Object.assign(document.createElement('canvas'), { width: T.THUMB_W, height: T.THUMB_H });
    drawFitted(cv.getContext('2d'), v, { x: 0, y: 0, w: T.THUMB_W, h: T.THUMB_H }, { fit: 'cover' });
    return cv;
  };
  const t = () => T.thumbSettings(draft.email?.thumb || {});
  const c = () => composedSettings(t().composed);
  const set = (patch) => { setThumb({ composed: { ...c(), ...patch } }); paint(); onChange(); };
  const root = el('div', 'flex flex-col gap-5');
  root.setAttribute('data-thumb-layouts', '');

  const onBox = el('input'); onBox.type = 'checkbox'; onBox.setAttribute('data-thumb-layouts-on', '');
  onBox.addEventListener('change', () => set({ on: onBox.checked }));
  const onLbl = el('label', 'flex items-center gap-2 text-sm font-semibold'); onLbl.append(onBox, el('span', '', 'Use picture layouts (website, product, service)'));
  const intro = el('p', 'text-[11px] text-white/50', 'Puts their product or service picture, or their website, next to you; uses their brand font when we can; fits the words automatically; and checks that every thumbnail is readable. Free, made in your browser.');

  const varSel = el('select', SELECT); varSel.setAttribute('aria-label', 'Variations per prospect'); varSel.setAttribute('data-thumb-variations', '');
  [1, 2, 3, 4].forEach((n) => { const o = el('option', 'bg-neutral-900', n === 1 ? 'One thumbnail each' : `${n} variations each`); o.value = String(n); varSel.appendChild(o); });
  varSel.addEventListener('change', () => set({ variations: Number(varSel.value) }));

  const layoutRow = row(); layoutRow.setAttribute('data-thumb-layout-list', '');
  const layoutBoxes = LAYOUT_IDS.map((id) => {
    const b = el('button', '', LAYOUTS[id].label); b.type = 'button'; b.setAttribute('data-thumb-layout', id);
    b.addEventListener('click', () => { const cur = c().layouts; set({ layouts: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] }); });
    layoutRow.appendChild(b); return [id, b];
  });
  const layoutHelp = el('p', 'text-[11px] text-white/45', 'Tick the looks to try first. A look needs the right picture: a prospect without one gets the next look that works.');

  const fitRow = row();
  const fits = [['cover', 'Fill the space'], ['contain', 'Show the whole picture']].map(([k, label]) => { const b = el('button', '', label); b.type = 'button'; b.setAttribute('data-thumb-fit', k); b.addEventListener('click', () => set({ fit: k })); fitRow.appendChild(b); return [k, b]; });
  const slider = (label, key) => { const w = el('label', 'flex items-center gap-2 text-[11px] text-white/60'); const i = el('input', 'w-24 accent-[#d9ff00]'); i.type = 'range'; i.min = '0'; i.max = '1'; i.step = '0.05'; i.setAttribute('aria-label', label); i.addEventListener('input', () => set({ focal: { ...c().focal, [key]: Number(i.value) } })); w.append(el('span', '', label), i); return { w, i }; };
  const fx = slider('Focus left–right', 'x'); const fy = slider('Focus top–bottom', 'y');
  fitRow.append(fx.w, fy.w);

  const fontRow = row();
  const fontModes = [['prospect', 'Their brand font'], ['one', 'One font for everyone']].map(([k, label]) => { const b = el('button', '', label); b.type = 'button'; b.setAttribute('data-thumb-font-mode', k); b.addEventListener('click', () => set({ fontMode: k })); fontRow.appendChild(b); return [k, b]; });
  const fontSel = el('select', SELECT); fontSel.setAttribute('aria-label', 'Font'); fontSel.setAttribute('data-thumb-font', '');
  FONT_CATALOG.forEach((f) => { const o = el('option', 'bg-neutral-900', `${f.name}`); o.value = f.id; fontSel.appendChild(o); });
  fontSel.addEventListener('change', () => set({ fontId: fontSel.value }));
  fontRow.appendChild(fontSel);
  const fontNote = el('p', 'text-[11px] text-white/50'); fontNote.setAttribute('data-thumb-font-note', ''); fontNote.setAttribute('role', 'status');

  // ---- Preview of this prospect's variations, with the quality check.
  const previewBtn = el('button', PLAIN, 'Preview this prospect’s variations'); previewBtn.type = 'button'; previewBtn.setAttribute('data-thumb-preview-variants', '');
  const previewOut = el('div', 'flex flex-col gap-3'); previewOut.setAttribute('data-thumb-variant-list', '');
  let runId = 0;
  previewBtn.addEventListener('click', async () => {
    const id = ++runId; const who = getWho();
    previewBtn.disabled = true; previewOut.replaceChildren(el('p', 'text-[11px] text-white/60', 'Drawing…'));
    try {
      const frame = getFrame();
      if (!frame) { previewOut.replaceChildren(el('p', 'text-[11px] text-amber-200/90', 'Add your video first, so there is a picture of you to show.')); previewBtn.disabled = false; return; }
      const { renderComposedStill, pageEnv } = await import('../../lib/outreach/thumb/render.js');
      const env = await pageEnv();
      const plan = planCampaign({ contacts: [who], assetsOf: assetsFor, settings: t(), text: draft.email?.thumbText, fallbacks: draft.fallbacks || {}, seconds: draft.video?.duration || 0 });
      const cards = [];
      for (const p of plan) {
        if (id !== runId) return;
        const r = await renderComposedStill({ ...env, toBlob: (cv) => new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.85)) }, { ...p.job, frame, width: T.THUMB_W, height: T.THUMB_H });
        const card = el('div', 'flex flex-col gap-1.5 rounded-xl border border-white/10 p-2');
        const img = el('img', 'w-full rounded-lg'); img.alt = `${p.label}`; img.src = URL.createObjectURL(r.blob); img.addEventListener('load', () => URL.revokeObjectURL(img.src), { once: true });
        const head = el('div', 'flex items-center gap-2 text-xs'); head.append(el('span', 'font-bold', p.label), el('span', 'text-white/50', qualitySummary(r.quality)));
        card.append(head, img, issueList(r.quality));
        if (p.font.match !== 'exact') card.appendChild(el('p', 'text-[11px] text-white/45', p.font.note));
        cards.push(card);
      }
      if (id === runId) previewOut.replaceChildren(...cards);
    } catch (err) { previewOut.replaceChildren(el('p', 'text-[11px] text-red-300', err?.message || 'The preview could not be made.')); }
    previewBtn.disabled = false;
  });

  // ---- Check or download every prospect at once (worker + OffscreenCanvas when available).
  const bulkBtn = el('button', PLAIN, `Check all ${contacts.length} prospects`); bulkBtn.type = 'button'; bulkBtn.setAttribute('data-thumb-check-all', '');
  const zipBtn = el('button', PLAIN, 'Download all (zip)'); zipBtn.type = 'button'; zipBtn.setAttribute('data-thumb-zip', ''); zipBtn.disabled = true;
  const bulkStatus = el('p', 'text-[11px] text-white/60'); bulkStatus.setAttribute('role', 'status'); bulkStatus.setAttribute('data-thumb-bulk-status', '');
  const bulkOut = el('div', 'flex flex-col gap-1'); bulkOut.setAttribute('data-thumb-bulk-list', '');
  let last = null; let ac = null;
  bulkBtn.addEventListener('click', async () => {
    if (ac) { ac.abort(); return; }
    const frame = getFrame();
    if (!frame) { bulkStatus.textContent = 'Add your video first.'; return; }
    ac = new AbortController(); bulkBtn.textContent = 'Stop'; zipBtn.disabled = true; bulkOut.replaceChildren();
    try {
      const { renderBulk } = await import('../../lib/outreach/thumb/bulk.js');
      const plan = planCampaign({ contacts: contacts.slice(0, 500), assetsOf: assetsFor, settings: t(), text: draft.email?.thumbText, fallbacks: draft.fallbacks || {}, seconds: draft.video?.duration || 0 });
      const { dedupeJobs } = await import('../../lib/outreach/thumb/plan.js');
      const { jobs, indexOf } = dedupeJobs(plan);
      const out = await renderBulk(jobs, { frame, signal: ac.signal, onProgress: (d, n) => { bulkStatus.textContent = `Checked ${d} of ${n}…`; } });
      last = { plan, out, indexOf };
      let bad = 0; let tips = 0; const lines = [];
      plan.forEach((p, k) => {
        const r = out[indexOf[k]]; const issues = r?.error ? [{ level: 'error', message: r.error }] : r?.quality?.issues || [];
        if (issues.some((i) => i.level === 'error')) bad += 1; else if (issues.length) tips += 1;
        if (issues.length && lines.length < 40) { const li = el('div', 'text-[11px]'); li.append(el('span', 'font-bold text-white/80', `${[p.job.text].join('')}`.slice(0, 50)), el('span', issues.some((i) => i.level === 'error') ? ' text-red-300' : ' text-amber-200/90', ` (${p.label}): ${issues[0].message}`)); lines.push(li); }
      });
      bulkStatus.textContent = `${plan.length} thumbnail${plan.length === 1 ? '' : 's'} checked: ${plan.length - bad - tips} fine, ${tips} with tips, ${bad} to fix.`;
      bulkOut.replaceChildren(...lines);
      zipBtn.disabled = !out.some((r) => r?.blob);
    } catch (err) { bulkStatus.textContent = err?.name === 'AbortError' ? 'Stopped.' : (err?.message || 'The check could not run.'); }
    ac = null; bulkBtn.textContent = `Check all ${contacts.length} prospects`;
  });
  zipBtn.addEventListener('click', async () => {
    if (!last) return;
    const [{ createZip, safeFileName }, { downloadBlob }] = await Promise.all([import('../../lib/outreach/zipStore.js'), import('../../lib/outreach/qrPack.js')]); // downloadBlob lives in qrPack.js, not zipStore.js
    const files = [];
    for (let k = 0; k < last.plan.length; k += 1) {
      const r = last.out[last.indexOf[k]]; if (!r?.blob) continue;
      const p = last.plan[k]; const who = contacts.find((x) => String(x.id) === String(p.contactId)) || {};
      files.push({ name: `${safeFileName([who.firstName, who.lastName, who.company].filter(Boolean).join('-') || who.email || 'prospect', 'prospect')}-${p.variantId}.jpg`, data: new Uint8Array(await r.blob.arrayBuffer()) });
    }
    downloadBlob(new Blob([createZip(files)], { type: 'application/zip' }), 'thumbnails.zip');
  });

  root.append(
    onLbl, intro,
    section('Variations', varSel),
    section('Looks', layoutRow, layoutHelp),
    section('Product and service pictures', fitRow),
    section('Font', fontRow, fontNote),
    section('Check this prospect', previewBtn, previewOut),
    section('Check every prospect', (() => { const r = row(); r.append(bulkBtn, zipBtn); return r; })(), bulkStatus, bulkOut),
  );

  function paint() {
    const s = c();
    onBox.checked = s.on; varSel.value = String(s.variations);
    layoutBoxes.forEach(([id, b]) => { const on = s.layouts.includes(id); b.className = PILL(on); b.setAttribute('aria-pressed', String(on)); });
    fits.forEach(([k, b]) => { b.className = PILL(s.fit === k); b.setAttribute('aria-pressed', String(s.fit === k)); });
    fx.i.value = String(s.focal.x); fy.i.value = String(s.focal.y);
    fontModes.forEach(([k, b]) => { b.className = PILL(s.fontMode === k); b.setAttribute('aria-pressed', String(s.fontMode === k)); });
    fontSel.hidden = s.fontMode !== 'one'; fontSel.value = s.fontId;
    const a = assetsFor(getWho());
    const wanted = s.fontMode === 'one' ? FONT_CATALOG.find((f) => f.id === s.fontId)?.name : (a.prospectFont || a.profileFonts?.[0] || '');
    const m = mapBrandFont(wanted);
    fontNote.textContent = s.fontMode === 'one' ? `Every thumbnail uses ${m.name}.` : wanted ? m.note : 'No brand font was found for this prospect, so Inter is used. Run the website scan to find it.';
  }
  paint();
  return { el: root, refresh: paint, stop: () => { runId += 1; ac?.abort(); } };
}
