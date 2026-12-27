import type { VideoDemo } from '@/data/types';

export const RELATED_LIMIT = 6;

const SHAPES: Array<[string, number]> = [
  ['16:9', 16 / 9], ['9:16', 9 / 16], ['1:1', 1], ['4:5', 4 / 5], ['5:4', 5 / 4],
  ['4:3', 4 / 3], ['3:4', 3 / 4], ['3:2', 3 / 2], ['2:3', 2 / 3], ['21:9', 21 / 9],
];
const SHAPE_TOLERANCE = 0.05; // within 5% of a common shape counts as that shape

/**
 * Display label for a demo's "w:h" aspect string. Demo data holds the clip's reduced pixel ratio
 * (427:240, 92:39, 40:17), which reads as noise; show the nearest common shape (16:9, 21:9, ...)
 * and keep the raw string only when nothing is close.
 */
export function aspectLabel(aspectRatio?: string | null): string {
  const raw = String(aspectRatio ?? '').trim();
  const m = /^(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)$/.exec(raw);
  if (!m) return raw;
  const ratio = Number(m[1]) / Number(m[2]);
  if (!(ratio > 0) || !Number.isFinite(ratio)) return raw;
  // The nearest shape is picked by log distance (symmetric for wide and tall); it is accepted only
  // when the ratio is within 5% of that shape, measured relative to the shape.
  let best = SHAPES[0];
  for (const s of SHAPES) if (Math.abs(Math.log(s[1] / ratio)) < Math.abs(Math.log(best[1] / ratio))) best = s;
  return Math.abs(ratio - best[1]) / best[1] <= SHAPE_TOLERANCE ? best[0] : raw;
}

const keyOf = (d: VideoDemo) => `${d.sourceRepo}|${d.slug}`;

/**
 * Closest demos first: shared tags, then same category, then same source. If that leaves fewer than
 * RELATED_LIMIT, the rest are filled with demos of the same aspect ratio, so the list is never empty
 * for a demo that has any playable neighbour. Never the demo itself, never a demo without a video.
 */
export function pickRelatedDemos(demo: VideoDemo, all: VideoDemo[], limit = RELATED_LIMIT): VideoDemo[] {
  const mine = new Set((demo.tags || []).map((t) => t.toLowerCase()));
  const candidates = all.filter((d) => d.slug !== demo.slug && d.videoSrc);
  const scored = candidates
    .map((d) => {
      const shared = (d.tags || []).filter((t) => mine.has(t.toLowerCase())).length;
      const score = shared * 10 + (d.category === demo.category ? 3 : 0) + (d.sourceRepo === demo.sourceRepo ? 1 : 0);
      return { d, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.d);
  const sameShape = candidates.filter((d) => d.aspectRatio && aspectLabel(d.aspectRatio) === aspectLabel(demo.aspectRatio));
  const unique = Array.from(new Map([...scored, ...sameShape].map((d) => [keyOf(d), d])).values());
  return unique.slice(0, limit);
}
