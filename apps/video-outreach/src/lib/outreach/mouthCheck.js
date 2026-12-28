// src/lib/outreach/mouthCheck.js (VO-09 gap C)
//
// A mouth-motion sanity check. A swapped-in synthetic greeting replaces the start of the take (lipsync.js: introSeconds). If the
// presenter's mouth is visibly moving there, a different voice over it can look wrong. This module MEASURES that and ADVISES. It never
// lip-syncs, never alters a pixel, and everything it reports is an ESTIMATE. Pure and framework-free: the browser side (face reading,
// audio decoding) lives in lib/recorder/mouthScan.js and the card in components/outreach/MouthCheckSection.js.
//
// Inputs: per-frame blendshape scores of the app's one Face Landmarker (jawOpen, mouthClose, mouthFunnel, mouthPucker) over the
// window the greeting would play, and the greeting audio. Output: a verdict ok | risky | unknown, with the numbers behind it.
//
// FORMULAS (all per take, relative; the only absolute constants are the floors below)
//   raw(t)      = jawOpen*(1 - 0.5*mouthClose) + 0.4*max(mouthFunnel, mouthPucker)       mouth activity, 0 = at rest
//   lo, hi      = 10th and 95th percentile of the smoothed raw series (robust to a blink-sized spike or a yawn)
//   range       = hi - lo                                                               how much the mouth moves, in raw units
//   scale       = max(range, RANGE_FLOOR)       so a still mouth is NOT stretched into fake movement
//   n(t)        = clamp((smoothed raw - lo) / scale, 0, 1)                              the normalised series that is shown
//   talking     = range >= TALK_RANGE  AND  share of frames with n >= 0.4 is >= TALK_ACTIVE  AND  flux >= TALK_FLUX
//                 flux = share of frame steps where |n(t) - n(t-1)| >= 0.12 (speech opens and closes the jaw several times a second;
//                 a smile or a held open mouth does not)
//   env(t)      = greeting RMS (20 ms hop) averaged over the frame's slot, divided by its 95th percentile, clamped to 1
//   agreement   = max over lags -200..+200 ms of the Pearson correlation of n(t) and env(t) over frames with a face, floored at 0
//                 (needs >= MIN_PAIRS frames; the lag search forgives camera and audio offsets but also lets chance correlation in)
// VERDICT
//   unknown  face found in under 40% of the window (or no frames, too few pairs, or no mouth reading): never scored
//   ok       the mouth is not visibly talking (a voice swap will not look wrong), or it already follows the greeting (agreement >= 0.6)
//   risky    the mouth is visibly talking and does not follow the greeting audio
// LIMITS: jawOpen on a real face is not verified against speech here (the model's own notes say it peaks near 0.18), so TALK_RANGE is a
// starting point; a beard, glasses, a hand near the mouth or a turned head can hide or fake movement; a 10 fps sample can miss quick
// closures; 'ok' means "no visible talking found", not "perfect". It cannot tell what the presenter said, only that the mouth moved.

export const MIN_COVERAGE = 0.4;
export const RANGE_FLOOR = 0.03;
export const TALK_RANGE = 0.03;
export const TALK_ACTIVE = 0.2;
export const TALK_FLUX = 0.15;
export const MATCH_AGREEMENT = 0.6;
export const MIN_PAIRS = 8;
export const MAX_LAG_FRAMES = 2;
export const WINDOW_FPS = 10;
export const MAX_WINDOW_SECONDS = 10;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const r3 = (v) => Math.round(v * 1000) / 1000;

export function percentile(values, p) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return 0;
  const i = clamp01(p) * (v.length - 1); const lo = Math.floor(i); const hi = Math.ceil(i);
  return v[lo] + (v[hi] - v[lo]) * (i - lo);
}

/** The blendshape scores the check uses, from the face shape gazeLive.js makes ({ pts, blend }). null when the mouth was not read. */
export function mouthFromFace(face) {
  const b = face?.blend;
  if (!b || !Number.isFinite(b.jawOpen)) return null;
  const n = (k) => (Number.isFinite(b[k]) ? b[k] : 0);
  return { jawOpen: b.jawOpen, mouthClose: n('mouthClose'), mouthFunnel: n('mouthFunnel'), mouthPucker: n('mouthPucker') };
}

/** One number for how open or moving the mouth is. */
export const mouthActivity = (m) => (m ? Math.max(0, m.jawOpen * (1 - 0.5 * clamp01(m.mouthClose)) + 0.4 * Math.max(m.mouthFunnel, m.mouthPucker)) : null);

