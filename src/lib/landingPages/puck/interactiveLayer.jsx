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
import { hrefOf, questionOptions, validateBranching, resolveChoice, sanitizePlaylist, nextClip, PLAYBACK_RATES } from '../enhance/interactive.js';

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
    /** Back to the first clip (the end of a path offers "Watch again"). Returns the clip when it is a different one, else null. */
    restart() {
      steps.current = 0;
      if (graph) { const first = graph.nodes.find((n) => n.id === graph.start) || graph.nodes[0]; if (!first || first.id === node?.id) return null; setNodeId(first.id); return first; }
      if (list.length && at !== 0) { setIndex(0); return list[0]; }
      return null;
    },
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

/** A question's answer controls: choice buttons (radio) or a short text box, an optional consent box, and Send. */
function Question({ cue, fill, run, onAnswer, preview }) {
  const opts = questionOptions(cue);
  const [value, setValue] = useState('');
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState({ status: 'idle', error: '' });
  const id = `pk-q-${cue.id}`;
  const done = state.status === 'sent';
  const send = async (e) => {
    e.preventDefault();
    if (preview) { setState({ status: 'idle', error: 'Preview only: nothing is sent.' }); return; }
    setState({ status: 'sending', error: '' });
    const res = await onAnswer(cue, { answer: value, consent });
    if (res?.error) setState({ status: 'idle', error: res.error }); else setState({ status: 'sent', error: '' });
  };
  return (
    <div className="pk-question" role="group" aria-label={fill(cue.label)}>
      <p>{fill(cue.label)}</p>
      {opts.answer !== 'none' ? (
        <form className="pk-question-form" onSubmit={send} noValidate>
          {opts.answer === 'choice' ? (
            <div className="pk-question-choices" role="radiogroup" aria-label={fill(cue.label)}>
              {opts.choices.map((c) => (
                <label key={c} className="pk-question-choice"><input type="radio" name={id} value={c} checked={value === c} disabled={done} onChange={() => setValue(c)} /><span>{fill(c)}</span></label>
              ))}
            </div>
          ) : (
            <label className="pk-field"><span className="pk-sr">Your answer</span><input type="text" name={id} value={value} maxLength={500} placeholder="Your answer" disabled={done} onChange={(e) => setValue(e.target.value)} autoComplete="off" /></label>
          )}
          {opts.consent ? <label className="pk-question-consent"><input type="checkbox" name={`${id}-consent`} checked={consent} disabled={done} onChange={(e) => setConsent(e.target.checked)} /><span>{fill(opts.consent)}</span></label> : null}
          <div className="pk-question-row">
            <button type="submit" className="pk-btn pk-btn--primary" disabled={done || state.status === 'sending'}>{done ? 'Sent' : 'Send answer'}</button>
            {cue.action ? <button type="button" className="pk-btn pk-btn--secondary" onClick={() => run(cue.action, cue)}>Continue</button> : null}
          </div>
          <p className="pk-status pk-question-status" role="status">{done ? 'Thanks, your answer was sent.' : state.error}</p>
        </form>
      ) : (cue.action ? <button type="button" className="pk-btn pk-btn--secondary" onClick={() => run(cue.action, cue)}>Continue</button> : null)}
    </div>
  );
}

/** True on narrow screens (phones and small tablets). False on the server and where matchMedia is missing. */
export function useNarrow(query = '(max-width: 900px)') {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query) : null;
    if (!mq) return undefined;
    const set = () => setNarrow(!!mq.matches);
    set();
    mq.addEventListener?.('change', set);
    return () => mq.removeEventListener?.('change', set);
  }, [query]);
  return narrow;
}

/**
 * What sits on the picture: hotspots and the in-video lead form. `Link` is the page's SafeLink, so every link still
 * goes through the same URL checks. The timed button and questions are drawn by CueBox.
 */
export function CueLayer({ shown, fill, run, form, preview }) {
  const hotspots = shown.filter((c) => c.type === 'hotspot');
  if (!hotspots.length && !form) return null;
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
      {form ? (preview
        ? <p className="pk-cueform pk-cueform--note">{`In-video lead form at ${clock(form.cue.start)}: ${fill(form.cue.label)} (the video pauses here; preview only)`}</p>
        : <CueForm cue={form.cue} fill={fill} onSubmit={form.submit} onSkip={form.skip} />) : null}
    </div>
  );
}

