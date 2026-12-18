/**
 * Stage 7 → stage 3 loop-back (upstream final-review 7.3–7.4): after the independent review, the
 * built film's storyboard is checked again for F1 (every mapped feature has a shot) and for a
 * technique that leads twice, and the reviewer's own F1 failures are read too. What fails is fixed
 * by swapping cards from the feature → shot map:
 *
 * - a feature with no scene gets its first-choice card (or its fallback if the first one is already
 *   in the film) in a scene that shows no mapped feature;
 * - the second use of a card is swapped to a card of the map that the film does not use yet;
 * - a feature the reviewer says is not clearly shown gets its other card in the scene that shows it.
 *
 * Every swap must keep the shot-card rules (caps, exclusions, look family). The result is the scenes
 * to rebuild; the caller rebuilds them once and the film then needs a new review.
 */
import type { DirectorPlan, DirectorScene, MappingRow } from './directorPlan';
import { isBrandScene } from './directorPlan';
import type { FinalReviewItem } from './finalReview';
import { filmRuleViolations, type Polarity } from './shotRules';

export interface SceneFixes {
  plan: DirectorPlan;
  /** Scene indexes whose card changed. Empty: nothing to rebuild. */
  touched: number[];
  /** One line per swap, for the chat. */
  notes: string[];
}

const isRecipeShot = (s: DirectorScene) => s.kind === 'shot' && Boolean(s.recipeId) && !isBrandScene(s.recipeId);

const shows = (scene: DirectorScene, row: MappingRow): boolean => {
  if (scene.recipeId && (scene.recipeId === row.firstShot || scene.recipeId === row.altShot)) return true;
  const f = row.feature.toLowerCase().trim();
  return Boolean(f && scene.feature && scene.feature.toLowerCase().includes(f));
};

export function reviewSceneFixes(
  plan: DirectorPlan,
  mapping: readonly MappingRow[] | null | undefined,
  review: readonly FinalReviewItem[],
  opts: { keep?: ReadonlySet<string>; ground?: Polarity | null } = {},
): SceneFixes {
  const rows = (mapping ?? []).filter((r) => r.feature.trim() && (r.firstShot || r.altShot));
  const keep = opts.keep ?? new Set<string>();
  let scenes = plan.scenes.map((s) => ({ ...s }));
  const touched = new Set<number>();
  const notes: string[] = [];
  const used = () => new Set(scenes.filter(isRecipeShot).map((s) => s.recipeId));
  const mapped = new Set(rows.flatMap((r) => [r.firstShot, r.altShot]).filter(Boolean));
  // A swap is taken only when it breaks no shot-card rule at that scene.
  const trySwap = (at: number, card: string, row: MappingRow | null): boolean => {
    const trial = scenes.map((s, i) => (i === at ? { ...s, recipeId: card, ...(row ? { feature: row.feature, asset: row.pageState || s.asset } : {}) } : s));
    if (filmRuleViolations(trial, keep, opts.ground).some((v) => v.index === at)) return false;
    scenes = trial;
    touched.add(at);
    return true;
  };
  // A scene a swap may take: a recipe shot in the middle of the film that the person did not pick and no feature needs.
  const freeSlots = () => scenes.map((s, i) => i).filter((i) => i > 0 && i < scenes.length - 1 && !touched.has(i) && isRecipeShot(scenes[i]) && !keep.has(scenes[i].recipeId) && !rows.some((r) => shows(scenes[i], r)));

  // 1. F1 on the built film: a mapped feature with no scene gets its card.
  for (const row of rows) {
    if (scenes.some((s) => shows(s, row))) continue;
    const inFilm = used();
    const cards = [row.firstShot, row.altShot].filter((c) => c && !inFilm.has(c));
    const done = cards.some((card) => freeSlots().some((slot) => {
      if (!trySwap(slot, card, row)) return false;
      notes.push(`"${row.feature}" had no shot: scene ${slot + 1} now uses its ${card === row.firstShot ? 'first-choice' : 'fallback'} card.`);
      return true;
    }));
    if (!done) notes.push(`"${row.feature}" has no shot and no free scene could take one of its cards.`);
  }

  // 2. A technique that leads twice: the second use takes a card of the map the film does not use yet.
  const seen = new Set<string>();
  scenes.forEach((s, i) => {
    if (!isRecipeShot(s) || keep.has(s.recipeId)) return;
    if (!seen.has(s.recipeId)) { seen.add(s.recipeId); return; }
    const inFilm = used();
    const own = rows.find((r) => shows(s, r));
    const cards = [...(own ? [own.altShot, own.firstShot] : []), ...rows.flatMap((r) => [r.firstShot, r.altShot])].filter((c, k, all) => c && !inFilm.has(c) && all.indexOf(c) === k);
    const was = s.recipeId;
    const card = cards.find((c) => trySwap(i, c, own ?? rows.find((r) => r.firstShot === c || r.altShot === c) ?? null));
    if (card) notes.push(`Scene ${i + 1} repeated ${was}: it now uses ${card}.`);
  });

  // 3. The reviewer's F1: a feature it names as not clearly shown gets its other card where it is shown.
  for (const item of review) {
    if (item.ok || !/^F1\b/i.test(item.id)) continue;
    const text = item.text.toLowerCase();
    for (const row of rows) {
      if (!text.includes(row.feature.toLowerCase().trim())) continue;
      const at = scenes.findIndex((s, i) => !touched.has(i) && isRecipeShot(s) && !keep.has(s.recipeId) && shows(s, row));
      if (at < 0) continue;
      const other = scenes[at].recipeId === row.firstShot ? row.altShot : row.firstShot;
      if (!other || other === scenes[at].recipeId || used().has(other) || !mapped.has(other)) continue;
      if (trySwap(at, other, row)) notes.push(`The reviewer found "${row.feature}" unclear: scene ${at + 1} now uses its ${other === row.firstShot ? 'first-choice' : 'fallback'} card.`);
    }
  }

  const list = [...touched].sort((a, b) => a - b);
  return { plan: list.length ? { ...plan, scenes } : plan, touched: list, notes };
}
