import { describe, expect, it } from 'vitest';
import { MOTION_TEMPLATES } from '@/data/motionRecipeCatalog';
import { reviewSceneFixes } from '../lib/sceneFixes';
import type { DirectorPlan, MappingRow } from '../lib/directorPlan';
import type { FinalReviewItem } from '../lib/finalReview';

const id = (name: string) => MOTION_TEMPLATES.find((t) => t.componentName === name)!.id;
const shot = (recipeId: string, feature = '') => ({ kind: 'shot' as const, recipeId, durationSec: 4, headline: '', caption: '', transition: 'cut' as const, feature });
const title = () => ({ kind: 'title' as const, recipeId: '', durationSec: 3, headline: 'Acme', caption: '', transition: 'cut' as const });
const plan = (scenes: DirectorPlan['scenes']): DirectorPlan => ({ title: 'Acme', summary: '', palette: { background: '#fff', text: '#111', accent: '#c00' }, scenes });
const fail = (id: string, text: string): FinalReviewItem => ({ id, ok: false, seconds: [3], text, stage: '3' });

const rows: MappingRow[] = [
  { feature: 'Lots of content', firstShot: id('DeckDealFlyin'), altShot: id('ChangelogScrollBrake'), expresses: 'volume', pageState: 'services page' },
  { feature: 'Proof', firstShot: id('RowEmbed'), altShot: '', expresses: 'trust', pageState: 'testimonials' },
];

describe('review loop: scenes swapped from the feature → shot map', () => {
  it('a mapped feature with no scene gets its card in a free scene', () => {
    const p = plan([title(), shot(id('ListStackPress')), shot(id('RowEmbed'), 'Proof'), title()]);
    const out = reviewSceneFixes(p, rows, []);
    expect(out.touched).toEqual([1]);
    expect(out.plan.scenes[1].recipeId).toBe(id('DeckDealFlyin'));
    expect(out.plan.scenes[1].feature).toBe('Lots of content');
    expect(out.notes[0]).toMatch(/"Lots of content" had no shot: scene 2/);
  });

  it('takes the fallback card when the first choice breaks a shot-card rule (a light look in a dark film)', () => {
    const p = plan([title(), shot(id('DeckDealFlyin'), 'Other'), shot(id('ListStackPress')), shot(id('RowEmbed'), 'Proof'), title()]);
    const map: MappingRow[] = [{ feature: 'Volume', firstShot: id('PageWaterfallWall'), altShot: id('ChangelogScrollBrake'), expresses: '', pageState: '' }, rows[1]];
    const out = reviewSceneFixes(p, map, []);
    expect(out.touched).toHaveLength(1);
    expect(out.plan.scenes[out.touched[0]].recipeId).toBe(id('ChangelogScrollBrake'));
    expect(out.plan.scenes.some((s) => s.recipeId === id('PageWaterfallWall'))).toBe(false);
    expect(out.notes[0]).toMatch(/fallback card/);
  });

  it('the second use of a card is swapped to a card the film does not use yet', () => {
    const p = plan([title(), shot(id('DeckDealFlyin'), 'Lots of content'), shot(id('RowEmbed'), 'Proof'), shot(id('DeckDealFlyin'), 'Lots of content'), title()]);
    const out = reviewSceneFixes(p, rows, []);
    expect(out.touched).toEqual([3]);
    expect(out.plan.scenes[1].recipeId).toBe(id('DeckDealFlyin'));
    expect(out.plan.scenes[3].recipeId).toBe(id('ChangelogScrollBrake'));
    expect(out.notes[0]).toMatch(/^Scene 4 repeated/);
  });

  it('a feature the reviewer found unclear gets its other card', () => {
    const p = plan([title(), shot(id('DeckDealFlyin'), 'Lots of content'), shot(id('RowEmbed'), 'Proof'), title()]);
    const out = reviewSceneFixes(p, rows, [fail('F1', 'Lots of content is not clearly shown at 4 s.')]);
    expect(out.touched).toEqual([1]);
    expect(out.plan.scenes[1].recipeId).toBe(id('ChangelogScrollBrake'));
  });

  it('nothing fails: nothing to rebuild, and the plan is the same object', () => {
    const p = plan([title(), shot(id('DeckDealFlyin'), 'Lots of content'), shot(id('RowEmbed'), 'Proof'), title()]);
    const out = reviewSceneFixes(p, rows, [{ ...fail('S1', 'fine'), ok: true }]);
    expect(out.touched).toEqual([]);
    expect(out.plan).toBe(p);
  });

  it("never swaps a card the person picked, and no map means no change", () => {
    const p = plan([title(), shot(id('DeckDealFlyin')), shot(id('DeckDealFlyin')), title()]);
    expect(reviewSceneFixes(p, rows, [], { keep: new Set([id('DeckDealFlyin')]) }).touched).toEqual([]);
    expect(reviewSceneFixes(p, null, []).touched).toEqual([]);
  });
});
