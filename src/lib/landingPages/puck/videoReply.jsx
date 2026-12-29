/**
 * "Video reply" block: the visitor records a short answer with their own camera (getUserMedia + MediaRecorder), watches it back,
 * and sends it to the page owner's Leads tab. Nothing leaves the browser until Send is pressed. Where recording is not possible
 * (no camera API, insecure page) the visitor can choose a video file from the device instead; on phones that opens the camera.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePage } from './context.js';
import { useTokens } from './components.jsx';
import { pickReplyMime, replyCapabilities, checkReply, replyClock, replyBaseMime, replyRecorderOptions, REPLY_MAX_SECONDS, REPLY_MIN_SECONDS, REPLY_STOP_BYTES, REPLY_CONSENT_TEXT } from '../videoReply.js';

const camError = (err) => {
  const n = err?.name || '';
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'The camera or microphone is blocked. Allow access in your browser and try again, or choose a video from your device.';
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'No camera or microphone was found. You can choose a video from your device instead.';
  if (n === 'NotReadableError') return 'The camera is being used by another app. Close it and try again.';
  return 'Could not start the camera. You can choose a video from your device instead.';
};

/** Length of a chosen video file in seconds (reads its metadata only), or NaN when the browser cannot read it. */
const fileDuration = (file) => new Promise((resolve) => {
  try {
    const v = document.createElement('video'); const url = URL.createObjectURL(file);
    const done = (n) => { URL.revokeObjectURL(url); resolve(n); };
    v.preload = 'metadata'; v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : NaN); v.onerror = () => done(NaN); v.src = url;
  } catch { resolve(NaN); }
});

