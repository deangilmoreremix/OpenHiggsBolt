// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { validateDirections, type DirectorPlan } from '../lib/directorPlan';
import { storyboardStyleframeProject, styleframeProject } from '../lib/styleframes';
import { CARDS } from '../cards/registry';
import { MOTION_TEMPLATES, motionCardId } from '@/data/motionRecipeCatalog';
import type { SiteCapture } from '../lib/directorClient';

const dir = (palette: unknown) => ({ name: 'Clean', claim: 'Quiet', keywords: ['a'], look: 'l', motion: 'm', why: 'w', tradeoff: 't', palette });

describe('direction palettes', () => {
  it('keeps a palette of three hex colours and drops anything else', () => {
    const ok = validateDirections({ directions: [dir({ background: '#101820', text: '#f5f5f5', accent: '#ff6b35' })], recommended: 0 });
    expect(ok.directions[0].palette).toEqual({ background: '#101820', text: '#f5f5f5', accent: '#ff6b35' });
    for (const bad of [undefined, { background: 'blue', text: '#fff', accent: '#ff6b35' }, { background: '#101820', text: '#f5f5f5' }, 'x']) {
      expect(validateDirections({ directions: [dir(bad)], recommended: 0 }).directions[0].palette).toBeUndefined();
    }
  });
});

describe('styleframes', () => {
  const capture = { url: 'https://acme.io/', title: 'Acme', page: { url: 'https://img/p.png', width: 1920, height: 3000 }, crops: [], brand: { background: null, text: null, accent: null, fontFamily: null }, content: { headline: 'Ship faster', nav: ['A', 'B'], ctas: ['Try it'] }, transient: false } as unknown as SiteCapture;

  it('is a two-scene film (the site in the hub, then the closing logo) in the direction\'s colours, with a frame inside each scene', () => {
    const { project, frames } = styleframeProject({ background: '#101820', text: '#f5f5f5', accent: '#ff6b35' }, 'Acme', capture);
    const shots = project.tracks.flatMap((t) => t.clips).filter((c) => c.cardId.startsWith('brand-'));
    expect(shots.map((c) => c.cardId)).toEqual(['brand-hub', 'brand-logo-reveal']);
    expect(project.tracks.flatMap((t) => t.clips).find((c) => c.cardId === 'brand-hub')!.props.bg).toBe('#101820');
    expect(frames).toHaveLength(2);
    expect(frames[0]).toBeGreaterThan(shots[0].start);
    expect(frames[0]).toBeLessThan(shots[0].start + shots[0].duration);
    expect(frames[1]).toBeGreaterThan(shots[1].start);
    expect(frames[1]).toBeLessThan(shots[1].start + shots[1].duration);
  });

  it('works with no site too', () => {
    expect(styleframeProject({ background: '#fff', text: '#000', accent: '#00f' }, 'Idea', null).frames).toHaveLength(2);
  });
});

describe('storyboard styleframes (upstream 1.4: frames of the film itself)', () => {
  const capture = { url: 'https://acme.io/', title: 'Acme', page: { url: 'https://img/p.png', width: 1920, height: 3000 }, crops: ['https://img/card1.png', 'https://img/card2.png'], images: ['https://img/photo.png'], brand: { background: null, text: null, accent: null, fontFamily: null }, content: { headline: 'Ship faster', nav: ['A', 'B'], ctas: ['Try it'], headings: ['One', 'Two'] }, transient: false } as unknown as SiteCapture;
  const palette = { background: '#101820', text: '#f5f5f5', accent: '#ff6b35' };
  const recipes = MOTION_TEMPLATES.filter((t) => CARDS[motionCardId(t)]).slice(0, 4);
  const shot = (recipeId: string) => ({ kind: 'shot' as const, recipeId, durationSec: 3, headline: 'Line', caption: '', transition: 'wipe' as const });

  it("takes a still from the middle of each of the storyboard's first three recipe shots, skipping brand scenes and titles", () => {
    const plan: DirectorPlan = { title: 'Acme', summary: '', palette, scenes: [shot('brand/url-scan'), shot(recipes[0].id), { ...shot(''), kind: 'title' }, shot(recipes[1].id), shot(recipes[2].id), shot(recipes[3].id), shot('brand/logo-reveal')] };
    const built = storyboardStyleframeProject(plan, capture)!;
    expect(built.frames).toHaveLength(3);
    expect(built.labels).toEqual([recipes[0].nameEn, recipes[1].nameEn, recipes[2].nameEn]);
    const clips = built.project.tracks.flatMap((t) => t.clips);
    expect(clips.some((c) => c.cardId.startsWith('brand-url') || c.cardId === 'inkpress-title-card' && c.start === 0)).toBe(false);
    for (const [k, f] of built.frames.entries()) {
      const c = clips.find((x) => x.cardId === motionCardId(recipes[k]))!;
      expect(f).toBeGreaterThan(c.start);
      expect(f).toBeLessThan(c.start + c.duration);
    }
    // The shots draw the site's own pictures, not samples.
    const props = JSON.stringify(clips.filter((c) => recipes.some((r) => motionCardId(r) === c.cardId)).map((c) => c.props));
    expect(props).toMatch(/https:\/\/img\/(p|card1|card2|photo)\.png/);
  });

  it('gives nothing for a storyboard without recipe shots (the direction stills are used instead)', () => {
    const plan: DirectorPlan = { title: 'Acme', summary: '', palette, scenes: [shot('brand/url-scan'), shot('brand/hub'), shot('brand/logo-reveal')] };
    expect(storyboardStyleframeProject(plan, capture)).toBeNull();
  });
});