/**
 * Fill gaps of ONE missing frame by the neighbours, then smooth lightly: weights 0.15 / 0.7 / 0.15 over the frames that exist.
 * Light on purpose: at 10 frames a second a 4 Hz syllable rhythm is only 2.5 frames a cycle, and a plain 3-point average would flatten it.
 */
export function smoothSeries(series) {
  const filled = series.map((v, i) => (v == null && i > 0 && i < series.length - 1 && series[i - 1] != null && series[i + 1] != null ? (series[i - 1] + series[i + 1]) / 2 : v));
  return filled.map((v, i) => {
    if (v == null) return null;
    const near = [[filled[i - 1], 0.15], [v, 0.7], [filled[i + 1], 0.15]].filter(([x]) => x != null);
    return near.reduce((a, [x, w]) => a + x * w, 0) / near.reduce((a, [, w]) => a + w, 0);
  });
}

/** Loudness of the greeting: RMS over `winMs` windows every `hopMs` (default 20 ms). → { env:Float32Array, hopSec } */
export function speechEnvelope(samples, sampleRate, { hopMs = 20, winMs = 40 } = {}) {
  const hop = Math.max(1, Math.round((sampleRate * hopMs) / 1000)); const win = Math.max(hop, Math.round((sampleRate * winMs) / 1000));
  const n = samples?.length ? Math.max(1, Math.floor(samples.length / hop)) : 0;
  const env = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const a = i * hop; const b = Math.min(samples.length, a + win); let s = 0;
    for (let j = a; j < b; j += 1) s += samples[j] * samples[j];
    env[i] = b > a ? Math.sqrt(s / (b - a)) : 0;
  }
  return { env, hopSec: hop / sampleRate };
}

/** The envelope averaged over each slot [t - step/2, t + step/2], scaled by its 95th percentile (so a quiet or loud voice compares alike). */
export function envelopeAtFrames(env, hopSec, times, step) {
  const raw = times.map((t) => {
    const a = Math.max(0, Math.floor((t - step / 2) / hopSec)); const b = Math.min(env.length, Math.max(a + 1, Math.ceil((t + step / 2) / hopSec)));
    if (a >= env.length) return 0;
    let s = 0; for (let i = a; i < b; i += 1) s += env[i];
    return s / (b - a);
  });
  const top = percentile(raw, 0.95);
  return raw.map((v) => (top > 1e-6 ? clamp01(v / top) : 0));
}

export function pearson(a, b) {
  const n = a.length; if (n < 2) return 0;
  const ma = a.reduce((s, v) => s + v, 0) / n; const mb = b.reduce((s, v) => s + v, 0) / n;
  let sab = 0; let saa = 0; let sbb = 0;
  for (let i = 0; i < n; i += 1) { const x = a[i] - ma; const y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; }
  return saa > 1e-9 && sbb > 1e-9 ? sab / Math.sqrt(saa * sbb) : 0;
}

/** Best Pearson correlation of mouth vs speech over small lags (frames); only frames with a mouth reading count. → { r, lag, pairs } */
export function agreement(mouth, speech, { maxLag = MAX_LAG_FRAMES } = {}) {
  let best = { r: 0, lag: 0, pairs: 0 };
  for (let lag = -maxLag; lag <= maxLag; lag += 1) {
    const x = []; const y = [];
    for (let i = 0; i < mouth.length; i += 1) { const j = i + lag; if (mouth[i] != null && j >= 0 && j < speech.length) { x.push(mouth[i]); y.push(speech[j]); } }
    if (x.length < MIN_PAIRS) continue;
    const r = pearson(x, y);
    if (best.pairs === 0 || r > best.r) best = { r, lag, pairs: x.length };
  }
  return { r: Math.max(0, best.r), lag: best.lag, pairs: best.pairs };
}

/**
 * @param {object} o
 * @param {{t:number, mouth:object|null}[]} o.frames  one per scanned moment in the greeting window; mouth = mouthFromFace(...) or null
 * @param {Float32Array|number[]} o.env  speech envelope (speechEnvelope) of the greeting audio; hopSec its hop
 * @returns {{verdict:'ok'|'risky'|'unknown', reason:string, coverage:number, talking:boolean|null, agreement:number|null, lagMs:number|null, metrics:object|null, series:{t:number[], mouth:(number|null)[], speech:number[]}}}
 */
