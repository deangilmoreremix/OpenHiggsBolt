import { parseEmbed, EMBED_LABEL } from '../enhance/embedProviders.js';
import React, { Suspense, lazy, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { CUE_TYPES, MAX_CUES, sanitizeAction } from '../enhance/interactive.js';
import {
  STEP, BIG_STEP, WINDOW_TYPES, TYPE_NAMES, ACTION_TYPES, round1, parseCueText, serializeCues, addCue, duplicateCue, deleteCue,
  updateCue, moveCue, resizeCue, nudgeCue, cueSpan, layoutRows, cueProblems, actionHint, problemCount, timeFromInput, formatTime, tickStep,
} from '../enhance/cueModel.js';
import { attachHls, isHlsUrl } from './hlsSource.js';
import { usePage } from './context.js';
import { fillTokens } from '../templates.js';

/**
 * Visual editor for a video slot's "Interactive moments" (viewerCues): a preview, a timeline strip with one draggable bar per
 * timed cue, and the selected cue's own fields. It reads and writes the same JSON text the player uses (see enhance/cueModel.js and
 * enhance/interactive.js); the JSON box stays underneath as "Advanced (JSON)" and is always the same data.
 */
const COLORS = { cta: '#2563eb', hotspot: '#0d9488', form: '#7c3aed', question: '#c2410c', chapter: '#475569', end: '#be123c' };
const LETTER = { cta: 'B', hotspot: 'H', form: 'F', question: 'Q', chapter: 'C', end: 'E' };
const INK = '#0f172a';
const S = {
  wrap: { color: INK, fontSize: 13, background: '#fff', border: '1px solid #cbd5e1', borderRadius: 8, padding: 10 },   // its own light card, so text stays readable in the editor's dark theme
  label: { display: 'block', fontSize: 12, fontWeight: 600, margin: '0 0 4px' },
  hint: { fontSize: 12, color: '#475569', margin: '0 0 8px' },
  btn: { minHeight: 36, padding: '6px 10px', border: '1px solid #94a3b8', borderRadius: 6, background: '#f8fafc', color: INK, cursor: 'pointer', font: 'inherit', fontSize: 12 },
  input: { width: '100%', boxSizing: 'border-box', minHeight: 36, padding: '6px 8px', border: '1px solid #94a3b8', borderRadius: 6, font: 'inherit', background: '#fff', color: INK },
  row: { display: 'flex', gap: 6, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 8 },
  cell: { flex: '1 1 110px', minWidth: 0 },
  err: { fontSize: 12, color: '#b91c1c', margin: '4px 0', fontWeight: 600 },
  ok: { fontSize: 12, color: '#475569', margin: '4px 0' },
};
const CSS = `
.cue-ed button:focus-visible,.cue-ed input:focus-visible,.cue-ed select:focus-visible,.cue-ed textarea:focus-visible,.cue-ed [tabindex]:focus-visible{outline:3px solid #f59e0b;outline-offset:1px}
.cue-ed .cue-strip{position:relative;border:1px solid #94a3b8;border-radius:6px;background:#f1f5f9;touch-action:none;user-select:none;overflow:hidden}
.cue-ed .cue-bar{position:absolute;height:28px;box-sizing:border-box;border-radius:5px;color:#fff;font-size:11px;line-height:26px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 14px;cursor:grab;touch-action:none;border:2px solid transparent}
.cue-ed .cue-bar[aria-pressed="true"]{border-color:#0f172a;box-shadow:0 0 0 2px #fff,0 0 0 4px #0f172a}
.cue-ed .cue-bar[data-bad="true"]{border:2px dashed #fecaca}
.cue-ed .cue-handle{position:absolute;top:0;bottom:0;width:12px;cursor:ew-resize;background:rgba(255,255,255,.35)}
.cue-ed .cue-playhead{position:absolute;top:0;bottom:0;width:2px;background:#0f172a;pointer-events:none}
.cue-ed .cue-playhead::before{content:"";position:absolute;top:0;left:-5px;border:6px solid transparent;border-top-color:#0f172a}
.cue-ed .cue-ruler{position:relative;height:26px;border-bottom:1px solid #cbd5e1;cursor:pointer;touch-action:none}
.cue-ed .cue-tick{position:absolute;top:0;bottom:0;border-left:1px solid #94a3b8;padding-left:3px;font-size:10px;color:#334155;pointer-events:none}
.cue-ed .cue-stage{position:relative;background:#0f172a;border-radius:6px;overflow:hidden;aspect-ratio:16/9;width:100%}
.cue-ed .cue-stage video{width:100%;height:100%;object-fit:contain;display:block;background:#000}
.cue-ed .cue-dot{position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:2px solid #fff;background:#0d9488;color:#fff;font-size:11px;line-height:18px;text-align:center;pointer-events:none}
.cue-ed .cue-dot[data-sel="true"]{background:#f59e0b;color:#0f172a;box-shadow:0 0 0 3px #0f172a}
@media (prefers-reduced-motion: no-preference){.cue-ed .cue-bar{transition:box-shadow .12s}}
@media (max-width:420px){.cue-ed .cue-bar{padding:0 12px}.cue-ed .cue-handle{width:16px}}
`;

/** The video the preview plays: the video in this block's slot, else the page's own video. Same rule as the player. */
export function previewSource({ slotVideo = '', pageVideo = '' } = {}, fill = (s) => s) {
  const ok = (u) => /^https:\/\/[^\s"'<>()\\]+$/i.test(String(u || '').trim()) && !/\.(png|jpe?g|webp|gif|avif|svg)$/i.test(String(u).split(/[?#]/)[0]);
  const a = fill(String(slotVideo || '')).trim();
  if (ok(a)) return a;
  return ok(pageVideo) ? String(pageVideo).trim() : '';
}

const CuePuckVideo = lazy(() => import('./cuePuckVideo.jsx'));

export function CueEditor({ value, onChange, name, label, slotProps = {}, pageVideo = '', pageDuration = 0, fill = (s) => s, rawField = null }) {
  const uid = useId().replace(/:/g, '');
  const parsed = useMemo(() => parseCueText(value), [value]);
  const cues = parsed.cues;
  const editable = !parsed.error;
  const rawSrc = previewSource({ slotVideo: slotProps.slotVideo, pageVideo }, fill);
  const embedSrc = parseEmbed(rawSrc);   // a YouTube / Vimeo / Wistia video cannot be played in this preview
  const src = embedSrc ? '' : rawSrc;
  const videoRef = useRef(null);
  const stageRef = useRef(null);
  const stripRef = useRef(null);
  const [sel, setSel] = useState('');
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [videoDur, setVideoDur] = useState(0);
  const [videoError, setVideoError] = useState('');
  const [note, setNote] = useState({ kind: '', text: '' });
  const [drag, setDrag] = useState(null);
  const [addType, setAddType] = useState('cta');

  const knownDur = videoDur > 0 ? videoDur : Number(pageDuration) > 0 ? Number(pageDuration) : 0;
  const maxEdge = cues.reduce((m, c) => Math.max(m, Number(c.end) || 0, Number(c.start) || 0), 0);
  const viewDur = knownDur || Math.max(30, Math.ceil((maxEdge + 10) / 10) * 10);   // drawing scale only; times are limited by knownDur
  const selected = cues.find((c) => c.id === sel) || null;

  useEffect(() => { if (sel && !cues.some((c) => c.id === sel)) setSel(''); }, [cues, sel]);
  useEffect(() => {   // the preview video (HLS where the browser needs hls.js)
    const v = videoRef.current; setVideoError(''); setVideoDur(0); setPlaying(false);
    if (!v || !src) return undefined;
    if (!isHlsUrl(src)) return undefined;
    let live = true; let handle = null;
    attachHls(v, src, { onError: (m) => { if (live) setVideoError(m); } }).then((h) => { if (live) handle = h; else h.destroy(); });
    return () => { live = false; handle?.destroy(); };
  }, [src]);

  const commit = (nextCues, msg = '') => { onChange(serializeCues(nextCues)); setNote(msg ? { kind: 'ok', text: msg } : { kind: '', text: '' }); };
  const fail = (text) => setNote({ kind: 'error', text });
  const seekTo = (t) => {
    const lim = knownDur || viewDur;
    const nt = Math.max(0, Math.min(round1(t), lim));
    setTime(nt);
    const v = videoRef.current; if (v && src && Number.isFinite(nt)) { try { v.currentTime = nt; } catch { /* metadata not ready yet */ } }
  };
  const togglePlay = () => {
    const v = videoRef.current; if (!v || !src) return;
    if (v.paused) { const p = v.play(); if (p?.catch) p.catch((e) => setVideoError(`The preview could not play (${String(e?.message || e).slice(0, 80)}).`)); } else v.pause();
  };

  // ------------------------------------------------------------------------------------ editing actions
  const add = () => {
    const r = addCue(cues, addType, { at: time, duration: knownDur });
    if (r.error) { fail(r.error); return; }
    setSel(r.id); commit(r.cues, `Added a ${TYPE_NAMES[addType].toLowerCase()} at ${formatTime(addType === 'end' ? 0 : time)}.`);
  };
  const duplicate = () => { const r = duplicateCue(cues, sel, knownDur); if (r.error) { fail(r.error); return; } setSel(r.id); commit(r.cues, 'Duplicated the moment.'); };
  const remove = () => { if (!selected) return; commit(deleteCue(cues, sel), `Deleted “${selected.label || TYPE_NAMES[selected.type] || 'moment'}”.`); setSel(''); };
  const patch = (p, msg = '') => commit(updateCue(cues, sel, p, knownDur), msg);

  // ------------------------------------------------------------------------------------ pointer drag on the strip
  const timeAtX = (clientX) => {
    const r = stripRef.current?.getBoundingClientRect(); if (!r || !r.width) return 0;
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * viewDur;
  };
  const startDrag = (e, cue, mode) => {
    if (!editable) return;
    e.stopPropagation(); setSel(cue.id);
    if (cue.type === 'end') return;
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ }
    setDrag({ id: cue.id, mode, x0: e.clientX, start: Number(cue.start) || 0, end: Number(cue.end) || 0, moved: false, base: cues });
  };
  const onDragMove = (e) => {
    if (!drag) return;
    const dt = ((e.clientX - drag.x0) / (stripRef.current?.getBoundingClientRect().width || 1)) * viewDur;
    if (!drag.moved && Math.abs(e.clientX - drag.x0) < 3) return;
    const t = (mode) => (mode === 'move' ? drag.start + dt : mode === 'start' ? drag.start + dt : (drag.end || drag.start + 1) + dt);
    const next = drag.mode === 'move' ? moveCue(drag.base, drag.id, t('move'), knownDur) : resizeCue(drag.base, drag.id, drag.mode, t(drag.mode), knownDur);
    if (!drag.moved) setDrag({ ...drag, moved: true });
    onChange(serializeCues(next));
  };
  const endDrag = () => {
    if (drag?.moved) setNote({ kind: 'ok', text: 'Moved. Times are rounded to 0.1 s.' });
    setDrag(null);
  };
  const [scrubbing, setScrubbing] = useState(false);

  // ------------------------------------------------------------------------------------ keyboard on a bar
  const onBarKey = (e, cue) => {
    if (!editable) return;
    const k = e.key; const dir = k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0;
    if (k === 'Enter' || k === ' ') { e.preventDefault(); setSel(cue.id); seekTo(Number(cue.start) || 0); return; }
    if (!dir) return;
    e.preventDefault(); setSel(cue.id);
    const step = (e.shiftKey ? BIG_STEP : STEP) * dir;
    const mode = e.altKey ? (e.ctrlKey || e.metaKey ? 'start' : 'end') : 'move';
    commit(nudgeCue(cues, cue.id, step, mode, knownDur));
  };
  const onRulerKey = (e) => {
    const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (e.key === 'Home') { e.preventDefault(); seekTo(0); } else if (e.key === 'End') { e.preventDefault(); seekTo(knownDur || viewDur); } else if (dir) { e.preventDefault(); seekTo(time + dir * (e.shiftKey ? BIG_STEP : STEP)); }
  };

  const { rows, count } = layoutRows(cues, viewDur);
  const pct = (t) => `${Math.max(0, Math.min(100, (t / viewDur) * 100))}%`;
  const step = tickStep(viewDur);
  const ticks = []; for (let t = 0; t <= viewDur; t += step) ticks.push(t);
  const bad = problemCount(cues, knownDur);
  const idOf = (suffix) => `${uid}-${suffix}`;
  const typeLabel = (c) => TYPE_NAMES[c.type] || 'Unknown';
  const barLabel = (c) => {
    const sp = cueSpan(c, viewDur);
    const when = c.type === 'end' ? 'shown when the video ends' : sp.point ? `at ${formatTime(sp.from)}` : sp.open ? `from ${formatTime(sp.from)} until the video ends` : `from ${formatTime(sp.from)} to ${formatTime(sp.to)}`;
    const issue = cueProblems(c, { duration: knownDur, cues }).length ? ', will not show to visitors until fixed' : '';
    return `${typeLabel(c)} “${c.label || 'no text'}”, ${when}${issue}`;
  };

  const stageClick = (e) => {
    if (!selected || selected.type !== 'hotspot' || !editable) return;
    const r = stageRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); const y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    patch({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 }, 'Moved the hotspot.');
  };
  const stageKey = (e) => {
    if (!selected || selected.type !== 'hotspot' || !editable) return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return;
    e.preventDefault();
    const n = (v, dd) => Math.max(0, Math.min(1, Math.round(((Number(v) || 0) + dd * (e.shiftKey ? 0.1 : 0.01)) * 100) / 100));
    patch({ x: n(selected.x, d[0]), y: n(selected.y, d[1]) });
  };

  return (
    <div className="cue-ed" style={S.wrap} data-testid="cue-editor">
      <style>{CSS}</style>
      <span style={S.label} id={idOf('title')}>{label}</span>
      <p style={S.hint}>Pick a video moment on the strip, then add buttons, hotspots, chapters, a form, a question or an end screen. Click the strip to move the preview. Arrow keys move a selected bar by 0.1 s (Shift: 1 s; Alt+arrow: change its end).</p>

      {parsed.error ? <p role="alert" style={S.err} data-testid="cue-parse-error">{parsed.error}</p> : null}

      <div ref={stageRef} className="cue-stage" role={selected?.type === 'hotspot' && editable ? 'button' : 'group'} tabIndex={selected?.type === 'hotspot' && editable ? 0 : undefined}
        aria-label={selected?.type === 'hotspot' && editable ? 'Video preview. Click to place the selected hotspot, or use the arrow keys.' : 'Video preview'}
        onClick={stageClick} onKeyDown={stageKey} style={{ cursor: selected?.type === 'hotspot' && editable ? 'crosshair' : 'default' }} data-testid="cue-stage">
        {src
          ? <video ref={videoRef} src={isHlsUrl(src) ? undefined : src} muted playsInline preload="metadata" aria-label="Preview of the video"
              onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setVideoDur(round1(d)); }}
              onTimeUpdate={(e) => setTime(round1(e.currentTarget.currentTime))} onSeeked={(e) => setTime(round1(e.currentTarget.currentTime))}
              onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
              onError={() => setVideoError('The preview video could not be loaded. You can still set times by hand.')} />
          : embedSrc
            ? <p style={{ color: '#e2e8f0', padding: 16, margin: 0, fontSize: 12 }} data-testid="cue-embed-note">This is a {EMBED_LABEL[embedSrc.provider]} video, which this preview cannot play. Type the time of each moment by hand (the boxes below or Advanced (JSON)); on your page the moments follow the {EMBED_LABEL[embedSrc.provider]} video&apos;s own time.</p>
            : <p style={{ color: '#e2e8f0', padding: 16, margin: 0, fontSize: 12 }}>No video to preview yet. Add a video to this section or to the page; until then times are not limited to the video's length.</p>}
        {cues.filter((c) => c.type === 'hotspot').map((c) => (
          <span key={c.id} className="cue-dot" data-sel={c.id === sel} style={{ left: `${(Number(c.x) || 0) * 100}%`, top: `${(Number(c.y) || 0) * 100}%` }} aria-hidden="true">H</span>
        ))}
      </div>
      {videoError ? <p role="alert" style={S.err}>{videoError}</p> : null}

      <div style={{ ...S.row, marginTop: 8 }}>
        <button type="button" style={S.btn} onClick={togglePlay} disabled={!src} aria-label={playing ? 'Pause the preview' : 'Play the preview'}>{playing ? 'Pause' : 'Play'}</button>
        <span style={{ fontSize: 12 }} aria-live="off">Playhead <b data-testid="cue-time">{formatTime(time)}</b>{knownDur ? <> of {formatTime(knownDur)}</> : <> (video length unknown)</>}</span>
      </div>

      <div className="cue-strip" ref={stripRef} role="group" aria-labelledby={idOf('title')} data-testid="cue-strip" style={{ opacity: editable ? 1 : 0.55 }}>
        <div className="cue-ruler" role="slider" tabIndex={0} aria-label="Playhead position in seconds" aria-valuemin={0} aria-valuemax={knownDur || viewDur} aria-valuenow={time} aria-valuetext={formatTime(time)}
          data-testid="cue-ruler"
          onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); setScrubbing(true); seekTo(timeAtX(e.clientX)); }}
          onPointerMove={(e) => { if (scrubbing) seekTo(timeAtX(e.clientX)); }}
          onPointerUp={() => setScrubbing(false)} onPointerCancel={() => setScrubbing(false)} onKeyDown={onRulerKey}>
          {ticks.map((t) => <span key={t} className="cue-tick" style={{ left: pct(t) }}>{t >= 60 ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : `${t}s`}</span>)}
        </div>
        <div style={{ position: 'relative', height: count * 32 + 6 }}
          onPointerDown={(e) => { if (e.target === e.currentTarget) { seekTo(timeAtX(e.clientX)); setSel(''); } }}>
          {cues.length === 0 ? <span style={{ position: 'absolute', left: 8, top: 8, fontSize: 12, color: '#475569', pointerEvents: 'none' }}>No moments yet. Use “Add” below.</span> : null}
          {cues.map((c) => {
            const sp = cueSpan(c, viewDur); const row = rows[c.id] || 0; const isEnd = c.type === 'end';
            const left = isEnd ? Math.max(0, 100 - 12) : (sp.from / viewDur) * 100;
            const width = isEnd ? 12 : sp.point ? 0 : Math.max(((sp.to - sp.from) / viewDur) * 100, 0);
            const problems = cueProblems(c, { duration: knownDur, cues }).length > 0;
            const canResize = editable && WINDOW_TYPES.includes(c.type);
            return (
              <div key={c.id} role="button" tabIndex={editable ? 0 : -1} aria-pressed={c.id === sel} aria-label={barLabel(c)} aria-disabled={!editable} data-cue-id={c.id} data-cue-type={c.type} data-bad={problems}
                className="cue-bar" title={`${typeLabel(c)}: ${c.label || ''}`}
                style={{ left: `${left}%`, top: row * 32 + 3, width: sp.point && !isEnd ? undefined : `${width}%`, minWidth: sp.point && !isEnd ? 54 : 34, background: COLORS[c.type] || '#64748b', ...(sp.open ? { backgroundImage: 'repeating-linear-gradient(135deg, rgba(255,255,255,.18) 0 6px, transparent 6px 12px)' } : {}) }}
                onPointerDown={(e) => startDrag(e, c, 'move')} onPointerMove={onDragMove} onPointerUp={endDrag} onPointerCancel={endDrag}
                onClick={(e) => { e.stopPropagation(); setSel(c.id); }} onKeyDown={(e) => onBarKey(e, c)}>
                {canResize ? <span className="cue-handle" style={{ left: 0 }} aria-hidden="true" data-handle="start" onPointerDown={(e) => startDrag(e, c, 'start')} /> : null}
                <span aria-hidden="true">{problems ? '! ' : ''}{LETTER[c.type] || '?'} · {c.label || typeLabel(c)}</span>
                {canResize ? <span className="cue-handle" style={{ right: 0 }} aria-hidden="true" data-handle="end" onPointerDown={(e) => startDrag(e, c, 'end')} /> : null}
              </div>
            );
          })}
        </div>
        <span className="cue-playhead" style={{ left: pct(time) }} aria-hidden="true" />
      </div>
      <p style={S.ok} role="status" data-testid="cue-status">
        {cues.length} moment{cues.length === 1 ? '' : 's'} (up to {MAX_CUES}).{bad ? ` ${bad} will not show to visitors until fixed (marked !).` : ''}
        {note.kind === 'ok' ? ` ${note.text}` : ''}
      </p>
      {note.kind === 'error' ? <p role="alert" style={S.err}>{note.text}</p> : null}

      <div style={S.row} role="group" aria-label="Add a moment">
        <div style={S.cell}>
          <label style={S.label} htmlFor={idOf('type')}>Type of moment to add</label>
          <select id={idOf('type')} style={S.input} value={addType} onChange={(e) => setAddType(e.target.value)}>
            {CUE_TYPES.map((t) => <option key={t} value={t}>{TYPE_NAMES[t]}</option>)}
          </select>
        </div>
        <button type="button" style={S.btn} onClick={add} disabled={!editable} data-testid="cue-add">Add at playhead</button>
        <button type="button" style={S.btn} onClick={duplicate} disabled={!editable || !selected} data-testid="cue-duplicate">Duplicate</button>
        <button type="button" style={{ ...S.btn, borderColor: '#b91c1c', color: '#b91c1c' }} onClick={remove} disabled={!editable || !selected} data-testid="cue-delete">Delete</button>
      </div>

      {editable && selected ? (
        <CueFields key={selected.id} cue={selected} idPrefix={idOf('f')} duration={knownDur} cues={cues} patch={patch} />
      ) : editable ? <p style={S.ok}>Select a bar to edit its text, link, time and style.</p> : null}

      {rawField}
    </div>
  );
}

