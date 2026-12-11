/**
 * The film's motion voice (lib/motionPreset, upstream stage 1.3) applied to the scenes the product draws
 * itself: brand scenes, the title card and the generic seams. Recipes keep their own tuned timing (upstream
 * 5.2: a recipe's pitfalls are never traded for the voice). With no voice set, every value here is exactly
 * what those cards used before, so saved projects render unchanged.
 */
import { Easing, interpolate } from "remotion";
import { bezier } from "../lib/seams";
import { MOTION_PRESETS, type MotionPresetId } from "../lib/motionPreset";

export interface MotionTokens {
  /** Entrance easing (0..1 in, may overshoot 1 out for a bouncy voice). */
  ease: (t: number) => number;
  /** Entrance lengths are multiplied by this (a calm voice moves slower, a bold one faster). */
  scale: number;
  /** Peak scale overshoot of things that pop in (1 = none). */
  overshoot: number;
  /** The in-out curve of the generic seams (wipe, push, iris, line, dip, leak, barn, portal). */
  seamEase: (t: number) => number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** The entrance length the brand scenes were tuned at, in the preset table's terms. */
const BASE_MAIN_FRAMES = 26;

const DEFAULT: MotionTokens = {
  ease: Easing.bezier(0.2, 0.75, 0.3, 1),
  scale: 1,
  overshoot: 1,
  seamEase: (t) => bezier(0.65, 0, 0.35, 1, clamp01(t)),
};

/** In-out seam curves per voice: steady and calm voices glide, bold snaps, playful overshoots a touch. */
const SEAM_CURVES: Record<MotionPresetId, [number, number, number, number]> = {
  trust: [0.5, 0, 0.5, 1],
  premium: [0.45, 0, 0.55, 1],
  bold: [0.85, 0, 0.15, 1],
  playful: [0.68, -0.25, 0.32, 1.25],
  calm: [0.45, 0, 0.55, 1],
  friendly: [0.65, 0, 0.35, 1],
};

/** "bezier(a,b,c,d)" or a CSS keyword from the preset table, as an easing function. */
export function easingOf(spec: string): (t: number) => number {
  const m = /^bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)$/.exec(spec.trim());
  if (m) {
    const [a, b, c, d] = m.slice(1).map(Number);
    return (t) => bezier(a, b, c, d, clamp01(t));
  }
  if (spec === "ease-in-out") return (t) => bezier(0.42, 0, 0.58, 1, clamp01(t));
  return DEFAULT.ease;
}

const cache = new Map<string, MotionTokens>();
/** The tokens of a voice; an unknown or missing voice gives the cards' original values. */
export function motionTokens(id?: string | null): MotionTokens {
  const preset = id ? MOTION_PRESETS[id as MotionPresetId] : undefined;
  if (!preset) return DEFAULT;
  const hit = cache.get(preset.id);
  if (hit) return hit;
  const [a, b, c, d] = SEAM_CURVES[preset.id];
  const tokens: MotionTokens = {
    ease: easingOf(preset.easing),
    // Bounded so a scene still lands inside its hold: 0.75× to 1.6× of the tuned entrances.
    scale: Math.min(1.6, Math.max(0.75, preset.mainFrames / BASE_MAIN_FRAMES)),
    overshoot: preset.overshoot,
    seamEase: (t) => bezier(a, b, c, d, clamp01(t)),
  };
  cache.set(preset.id, tokens);
  return tokens;
}

/** Progress 0..1 of an entrance that starts at `from` and took `to - from` frames when the cards were tuned. */
export const riseWith = (tok: MotionTokens) => (frame: number, from: number, to = from + 14): number =>
  interpolate(frame, [from, from + Math.max(1, (to - from) * tok.scale)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: tok.ease });

/** A pop: progress t (0..1) bulged by the voice's overshoot in the middle (t itself when there is none). */
export const popWith = (tok: MotionTokens) => (t: number): number => t + (tok.overshoot - 1) * Math.sin(Math.PI * clamp01(t));