export function analyzeMouth({ frames = [], env = [], hopSec = 0.02 } = {}) {
  const t = frames.map((f) => f.t);
  const empty = { t, mouth: [], speech: [] };
  const withMouth = frames.filter((f) => f.mouth).length;
  const coverage = frames.length ? withMouth / frames.length : 0;
  const unknown = (reason) => ({ verdict: 'unknown', reason, coverage: r3(coverage), talking: null, agreement: null, lagMs: null, metrics: null, series: empty });
  if (!frames.length) return unknown('no-frames');
  if (withMouth === 0) return unknown('no-face');
  if (coverage < MIN_COVERAGE) return unknown('low-coverage');
  if (withMouth < MIN_PAIRS) return unknown('too-few-frames');

  const step = frames.length > 1 ? (t[t.length - 1] - t[0]) / (frames.length - 1) : 0.1;
  const raw = smoothSeries(frames.map((f) => mouthActivity(f.mouth)));
  const present = raw.filter((v) => v != null);
  const lo = percentile(present, 0.1); const hi = percentile(present, 0.95);
  const range = hi - lo; const scale = Math.max(range, RANGE_FLOOR);
  const mouth = raw.map((v) => (v == null ? null : clamp01((v - lo) / scale)));
  const speech = envelopeAtFrames(env, hopSec, t, step);

  const nn = mouth.filter((v) => v != null);
  const activeShare = nn.filter((v) => v >= 0.4).length / nn.length;
  let steps = 0; let moves = 0;
  for (let i = 1; i < mouth.length; i += 1) if (mouth[i] != null && mouth[i - 1] != null) { steps += 1; if (Math.abs(mouth[i] - mouth[i - 1]) >= 0.12) moves += 1; }
  const flux = steps ? moves / steps : 0;
  const talking = range >= TALK_RANGE && activeShare >= TALK_ACTIVE && flux >= TALK_FLUX;
  const ag = agreement(mouth, speech);
  const metrics = { rawLow: r3(lo), rawHigh: r3(hi), range: r3(range), activeShare: r3(activeShare), flux: r3(flux), pairs: ag.pairs };
  const base = { coverage: r3(coverage), talking, agreement: ag.pairs >= MIN_PAIRS ? r3(ag.r) : null, lagMs: ag.pairs >= MIN_PAIRS ? Math.round(ag.lag * step * 1000) : null, metrics, series: { t, mouth, speech } };
  if (!talking) return { verdict: 'ok', reason: 'at-rest', ...base };
  if (ag.pairs < MIN_PAIRS) return { verdict: 'unknown', reason: 'too-few-frames', ...base };
  if (ag.r >= MATCH_AGREEMENT) return { verdict: 'ok', reason: 'matches', ...base };
  return { verdict: 'risky', reason: 'talking-uncorrelated', ...base };
}

/** The window the greeting plays in: its length, within the take, never over MAX_WINDOW_SECONDS. */
export function greetingWindow(greetingSeconds, videoSeconds) {
  const g = Number(greetingSeconds) > 0 ? Number(greetingSeconds) : 0;
  const v = Number(videoSeconds) > 0 ? Number(videoSeconds) : Infinity;
  return Math.min(MAX_WINDOW_SECONDS, v, Math.max(0, g));
}

/** Moments (seconds) to read: even steps from the start of the take over the window. */
export function windowTimes(seconds, fps = WINDOW_FPS) {
  const s = Number(seconds);
  if (!(s > 0)) return [];
  const n = Math.max(2, Math.floor(s * fps));
  return Array.from({ length: n }, (_, i) => r3((s * i) / n + 0.5 / fps));
}

/** The safe options to offer, as ids the integrator wires to the name card, cover, name re-record and the paid lip-sync (information only). */
export function mouthAdvice(verdict) {
  const v = typeof verdict === 'string' ? verdict : verdict?.verdict;
  return v === 'risky' ? ['name-card', 'cover', 'rerecord-name', 'paid-lipsync'] : [];
}

export const ADVICE_TEXT = Object.freeze({
  'name-card': 'Show a name card over the opening, so the greeting plays over a card, not over your mouth.',
  cover: 'Cover the opening with a freeze-frame or cutaway while the greeting plays.',
  'rerecord-name': 'Re-record just the name part, so your own voice says it.',
  'paid-lipsync': 'The optional paid lip-sync (about $0.05 per different greeting) can make your mouth say the greeting. It is a separate choice and is not switched on by this check.',
});

export const VERDICT_TEXT = Object.freeze({
  ok: { 'at-rest': 'Your mouth looks mostly still while the greeting would play (estimated), so a voice swap should not look wrong.', matches: 'Your mouth is moving and follows the greeting audio closely (estimated).' },
  risky: { 'talking-uncorrelated': 'Your mouth looks to be moving while the greeting would play, and not in time with it (estimated). A swapped-in greeting may look out of sync.' },
  unknown: {
    'no-face': 'No face was found in the opening, so this could not be checked.',
    'low-coverage': 'Your face was clear in too little of the opening (under 40%), so this could not be checked.',
    'too-few-frames': 'The opening is too short to check.',
    'no-frames': 'The opening could not be read.',
  },
});
