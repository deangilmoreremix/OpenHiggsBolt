// src/components/outreach/NameClipPanel.js
//
// VO-09 gap B, the "Record the name yourself" queue (Voice step). Lists the campaign's prospects that have a first name, shows the line to
// read ("Hi Jane,"), and opens the EXISTING recorder (RecorderModal, with its teleprompter and recovery journal) once per prospect. Each kept
// take is checked (length, sound), uploaded like the recording is, and saved with the prospect and the spelling of the name it was recorded for.
// Nothing is synthesised and nothing is lip-synced: the clip is the presenter's own footage, played at the greeting position (nameClips.js).
import {
  NAME_CLIP_MAX_SECONDS, queueRows, queueSummary, nextToRecord, judgeTake, measureTake, probeVideoSeconds, withClip, withFailure, withNote, withoutClip,
  eligibleClips, ineligibleClips, recordingSeconds, pendingClipChanges, slotSeconds, slotWarning, clipState,
} from '../../lib/outreach/nameClips.js';

/**
 * @param {{ getDraft:()=>object, persist:()=>void, rerender:()=>void, ui:{el:Function,button:Function},
 *   openRecorder:(o:{contact:object,line:string,note:string,onComplete:(r:object)=>void})=>Promise<void>|void,
 *   upload:(file:File)=>Promise<string>, publish?:()=>Promise<unknown>, openingPause?:()=>number|undefined,
 *   measure?:typeof measureTake, probe?:typeof probeVideoSeconds, now?:()=>string, advanceDelayMs?:number }} o
 */
