import type { VideoDemo } from '@/data/types';

export const RELATED_LIMIT = 6;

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
  const sameShape = candidates.filter((d) => d.aspectRatio && d.aspectRatio === demo.aspectRatio);
  const unique = Array.from(new Map([...scored, ...sameShape].map((d) => [keyOf(d), d])).values());
  return unique.slice(0, limit);
}