export function VideoReply({ heading, subtext, buttonLabel, thanks, askName, askEmail, maxSeconds }) {
  const { handlers, preview } = usePage();
  const t = useTokens();
  const limit = Math.max(10, Math.min(REPLY_MAX_SECONDS, Number(maxSeconds) || 60));
  const [phase, setPhase] = useState('idle');        // idle | starting | recording | review | sending | done
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [progress, setProgress] = useState(0);
  const [clip, setClip] = useState(null);           // { blob, url, seconds }
  const live = useRef(null); const stream = useRef(null); const recorder = useRef(null); const chunks = useRef([]); const timer = useRef(0); const startedAt = useRef(0);
  const submissionId = useRef('');
  const alive = useRef(true);                    // false once unmounted: a camera that opens after that is closed again at once
  const bytes = useRef(0);                       // size of the chunks recorded so far
  const [capNote, setCapNote] = useState('');
  const recordBtn = useRef(null); const fileInput = useRef(null); const stopBtn = useRef(null); const reviewVideo = useRef(null); const doneMsg = useRef(null);
  const lastPhase = useRef('idle');
  // Browser support is only known in the browser: the server render and the first client render both show no buttons (no hydration mismatch).
  const [caps, setCaps] = useState(null);
  useEffect(() => { setCaps(replyCapabilities()); }, []);

  // `discard`: the take is thrown away (unmount, error, failed start), so the recorder's stop must not hand a clip to the review step.
  const release = useCallback((discard = false) => {
    clearInterval(timer.current);
    if (discard && recorder.current) { recorder.current.onstop = null; recorder.current.ondataavailable = null; recorder.current.onerror = null; }
    try { if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop(); } catch { /* already stopped */ }
    stream.current?.getTracks().forEach((tr) => { try { tr.stop(); } catch { /* ended */ } });
    stream.current = null; recorder.current = null;
  }, []);
  useEffect(() => { alive.current = true; return () => { alive.current = false; release(true); }; }, [release]);
  useEffect(() => () => { if (clip?.url) URL.revokeObjectURL(clip.url); }, [clip]);
  useEffect(() => { if (live.current && stream.current && phase === 'recording') live.current.srcObject = stream.current; }, [phase]);

  // Keyboard and screen reader users: when the step changes, focus moves to the first control of the new step (not on first render).
  useEffect(() => {
    if (lastPhase.current === phase) return;
    lastPhase.current = phase;
    const target = phase === 'recording' ? stopBtn.current : phase === 'review' ? reviewVideo.current : phase === 'done' ? doneMsg.current : phase === 'idle' ? (recordBtn.current || fileInput.current) : null;
    target?.focus();
  }, [phase, caps]);

  const keep = (blob, secs) => {
    if (!alive.current) return;
    const verdict = checkReply({ size: blob.size, type: blob.type, seconds: secs });
    if (!verdict.ok) { setError(verdict.error); setPhase('idle'); return; }
    setClip({ blob, url: URL.createObjectURL(blob), seconds: secs });
    setPhase('review');
  };

  const stop = useCallback(() => { clearInterval(timer.current); if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop(); }, []);

  const start = async () => {
    setError(''); setPhase('starting');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: true });
      if (!alive.current) { s.getTracks().forEach((tr) => { try { tr.stop(); } catch { /* ended */ } }); return; }   // left the page while the permission prompt was open
      stream.current = s;
      const mime = pickReplyMime();
      const rec = new MediaRecorder(s, replyRecorderOptions(mime));
      chunks.current = []; bytes.current = 0; setCapNote('');
      rec.ondataavailable = (e) => {
        if (!e.data || !e.data.size) return;
        chunks.current.push(e.data); bytes.current += e.data.size;
        // Stop before the upload limit is reached so a take can never be too big to send.
        if (bytes.current >= REPLY_STOP_BYTES && rec.state !== 'inactive') { setCapNote('Recording stopped automatically to keep the video small enough to send.'); stop(); }
      };
      rec.onerror = () => { release(true); setError('The recording stopped unexpectedly. Please try again.'); setPhase('idle'); };
      rec.onstop = () => {
        const secs = (Date.now() - startedAt.current) / 1000;
        const type = replyBaseMime(rec.mimeType) || replyBaseMime(mime) || 'video/webm';
        const blob = new Blob(chunks.current, { type });
        release();
        if (secs < REPLY_MIN_SECONDS) { setError('That was too short. Please record again.'); setPhase('idle'); return; }
        keep(blob, secs);
      };
      recorder.current = rec;
      startedAt.current = Date.now(); setSeconds(0);
      rec.start(1000);
      setPhase('recording');
      timer.current = setInterval(() => {
        const s2 = (Date.now() - startedAt.current) / 1000;
        setSeconds(s2);
        if (s2 >= limit) stop();
      }, 250);
    } catch (err) {
      release(true); if (alive.current) { setError(camError(err)); setPhase('idle'); }
    }
  };

  const chooseFile = async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    setError('');
    const v = checkReply({ size: f.size, type: f.type });
    if (!v.ok) { setError(v.error); return; }
    const secs = await fileDuration(f);
    if (!Number.isFinite(secs)) { setError('We could not read the length of that video. Try a WebM or MP4 file.'); return; }
    keep(f, secs);
  };

  const retake = () => { setClip(null); setProgress(0); setError(''); setCapNote(''); setPhase('idle'); };

  const send = async (e) => {
    e.preventDefault();
    if (!clip || phase === 'sending') return;
    const fd = new FormData(e.currentTarget);
    if (fd.get('consent') !== 'on') { setError('Please tick the consent box before sending.'); return; }
    setError(''); setPhase('sending'); setProgress(0);
    if (!submissionId.current) submissionId.current = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    const res = await (handlers.onVideoReply?.(clip.blob, { name: String(fd.get('name') || ''), email: String(fd.get('email') || ''), submissionId: submissionId.current, consentText: REPLY_CONSENT_TEXT, durationS: clip.seconds }, { onProgress: setProgress }) ?? { error: 'Replies are not available on this page.' });
    if (res?.error) { setError(res.error); setPhase('review'); return; }
    setPhase('done');
  };

  const clipLabel = clip ? (clip.seconds ? replyClock(clip.seconds) : `${Math.max(1, Math.round(clip.blob.size / 1048576))} MB`) : '';
  return (
    <section className="pk-reply" aria-label={t(heading) || 'Video reply'}>
      <h2 className="pk-reply-h">{t(heading)}</h2>
      {subtext ? <p className="pk-reply-sub">{t(subtext)}</p> : null}
      {/* One live region that is always in the page, so the completion message is announced when its text appears. */}
      <p className="pk-thanks pk-reply-live" role="status" aria-live="polite" tabIndex={-1} ref={doneMsg}>{phase === 'done' ? t(thanks) || 'Thank you! Your video was sent.' : ''}</p>
      {caps && (phase === 'idle' || phase === 'starting') ? (
        <div className="pk-reply-actions">
          {caps.record ? <button type="button" ref={recordBtn} className="pk-btn pk-btn--primary" disabled={preview} aria-disabled={phase === 'starting' || undefined} onClick={() => { if (phase === 'idle') start(); }}>{phase === 'starting' ? 'Starting camera…' : t(buttonLabel) || 'Record my reply'}</button> : null}
          <label className={`pk-btn ${caps.record ? '' : 'pk-btn--primary'}`} aria-disabled={preview || undefined}>
            {caps.record ? 'Or choose a video' : 'Choose or take a video'}
            <input ref={fileInput} className="pk-sr" type="file" accept="video/webm,video/mp4,video/*" disabled={preview} onChange={chooseFile} />
          </label>
          {!caps.record && caps.reason ? <p className="pk-reply-note">{caps.reason}</p> : null}
          {preview ? <p className="pk-reply-note">Preview only: visitors will be able to record here.</p> : null}
        </div>
      ) : null}
      {phase === 'recording' ? (
        <div className="pk-reply-stage">
          <video ref={live} className="pk-reply-video" muted playsInline autoPlay aria-label="Your camera" />
          <p className="pk-reply-clock" role="timer" aria-live="off"><span className="pk-reply-dot" aria-hidden="true" /> {replyClock(seconds)} / {replyClock(limit)}</p>
          <button type="button" ref={stopBtn} className="pk-btn pk-btn--primary" onClick={stop}>Stop recording</button>
        </div>
      ) : null}
      {phase === 'review' || phase === 'sending' ? (
        <form className="pk-reply-stage" onSubmit={send}>
          <video ref={reviewVideo} tabIndex={-1} className="pk-reply-video" src={clip.url} controls playsInline aria-label="Your recording" />
          <p className="pk-reply-note">Your video ({clipLabel}) is only sent when you press Send.</p>
          {capNote ? <p className="pk-reply-note" role="status">{capNote}</p> : null}
          {askName ? <label className="pk-mini-field"><span className="pk-sr">Your name</span><input name="name" type="text" maxLength={120} placeholder="Your name" autoComplete="name" /></label> : null}
          {askEmail ? <label className="pk-mini-field"><span className="pk-sr">Your email</span><input name="email" type="email" maxLength={200} placeholder="Your email" autoComplete="email" /></label> : null}
          <label className="pk-mini-field"><input name="consent" type="checkbox" required /> <span>{REPLY_CONSENT_TEXT}</span></label>
          <div className="pk-reply-actions">
            <button type="submit" className="pk-btn pk-btn--primary" aria-disabled={phase === 'sending' || undefined}>{phase === 'sending' ? `Sending… ${Math.round(progress * 100)}%` : 'Send my video'}</button>
            <button type="button" className="pk-btn" disabled={phase === 'sending'} onClick={retake}>Record again</button>
          </div>
          {phase === 'sending' ? <progress className="pk-reply-bar" max="1" value={progress} aria-label="Upload progress" /> : null}
        </form>
      ) : null}
      <p className="pk-status pk-reply-err" role="alert">{error}</p>
    </section>
  );
}

const T = (label) => ({ type: 'text', label });
const A = (label) => ({ type: 'textarea', label });
const yesNo = (label) => ({ type: 'radio', label, options: [{ label: 'Yes', value: true }, { label: 'No', value: false }] });

export const VideoReplyComponent = {
  label: 'Video reply (visitor records an answer)',
  fields: {
    heading: T('Heading'), subtext: A('Instructions for the visitor'), buttonLabel: T('Record button text'), thanks: T('Thank-you message'),
    askName: yesNo('Ask for their name'), askEmail: yesNo('Ask for their email'),
    maxSeconds: { type: 'number', label: `Longest reply in seconds (10 to ${REPLY_MAX_SECONDS})`, min: 10, max: REPLY_MAX_SECONDS },
  },
  defaultProps: { heading: 'Send me a quick video reply', subtext: 'Record a short answer with your camera. You can watch it back before you send it.', buttonLabel: 'Record my reply', thanks: 'Thank you! Your video was sent.', askName: true, askEmail: true, maxSeconds: 60 },
  render: (p) => <VideoReply {...p} />,
};
