/**
 * Stock B-roll: short Pexels clips cut in between the site's own shots.
 *
 * The product's real pages lead the film (upstream video-shotcraft builds every shot from the product
 * itself), so B-roll stays a seasoning: at most one 2–3 s cutaway per 15 s of film, never the opening or
 * closing scene, never two in a row, and never in place of a scene that shows the site. The clips are found
 * on the server (app/api/motion-studio/broll) with the app's own Pexels key and copied into storage, so the
 * player, the in-browser export and the Remotion project all read one address.
 */
import { PLAN_LIMITS, type DirectorPlan, type DirectorScene } from './directorPlan';
import type { BusinessKind, ProductBrief } from './productBrief';
import { isNameLabel } from './givenNames';
import { resolveMotionTemplate } from '@/data/motionRecipeCatalog';

export const BROLL_ID = 'brand/broll';
export const BROLL_SEC = 2.5;
/** One cutaway per this many seconds of film. */
export const BROLL_EVERY_SEC = 15;

export interface BrollClip {
  /** The search words that found it. */
  query: string;
  /** Which result of that search (Swap asks for the next one). */
  pick: number;
  url: string;
  poster: string;
  durationSec: number;
  pexelsId: number;
  credit: { author: string; pexelsUrl: string };
}

const KIND_QUERIES: Record<BusinessKind, string[]> = {
  software: ['team working on laptops', 'developer typing code', 'office meeting screen'],
  services: ['team meeting office', 'customer support headset', 'business handshake'],
  'real-estate': ['modern house exterior', 'city aerial view', 'bright home interior'],
  restaurant: ['chef cooking kitchen', 'restaurant dining table', 'coffee pouring'],
  fitness: ['gym workout', 'running outdoors', 'yoga class'],
  retail: ['shopping bags', 'store shelves products', 'online shopping laptop'],
  health: ['doctor talking patient', 'medical clinic', 'healthy lifestyle'],
  education: ['students classroom', 'studying on laptop', 'graduation'],
  creative: ['designer sketching', 'photo studio', 'creative team brainstorm'],
  unknown: ['city timelapse', 'team collaboration', 'technology abstract'],
};

