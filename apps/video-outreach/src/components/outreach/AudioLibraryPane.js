// src/components/outreach/AudioLibraryPane.js
//
// The music and sound-effect browser inside the editor's Audio tool. Loaded only when it is opened (dynamic import from AudioControls.js),
// so the search, import and generator code is not part of the studio's first load. It is the studio's one audio picker: free libraries
// (Openverse, Wikimedia Commons), sounds generated in the browser, and the customer's own files, all ending in the same recipe fields
// (edit.audio.music / edit.audio.sfx) that the preview and the export already play.
//
// mountAudioLibrary(box, { o, ui, mode }) → { destroy() }.   o = the editor tools' option object, ui = its small DOM helpers,
// mode = 'music' | 'sfx' | 'replace' (replace the background music).
import { searchAudio, TABS, CATEGORY_CHIPS, LENGTHS, PROVIDERS, AudioSearchError } from '../../lib/outreach/audio/audioSearch.js';
import { importAudio, AudioImportError } from '../../lib/outreach/audio/audioImport.js';
import { licenseRecord, uploadedLicense } from '../../lib/outreach/audio/audioLicense.js';
import { newSfx, MAX_SFX } from '../../lib/outreach/audio/audioMix.js';

// Kept across re-draws of the Audio tool (every change redraws it), so the search you were on is still there after you add something.
const S = { status: '', tab: 'music', provider: 'openverse', query: '', chip: '', length: 'any', allowSA: false, seed: 1, openId: -1, music: 0 };
// Who may still write into the recipe. An insertion starts with a claim (S.music, and the project number AudioControls keeps); if a newer choice of
// music has been made since, or the project was closed, it is dropped when it finishes. They live outside the pane: the tool redraws (and replaces
// the pane) while an upload runs.
/** Forget the remembered search, tab and status (tests). */
export const resetAudioPane = () => { Object.assign(S, { status: '', tab: 'music', provider: 'openverse', query: '', chip: '', length: 'any', allowSA: false, seed: 1, openId: -1, music: 0 }); };
const DEBOUNCE_MS = 350;
const TAB_LIST = [['music', 'Background music'], ['sfx', 'Sound effects'], ['ambient', 'Ambient'], ['generated', 'Generated (free, original)'], ['uploaded', 'My files']];
const fmtLen = (s) => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '');

