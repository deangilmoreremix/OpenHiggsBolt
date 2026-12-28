// src/components/outreach/PersonalizedPanel.js
//
// "Personalize": prepare ONE source video for many prospects. Per prospect you can set the name, business, logo, headline, call to action, product
// or service picture, business background, and opening and closing text; give one prospect their own video; and preview exactly what they will see.
// All decisions live in src/lib/outreach/experience.js. Nothing here calls a paid service: AI voice and lip-sync stay behind their own buttons.
import * as X from '../../lib/outreach/experience.js';
import { readSharedProfile, contactFieldsFrom } from '../../lib/outreach/review/sharedProfile.js';
import { trapFocus } from '../../lib/outreach/focusTrap.js';

const el = (tag, cls = '', txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };
const PLAIN = 'rounded-[10px] border border-white/10 bg-transparent px-3 py-1.5 text-xs font-bold text-white/80 hover:border-white/20 hover:text-white disabled:opacity-40';
const INPUT = 'w-full border-0 border-b border-white/25 bg-transparent px-0 py-1.5 text-sm text-white outline-none placeholder:text-white/35 focus:border-primary';
const SRC_LABEL = { prospect: 'set for them', default: 'your default', research: 'found on their site', missing: 'none' };

/**
 * openPersonalizedPanel({ draft, save(), assetsFor(contact), applyOverlays(items), setScenes(patch), upload(file)->url, onClose() })
 */