function Num({ id, label, value, onCommit, placeholder = '', step = STEP, min = 0, max, help }) {
  const [text, setText] = useState(value === '' || value == null ? '' : String(value));
  const [err, setErr] = useState('');
  useEffect(() => { setText(value === '' || value == null ? '' : String(value)); }, [value]);
  const done = () => {
    const n = timeFromInput(text);
    if (Number.isNaN(n)) { setErr('Type a number.'); return; }
    if (n !== null && n < min) { setErr(`Use ${min} or more.`); return; }
    if (n !== null && max != null && n > max) { setErr(`Use ${max} or less.`); return; }
    setErr(''); onCommit(n);
  };
  return (
    <div style={S.cell}>
      <label style={S.label} htmlFor={id}>{label}</label>
      <input id={id} style={S.input} type="text" inputMode="decimal" value={text} placeholder={placeholder} aria-invalid={!!err} aria-describedby={err ? `${id}-e` : undefined} data-step={step}
        onChange={(e) => { setText(e.target.value); setErr(''); }} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); done(); } }} />
      {err ? <span id={`${id}-e`} role="alert" style={S.err}>{err}</span> : help ? <span style={{ fontSize: 11, color: '#475569' }}>{help}</span> : null}
    </div>
  );
}

const TEXT_LABEL = { cta: 'Button text', hotspot: 'Hotspot text', form: 'Form title', question: 'Question', chapter: 'Chapter name', end: 'End screen text' };

