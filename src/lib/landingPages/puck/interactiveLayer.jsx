/**
 * The interactive layer of the video player (VP-057..068): timed cues, chapters, an end screen, a timed lead form,
 * playback speed, Picture-in-Picture, branching and playlists. The model (validation, timing, graph rules) lives in
 * ../enhance/interactive.js; this file only draws it. Everything is optional: a video slot with none of these
 * options set renders exactly what it always did.
 *
 * Accessibility: hotspots are real <button>s in a labelled list (tab order = list order), chapters and playlist items
 * are buttons in labelled navs, the speed menu is a labelled <select>, and motion is dropped when the visitor asks
 * for reduced motion.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { hrefOf, validateBranching, resolveChoice, sanitizePlaylist, nextClip, PLAYBACK_RATES } from '../enhance/interactive.js';

/** Options typed into a text box arrive as a JSON string; the Puck data may also hold the array itself. */
export function parseJson(value, fallback) {
  if (Array.isArray(value) || (value && typeof value === 'object')) return value;
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s || s.length > 20000) return fallback;
  try { return JSON.parse(s); } catch { return fallback; }
}

export const clock = (sec) => { const s = Math.max(0, Math.floor(Number(sec) || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

const MAX_STEPS = 40;   // restart choices are allowed on purpose; this keeps a long session bounded all the same

/**
 * Branching video or a playlist, whichever is configured (branching wins). Disabled (`active` false) unless it is
 * valid: a bad graph is ignored rather than half-played.
 */
export function useClips(viewer) {
  const graph = useMemo(() => {
    const raw = parseJson(viewer?.branching, null);
    if (!raw) return null;
    const v = validateBranching(raw);
    return v.valid ? v.graph : null;
  }, [viewer?.branching]);
  const list = useMemo(() => (graph ? [] : sanitizePlaylist(parseJson(viewer?.playlist, []))), [graph, viewer?.playlist]);
  const [nodeId, setNodeId] = useState('');
  const [index, setIndex] = useState(0);
  const steps = useRef(0);
  const node = graph ? (graph.nodes.find((n) => n.id === nodeId) || graph.nodes.find((n) => n.id === graph.start) || graph.nodes[0]) : null;
  const at = Math.min(index, Math.max(0, list.length - 1));
  const clip = node ? { url: node.url, poster: node.poster, title: node.title } : list.length ? list[at] : null;
  const next = !graph && list.length ? nextClip(list, at) : -1;
  return {
    active: !!clip, mode: graph ? 'branch' : list.length ? 'playlist' : '', clip, list, index: at,
    choices: node ? node.choices.map((c, i) => ({ label: c.label, index: i })) : [],
    next,
    final: node ? node.choices.length === 0 : next < 0,
    choose(i) {
      if (!graph || !node || steps.current >= MAX_STEPS) return null;
      steps.current += 1;
      const to = resolveChoice(graph, node.id, i);
      if (to) setNodeId(to.id);
      return to;
    },
    goto(i) { if (i >= 0 && i < list.length) { setIndex(i); return list[i]; } return null; },
  };
}

function CueForm({ cue, fill, onSubmit, onSkip }) {
  const [state, setState] = useState({ status: 'idle', error: '' });
  const first = useRef(null);
  useEffect(() => { first.current?.focus?.(); }, []);
  const submit = async (e) => {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email') || '');
    setState({ status: 'sending', error: '' });
    const res = await onSubmit({ email });
    if (res?.error) setState({ status: 'idle', error: 'Could not send. Please try again.' });
  };
  return (
    <form className="pk-cueform" onSubmit={submit} aria-label={fill(cue.label)}>
      <b className="pk-cueform-title">{fill(cue.label)}</b>
      <label className="pk-field"><span className="pk-sr">Email</span><input ref={first} name="email" type="email" required maxLength={200} placeholder="Your email" autoComplete="email" /></label>
      <div className="pk-cueform-row">
        <button type="submit" className="pk-btn pk-btn--primary" disabled={state.status === 'sending'}>Send and keep watching</button>
        <button type="button" className="pk-btn pk-btn--secondary" onClick={onSkip}>Skip</button>
      </div>
      <p className="pk-status" role="status">{state.error}</p>
    </form>
  );
}

/**
 * Everything drawn over the video. `shown` are the cues that are on right now (all of them, in the editor).
 * `Link` is the page's SafeLink, so every link still goes through the same URL checks.
 */
export function CueLayer({ shown, fill, Link, run, onCta, form, preview }) {
  const hotspots = shown.filter((c) => c.type === 'hotspot');
  const buttons = shown.filter((c) => c.type === 'cta');
  const questions = shown.filter((c) => c.type === 'question');
  if (!hotspots.length && !buttons.length && !questions.length && !form) return null;
  return (
    <div className="pk-cues">
      {hotspots.length ? (
        <ul className="pk-hotspots" aria-label="Links in this video">
          {hotspots.map((c) => (
            <li key={c.id} style={{ left: `${Math.round((c.x ?? 0.5) * 100)}%`, top: `${Math.round((c.y ?? 0.5) * 100)}%` }}>
              <button type="button" className="pk-hotspot" aria-label={fill(c.ariaLabel || c.label)} onClick={() => run(c.action, c)}><i aria-hidden="true" />{fill(c.label)}</button>
            </li>
          ))}
        </ul>
      ) : null}
      {buttons.length || questions.length ? (
        <div className="pk-cuebox">
          {questions.map((c) => (
            <div key={c.id} className="pk-question" role="group" aria-label={fill(c.label)}>
              <p>{fill(c.label)}</p>
              {c.action ? <button type="button" className="pk-btn pk-btn--secondary" onClick={() => run(c.action, c)}>Continue</button> : null}
            </div>
          ))}
          {buttons.map((c) => <Link key={c.id} className="pk-btn pk-btn--primary pk-cuebox-cta" href={hrefOf(c.action)} onClick={() => onCta(c)}>{fill(c.label)}</Link>)}
        </div>
      ) : null}
      {form ? (preview
        ? <p className="pk-cueform pk-cueform--note">{`In-video lead form at ${clock(form.cue.start)}: ${fill(form.cue.label)} (the video pauses here; preview only)`}</p>
        : <CueForm cue={form.cue} fill={fill} onSubmit={form.submit} onSkip={form.skip} />) : null}
    </div>
  );
}

/** Shown when the video has ended: the end-screen cues, the branching choices or the next clip, and Watch again. */
export function EndScreen({ cues, choices, nextTitle, hasNext, fill, Link, run, onCta, onChoose, onNext, onReplay }) {
  if (!cues.length && !choices.length && !hasNext) return null;
  return (
    <div className="pk-endscreen" role="group" aria-label="What next">
      {cues.map((c) => (c.action && hrefOf(c.action)
        ? <Link key={c.id} className="pk-btn pk-btn--primary" href={hrefOf(c.action)} onClick={() => onCta(c)}>{fill(c.label)}</Link>
        : c.action ? <button key={c.id} type="button" className="pk-btn pk-btn--primary" onClick={() => run(c.action, c)}>{fill(c.label)}</button> : <p key={c.id} className="pk-endscreen-text">{fill(c.label)}</p>))}
      {choices.map((c) => <button key={c.index} type="button" className="pk-btn pk-btn--primary" onClick={() => onChoose(c.index)}>{c.label}</button>)}
      {hasNext ? <button type="button" className="pk-btn pk-btn--primary" onClick={onNext}>{nextTitle ? `Up next: ${nextTitle}` : 'Play next'}</button> : null}
      <button type="button" className="pk-btn pk-btn--secondary" onClick={onReplay}>Watch again</button>
    </div>
  );
}

/** Below the video: speed menu, Picture-in-Picture (only where the browser has it), chapters and the playlist. */
export function PlayerBar({ chapters, current, onSeek, speed, rate, onRate, pip, onPip, list, index, onPick, fill }) {
  return (
    <div className="pk-vbar">
      {speed || pip ? (
        <div className="pk-vctl">
          {speed ? (
            <label className="pk-vctl-speed"><span>Speed</span>
              <select value={String(rate)} onChange={(e) => onRate(Number(e.target.value))}>{PLAYBACK_RATES.map((r) => <option key={r} value={String(r)}>{`${r}×`}</option>)}</select>
            </label>
          ) : null}
          {pip ? <button type="button" className="pk-vctl-pip" onClick={onPip}>Picture in picture</button> : null}
        </div>
      ) : null}
      {chapters.length ? (
        <nav className="pk-chapters" aria-label="Chapters">
          <ol>{chapters.map((c) => <li key={c.id}><button type="button" aria-current={current?.id === c.id ? 'true' : undefined} onClick={() => onSeek(c)}><span>{clock(c.start)}</span> {fill(c.label)}</button></li>)}</ol>
        </nav>
      ) : null}
      {list.length > 1 ? (
        <nav className="pk-playlist" aria-label="Playlist">
          <ol>{list.map((c, i) => <li key={c.id}><button type="button" aria-current={i === index ? 'true' : undefined} onClick={() => onPick(i)}>{c.title || `Clip ${i + 1}`}</button></li>)}</ol>
        </nav>
      ) : null}
    </div>
  );
}
