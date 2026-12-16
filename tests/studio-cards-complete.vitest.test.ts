import { describe, expect, it } from 'vitest';
import guides from '@/data/studioSteps.json';

type Card = { id: string; name: string; definition: string; whyToUse: string; inputRequired: string; restrictions: string; steps: string[]; tip?: string; screenshot?: string };
type Guide = { name: string; slug: string; shortDescription: string; howToSteps: string[]; features: Card[] };
const all = Object.entries(guides as unknown as Record<string, Guide>);
const filled = (v: unknown) => typeof v === 'string' && v.trim().length > 0;

// The two Agent SDR limits are not documented anywhere in this repo (the screens are inside the embedded app), so they are left empty on purpose.
const NO_DOCUMENTED_LIMIT = new Set(['agentsdr / Analytics', 'agentsdr / Do Not Contact']);

describe('every studio guide card is complete', () => {
  it('has all 31 entries, each with a description, how-to steps and a page to link to', () => {
    expect(all).toHaveLength(31);
    for (const [id, g] of all) {
      expect(filled(g.shortDescription), id).toBe(true);
      expect(g.howToSteps.length, id).toBeGreaterThan(2);
      expect(filled(g.slug), id).toBe(true);
    }
  });

  it('every card says what it is, why to use it, what you need, the steps and a tip', () => {
    for (const [id, g] of all) for (const c of g.features) {
      const at = `${id} / ${c.name}`;
      expect(filled(c.definition), `${at}: what it is`).toBe(true);
      expect(filled(c.whyToUse), `${at}: why to use it`).toBe(true);
      expect(filled(c.inputRequired), `${at}: what you need`).toBe(true);
      expect(c.steps.length, `${at}: steps`).toBeGreaterThan(0);
      expect(filled(c.tip), `${at}: tip`).toBe(true);
    }
  });

  it('every card lists its limits, except the Agent SDR ones that are not documented', () => {
    const missing = all.flatMap(([id, g]) => g.features.filter((c) => !filled(c.restrictions)).map((c) => `${id} / ${c.name}`));
    expect(missing.sort()).toEqual([...NO_DOCUMENTED_LIMIT].sort());
  });

  it('every card has an image except in the embedded Agent SDR app, which has no screenshot or video frame', () => {
    const missing = all.filter(([, g]) => g.features.some((c) => !filled(c.screenshot))).map(([id]) => id);
    expect(missing).toEqual(['agentsdr']);
  });

  it('documents the controls of every studio, not only a few headline features', () => {
    const thin = all.filter(([, g]) => g.features.length < 12).map(([id, g]) => `${id}:${g.features.length}`);
    expect(thin).toEqual([]);
  });

  it('keeps card names unique inside each studio', () => {
    for (const [id, g] of all) {
      const names = g.features.map((c) => c.name.toLowerCase());
      expect(names.length, id).toBe(new Set(names).size);
    }
  });

  it('names no other repository or product ("remix" alone is fine: Audio Studio has a real Remix music feature)', () => {
    for (const [id, g] of all) for (const c of g.features) {
      for (const field of [c.whyToUse, c.inputRequired, c.restrictions, c.tip ?? ''] as string[]) {
        expect(field, `${id} / ${c.name}`).not.toMatch(/remix-new-editor|openmontage/i);
      }
    }
  });
});