export function createNameClipPanel(o) {
  const { el, button } = o.ui;
  const measure = o.measure || measureTake;
  const probe = o.probe || probeVideoSeconds;
  const state = { busy: new Set(), pending: new Map(), message: '', auto: true, open: null, playing: null, highlight: new Set() };

  const contactOf = (id) => (o.getDraft().contacts || []).find((c) => String(c.id) === String(id));
  const say = (m) => { state.message = m; o.rerender(); };

  async function save(contact, blob, take) {
    const draft = o.getDraft();
    const id = String(contact.id);
    state.busy.add(id); o.rerender();
    try {
      const file = new File([blob], `name-${id}.${/mp4/.test(blob.type) ? 'mp4' : 'webm'}`, { type: blob.type || 'video/webm' });
      const url = await o.upload(file);
      if (!url || /^blob:/.test(url)) throw new Error('The clip could not be saved. Check your connection and try again.');
      draft.nameClips = withClip(draft.nameClips, contact, { url, duration: take.duration, hasAudio: take.hasAudio, loudnessDb: take.loudnessDb, warnings: take.warnings, now: o.now?.() });
      state.pending.delete(id);
      o.persist();
      state.message = take.warnings.length ? `Saved for ${contact.firstName}. ${take.warnings[0]}` : `Saved for ${contact.firstName}.`;
      return true;
    } catch (err) {
      // The take stays in memory for this session so "Try saving again" works; after a reload the take is recorded again (or recovered from the recorder's journal).
      state.pending.set(id, { blob, take });
      draft.nameClips = withFailure(draft.nameClips, contact, err?.message || 'The clip could not be saved.');
      o.persist();
      state.message = `Could not save the clip for ${contact.firstName}: ${err?.message || err}`;
      return false;
    } finally { state.busy.delete(id); o.rerender(); }
  }

  /** A take came back from the recorder: check it, then keep it. */
  async function handleTake(contact, result) {
    const id = String(contact.id);
    if (!result?.blob) return false;
    if (result.type === 'audio' || result.type === 'screen' || /^audio\//.test(result.blob.type || '')) { say(`${contact.firstName}: a name clip needs your camera. Choose Camera in the recorder and record it again.`); return false; }
    state.busy.add(id); state.message = `Checking the clip for ${contact.firstName}…`; o.rerender();
    let heard = null; let probed = null;
    try { [heard, probed] = await Promise.all([measure(result.blob), probe(result.blob)]); } finally { state.busy.delete(id); }
    // The recorder counts whole seconds; the file itself can be a little longer. The clip is played for its real length, so use the longest figure.
    const seconds = Math.max(Number(result.duration) || 0, Number(heard?.seconds) || 0, Number(probed) || 0);
    const verdict = judgeTake({ duration: seconds, hasAudio: result.hasAudio !== false, peakDb: heard?.peakDb ?? null, loudnessDb: heard?.loudnessDb ?? null });
    if (!verdict.ok) { say(`${contact.firstName}: ${verdict.blocker}`); return false; }
    const ok = await save(contact, result.blob, { duration: seconds, hasAudio: result.hasAudio !== false, loudnessDb: heard?.loudnessDb, warnings: verdict.warnings });
    if (ok && state.auto) {
      const next = nextToRecord(queueRows(o.getDraft()), id);
      if (next) setTimeout(() => record(contactOf(next.contactId)), o.advanceDelayMs ?? 400);
      else { state.message += ' Every prospect with a first name now has a clip.'; o.rerender(); }
    }
    return ok;
  }

  async function record(contact) {
    if (!contact) return;
    const draft = o.getDraft();
    const row = queueRows(draft).find((r) => r.contactId === String(contact.id));
    if (!row || row.state === 'no-name') return;
    state.open = row.contactId;
    state.message = '';
    o.rerender();
    await o.openRecorder({ contact, line: row.line, note: row.note, onComplete: (r) => handleTake(contact, r) });
  }

  async function retrySave(contact) {
    const p = state.pending.get(String(contact.id));
    if (p) await save(contact, p.blob, p.take);
  }

  function remove(contact) {
    const draft = o.getDraft();
    draft.nameClips = withoutClip(draft.nameClips, contact);
    state.pending.delete(String(contact.id));
    // draft.nameClipsPublished is NOT touched: it records what the published video still contains. It changes only after a successful publication,
    // so the removal is a pending change and "Publish again" stays available.
    const stillPublished = !!draft.nameClipsPublished?.[String(contact.id)];
    o.persist();
    say(stillPublished
      ? `The clip for ${contact.firstName} was removed. Their published link still plays the old clip until you publish again; then they hear the campaign\u2019s greeting.`
      : `The clip for ${contact.firstName} was removed. They hear the campaign\u2019s greeting.`);
  }

  function row(r) {
    const contact = contactOf(r.contactId);
    const busy = state.busy.has(r.contactId);
    const li = el('li', 'flex flex-col gap-2 rounded-xl border border-white/10 px-3 py-2.5');
    li.setAttribute('data-name-clip-row', r.contactId);
    li.setAttribute('data-state', r.state);
    if (state.highlight.has(r.contactId)) { li.setAttribute('data-name-clip-affected', ''); li.className += ' border-amber-300/60'; }
    const top = el('div', 'flex flex-wrap items-center gap-2');
    const tone = r.state === 'recorded' && !r.fits ? 'text-amber-300' : r.state === 'recorded' ? 'text-emerald-300' : r.state === 'failed' || r.state === 'stale' ? 'text-amber-300' : 'text-white/55';
    top.append(el('span', 'min-w-0 flex-1 truncate text-sm font-bold', r.name), el('span', `text-xs font-semibold ${tone}`, busy ? 'Working…' : r.state === 'recorded' && !r.fits ? 'Recorded: too long for the recording' : r.label));
    if (r.state === 'recorded' && !r.fits) li.setAttribute('data-name-clip-not-fitting', '');
    if (r.pending) li.setAttribute('data-name-clip-pending', r.pending);
    if (r.line) {
      const line = el('span', 'rounded-md bg-white/[0.06] px-2 py-1 text-xs text-white/80', r.line);
      line.setAttribute('data-name-clip-line', '');
      top.appendChild(line);
    }
    li.appendChild(top);
    li.appendChild(el('p', 'text-[11px] text-white/50', busy ? 'Please wait.' : r.error ? r.error : r.outcome));
    if (r.state === 'recorded') li.appendChild(el('p', 'text-[11px] text-white/45', `${r.duration.toFixed(1)} s${!r.fits ? ' · not used' : r.inVideo ? ' · in the published video' : ' · not published yet'}${r.warnings.length ? ` · ${r.warnings[0]}` : ''}`));
    if (r.pending) {
      const pl = el('p', 'text-[11px] text-amber-300', r.pending === 'removed' ? 'Pending: published links still play the old clip until you publish again.' : r.pending === 'replaced' ? 'Pending: published links still play the previous clip until you publish again.' : 'Pending: not in the published video yet.');
      pl.setAttribute('data-name-clip-pending-note', r.pending); li.appendChild(pl);
    }
    if (r.state === 'recorded' && !r.fits) { const w = el('p', 'text-[11px] text-amber-300', 'Shorten or replace the clip (Record again), or use the personalized greeting instead.'); w.setAttribute('data-name-clip-fit-warning', ''); li.appendChild(w); }
    if (r.state !== 'no-name') {
      const acts = el('div', 'flex flex-wrap items-center gap-2');
      const label = r.state === 'recorded' ? 'Record again' : r.state === 'failed' ? 'Record again' : 'Record';
      const rec = button(label, { small: true, primary: r.state === 'missing' || r.state === 'stale' });
      rec.setAttribute('data-name-clip-record', r.contactId);
      rec.setAttribute('aria-label', `${label} the name clip for ${r.name}`);
      rec.disabled = busy;
      rec.addEventListener('click', () => record(contact));
      acts.appendChild(rec);
      if (state.pending.has(r.contactId)) {
        const again = button('Try saving again', { small: true });
        again.setAttribute('data-name-clip-retry', r.contactId);
        again.disabled = busy;
        again.addEventListener('click', () => retrySave(contact));
        acts.appendChild(again);
      }
      if (r.state === 'recorded') {
        const play = button(state.playing === r.contactId ? 'Hide' : 'Play', { small: true });
        play.setAttribute('data-name-clip-play', r.contactId);
        play.addEventListener('click', () => { state.playing = state.playing === r.contactId ? null : r.contactId; o.rerender(); });
        acts.appendChild(play);
      }
      if (r.state === 'recorded' && !r.fits) {
        const use = button('Use the personalized greeting', { small: true });
        use.setAttribute('data-name-clip-use-greeting', r.contactId);
        use.addEventListener('click', () => remove(contact));
        acts.appendChild(use);
      }
      if (r.state === 'recorded' || r.state === 'stale') {
        const del = button('Remove clip', { small: true });
        del.setAttribute('data-name-clip-remove', r.contactId);
        del.addEventListener('click', () => remove(contact));
        acts.appendChild(del);
      }
      li.appendChild(acts);
      const note = el('input', 'w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white');
      note.type = 'text'; note.maxLength = 200; note.value = r.note;
      note.placeholder = 'Pronunciation note for yourself (optional), e.g. "Nguyen: win"';
      note.setAttribute('aria-label', `Pronunciation note for ${r.name}`);
      note.setAttribute('data-name-clip-note', r.contactId);
      note.addEventListener('change', () => { const d = o.getDraft(); d.nameClips = withNote(d.nameClips, contact, note.value); o.persist(); });
      li.appendChild(note);
      if (state.playing === r.contactId && r.url) {
        const v = el('video', 'w-full max-w-xs rounded-lg bg-black'); v.controls = true; v.src = r.url; v.setAttribute('data-name-clip-video', r.contactId);
        li.appendChild(v);
      }
    }
    // Arrow keys move between rows' main buttons (keyboard flow); Enter / Space press the focused button as usual.
    li.addEventListener('keydown', (e) => {
      if (e.target?.tagName === 'INPUT') return;
      const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (!d) return;
      const buttons = [...(li.parentElement?.querySelectorAll('[data-name-clip-record]') || [])];
      const at = buttons.findIndex((b) => b.getAttribute('data-name-clip-record') === r.contactId);
      const to = buttons[at + d];
      if (to) { e.preventDefault(); to.focus(); }
    });
    return li;
  }

  function render() {
    const draft = o.getDraft();
    const rows = queueRows(draft);
    const sum = queueSummary(rows);
    const box = el('div', 'flex flex-col gap-3 rounded-2xl border border-white/10 p-4');
    box.setAttribute('data-name-clips', '');
    box.append(
      el('div', 'text-base font-bold', 'Record the name yourself'),
      el('p', 'text-xs text-white/60', `Record a short "Hi name," clip for each prospect, in your own voice and on camera (up to ${NAME_CLIP_MAX_SECONDS} seconds). It plays at the start of that prospect's video instead of the AI greeting. Nothing is generated and your face is not altered. A prospect with no clip hears the campaign's greeting as before.`),
    );
    if (draft.voice?.lipsync) box.appendChild(el('p', 'text-xs text-amber-300', 'Lip-sync is switched on. The two are alternatives: while lip-sync is on, name clips are not used. Switch lip-sync off to use them.'));
    if (!rows.length) { box.appendChild(el('p', 'text-xs text-white/50', 'Add prospects first (step 4). Only prospects with a first name can have a clip.')); return box; }
    const head = el('div', 'flex flex-wrap items-center gap-2 text-xs text-white/70');
    head.setAttribute('data-name-clips-summary', '');
    head.textContent = `${sum.recorded} recorded · ${sum.toRecord} to record${sum.failed ? ` (${sum.failed} failed)` : ''}${sum.stale ? ` · ${sum.stale} need recording again` : ''}${sum.skipped ? ` · ${sum.skipped} skipped (no first name)` : ''}`;
    box.appendChild(head);
    const tools = el('div', 'flex flex-wrap items-center gap-3');
    const next = nextToRecord(rows, '');
    const go = button(next ? `Record next: ${next.name}` : 'Every clip is recorded', { primary: true, small: true });
    go.setAttribute('data-name-clip-next', '');
    go.disabled = !next || state.busy.size > 0;
    go.addEventListener('click', () => record(contactOf(next.contactId)));
    const auto = el('label', 'flex items-center gap-2 text-xs text-white/70');
    const cb = el('input'); cb.type = 'checkbox'; cb.checked = state.auto; cb.setAttribute('data-name-clip-auto', '');
    cb.addEventListener('change', () => { state.auto = cb.checked; });
    auto.append(cb, el('span', '', 'Go to the next prospect after each clip'));
    tools.append(go, auto);
    box.appendChild(tools);
    const seconds = recordingSeconds(draft);
    const usable = eligibleClips(draft, seconds);
    const warn = slotWarning(slotSeconds(usable, seconds), o.openingPause?.());
    const tooLong = ineligibleClips(draft, seconds);
    if (tooLong.length) {
      const names = tooLong.slice(0, 5).map((c) => `${c.name} (${c.duration.toFixed(1)} s)`).join(', ') + (tooLong.length > 5 ? `, and ${tooLong.length - 5} more` : '');
      const w = el('p', 'text-xs text-amber-300', `${tooLong.length} clip${tooLong.length === 1 ? ' does' : 's do'} not fit your ${seconds} s recording and ${tooLong.length === 1 ? 'is' : 'are'} not used: ${names}. ${tooLong.length === 1 ? 'That prospect gets' : 'Those prospects get'} the personalized greeting instead. Shorten or replace the clip, lengthen the recording, or leave it as it is. The other clips still play.`);
      w.setAttribute('data-name-clip-ineligible-warning', ''); box.appendChild(w);
    }
    if (warn) { const w = el('p', 'text-xs text-amber-300', warn); w.setAttribute('data-name-clip-slot-warning', ''); box.appendChild(w); }
    const list = el('ul', 'flex max-h-96 flex-col gap-2 overflow-auto');
    list.setAttribute('role', 'list');
    rows.forEach((r) => list.appendChild(row(r)));
    box.appendChild(list);
    // The join where the clip ends and your recording goes on.
    const joinRow = el('label', 'flex flex-wrap items-center gap-2 text-xs text-white/70');
    const sel = el('select', 'rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white');
    sel.setAttribute('data-name-clip-join', '');
    for (const [v, t] of [['cut', 'Straight cut (default)'], ['fade', 'Short fade']]) { const op = el('option', 'bg-neutral-900', t); op.value = v; op.selected = (draft.nameJoin || 'cut') === v; sel.appendChild(op); }
    sel.addEventListener('change', () => { draft.nameJoin = sel.value === 'fade' ? 'fade' : 'cut'; o.persist(); o.rerender(); });
    joinRow.append(el('span', '', 'Where the clip ends:'), sel, el('span', 'text-white/45', 'The fade is the editor\u2019s own transition and also shows, at the same moment, for prospects without a clip.'));
    box.appendChild(joinRow);
    // Pending publication changes: a new, replaced, removed, renamed or no-longer-fitting clip all differ from what the last publication contained.
    const pendingCount = Object.keys(pendingClipChanges(draft, seconds)).length;
    const unpublished = rows.filter((r) => r.state === 'recorded' && r.fits && !r.inVideo).length;
    if (pendingCount && draft.campaign?.id && o.publish) {
      const pub = button('Publish again so the changes take effect', { small: true, primary: true });
      pub.setAttribute('data-name-clip-publish', '');
      pub.disabled = state.busy.size > 0;
      pub.addEventListener('click', () => o.publish());
      box.appendChild(pub);
      box.appendChild(el('p', 'text-xs text-white/50', 'Until then, the links you already sent keep playing the video as it was last published.'));
    } else if (unpublished) box.appendChild(el('p', 'text-xs text-white/50', 'The clips are used when you generate the campaign (step 5).'));
    const msg = el('p', 'text-xs text-white/70', state.message);
    msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite'); msg.setAttribute('data-name-clip-message', '');
    box.appendChild(msg);
    return box;
  }

  /** Mark the prospects whose greeting looked out of sync (from the Greeting-vs-mouth check) so they are easy to find in the queue; [] clears it. */
  const highlight = (ids = []) => { state.highlight = new Set((ids || []).map(String)); o.rerender(); };
  return { render, highlight, record, handleTake, retrySave, remove, state, clipState: (c) => clipState(o.getDraft(), c) };
}
