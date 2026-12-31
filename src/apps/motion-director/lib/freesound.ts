import type { ClipData, ProjectData } from '../types';
import { OUTPUT_AUDIO_OFFSET_F, type SoundIntent } from './buildFilm';

/**
 * Per-film sound effects from Freesound (upstream video-shotcraft references/sfx-sourcing.md): each sound cue of the
 * film is written as a sound need (its action: whoosh, impact, riser…), searched on freesound.org (CC0 by default),
 * downloaded, its energy peak measured, and pinned by that peak to the frame of its action, exactly as the bundled
 * library's cues are (sound-design 4.6, with the output's audio offset). Every sound used is credited.
 */

/** What the server says when the commercial Freesound switch is off (src/server/freesound.ts). */
export const FREESOUND_DISABLED_MESSAGE = 'Freesound is disabled: no commercial agreement.';

export type SoundAction = SoundIntent['action'];

export interface FreesoundSound {
  id: string;
  title: string;
  author: string;
  pageUrl: string;
  license: string | null;
  licenseUrl: string;
  url: string;
  durationSec: number;
  query: string;
  pick: number;
}

/** The sound need of each action: search words (sound source first, upstream §1) and the longest usable length. */
export const ACTION_SOUNDS: Record<SoundAction, { query: string; maxDuration: number }> = {
  whoosh: { query: 'whoosh swish', maxDuration: 2 },
  impact: { query: 'cinematic impact hit', maxDuration: 3 },
  hit: { query: 'punchy hit', maxDuration: 2 },
  riser: { query: 'riser build up', maxDuration: 6 },
  sparkle: { query: 'sparkle shimmer', maxDuration: 3 },
  stamp: { query: 'paper stamp', maxDuration: 1.5 },
  type: { query: 'keyboard key click', maxDuration: 0.8 },
};

export interface SoundAnalysis {
  /** Where the loudest 10 ms window sits, from the start of the file. */
  peakMs: number;
  /** Sample peak in dBFS. */
  peakDb: number;
  durationMs: number;
}

/** Upstream `analyze`: the loudest 10 ms RMS window (channels kept apart, so opposite-phase peaks are not hidden) and the sample peak. */
export function energyPeak(channels: readonly Float32Array[], sampleRate: number): SoundAnalysis {
  const length = Math.max(0, ...channels.map((c) => c.length));
  const win = Math.max(1, Math.round(sampleRate * 0.01));
  let best = -1;
  let bestAt = 0;
  let peak = 0;
  for (let at = 0; at < length; at += win) {
    let sum = 0;
    let n = 0;
    for (const ch of channels) {
      const end = Math.min(ch.length, at + win);
      for (let i = at; i < end; i++) {
        const v = ch[i];
        sum += v * v;
        n++;
        const a = Math.abs(v);
        if (a > peak) peak = a;
      }
    }
    const rms = n ? Math.sqrt(sum / n) : 0;
    if (rms > best) { best = rms; bestAt = at; }
  }
  if (!(peak > 0)) throw new Error('The sound is silent');
  return {
    peakMs: Math.round(((bestAt + win / 2) / sampleRate) * 1000 * 10) / 10,
    peakDb: Math.round(20 * Math.log10(peak) * 10) / 10,
    durationMs: Math.round((length / sampleRate) * 1000),
  };
}

/** Decode a sound in the browser and measure it. */
export async function analyzeSound(url: string, signal?: AbortSignal): Promise<SoundAnalysis> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`The sound did not load (${res.status})`);
  const bytes = await res.arrayBuffer();
  const Ctx = (globalThis as { OfflineAudioContext?: typeof OfflineAudioContext }).OfflineAudioContext;
  if (!Ctx) throw new Error('This browser cannot decode audio');
  const audio = await new Ctx(1, 1, 44_100).decodeAudioData(bytes);
  return energyPeak(Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i)), audio.sampleRate);
}

/** Loudest a cue may peak in the mix (dBFS), as for the bundled library. */
const CUE_PEAK_MAX_DB = -1;

/** Volume of a sourced cue: quiet files are lifted toward −8 dB (as the library's `sfxGain`), never past a −1 dB peak. */
export function sourcedVolume(base: number, peakDb: number): number {
  const lift = peakDb < -12 ? Math.min(5, 10 ** ((-8 - peakDb) / 20)) : 1;
  const cap = 10 ** ((CUE_PEAK_MAX_DB - peakDb) / 20);
  return Math.floor(Math.min(base * lift, cap) * 100) / 100;
}

/** A sound effect of the film that has an action to land on (the cues the sourcing replaces). */
export const isActionCue = (c: ClipData): boolean => c.cardId === 'audio-clip' && Boolean((c.props?.intent as SoundIntent | undefined)?.action);