export function mountAudioLibrary(box, { o, ui, mode = 'music', openId = 0, project = () => 0 }) {
  const { el, btn, note } = ui;
  // The mode picks the tab once, when the picker is opened. The tool redraws on every change and mounts this again; the tab you chose stays.
  if (S.openId !== openId) {
    S.openId = openId;
    if (mode === 'sfx') S.tab = 'sfx'; else if (mode === 'replace' || mode === 'music') { if (S.tab === 'sfx') S.tab = 'music'; }
  }
  let results = { items: [], hasMore: false, hidden: 0, lengthHidden: 0, loading: false, error: '', page: 1 };
  let searchCtl = null; let importCtl = null; let timer = null; let destroyed = false;
  let busyId = ''; let status = S.status; S.status = '';
  const audio = new Audio(); audio.preload = 'none';
  let playingId = ''; let objectUrl = ''; let playSeq = 0;
  const stopAudio = () => { playSeq += 1; audio.pause(); audio.removeAttribute('src'); audio.load?.(); if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = ''; } playingId = ''; };
  audio.addEventListener('ended', () => { stopAudio(); paintList(); }); // a finished preview gives its object URL back at once
  audio.addEventListener('error', () => { if (!audio.getAttribute('src')) return; playingId = ''; status = 'That preview could not be played. Try another result.'; paintList(); });

  const wrap = el('div', 'flex flex-col gap-3 rounded-lg border border-white/10 bg-white/[0.02] p-3');
  wrap.setAttribute('data-audio-library', '');
  const tabsRow = el('div', 'flex flex-wrap gap-1'); tabsRow.setAttribute('role', 'tablist');
  const filters = el('div', 'flex flex-col gap-2');
  const statusEl = el('p', 'text-[11px] text-white/60'); statusEl.setAttribute('role', 'status'); statusEl.setAttribute('aria-live', 'polite');
  const list = el('div', 'flex max-h-72 flex-col gap-2 overflow-y-auto');
  list.setAttribute('data-audio-results', '');
  const panel = el('div', 'flex flex-col gap-3'); panel.id = 'audio-tabpanel'; panel.setAttribute('role', 'tabpanel');
  panel.append(filters, statusEl, list);
  wrap.append(tabsRow, panel);
  box.replaceChildren(wrap);

  const setStatus = (t) => { status = t; S.status = t; statusEl.textContent = t; };

  function paintTabs() {
    tabsRow.replaceChildren(...TAB_LIST.map(([k, label]) => {
      const b = btn(label, { selected: S.tab === k }); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(S.tab === k)); b.setAttribute('data-audio-tab', k);
      b.id = `audio-tab-${k}`; b.setAttribute('aria-controls', 'audio-tabpanel'); b.tabIndex = S.tab === k ? 0 : -1; // one tab stop; the arrow keys move between the tabs
      b.addEventListener('click', () => selectTab(k));
      return b;
    }));
    panel.setAttribute('aria-labelledby', `audio-tab-${S.tab}`);
  }
  function selectTab(k, focus = false) {
    S.tab = k; S.chip = ''; stopAudio(); paintAll(); if (isSearchTab()) runSearch();
    if (focus) tabsRow.querySelector(`[data-audio-tab="${k}"]`)?.focus();
  }
  tabsRow.addEventListener('keydown', (e) => {
    const keys = TAB_LIST.map(([k]) => k); const at = keys.indexOf(S.tab);
    const next = e.key === 'ArrowRight' ? keys[(at + 1) % keys.length] : e.key === 'ArrowLeft' ? keys[(at - 1 + keys.length) % keys.length] : e.key === 'Home' ? keys[0] : e.key === 'End' ? keys[keys.length - 1] : null;
    if (!next) return;
    e.preventDefault(); selectTab(next, true);
  });
  const isSearchTab = () => !!TABS[S.tab];

  function paintFilters() {
    filters.replaceChildren();
    if (!isSearchTab()) return;
    const prov = el('div', 'flex flex-wrap items-center gap-2 text-xs');
    prov.append(el('span', 'w-20 text-white/55', 'Source'));
    Object.entries(PROVIDERS).filter(([, p]) => p.enabled).forEach(([id, p]) => {
      const b = btn(p.label, { selected: S.provider === id }); b.setAttribute('data-audio-provider', id);
      b.addEventListener('click', () => { S.provider = id; paintAll(); runSearch(); }); prov.appendChild(b);
    });
    const form = el('form', 'flex gap-2');
    const q = el('input', 'min-w-0 flex-1 rounded-lg border border-white/10 bg-transparent px-2 py-1 text-xs text-white/85');
    Object.assign(q, { type: 'search', value: S.query, placeholder: `Search ${TABS[S.tab].label.toLowerCase()}`, ariaLabel: 'Search audio' }); q.setAttribute('aria-label', 'Search audio'); q.setAttribute('data-audio-query', '');
    q.addEventListener('input', () => { S.query = q.value; clearTimeout(timer); timer = setTimeout(runSearch, DEBOUNCE_MS); });
    form.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(timer); S.query = q.value; runSearch(); });
    const go = btn('Search'); go.type = 'submit'; go.setAttribute('data-audio-search', ''); // the shared button helper makes plain buttons; this one sends the form
    form.append(q, go);
    const chips = el('div', 'flex flex-wrap items-center gap-1');
    (CATEGORY_CHIPS[S.tab] || []).forEach(([word, label]) => {
      const b = btn(label, { selected: S.chip === word }); b.setAttribute('data-audio-chip', word);
      b.addEventListener('click', () => { S.chip = S.chip === word ? '' : word; paintFilters(); runSearch(); }); chips.appendChild(b);
    });
    const more = el('div', 'flex flex-wrap items-center gap-3 text-xs text-white/65');
    const len = el('select', 'rounded-lg border border-white/10 bg-[#111] px-2 py-1 text-xs text-white/85'); len.setAttribute('aria-label', 'Length'); len.setAttribute('data-audio-length', '');
    LENGTHS.forEach(([k, l]) => { const op = el('option', '', l); op.value = k; len.appendChild(op); }); len.value = S.length;
    len.addEventListener('change', () => { S.length = len.value; runSearch(); });
    const sa = el('label', 'flex items-center gap-2'); const cb = el('input', 'accent-[#d9ff00]'); cb.type = 'checkbox'; cb.checked = S.allowSA; cb.setAttribute('data-audio-sharealike', '');
    cb.addEventListener('change', () => { S.allowSA = cb.checked; runSearch(); });
    sa.append(cb, el('span', '', 'Also show CC BY-SA (share-alike conditions)'));
    more.append(len, sa);
    filters.append(prov, form, chips, more, note('Shown: CC0, public domain and CC BY (credit kept for you). Non-commercial and no-derivatives files are never shown.'));
  }

  async function runSearch(page = 1) {
    if (!isSearchTab() || destroyed) return;
    searchCtl?.abort(); searchCtl = new AbortController();
    const ctl = searchCtl;
    results = { ...(page > 1 ? results : { items: [], hidden: 0, lengthHidden: 0 }), loading: true, error: '', page }; paintList();
    try {
      const r = await searchAudio(S.provider, { tab: S.tab, query: S.query, chip: S.chip, length: S.length, allowShareAlike: S.allowSA, page, signal: ctl.signal });
      if (ctl.signal.aborted) return;
      // The left-out counts add up over the pages that were loaded (a later page does not wipe what an earlier one hid).
      results = { items: page > 1 ? [...results.items, ...r.items] : r.items, hasMore: r.hasMore, hidden: (page > 1 ? results.hidden : 0) + r.hidden, lengthHidden: (page > 1 ? results.lengthHidden : 0) + r.lengthHidden, loading: false, error: '', page };
    } catch (e) {
      if (e?.name === 'AbortError') return;
      results = { items: page > 1 ? results.items : [], hasMore: false, hidden: page > 1 ? results.hidden : 0, lengthHidden: page > 1 ? results.lengthHidden : 0, loading: false, error: e instanceof AudioSearchError ? e.message : 'The search failed. Try again.', page };
    }
    paintList();
  }

  function row(item, actions) {
    const r = el('div', 'flex flex-col gap-1 rounded-lg border border-white/[0.08] p-2 text-xs'); r.setAttribute('data-audio-item', item.id);
    const top = el('div', 'flex flex-wrap items-center gap-2');
    top.append(el('span', 'min-w-0 flex-1 truncate font-bold text-white/85', item.name), el('span', 'text-white/50', fmtLen(item.duration)));
    actions.forEach((a) => top.appendChild(a));
    r.appendChild(top);
    if (item.license) {
      const l = item.license; const by = item.creator ? `by ${item.creator}` : '';
      const line = el('div', 'flex flex-wrap items-center gap-x-2 text-[11px] text-white/50');
      line.append(el('span', '', [by, l.label, item.provider === 'openverse' ? `Openverse${item.origin ? ` / ${item.origin}` : ''}` : item.provider === 'wikimedia' ? 'Wikimedia Commons' : ''].filter(Boolean).join(' · ')));
      if (/^https:/.test(l.url || '')) { const a = el('a', 'underline', 'licence'); a.href = l.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; line.appendChild(a); }
      if (/^https:/.test(item.landingUrl || '')) { const a = el('a', 'underline', 'source'); a.href = item.landingUrl; a.target = '_blank'; a.rel = 'noopener noreferrer'; line.appendChild(a); }
      r.appendChild(line);
    }
    return r;
  }

  const playBtn = (id, startFn) => {
    const b = btn(playingId === id ? 'Pause' : 'Play'); b.setAttribute('data-audio-play', id);
    b.addEventListener('click', async () => {
      if (playingId === id) { stopAudio(); paintList(); return; }
      stopAudio(); setStatus('');
      const mine = playSeq; // a later click (or a stop) makes this one stale: it must not start playing or keep an object URL
      try { await startFn(() => mine !== playSeq || destroyed); if (mine === playSeq && !destroyed) playingId = id; } catch { if (mine === playSeq) setStatus('That preview could not be played. Try another result.'); }
      if (mine !== playSeq || destroyed) return;
      paintList();
    });
    return b;
  };
  const addBtn = (label, id, fn) => {
    const b = btn(busyId === id ? 'Copying…' : label, { primary: true }); b.setAttribute('data-audio-add', id); b.disabled = !!busyId;
    b.addEventListener('click', fn); return b;
  };

  // The search results: each one streams only when played; nothing is copied until Add.
  function searchRow(item) {
    const target = S.tab === 'sfx' ? 'sfx' : 'music';
    const full = target === 'sfx' && (o.edit.audio.sfx || []).length >= MAX_SFX;
    const play = playBtn(item.id, async () => { audio.src = item.src; await audio.play(); });
    const add = addBtn(mode === 'replace' && target === 'music' ? 'Use instead' : 'Add', item.id, () => insertFound(item, target)); add.disabled = add.disabled || full;
    return row(item, [play, add]);
  }

  function paintList() {
    if (destroyed) return;
    statusEl.textContent = status;
    list.replaceChildren();
    if (S.tab === 'generated') return paintGenerated();
    if (S.tab === 'uploaded') return paintUploaded();
    if (results.loading && !results.items.length) { list.appendChild(note('Searching…')); return; }
    if (results.error) { list.appendChild(el('p', 'text-xs text-amber-300', results.error)); }
    else if (!results.items.length) {
      const why = [results.hidden ? `${results.hidden} result${results.hidden === 1 ? '' : 's'} left out because of their licence` : '', results.lengthHidden ? `${results.lengthHidden} not of the length you chose` : ''].filter(Boolean);
      list.appendChild(note(why.length ? `Nothing usable here: ${why.join(', ')}.` : 'Nothing found. Try another word.'));
    }
    results.items.forEach((it) => list.appendChild(searchRow(it)));
    if (results.items.length && results.hidden) list.appendChild(note(`${results.hidden} more result${results.hidden === 1 ? ' was' : 's were'} left out because of their licence.`));
    if (results.items.length && results.lengthHidden) list.appendChild(note(`${results.lengthHidden} more result${results.lengthHidden === 1 ? ' was' : 's were'} left out because of the length you chose.`));
    if (results.hasMore) { const m = btn(results.loading ? 'Loading…' : 'Show more'); m.setAttribute('data-audio-more', ''); m.disabled = results.loading; m.addEventListener('click', () => runSearch(results.page + 1)); list.appendChild(m); }
    if (busyId) { const c = btn('Cancel'); c.setAttribute('data-audio-cancel', ''); c.addEventListener('click', () => importCtl?.abort()); list.prepend(c); }
  }

  // ---------------------------------------------------------------- generated sounds (original, made here)
  async function paintGenerated() {
    const gen = await import('../../lib/outreach/audio/soundGen.js');
    if (destroyed || S.tab !== 'generated') return;
    list.replaceChildren();
    const seedRow = el('div', 'flex flex-wrap items-center gap-2 text-xs text-white/60');
    const again = btn('New variation'); again.setAttribute('data-audio-variation', ''); again.addEventListener('click', () => { S.seed += 1; paintGenerated(); });
    seedRow.append(el('span', '', `Variation ${S.seed}`), again, el('span', '', 'Original sounds made in your browser: free, no credit needed.'));
    list.appendChild(seedRow);
    const section = (title, kind, presets) => {
      list.appendChild(el('div', 'pt-1 text-[11px] font-bold uppercase tracking-wide text-white/45', title));
      presets.forEach((p) => {
        const id = `gen-${kind}-${p.id}-${S.seed}`;
        const item = { id, name: p.label, duration: kind === 'music' ? p.seconds : 0, license: null };
        const play = playBtn(id, async (stale) => { const g = gen.generate(kind, p.id, { seed: S.seed }); const { encodeWav } = await import('../../cinegen/lib/local-ai/wav'); if (stale()) return; if (objectUrl) URL.revokeObjectURL(objectUrl); objectUrl = URL.createObjectURL(encodeWav(g.samples, g.sampleRate)); audio.src = objectUrl; await audio.play(); });
        const add = addBtn('Add', id, () => insertGenerated(gen, kind, p));
        add.disabled = add.disabled || (kind === 'sfx' && (o.edit.audio.sfx || []).length >= MAX_SFX);
        const r = row(item, [play, add]); r.appendChild(el('div', 'text-[11px] text-white/50', `${p.category}${p.loop ? ' · loops seamlessly' : ''}`)); list.appendChild(r);
      });
    };
    section('Sound effects', 'sfx', gen.SFX_PRESETS);
    section('Music and stingers', 'music', gen.MUSIC_PRESETS);
  }

  // ---------------------------------------------------------------- the customer's own files
  function paintUploaded() {
    const mk = (label, kind) => {
      const f = el('input'); f.type = 'file'; f.accept = 'audio/*'; f.hidden = true; f.setAttribute(kind === 'music' ? 'data-audio-own-music' : 'data-audio-own-sfx', '');
      const b = btn(label); b.addEventListener('click', () => f.click());
      if (kind === 'sfx' && sfxFull()) { b.disabled = true; f.disabled = true; b.title = `You can have up to ${MAX_SFX} sound effects.`; }
      f.addEventListener('change', async () => { const file = f.files?.[0]; f.value = ''; if (file) await insertOwn(file, kind); });
      const w = el('span', 'inline-flex'); w.append(b, f); return w;
    };
    list.append(note('Files you add yourself. You confirm you have the rights to use them in your videos.'), mk('Add my own music', 'music'), mk('Add my own sound effect', 'sfx'));
  }

  // ---------------------------------------------------------------- putting a sound into the recipe
  const musicDefaults = (extra) => ({ volume: 0.35, at: 0, trimIn: 0, fadeIn: 1, fadeOut: 1.5, muted: false, ...extra });
  // Each insertion is started with a claim (`own()`); when it finishes it may only write into the recipe if the claim still holds. A newer choice
  // of music takes the claim of an older one still on its way (the later pick wins, not the slower upload), and closing the project cancels all.
  const own = (target) => { if (target === 'music') S.music += 1; return { music: S.music, project: project(), target }; };
  const current = (c) => c.project === project() && (c.target !== 'music' || c.music === S.music);
  const setMusic = (m, c) => { if (!current(c)) return false; o.update((e) => { e.audio.music = m; if (!e.audio.duck) e.audio.duck = { on: true, amount: 0.35 }; }); return true; };
  const addSfx = (fx, c) => { // false when the claim is stale or the list is already full (the recipe would drop it)
    if (!current(c)) return false;
    let added = false;
    o.update((e) => { if ((e.audio.sfx || []).length < MAX_SFX) { e.audio.sfx = [...(e.audio.sfx || []), fx]; added = true; } });
    return added;
  };
  const sfxFull = () => (o.edit.audio.sfx || []).length >= MAX_SFX;

  async function insertFound(item, target) {
    stopAudio(); importCtl = new AbortController(); busyId = item.id; setStatus('Copying the file to your account…'); paintList();
    const claim = own(target); const at = Math.max(0, o.now() || 0); // where the playhead was when Add was pressed
    try {
      const got = await importAudio(item, { upload: (f) => o.actions.upload(f), duration: (f) => o.actions.mediaDuration(f), signal: importCtl.signal, onRetry: (n) => setStatus(`The download failed. Trying again (${n})…`) });
      const license = licenseRecord(item);
      const ok = target === 'sfx' ? addSfx(newSfx({ src: got.src, name: item.name.slice(0, 60), at, duration: got.duration, license }), claim)
        : setMusic({ ...musicDefaults({ src: got.src, name: item.name.slice(0, 80), duration: got.duration, loop: got.duration > 0 && got.duration < (o.seconds || 0) - 0.5 }), license }, claim);
      busyId = ''; setStatus(ok ? `Added “${item.name}”.` : `“${item.name}” was not added: you chose something else, or the list of effects is full.`);
    } catch (e) {
      busyId = '';
      setStatus(e?.name === 'AbortError' ? 'Stopped. Nothing was added.' : e instanceof AudioImportError ? `${e.message} Try another result.` : 'That file could not be added. Try another result.');
    }
    paintList();
  }

  async function insertGenerated(gen, kind, p) {
    stopAudio(); busyId = `gen-${kind}-${p.id}-${S.seed}`; setStatus('Making the sound…'); paintList();
    const claim = own(kind === 'sfx' ? 'sfx' : 'music'); const at = Math.max(0, o.now() || 0);
    try {
      const made = await gen.generatedFile(kind, p.id, { seed: S.seed });
      const src = await o.actions.upload(made.file);
      if (!src) throw new Error('upload');
      const license = gen.generatedLicense(made);
      const ok = kind === 'sfx' ? addSfx(newSfx({ src, name: made.name, at, duration: made.duration, license }), claim)
        : setMusic({ ...musicDefaults({ src, name: made.name, duration: made.duration, loop: made.loop, fadeIn: made.loop ? 1 : 0, fadeOut: made.loop ? 1.5 : 0, volume: p.id === 'stinger' ? 0.8 : 0.35 }), license }, claim);
      busyId = ''; setStatus(ok ? `Added “${made.name}”.` : `“${made.name}” was not added: you chose something else, or the list of effects is full.`);
    } catch { busyId = ''; setStatus('That sound could not be added. Try again.'); }
    paintList();
  }

  async function insertOwn(file, kind) {
    busyId = 'own'; setStatus('Saving your file…'); paintList();
    const claim = own(kind); const at = Math.max(0, o.now() || 0);
    try {
      const [src, duration] = await Promise.all([o.actions.upload(file), o.actions.mediaDuration(file)]);
      if (!src) throw new Error('upload');
      const name = file.name.replace(/\.[^.]+$/, '').slice(0, 60); const license = uploadedLicense(name);
      const ok = kind === 'sfx' ? addSfx(newSfx({ src, name, at, duration, license }), claim)
        : setMusic({ ...musicDefaults({ src, name, duration, loop: duration > 0 && duration < (o.seconds || 0) - 0.5 }), license }, claim);
      busyId = ''; setStatus(ok ? `Added “${name}”.` : `“${name}” was not added: you chose something else, or the list of effects is full.`);
    } catch { busyId = ''; setStatus('Your file could not be added. Try again.'); }
    paintList();
  }

  function paintAll() { paintTabs(); paintFilters(); paintList(); }
  paintAll();
  if (isSearchTab()) runSearch();
  // The tool redraws on every change and when another tab is opened: a pane that is no longer on the page stops its sound and requests.
  const watch = setInterval(() => { if (!box.isConnected) api.destroy(); }, 1000);

  const api = {
    destroy() {
      if (destroyed) return;
      clearInterval(watch); destroyed = true; clearTimeout(timer); searchCtl?.abort(); importCtl?.abort(); stopAudio(); box.replaceChildren();
    },
  };
  return api;
}