function CueFields({ cue, idPrefix, duration, cues, patch }) {
  const id = (s) => `${idPrefix}-${s}`;
  const problems = cueProblems(cue, { duration, cues });
  const kinds = ACTION_TYPES[cue.type];
  const action = cue.action && typeof cue.action === 'object' ? cue.action : null;
  const setAction = (a) => patch({ action: a });
  const isWindow = WINDOW_TYPES.includes(cue.type);
  const choicesText = Array.isArray(cue.choices) ? cue.choices.join('\n') : String(cue.choices || '').split('|').join('\n');
  const actionOk = !action || sanitizeAction(action);
  return (
    <fieldset style={{ border: '1px solid #cbd5e1', borderRadius: 8, padding: 8, margin: '0 0 8px' }} data-testid="cue-fields">
      <legend style={{ fontSize: 12, fontWeight: 700, padding: '0 4px' }}>{TYPE_NAMES[cue.type] || 'Moment'} settings</legend>
      <div style={S.row}>
        {cue.type !== 'end'
          ? <Num id={id('start')} label="Start (seconds)" value={cue.start ?? 0} onCommit={(n) => patch({ start: n ?? 0 })} />
          : <p style={{ ...S.hint, flex: '1 1 100%' }}>An end screen shows when the video ends.</p>}
        {isWindow ? <Num id={id('end')} label="End (seconds)" value={Number(cue.end) > 0 ? cue.end : ''} placeholder="until the video ends" onCommit={(n) => patch({ end: n ?? 0 })} help="Empty keeps it up until the video ends." /> : null}
      </div>
      <div style={{ marginBottom: 8 }}>
        <label style={S.label} htmlFor={id('label')}>{TEXT_LABEL[cue.type] || 'Text'}</label>
        <input id={id('label')} style={S.input} type="text" maxLength={80} value={String(cue.label ?? '')} onChange={(e) => patch({ label: e.target.value })} />
      </div>
      {cue.type === 'hotspot' ? (
        <>
          <div style={{ marginBottom: 8 }}>
            <label style={S.label} htmlFor={id('aria')}>Description for screen readers (optional)</label>
            <input id={id('aria')} style={S.input} type="text" maxLength={120} value={String(cue.ariaLabel ?? '')} onChange={(e) => patch({ ariaLabel: e.target.value })} />
          </div>
          <div style={S.row}>
            <Num id={id('x')} label="Position across (0 to 100 %)" value={Math.round((Number(cue.x) || 0) * 100)} min={0} max={100} step={1} onCommit={(n) => patch({ x: Math.round(Math.max(0, Math.min(100, n ?? 0))) / 100 })} help="Or click the preview above." />
            <Num id={id('y')} label="Position down (0 to 100 %)" value={Math.round((Number(cue.y) || 0) * 100)} min={0} max={100} step={1} onCommit={(n) => patch({ y: Math.round(Math.max(0, Math.min(100, n ?? 0))) / 100 })} />
          </div>
        </>
      ) : null}
      {cue.type === 'question' ? (
        <>
          <div style={{ marginBottom: 8 }}>
            <label style={S.label} htmlFor={id('choices')}>Answer buttons (one per line, up to 6; empty = a text box)</label>
            <textarea id={id('choices')} style={{ ...S.input, minHeight: 72 }} value={choicesText} onChange={(e) => patch({ choices: e.target.value.split('\n').slice(0, 7) })} />
          </div>
          <div style={{ marginBottom: 8 }}>
            <label style={S.label} htmlFor={id('consent')}>Consent tick box text (optional)</label>
            <input id={id('consent')} style={S.input} type="text" maxLength={200} value={String(cue.consent ?? '')} onChange={(e) => patch({ consent: e.target.value })} />
          </div>
        </>
      ) : null}
      {kinds ? (
        <div style={S.row}>
          <div style={S.cell}>
            <label style={S.label} htmlFor={id('akind')}>Click goes to</label>
            <select id={id('akind')} style={S.input} value={action?.kind || ''} onChange={(e) => setAction(e.target.value ? { kind: e.target.value, value: e.target.value === 'scroll' ? '#lead' : '' } : undefined)}>
              <option value="">{cue.type === 'end' ? 'Nothing (text only)' : 'Choose…'}</option>
              {kinds.map((k) => <option key={k} value={k}>{k === 'link' ? 'A link (https, mailto, tel)' : k === 'scroll' ? 'A place on this page (#anchor)' : 'A time in the video (seconds)'}</option>)}
            </select>
          </div>
          {action ? (
            <div style={{ ...S.cell, flex: '2 1 160px' }}>
              <label style={S.label} htmlFor={id('aval')}>{action.kind === 'link' ? 'Link' : action.kind === 'scroll' ? 'Anchor' : 'Seconds'}</label>
              <input id={id('aval')} style={S.input} type="text" value={String(action.value ?? '')} aria-invalid={!actionOk} aria-describedby={!actionOk ? id('aerr') : undefined}
                placeholder={action.kind === 'link' ? 'https://example.com' : action.kind === 'scroll' ? '#lead' : '30'} onChange={(e) => setAction({ kind: action.kind, value: e.target.value })} />
              {!actionOk ? <span id={id('aerr')} role="alert" style={S.err}>{actionHint(action)}</span> : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {problems.length ? <ul style={{ ...S.err, margin: '4px 0 0', paddingLeft: 16 }} data-testid="cue-problems">{problems.map((p) => <li key={p}>{p}</li>)}</ul> : null}
    </fieldset>
  );
}

/**
 * The Puck field: the visual editor above, and the original JSON box kept underneath as "Advanced (JSON)". Both edit the same stored
 * text, so a change in either shows in the other at once.
 */
export function cueEditorField(label) {
  return {
    type: 'custom',
    label,
    render: ({ value, onChange, name }) => <CueField value={value} onChange={onChange} name={name} label={label} />,
  };
}

function CueField({ value, onChange, name, label }) {
  const { page, tokens } = usePage();
  const [slotVideo, setSlotVideo] = useState('');
  const onVideo = useCallback((v) => setSlotVideo(v), []);
  const fill = (s) => fillTokens(String(s ?? ''), { ...(tokens || {}), duration: '' }, page);
  const text = typeof value === 'string' ? value : value ? JSON.stringify(value) : '';
  const parsed = parseCueText(text);
  const raw = (
    <details style={{ marginTop: 8 }} open={!!parsed.error}>
      <summary style={{ cursor: 'pointer', fontSize: 12, fontWeight: 600, minHeight: 28 }}>Advanced (JSON)</summary>
      <label htmlFor={name} style={S.label}>Interactive moments as JSON (the same data as above; empty = none)</label>
      <textarea id={name} data-testid="cue-json" style={{ ...S.input, fontFamily: 'ui-monospace, monospace', fontSize: 12, minHeight: 96 }} rows={5} value={text} spellCheck={false} onChange={(e) => onChange(e.target.value)} />
    </details>
  );
  return (
    <>
      <Suspense fallback={null}><CuePuckVideo onVideo={onVideo} /></Suspense>
      <CueEditor value={text} onChange={onChange} name={name} label={label} slotProps={{ slotVideo }} pageVideo={page?.video_url || ''} pageDuration={page?.duration || 0} fill={fill} rawField={raw} />
    </>
  );
}