export function openPersonalizedPanel({ draft, save = () => {}, assetsFor = () => ({}), applyOverlays = null, setScenes = null, upload = null, onClose = () => {} } = {}) {
  const contacts = (draft.contacts || []).slice(0, 200);
  const get = () => X.normalizePersonalized(draft.personalized);
  const commit = (next) => { draft.personalized = next; save(); paint(); };
  const seconds = () => draft.video?.duration || 0;

  const overlay = el('div', 'fixed inset-0 z-[1000] flex justify-center overflow-y-auto bg-black/70 p-3 text-white sm:p-4');
  overlay.setAttribute('data-personalize', ''); overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', 'Personalize your video');
  const modal = el('div', 'my-auto flex w-full max-w-[760px] flex-col gap-5 rounded-3xl border border-white/10 bg-[#0b0c10] p-4 shadow-2xl sm:p-6');
  const head = el('div', 'flex items-center justify-between');
  const closeX = el('button', 'flex h-8 w-8 items-center justify-center rounded-full text-xl leading-none text-white/60 hover:bg-white/10 hover:text-white', '×');
  closeX.type = 'button'; closeX.setAttribute('aria-label', 'Close');
  head.append(el('h2', 'text-base font-extrabold', 'Personalize your video'), closeX);
  const intro = el('p', 'text-xs text-white/55', 'One recording, a personal experience for each prospect: their name, business, logo and pictures, with your headline, call to action and opening and closing words. Nothing here is generated or paid for; the voice and lip-sync keep their own buttons.');

  const main = el('div', 'flex flex-col gap-3'); main.setAttribute('data-personalize-main', '');
  const defaultsBox = el('div', 'grid gap-3 sm:grid-cols-2'); defaultsBox.setAttribute('data-personalize-defaults', '');
  const actions = el('div', 'flex flex-wrap items-center gap-2'); actions.setAttribute('data-personalize-actions', '');
  const status = el('p', 'text-[11px] text-white/60'); status.setAttribute('role', 'status'); status.setAttribute('data-personalize-status', '');
  const list = el('div', 'flex flex-col gap-2'); list.setAttribute('data-personalize-list', '');
  const previewBox = el('div', 'flex flex-col gap-2 rounded-2xl border border-white/10 p-3'); previewBox.setAttribute('data-personalize-preview', ''); previewBox.hidden = true;
  let open = null; let previewing = null; let stopPreview = () => {};

  const onLbl = el('label', 'flex items-center gap-2 text-sm font-semibold');
  const onBox = el('input'); onBox.type = 'checkbox'; onBox.setAttribute('data-personalize-on', '');
  onBox.addEventListener('change', () => commit({ ...get(), on: onBox.checked, sourceVideoUrl: get().sourceVideoUrl || (draft.video?.url && !/^blob:/.test(draft.video.url) ? draft.video.url : get().sourceVideoUrl) }));
  onLbl.append(onBox, el('span', '', 'Personalize this video for each prospect'));

  const sourceLine = el('div', 'flex flex-wrap items-center gap-2 text-xs text-white/70'); sourceLine.setAttribute('data-personalize-source', '');
  const useSource = el('button', PLAIN, 'Use the current video as the source'); useSource.type = 'button';
  useSource.addEventListener('click', () => { if (draft.video?.url) commit({ ...get(), sourceVideoUrl: draft.video.url }); });

  const fieldInput = (def, value, onInput, placeholder = '') => {
    const w = el('label', 'flex flex-col gap-0.5 text-[11px] text-white/50');
    const i = el('input', INPUT); i.type = def.kind === 'image' ? 'url' : 'text'; i.value = value || ''; i.placeholder = placeholder || (def.kind === 'image' ? 'https://…' : ''); i.maxLength = def.kind === 'image' ? 500 : 160;
    i.setAttribute('data-personalize-field', def.key); i.setAttribute('aria-label', def.label);
    i.addEventListener('change', () => onInput(i.value));
    w.append(el('span', '', def.label), i); return w;
  };

  const applyBtn = el('button', PLAIN, 'Add the personal text to the video'); applyBtn.type = 'button'; applyBtn.setAttribute('data-personalize-apply', '');
  applyBtn.addEventListener('click', () => {
    const plan = X.overlayPlan(seconds());
    if (!plan.overlays.length) { status.textContent = 'The video is too short for overlays (it needs at least 3 seconds), or has not been added yet.'; return; }
    applyOverlays?.(plan.overlays);
    setScenes?.({ overlay: { on: true }, product: { on: true }, service: { on: true } });
    status.textContent = 'Added: an opening line, their name and business, a headline, a call to action and a closing line. Generate your campaign again to apply them.';
  });
  actions.append(applyBtn);

  function paint() {
    const p = get();
    onBox.checked = p.on;
    sourceLine.replaceChildren(el('span', '', p.sourceVideoUrl ? 'Source video: set.' : 'No source video chosen yet.'), ...(draft.video?.url && draft.video.url !== p.sourceVideoUrl ? [useSource] : []));
    if (p.sourceVideoUrl.startsWith('blob:')) sourceLine.appendChild(el('span', 'text-amber-200/90', 'This video lives only in this browser tab; upload it (Generate) so links can use it.'));
    defaultsBox.replaceChildren(...X.OVERLAY_FIELDS.filter((d) => d.kind === 'text').map((d) => fieldInput(d, p.defaults[d.key], (v) => commit(X.setDefault(get(), d.key, v)), d.default)));
    const rows = X.readiness(p, contacts, assetsFor, draft.fallbacks || {});
    const ready = rows.filter((r) => r.ready).length;
    status.textContent = status.textContent && /^Added/.test(status.textContent) ? status.textContent : `${ready} of ${rows.length} prospect${rows.length === 1 ? '' : 's'} ready.`;
    list.replaceChildren(...rows.map((r, idx) => rowFor(contacts[idx], r, p)));
  }

  function rowFor(c, r, p) {
    const box = el('div', 'rounded-xl border border-white/10 p-3'); box.setAttribute('data-personalize-row', String(c.id));
    const top = el('div', 'flex flex-wrap items-center gap-2');
    const en = el('input'); en.type = 'checkbox'; en.checked = r.enabled; en.setAttribute('aria-label', `Personalize for ${c.firstName || c.email}`);
    en.addEventListener('change', () => commit(X.setEnabled(get(), c.id, en.checked)));
    const name = el('span', 'text-sm font-semibold', [c.firstName, c.lastName].filter(Boolean).join(' ') || c.email || 'Prospect');
    const chip = el('span', `rounded-full px-2 py-0.5 text-[10px] font-bold ${r.ready ? 'bg-emerald-400/15 text-emerald-300' : 'bg-amber-400/15 text-amber-200'}`, r.ready ? 'Ready' : 'Needs a video');
    const own = el('span', 'text-[11px] text-white/50', r.experience.ownVideo ? 'Own video' : 'Shared video');
    const edit = el('button', PLAIN, open === c.id ? 'Close' : 'Edit'); edit.type = 'button'; edit.setAttribute('data-personalize-edit', String(c.id));
    edit.addEventListener('click', () => { open = open === c.id ? null : c.id; paint(); });
    const prev = el('button', PLAIN, 'Preview'); prev.type = 'button'; prev.setAttribute('data-personalize-preview-btn', String(c.id));
    prev.addEventListener('click', () => { previewing = c.id; showPreview(c, r); });
    top.append(en, name, chip, own, el('span', 'flex-1'), prev, edit);
    box.appendChild(top);
    if (r.notes.length) box.appendChild(el('p', 'mt-1 text-[11px] text-white/50', r.notes.join(' ')));
    if (open === c.id) {
      const grid = el('div', 'mt-3 grid gap-3 sm:grid-cols-2');
      const exp = p.experiences[String(c.id)] || { fields: {} };
      for (const def of X.OVERLAY_FIELDS) {
        const f = r.experience.fields[def.key];
        const w = fieldInput(def, exp.fields?.[def.key] || '', (v) => commit(X.setField(get(), c.id, def.key, v)), f.value && f.source !== 'prospect' ? f.value : '');
        w.appendChild(el('span', 'text-[10px] text-white/35', `Now: ${f.value ? `${SRC_LABEL[f.source]}` : SRC_LABEL.missing}`));
        grid.appendChild(w);
      }
      const shared = sharedBlock(c, exp);
      if (shared) grid.appendChild(shared);
      const vid = el('div', 'flex flex-col gap-1 text-[11px] text-white/50 sm:col-span-2');
      vid.appendChild(el('span', '', 'Give this prospect their own video (leave empty to use the shared one)'));
      const vr = el('div', 'flex flex-wrap items-center gap-2');
      const vi = el('input', INPUT); vi.type = 'url'; vi.placeholder = 'https://… a finished video'; vi.value = exp.videoUrl || ''; vi.setAttribute('data-personalize-video', String(c.id));
      vi.addEventListener('change', () => commit(X.assignVideo(get(), c.id, vi.value.trim())));
      vr.appendChild(vi);
      if (upload) {
        const f = el('input'); f.type = 'file'; f.accept = 'video/*'; f.hidden = true;
        const up = el('button', PLAIN, 'Upload a video'); up.type = 'button'; up.addEventListener('click', () => f.click());
        f.addEventListener('change', async () => { const file = f.files?.[0]; if (!file) return; up.disabled = true; up.textContent = 'Uploading…'; try { commit(X.assignVideo(get(), c.id, await upload(file))); } catch (err) { status.textContent = err?.message || 'The video could not be uploaded.'; } up.disabled = false; up.textContent = 'Upload a video'; });
        vr.append(up, f);
      }
      vid.appendChild(vr); grid.appendChild(vid); box.appendChild(grid);
    }
    return box;
  }

  // The shared Video Pages profile of THIS prospect's business (approved and rights-cleared items only; read through the host, this owner's saves only).
  // It only offers values for the business name and the pictures. The call to action and every sender destination are never touched.
  function sharedBlock(c, exp) {
    if (!c?.website) return null;
    const payload = readSharedProfile(c.website);
    const f = payload ? contactFieldsFrom(payload, c) : null;
    if (!f) return null;
    const box = el('div', 'flex flex-col gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/5 p-2 text-[11px] text-white/70 sm:col-span-2'); box.setAttribute('data-shared-profile', String(c.id));
    box.appendChild(el('span', 'font-bold text-white', `Saved Video Pages profile: ${f.company || f.website}`));
    const facts = [f.locationName && `${f.isPrimaryBranch ? 'Nearest branch' : 'Branch'}: ${f.locationName}`, f.address, f.phone, f.quote && `\u201c${f.quote.text}\u201d`].filter(Boolean);
    if (facts.length) box.appendChild(el('span', '', facts.join(' · ')));
    const row = el('div', 'flex flex-wrap gap-2');
    const offer = (label, key, value) => {
      if (!value) return;
      const b = el('button', PLAIN, label); b.type = 'button'; b.setAttribute('data-shared-fill', key);
      b.addEventListener('click', () => commit(X.setField(get(), c.id, key, value)));
      row.appendChild(b);
    };
    offer('Use their business name', 'businessName', f.company);
    offer('Use their logo', 'logo', f.logoUrl);
    offer('Use their product picture', 'productImage', f.productImageUrl);
    offer('Use their service picture', 'serviceImage', f.serviceImageUrl);
    if (row.childNodes.length) box.appendChild(row);
    return box;
  }

  // Preview: the prospect's video with their words shown at the times they appear.
  function showPreview(c, r) {
    stopPreview();
    const p = get();
    const t = X.previewTimeline(p, c, assetsFor(c), seconds() || 20, draft.fallbacks || {});
    previewBox.hidden = false;
    const frame = el('div', 'relative aspect-video w-full overflow-hidden rounded-xl bg-black');
    const v = el('video', 'h-full w-full object-cover'); v.muted = true; v.controls = true; v.playsInline = true; v.preload = 'metadata';
    if (r.experience.videoUrl) v.src = r.experience.videoUrl;
    const cap = el('div', 'pointer-events-none absolute left-[6%] top-[10%] max-w-[88%] rounded-lg bg-black/60 px-3 py-1.5 text-sm font-bold'); cap.setAttribute('data-personalize-caption', '');
    const strap = el('div', 'pointer-events-none absolute bottom-[14%] left-[3%] rounded bg-cyan-400/90 px-2.5 py-1 text-xs font-bold text-black'); strap.hidden = true;
    const assets = r.experience.fields;
    const pics = el('div', 'absolute right-[3%] top-[6%] flex gap-1.5');
    for (const k of ['logo', 'productImage', 'serviceImage']) if (assets[k].value) { const im = el('img', 'h-10 w-10 rounded bg-white object-contain p-0.5'); im.src = assets[k].value; im.alt = k; pics.appendChild(im); }
    frame.append(v, cap, strap, pics);
    const tick = () => {
      const now = v.currentTime || 0; const dur = v.duration || seconds() || 20; const scale = dur / (seconds() || dur);
      const hit = t.filter((x) => x.kind === 'text' && now >= x.start * scale && now < x.end * scale);
      cap.textContent = hit.map((x) => x.text).join(' · '); cap.hidden = !hit.length;
      const s = t.find((x) => x.kind === 'lower' && now >= x.start * scale && now < x.end * scale);
      strap.hidden = !s; strap.textContent = s ? [s.text, s.title].filter(Boolean).join(' · ') : '';
    };
    v.addEventListener('timeupdate', tick); tick();
    stopPreview = () => { try { v.pause(); v.removeAttribute('src'); v.load?.(); } catch { /* gone */ } };
    const lines = el('ul', 'flex flex-col gap-0.5 text-[11px] text-white/60');
    t.forEach((x) => lines.appendChild(el('li', '', `${x.start.toFixed(1)}s to ${x.end.toFixed(1)}s: ${[x.text, x.title].filter(Boolean).join(' · ')}`)));
    previewBox.replaceChildren(el('div', 'text-xs font-bold uppercase tracking-wider text-white/50', `Preview: ${[c.firstName, c.company].filter(Boolean).join(' at ')}`), frame, lines,
      ...(r.experience.videoUrl ? [] : [el('p', 'text-[11px] text-amber-200/90', 'No video to show yet: record or choose the source video first.')]));
  }

  const body = el('div', 'flex flex-col gap-5');
  body.append(onLbl, sourceLine, el('div', 'text-xs font-bold uppercase tracking-wider text-white/50', 'Your defaults (used for everyone unless you change one prospect)'), defaultsBox, actions, status, previewBox, el('div', 'text-xs font-bold uppercase tracking-wider text-white/50', `Prospects (${contacts.length})`), list);
  const done = el('button', 'self-end rounded-full bg-primary px-5 py-2 text-sm font-bold text-black hover:brightness-110', 'Done'); done.type = 'button';
  modal.append(head, intro, body, done); overlay.appendChild(modal);

  let release = null; let gone = false;
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  function close() { if (gone) return; gone = true; stopPreview(); document.removeEventListener('keydown', onKey, true); release?.(); overlay.remove(); onClose(); }
  done.addEventListener('click', close); closeX.addEventListener('click', close);
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey, true);
  document.body.appendChild(overlay);
  paint();
  release = trapFocus(overlay);
  return { close };
}