/**
 * The cue re-made with a sourced sound: pinned by the sound's peak to the action's frame (the clip starts early by the
 * peak and the output offset; a hit that would start before frame 0 is trimmed at its head), heard as long after the
 * peak as the library's cue was, never past the end of the file.
 */
export function retimeCue(c: ClipData, sound: FreesoundSound, a: SoundAnalysis, fps: number): ClipData {
  const intent = c.props.intent as SoundIntent;
  const lag = (a.peakMs / 1000) * fps;
  const tailF = Math.max(4, c.start + c.duration - intent.frame);
  const raw = intent.frame - lag - OUTPUT_AUDIO_OFFSET_F;
  const start = Math.max(0, Math.round(raw));
  const trim = raw < 0 ? Math.round(-raw) : 0;
  const whole = Math.floor((a.durationMs / 1000) * fps) - trim;
  const duration = Math.max(2, Math.min(Math.ceil(tailF + lag - trim), whole));
  const base = Math.min(1, Math.max(0.1, Number(c.props.baseVolume ?? c.props.volume ?? 0.6)));
  return {
    ...c,
    start,
    duration,
    inOffset: trim,
    props: {
      ...c.props,
      file: sound.url,
      volume: sourcedVolume(base, a.peakDb),
      baseVolume: base,
      peakMs: a.peakMs,
      libraryFile: c.props.libraryFile ?? c.props.file,
      sfxSource: { provider: 'freesound', id: sound.id, title: sound.title, author: sound.author, pageUrl: sound.pageUrl, license: sound.license, licenseUrl: sound.licenseUrl, query: sound.query, pick: sound.pick },
    },
  };
}

export type SoundFetcher = (query: string, maxDuration: number, pick: number) => Promise<FreesoundSound | null>;
export type SoundAnalyzer = (url: string) => Promise<SoundAnalysis>;

export interface SourcedSounds {
  project: ProjectData;
  /** The sound each action got. */
  sounds: Partial<Record<SoundAction, FreesoundSound>>;
  /** Actions that kept the bundled library's sound (nothing found, or it could not be measured). */
  kept: SoundAction[];
  /** The server refused because Freesound is switched off; no sound was requested after that. */
  disabled: boolean;
}

/**
 * Source every action cue of a film from Freesound: one sound per action (the same whoosh for every whoosh, as a film's
 * sound palette should stay consistent), `picks[action]` choosing which result. Cues whose sound cannot be found or
 * measured keep the library's sound, and say so.
 */
export async function sourceFilmSounds(project: ProjectData, fetchSound: SoundFetcher, analyze: SoundAnalyzer, picks: Partial<Record<SoundAction, number>> = {}): Promise<SourcedSounds> {
  const fps = project.fps || 30;
  const cues = project.tracks.flatMap((t) => t.clips).filter(isActionCue);
  const actions = [...new Set(cues.map((c) => (c.props.intent as SoundIntent).action))];
  const sounds: SourcedSounds['sounds'] = {};
  const measured = new Map<SoundAction, SoundAnalysis>();
  const kept: SoundAction[] = [];
  let disabled = false;
  for (const action of actions) {
    if (disabled) { kept.push(action); continue; }
    const need = ACTION_SOUNDS[action];
    try {
      const sound = need ? await fetchSound(need.query, need.maxDuration, picks[action] ?? 0) : null;
      if (!sound) { kept.push(action); continue; }
      measured.set(action, await analyze(sound.url));
      sounds[action] = sound;
    } catch (error) {
      kept.push(action);
      if ((error as { code?: unknown } | null)?.code === 'FREESOUND_DISABLED') disabled = true;
    }
  }
  const next = {
    ...project,
    tracks: project.tracks.map((t) => ({
      ...t,
      clips: t.clips.map((c) => {
        if (!isActionCue(c)) return c;
        const action = (c.props.intent as SoundIntent).action;
        const sound = sounds[action];
        const a = measured.get(action);
        return sound && a ? retimeCue(c, sound, a, fps) : c;
      }),
    })),
  };
  return { project: next, sounds, kept, disabled };
}

/** The credit lines of the Freesound sounds a film uses (CC0 needs none, but every source is recorded). */
export function soundCredits(project: ProjectData): string[] {
  const seen = new Map<string, string>();
  for (const c of project.tracks.flatMap((t) => t.clips)) {
    const s = c.props?.sfxSource as { id?: string; title?: string; author?: string; pageUrl?: string; license?: string | null } | undefined;
    if (!s?.id || seen.has(s.id)) continue;
    seen.set(s.id, `"${s.title}" by ${s.author} (${s.license === 'CC0-1.0' ? 'CC0' : (s.license ?? 'licence unknown').replace(/^CC-BY-/, 'CC BY ')}), Freesound: ${s.pageUrl}`);
  }
  return [...seen.values()];
}