/**
 * The timed button and the questions. On wide screens the box sits on the picture's bottom corner; on narrow ones the
 * player draws it under the picture (`below`), so it can never cover a hotspot. Both stay real links and buttons, so
 * keyboard and touch reach them either way.
 */
export function CueBox({ shown, fill, Link, run, onCta, onAnswer, preview, below }) {
  const buttons = shown.filter((c) => c.type === 'cta');
  const questions = shown.filter((c) => c.type === 'question');
  if (!buttons.length && !questions.length) return null;
  return (
    <div className={`pk-cuebox${below ? ' pk-cuebox--below' : ''}`}>
      {questions.map((c) => <Question key={c.id} cue={c} fill={fill} run={run} onAnswer={onAnswer} preview={preview} />)}
      {buttons.map((c) => <Link key={c.id} className="pk-btn pk-btn--primary pk-cuebox-cta" href={hrefOf(c.action)} onClick={() => onCta(c)}>{fill(c.label)}</Link>)}
    </div>
  );
}

/** Shown when the video has ended: the end-screen cues, the branching choices or the next clip, and always Watch again (a final clip is never left empty). */
export function EndScreen({ cues, choices, nextTitle, hasNext, fill, Link, run, onCta, onChoose, onNext, onReplay }) {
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
export function PlayerBar({ chapters, current, onSeek, speed, rate, onRate, pip, onPip, list, index, onPick, fill, qualities = [], quality = 0, onQuality }) {
  return (
    <div className="pk-vbar">
      {speed || pip || qualities.length ? (
        <div className="pk-vctl">
          {speed ? (
            <label className="pk-vctl-speed"><span>Speed</span>
              <select value={String(rate)} onChange={(e) => onRate(Number(e.target.value))}>{PLAYBACK_RATES.map((r) => <option key={r} value={String(r)}>{`${r}×`}</option>)}</select>
            </label>
          ) : null}
          {qualities.length ? (
            <label className="pk-vctl-quality"><span>Quality</span>
              <select value={String(quality)} onChange={(e) => onQuality?.(Number(e.target.value))}>{qualities.map((q) => <option key={q.index} value={String(q.index)}>{q.label}</option>)}</select>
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

/**
 * Clickable transcript under the video (WebVTT lines). Each line is a real button that seeks the video to that moment; the line
 * being spoken is highlighted (aria-current) and kept in view inside the box. Keyboard: Tab enters the list at the current line,
 * Up/Down/Home/End move between lines, Enter or Space seeks. Works on a phone: the box is as wide as the video and scrolls on its own.
 */
export function Transcript({ items, active, onSeek, fill = (x) => x }) {
  const box = useRef(null);
  const [focused, setFocused] = useState(-1);
  const stop = items.length ? Math.max(0, active) : -1;
  const tabbable = focused >= 0 && focused < items.length ? focused : stop;
  useEffect(() => {
    const el = box.current;
    if (!el || active < 0 || el.contains(document.activeElement)) return;
    const line = el.querySelector('[aria-current="true"]');
    if (line) el.scrollTop = Math.max(0, line.offsetTop - el.offsetTop - (el.clientHeight - line.offsetHeight) / 2);
  }, [active]);
  const onKey = (e) => {
    const move = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    const to = move ? Math.max(0, Math.min(items.length - 1, tabbable + move)) : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    setFocused(to);
    box.current?.querySelectorAll('button')[to]?.focus();
  };
  return (
    <section className="pk-transcript" aria-label="Transcript">
      <h3 className="pk-transcript-title">Transcript</h3>
      <ol className="pk-transcript-list" ref={box} onKeyDown={onKey}>
        {items.map((it, i) => (
          <li key={i}>
            <button type="button" className={`pk-transcript-line${i === active ? ' is-active' : ''}`} data-t={it.t} aria-current={i === active ? 'true' : undefined} tabIndex={i === tabbable ? 0 : -1}
              onFocus={() => setFocused(i)} onClick={() => onSeek(it.t)}>
              <span className="pk-transcript-time">{clock(it.t)}</span> <span className="pk-transcript-text">{fill(it.text)}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
