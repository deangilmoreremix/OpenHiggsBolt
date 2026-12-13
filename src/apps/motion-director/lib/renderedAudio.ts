import { analyzeDrums, syncReport } from './beatSync';
/**
 * Upstream measures the sound of the RENDERED file, not the preview (final-review A6): is it clipping,
 * and is anything audible? This reads the exported MP4's audio track in the browser and reports it.
 */
export interface AudioStats {
  /** Highest sample, in dB below full scale (0 = at the limit). */
  peakDb: number;
  /** Samples at or above −0.1 dBFS. */
  clipped: number;
  /** Seconds of the file the track covers. */
  seconds: number;
  /** Loudest level (dB) of each second, to see whether sound effects stand out of the music. */
  perSecondDb: number[];
}

const db = (v: number) => (v > 0 ? 20 * Math.log10(v) : -120);

/** Pure: stats of decoded channels. */
export function audioStats(channels: readonly Float32Array[], sampleRate: number): AudioStats {
  const length = channels.reduce((m, c) => Math.max(m, c.length), 0);
  const perSec: number[] = [];
  let peak = 0;
  let clipped = 0;
  for (let start = 0; start < length; start += sampleRate) {
    let secPeak = 0;
    const end = Math.min(length, start + sampleRate);
    for (const ch of channels) {
      for (let i = start; i < Math.min(end, ch.length); i++) {
        const a = Math.abs(ch[i]);
        if (a > secPeak) secPeak = a;
        if (a >= 0.988) clipped++;
      }
    }
    peak = Math.max(peak, secPeak);
    perSec.push(Math.round(db(secPeak) * 10) / 10);
  }
  return { peakDb: Math.round(db(peak) * 10) / 10, clipped, seconds: length / sampleRate, perSecondDb: perSec };
}

/** The lines for the chat: what the rendered sound did, with no claim beyond what was measured. */
export function audioReport(stats: AudioStats): string[] {
  const lines: string[] = [];
  lines.push(stats.clipped > 0 ? `✗ The rendered sound clips: ${stats.clipped} samples at the limit (peak ${stats.peakDb} dBFS).` : `✓ The rendered sound peaks at ${stats.peakDb} dBFS and does not clip.`);
  const silent = stats.perSecondDb.filter((x) => x < -60).length;
  if (stats.seconds > 0 && silent / Math.max(1, stats.perSecondDb.length) > 0.4) lines.push(`? ${silent} of ${stats.perSecondDb.length} seconds are nearly silent.`);
  return lines;
}

/** The rendered file's cuts against the beat it really carries (final-review A9): measured on the export, not the plan. */
export interface BeatCheck {
  cuts: number;
  within: number;
  worstFrames: number;
  bpm: number;
}

/**
 * Pure: the beat grid found in the rendered mix and how many cuts sit within `tolerance` frames of it. The
 * file's audio runs `offsetFrames` late (encoder priming, lib/buildFilm OUTPUT_AUDIO_OFFSET_F), so the beats
 * found are moved back by that much before they are compared with the picture's cuts.
 */
export function beatCheck(mono: ArrayLike<number>, sampleRate: number, cutSec: readonly number[], fps: number, offsetFrames: number, tolerance = 3): BeatCheck | null {
  const drums = analyzeDrums(mono, sampleRate);
  if (drums.beats.length < 4 || !cutSec.length) return null;
  const beats = drums.beats.map((b) => b - offsetFrames / fps);
  return { ...syncReport(cutSec, beats, fps, tolerance), bpm: Math.round(drums.bpm) };
}

/** The chat line for a beat check. */
export const beatLine = (b: BeatCheck): string =>
  `${b.within === b.cuts ? '✓' : '?'} In the rendered file, ${b.within} of ${b.cuts} cuts sit within 3 frames of the music's beat (${b.bpm} BPM; worst miss ${b.worstFrames} frames).`;

/** Decode an exported file's audio: the channels and their rate, or null when the browser cannot. */
async function decodeAudio(blob: Blob): Promise<{ channels: Float32Array[]; sampleRate: number } | null> {
  try {
    const Ctx = (globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    const ctx = new Ctx();
    try {
      const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
      return { channels: Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)), sampleRate: buffer.sampleRate };
    } finally {
      void ctx.close();
    }
  } catch {
    return null;
  }
}

/** Measure an exported film's sound and, when it has music and cuts, its cuts against the beat. */
export async function measureRenderedFilm(blob: Blob, opts: { cutSec?: readonly number[]; fps?: number; offsetFrames?: number } = {}): Promise<{ stats: AudioStats; beat: BeatCheck | null } | null> {
  const audio = await decodeAudio(blob);
  if (!audio) return null;
  const stats = audioStats(audio.channels, audio.sampleRate);
  let beat: BeatCheck | null = null;
  if (opts.cutSec?.length) {
    const n = Math.min(audio.channels.reduce((m, c) => Math.max(m, c.length), 0), audio.sampleRate * 90);
    const mono = new Float32Array(n);
    for (const ch of audio.channels) for (let i = 0; i < Math.min(n, ch.length); i++) mono[i] += ch[i] / audio.channels.length;
    beat = beatCheck(mono, audio.sampleRate, opts.cutSec, opts.fps ?? 30, opts.offsetFrames ?? 0);
  }
  return { stats, beat };
}

/** Decode the audio of an exported MP4 and measure it. Null when the browser cannot (no audio track, no AudioContext). */
export async function measureRenderedAudio(blob: Blob): Promise<AudioStats | null> {
  return (await measureRenderedFilm(blob))?.stats ?? null;
}
