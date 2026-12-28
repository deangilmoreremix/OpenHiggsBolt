// src/lib/outreach/audio/audioMix.js
//
// The audio part of the edit recipe, as data: background music (position, trim, fades, loop, mute, level), sound effects at times, and
// ducking (the music dips under speech). Pure functions; the timeline renderer (the same one the preview and the export use) does the
// playing. Music and effects are ordinary audio clips of the editor's own timeline project, so what you hear in the preview is what is
// exported. Ducking is a volume curve on the music clip (the existing duckingKeyframes), driven by where speech is.
import { duckingKeyframes } from '../../editor/agent/audioGen.js';
import { normalizeLicense, modificationNote } from './audioLicense.js';

export const MAX_SFX = 24;
/** A sound effect whose length is not known plays at most this long (never to the end of the video). It ends with its file anyway. */
export const SFX_UNKNOWN_SECONDS = 10;
const MAX_LOOP_CLIPS = 2000; // 0.5 s is the shortest repeat, so this covers a video of more than 16 minutes
const clamp = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const r3 = (n) => Math.round(n * 1000) / 1000;
const okUrl = (u) => typeof u === 'string' && /^(https:\/\/|blob:|data:audio\/|\/)/.test(u);

export const DUCK_DEFAULT = Object.freeze({ on: false, amount: 0.35 });
/** A new project ducks by default; a project saved before ducking existed (no `duck` field) keeps its music exactly as it was. */
export const DUCK_NEW = Object.freeze({ on: true, amount: 0.35 });

export function normalizeDuck(d) {
  if (!d || typeof d !== 'object') return { ...DUCK_DEFAULT };
  return { on: !!d.on, amount: r3(clamp(d.amount, 0.05, 1, 0.35)) };
}

/** Background music. `at` = where it starts on the finished timeline, `trimIn` = seconds skipped at the start of the file. */
export function normalizeMusic(m) {
  if (!m || !okUrl(m.src)) return null;
  const music = {
    src: m.src, name: String(m.name || 'Music').slice(0, 80),
    volume: r3(clamp(m.volume, 0, 1, 0.15)), duration: r3(clamp(m.duration, 0, 1e5, 0)),
    at: r3(clamp(m.at, 0, 36000, 0)), trimIn: r3(clamp(m.trimIn, 0, 1e5, 0)),
    fadeIn: r3(clamp(m.fadeIn, 0, 30, 0)), fadeOut: r3(clamp(m.fadeOut, 0, 30, 0)),
    loop: !!m.loop, muted: !!m.muted,
  };
  if (music.duration > 0) music.trimIn = r3(Math.min(music.trimIn, Math.max(0, music.duration - 1))); // never trimmed past the end of the file (the controls stop one second short)
  const license = normalizeLicense(m.license);
  if (license) music.license = { ...license, modification: modificationNote(music) };
  return music;
}

export function normalizeSfx(list) {
  return (Array.isArray(list) ? list : []).filter((s) => s && okUrl(s.src)).map((s, i) => {
    const fx = {
      id: String(s.id || `sfx-${i + 1}`).slice(0, 40), src: s.src, name: String(s.name || 'Sound effect').slice(0, 80),
      at: r3(clamp(s.at, 0, 36000, 0)), duration: r3(clamp(s.duration, 0, 600, 0)), trimIn: r3(clamp(s.trimIn, 0, 600, 0)),
      volume: r3(clamp(s.volume, 0, 1, 0.8)), fadeIn: r3(clamp(s.fadeIn, 0, 10, 0)), fadeOut: r3(clamp(s.fadeOut, 0, 10, 0)), muted: !!s.muted,
    };
    if (fx.duration > 0) fx.trimIn = r3(Math.min(fx.trimIn, Math.max(0, fx.duration - 0.05))); // never trimmed past the end of the file
    const license = normalizeLicense(s.license);
    if (license) fx.license = { ...license, modification: modificationNote(fx) };
    return fx;
  }).slice(0, MAX_SFX);
}

/** An effect whose trim leaves (almost) nothing of its file to play. */
export const sfxExhausted = (s) => s.duration > 0 && s.duration - s.trimIn < 0.06;