/** Words that switch B-roll off for this film. */
const NO_STOCK = /\b(?:no|without|skip|don'?t (?:use|add|want)|avoid)\s+(?:any\s+)?(?:stock(?:\s+(?:footage|video|clips?))?|b[- ]?roll)\b/i;
export const wantsNoBroll = (prompt: string): boolean => NO_STOCK.test(prompt);

/** Search words for this business, best first: the brief's own evidence (never a person's name), then the kind's usual scenes. */
export function brollQueries(brief: Pick<ProductBrief, 'kind' | 'kindEvidence'>): string[] {
  const own = (brief.kindEvidence ?? [])
    .map((w) => w.trim().toLowerCase())
    .filter((w) => /^[a-z][a-z0-9 &-]{2,40}$/.test(w) && w.split(/\s+/).length <= 3 && !isNameLabel(w));
  const generic = KIND_QUERIES[brief.kind] ?? KIND_QUERIES.unknown;
  const first = own[0] ? [`${own[0]} ${brief.kind === 'services' || brief.kind === 'software' ? 'office' : 'people'}`] : [];
  return [...new Set([...first, ...generic])].slice(0, 4);
}

/** The shortest a scene may become to make room for a cutaway: a recipe keeps its whole tuned motion, our own scenes their reading time. */
const BRAND_MIN_SEC: Record<string, number> = { 'brand/url-scan': 3.5, 'brand/hub': 3, 'brand/feature-zoom': 2.5, 'brand/people-gallery': 2.5, 'brand/logo-reveal': 3 };
export function minSceneSec(s: DirectorScene): number {
  if (s.kind === 'title') return 1.8;
  if (s.recipeId === BROLL_ID) return s.durationSec;
  if (s.recipeId in BRAND_MIN_SEC) return BRAND_MIN_SEC[s.recipeId];
  const t = resolveMotionTemplate(s.recipeId);
  return t ? Math.max(PLAN_LIMITS.minSceneSec, t.durationSec) : s.durationSec;
}

/**
 * Takes `need` seconds from the scenes' slack (what each has above `minSceneSec`), in proportion, so a
 * cutaway can go in without the film growing or any recipe being cut short. Returns null when the slack
 * (plus `toleranceSec` of extra length) is not enough.
 */
export function makeRoom(scenes: DirectorScene[], need: number, toleranceSec = 1): DirectorScene[] | null {
  const slack = scenes.map((s) => Math.max(0, s.durationSec - minSceneSec(s)));
  const total = slack.reduce((n, x) => n + x, 0);
  if (total + toleranceSec < need) return null;
  const take = Math.min(need, total);
  return scenes.map((s, i) => (total > 0 ? { ...s, durationSec: Math.round((s.durationSec - (take * slack[i]) / total) * 100) / 100 } : s));
}

/** How many B-roll scenes a film of this length may have. */
export const brollAllowance = (filmSec: number): number => Math.floor(Math.max(0, filmSec) / BROLL_EVERY_SEC);

export const isBroll = (s: DirectorScene | undefined): boolean => Boolean(s && s.kind === 'shot' && s.recipeId === BROLL_ID);

const brollScene = (query: string, caption = ''): DirectorScene => ({
  kind: 'shot',
  recipeId: BROLL_ID,
  durationSec: BROLL_SEC,
  headline: '',
  caption: caption.slice(0, PLAN_LIMITS.captionChars),
  transition: 'cut',
  feature: 'Stock cutaway',
  action: 'a short stock clip between the site\'s shots',
  asset: query.slice(0, 100),
});

/**
 * Puts the film's B-roll in place, by the rules above. B-roll the director already chose keeps its
 * search words (its `asset`) when it sits in an allowed place; extra or misplaced ones are removed.
 * Then, up to the allowance, cutaways are inserted between two scenes that are not B-roll, spread
 * through the middle of the film. Off (`enabled: false`) removes every B-roll scene. With `fitted`, the
 * film keeps its length: a cutaway goes in only when the other scenes can spare its seconds.
 */
export function placeBroll(plan: DirectorPlan, opts: { enabled: boolean; queries: readonly string[]; filmSec: number; /** The lengths are already fitted: each cutaway's seconds come from the other scenes' slack (makeRoom), or it is not added. */ fitted?: boolean }): DirectorPlan {
  let scenes = plan.scenes.filter((s, i, all) => {
    if (!isBroll(s)) return true;
    if (!opts.enabled) return false;
    return i > 0 && i < all.length - 1 && !isBroll(all[i - 1]);
  });
  const allowed = opts.enabled ? brollAllowance(opts.filmSec) : 0;
  // Over the allowance: drop the later ones.
  let seen = 0;
  scenes = scenes.filter((s) => !isBroll(s) || ++seen <= allowed);
  const have = scenes.filter(isBroll).length;
  const used = new Set(scenes.filter(isBroll).map((s) => s.asset ?? ''));
  const queries = opts.queries.filter((q) => !used.has(q));
  for (let n = have, q = 0; n < allowed && scenes.length < PLAN_LIMITS.maxScenes && q < queries.length; n++, q++) {
    // Gaps between two non-B-roll scenes, never before the first or after the last scene.
    const gaps: number[] = [];
    for (let i = 1; i < scenes.length; i++) if (!isBroll(scenes[i - 1]) && !isBroll(scenes[i])) gaps.push(i);
    if (!gaps.length) break;
    // Spread them: the k-th of `allowed` cutaways goes nearest (k+1)/(allowed+1) of the way through.
    const want = ((n + 1) / (allowed + 1)) * scenes.length;
    const at = gaps.reduce((best, g) => (Math.abs(g - want) < Math.abs(best - want) ? g : best), gaps[0]);
    if (opts.fitted) {
      const roomy = makeRoom(scenes, BROLL_SEC);
      if (!roomy) break;
      scenes = roomy;
    }
    scenes.splice(at, 0, brollScene(queries[q]));
  }
  return { ...plan, scenes };
}

/** Takes a B-roll scene out and gives its seconds to the scenes either side (their holds grow; nothing is sped up). */
export function removeBroll(plan: DirectorPlan, index: number): DirectorPlan {
  const s = plan.scenes[index];
  if (!isBroll(s)) return plan;
  const scenes = plan.scenes.filter((_, i) => i !== index).map((x) => ({ ...x }));
  const before = scenes[index - 1];
  const after = scenes[index];
  const share = s.durationSec / (before && after ? 2 : 1);
  if (before) before.durationSec = Math.round((before.durationSec + share) * 100) / 100;
  if (after) after.durationSec = Math.round((after.durationSec + share) * 100) / 100;
  return { ...plan, scenes };
}

export type BrollFetcher = (query: string, pick: number) => Promise<BrollClip | null>;

/**
 * Finds a clip for every B-roll scene that has none yet. A scene whose search finds nothing (or whose
 * request fails) is replaced by a scene of the site's own page when there is a captured page, else
 * removed; `onFallback` hears about it once per scene.
 */
export async function fillBroll(
  plan: DirectorPlan,
  fetcher: BrollFetcher,
  opts: { sitePage: boolean; onFallback?: (query: string, why: string) => void },
): Promise<DirectorPlan> {
  const results = await Promise.all(
    plan.scenes.map(async (s) => {
      if (!isBroll(s) || s.broll?.url) return s.broll ?? null;
      const query = s.asset || 'team collaboration';
      try {
        const clip = await fetcher(query, 0);
        if (!clip) opts.onFallback?.(query, 'no suitable clip found');
        return clip;
      } catch (error) {
        opts.onFallback?.(query, error instanceof Error ? error.message : 'request failed');
        return null;
      }
    }),
  );
  let out: DirectorPlan = { ...plan, scenes: plan.scenes.map((s, i) => (isBroll(s) && results[i] ? { ...s, broll: results[i] as BrollClip } : s)) };
  for (let i = out.scenes.length - 1; i >= 0; i--) {
    const s = out.scenes[i];
    if (!isBroll(s) || s.broll?.url) continue;
    if (opts.sitePage) {
      out = { ...out, scenes: out.scenes.map((x, j) => (j === i ? { ...x, recipeId: 'brand/feature-zoom', feature: x.caption || 'A closer look', action: 'slow push-in on the site\'s own page', asset: 'your page' } : x)) };
    } else {
      out = removeBroll(out, i);
    }
  }
  return out;
}

/** Swap: the next result of the same search. Returns the plan unchanged when there is no other clip. */
export async function swapBroll(plan: DirectorPlan, index: number, fetcher: BrollFetcher): Promise<DirectorPlan> {
  const s = plan.scenes[index];
  if (!isBroll(s)) return plan;
  const query = s.broll?.query || s.asset || 'team collaboration';
  const clip = await fetcher(query, (s.broll?.pick ?? 0) + 1);
  if (!clip) return plan;
  return { ...plan, scenes: plan.scenes.map((x, i) => (i === index ? { ...x, broll: clip } : x)) };
}

/** The credits for the stock clips a film uses (Pexels does not require them; the film notes and the project README list them). */
export function brollCredits(plan: DirectorPlan): string[] {
  const seen = new Set<number>();
  const lines: string[] = [];
  for (const s of plan.scenes) {
    const c = s.broll;
    if (!isBroll(s) || !c?.url || seen.has(c.pexelsId)) continue;
    seen.add(c.pexelsId);
    lines.push(`Stock video by ${c.credit.author || 'a Pexels contributor'} on Pexels: ${c.credit.pexelsUrl}`);
  }
  return lines;
}

/** Keeps only a well-formed clip record (plans come back from storage and from the model). */
export function cleanBrollClip(v: unknown): BrollClip | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const credit = (o.credit && typeof o.credit === 'object' ? o.credit : {}) as Record<string, unknown>;
  const str = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max) : '');
  const url = str(o.url, 600);
  if (!/^https:\/\//.test(url)) return undefined;
  return {
    query: str(o.query, 100),
    pick: typeof o.pick === 'number' && Number.isFinite(o.pick) ? Math.max(0, Math.floor(o.pick)) : 0,
    url,
    poster: /^https:\/\//.test(str(o.poster, 600)) ? str(o.poster, 600) : '',
    durationSec: typeof o.durationSec === 'number' && Number.isFinite(o.durationSec) ? o.durationSec : BROLL_SEC,
    pexelsId: typeof o.pexelsId === 'number' && Number.isFinite(o.pexelsId) ? o.pexelsId : 0,
    credit: { author: str(credit.author, 80), pexelsUrl: /^https:\/\/(?:www\.)?pexels\.com\//.test(str(credit.pexelsUrl, 300)) ? str(credit.pexelsUrl, 300) : 'https://www.pexels.com' },
  };
}