export const newSfx = ({ src, name = 'Sound effect', at = 0, duration = 0, volume = 0.8, license = null }) =>
  ({ id: `sfx-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, src, name, at, duration, trimIn: 0, volume, fadeIn: 0, fadeOut: 0, muted: false, ...(license ? { license } : {}) });

/**
 * Where there is speech on the FINISHED timeline: [[start, end]] seconds, merged. `speech` = the recording's spoken lines already mapped to
 * the finished timeline ({ startMs, endMs }); voiceovers are { at, duration } (duration 0 = until the end).
 */
export function speechRanges({ speech = [], voiceovers = [], seconds }) {
  const raw = [
    ...speech.map((l) => [Number(l.startMs) / 1000, Number(l.endMs) / 1000]),
    ...voiceovers.map((v) => [v.at, v.duration > 0 ? v.at + v.duration : seconds]),
  ].filter(([s, e]) => Number.isFinite(s) && Number.isFinite(e) && e > s).map(([s, e]) => [Math.max(0, s), Math.min(seconds, e)]).filter(([s, e]) => e > s).sort((a, b) => a[0] - b[0]);
  return raw.reduce((acc, r) => { const last = acc[acc.length - 1]; if (last && r[0] <= last[1] + 0.05) last[1] = Math.max(last[1], r[1]); else acc.push([...r]); return acc; }, []);
}

/** Speech ranges from silences: whatever is not silent, as { startMs, endMs } (so it can go through the same mapping as caption lines). */
export function speechFromSilences(silences, duration, { pad = 0.05 } = {}) {
  const out = []; let at = 0;
  const sil = [...(silences || [])].filter((s) => s.end > s.start).sort((a, b) => a.start - b.start);
  for (const s of sil) { if (s.start - at > 0.15) out.push({ startMs: Math.round(at * 1000), endMs: Math.round((s.start + pad) * 1000) }); at = Math.max(at, s.end - pad); }
  if (duration - at > 0.15) out.push({ startMs: Math.round(at * 1000), endMs: Math.round(duration * 1000) });
  return out;
}

/**
 * The music clip(s) for the timeline. One clip normally; a looping track is repeated end to end until the video ends (each repeat is a
 * clip of its own, so preview and export play it the same way). The track's fade in and fade out belong to the WHOLE track: a fade that
 * fits inside the first or last repeat is the clip's own; one that reaches across a repeat boundary is written as a volume curve over
 * every repeat it touches. Ducking is the volume curve too, and keeps its lowered level across a join when speech continues through it.
 * `ranges` = speech ranges on the finished timeline.
 */
export function musicClips(musicIn, { seconds, ranges = [], duck = DUCK_DEFAULT }) {
  const m = normalizeMusic(musicIn);
  if (!m || m.muted || m.at >= seconds - 0.05) return [];
  const playable = m.duration > 0 ? m.duration - m.trimIn : 0; // seconds of the file we may play; 0 = unknown length
  const pieces = [];
  if (m.duration > 0 && !(playable > 0.05)) return []; // the file is used up by the trim: nothing to play
  if (!(playable > 0.05)) {
    pieces.push({ start: m.at, end: seconds, trimIn: m.trimIn });
  } else if (!m.loop || playable < 0.5) {
    pieces.push({ start: m.at, end: Math.min(seconds, m.at + playable), trimIn: m.trimIn });
  } else {
    for (let s = m.at; s < seconds - 0.05 && pieces.length < MAX_LOOP_CLIPS; s += playable) pieces.push({ start: s, end: Math.min(seconds, s + playable), trimIn: m.trimIn });
  }
  const dur = pieces.length ? pieces[pieces.length - 1].end - m.at : 0;
  const fi = Math.min(m.fadeIn, dur / 2); const fo = Math.min(m.fadeOut, dur / 2);
  const firstLen = pieces.length ? pieces[0].end - pieces[0].start : 0; const lastLen = pieces.length ? pieces[pieces.length - 1].end - pieces[pieces.length - 1].start : 0;
  const inSpans = pieces.length > 1 && fi > firstLen + 1e-6; const outSpans = pieces.length > 1 && fo > lastLen + 1e-6; // a fade longer than its repeat
  const fadeGain = (t) => { // the whole track's envelope at timeline time t
    let g = 1;
    if (fi > 0) g *= Math.min(1, Math.max(0, (t - m.at) / fi));
    if (fo > 0) g *= Math.min(1, Math.max(0, (m.at + dur - t) / fo));
    return g;
  };
  const speaking = (t) => ranges.some(([a, b]) => a <= t + 1e-6 && t <= b + 1e-6);
  return pieces.map((p, i) => {
    const first = i === 0; const last = i === pieces.length - 1;
    const curveFade = (inSpans && p.start < m.at + fi - 1e-6) || (outSpans && p.end > m.at + dur - fo + 1e-6);
    const fadeIn = !curveFade && first ? fi : 0; const fadeOut = !curveFade && last ? fo : 0;
    const startLevel = !first && duck.on && speaking(p.start) ? duck.amount : 1; // speech goes on across a join: the music stays down
    const endLevel = !last && duck.on && speaking(p.end) ? duck.amount : 1;
    let kf = duck.on && ranges.length ? duckingKeyframes(p.start, p.end, ranges, { duck: duck.amount, ramp: 0.3, fadeIn: 0, fadeOut: 0, startLevel, endLevel }) : null;
    if (curveFade) kf = withFadeCurve(kf, p, fadeGain, [m.at + fi, m.at + dur - fo]);
    return {
      id: i === 0 ? 'music' : `music-${i + 1}`, type: 'audio', src: m.src, start: r3(p.start), end: r3(p.end), trimIn: p.trimIn || undefined, volume: m.volume,
      ...(fadeIn > 0 ? { fadeIn } : {}), ...(fadeOut > 0 ? { fadeOut } : {}), ...(kf && kf.some((k) => k.v < 1) ? { keyframes: { volume: kf } } : {}),
    };
  });
}

// A volume curve (times in seconds from the clip start) that has the track's fade envelope in it, and the ducking curve when there is one.
function withFadeCurve(duckKf, piece, fadeGain, corners) {
  const len = piece.end - piece.start;
  const at = (t) => { // the ducking multiplier at clip time t (linear between its points; 1 when there is none)
    if (!duckKf || !duckKf.length) return 1;
    if (t <= duckKf[0].t) return duckKf[0].v;
    for (let i = 1; i < duckKf.length; i += 1) if (t <= duckKf[i].t) { const a = duckKf[i - 1]; const b = duckKf[i]; return b.t === a.t ? b.v : a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t); }
    return duckKf[duckKf.length - 1].v;
  };
  const times = new Set([0, len, ...(duckKf || []).map((k) => k.t), ...corners.map((c) => c - piece.start).filter((t) => t > 0 && t < len)]);
  return [...times].map((t) => Math.round(t * 1000) / 1000).sort((a, b) => a - b).map((t) => ({ t, v: r3(at(t) * fadeGain(piece.start + t)), easing: 'linear' }));
}

/**
 * The timeline track for the sound effects (nothing that starts after the video ends). A sound effect plays for its file's length minus the
 * trim; when the length is not known it plays for at most SFX_UNKNOWN_SECONDS, never to the end of the video. One with nothing left after
 * its trim is left out.
 */
export function sfxTracks(sfxIn, seconds) {
  const list = normalizeSfx(sfxIn).filter((s) => !s.muted && s.at < seconds - 0.05 && !sfxExhausted(s));
  if (!list.length) return [];
  return [{
    id: 'track-sfx', type: 'audio', name: 'Sound effects', muted: false, solo: false,
    items: list.map((s) => ({ id: s.id, type: 'audio', src: s.src, start: s.at, end: r3(Math.min(seconds, s.at + (s.duration > 0 ? s.duration - s.trimIn : SFX_UNKNOWN_SECONDS))), trimIn: s.trimIn || undefined, volume: s.volume, ...(s.fadeIn > 0 ? { fadeIn: s.fadeIn } : {}), ...(s.fadeOut > 0 ? { fadeOut: s.fadeOut } : {}) })),
  }];
}

/** All sound the edit adds: the music clips as a track (or none), and the effects track. */
export function audioTracks(edit, { seconds, speech = [], voiceovers = null }) {
  const a = edit.audio;
  // `voiceovers` = where the voiceovers are heard on THIS timeline (the one the music is rendered on), when that is not where they are placed.
  const ranges = a.duck?.on && a.music ? speechRanges({ speech, voiceovers: voiceovers || a.voiceovers || [], seconds }) : [];
  const tracks = [];
  const clips = musicClips(a.music, { seconds, ranges, duck: normalizeDuck(a.duck) });
  if (clips.length) tracks.push({ id: 'track-music', type: 'audio', name: 'Music', muted: false, solo: false, items: clips });
  tracks.push(...sfxTracks(a.sfx, seconds));
  return tracks;
}

/**
 * The spoken parts of the recording, for ducking. The caption lines when there are some (they are what was said and when); otherwise the
 * stretches that are not silent, found with the browser's Web Audio (`detect(src)` → [{ start, end }] of silences). Throws when it cannot tell.
 */
export async function speechForDucking({ lines = [], wantDuck, src, duration, detect }) {
  if (!wantDuck) return lines;
  if (lines.length) return lines;
  return speechFromSilences(await detect(src), duration); // a failure is the caller's to handle (it must not be remembered as "no speech")
}

/**
 * Finds the speech once per recording and remembers it. A failed scan is NOT remembered (the next call tries again) and is reported as
 * `failed: true` with no speech, so the caller can say that ducking could not be worked out instead of quietly playing the music at full level.
 * Several callers waiting on the same scan share it.
 */
export function createSpeechResolver() {
  const cache = new Map();
  return async function resolve({ lines = [], wantDuck, src, duration, detect }) {
    if (!wantDuck || lines.length) return { speech: lines, failed: false };
    let p = cache.get(src);
    if (!p) {
      p = speechForDucking({ lines, wantDuck, src, duration, detect });
      cache.set(src, p);
      p.catch(() => { if (cache.get(src) === p) cache.delete(src); });
    }
    try { return { speech: await p, failed: false }; } catch { return { speech: [], failed: true }; }
  };
}
