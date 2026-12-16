// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { BROLL_ID, brollAllowance, brollCredits, brollQueries, fillBroll, isBroll, minSceneSec, placeBroll, removeBroll, swapBroll, wantsNoBroll, type BrollClip } from '../lib/broll';
import { BRAND_SCENES, buildCatalogBrief, validatePlan, type DirectorPlan, type DirectorScene } from '../lib/directorPlan';
import { planToProject } from '../lib/buildFilm';
import { fitNativeLengths } from '../lib/filmChat';
import { CARDS } from '../cards/registry';
import { MOTION_TEMPLATES } from '@/data/motionRecipeCatalog';

const palette = { background: '#101018', text: '#ffffff', accent: '#8b6bff' };
const scene = (recipeId: string, durationSec = 4, kind: 'shot' | 'title' = 'shot'): DirectorScene => ({ kind, recipeId, durationSec, headline: kind === 'title' ? 'Hello' : '', caption: '', transition: 'cut' });
const plan = (ids: string[]): DirectorPlan => ({ title: 't', summary: '', palette, scenes: ids.map((id) => scene(id)) });
const SITE = ['brand/url-scan', 'brand/hub', 'brand/feature-zoom', 'brand/feature-zoom', 'brand/people-gallery', 'brand/feature-zoom', 'brand/logo-reveal'];
const clip = (query: string, pick = 0, id = 100 + pick): BrollClip => ({ query, pick, url: `https://storage.test/${query.replace(/ /g, '-')}-${pick}.mp4`, poster: `https://images.pexels.com/${id}.jpeg`, durationSec: 8, pexelsId: id, credit: { author: `Author ${id}`, pexelsUrl: `https://www.pexels.com/video/${id}/` } });

const checkRules = (p: DirectorPlan) => {
  const s = p.scenes;
  expect(isBroll(s[0])).toBe(false);
  expect(isBroll(s[s.length - 1])).toBe(false);
  for (let i = 1; i < s.length; i++) expect(isBroll(s[i - 1]) && isBroll(s[i])).toBe(false);
};

describe('stock B-roll placement', () => {
  it('a 30 s film gets at most two cutaways, never first, last or back to back, and every site scene stays', () => {
    const out = placeBroll(plan(SITE), { enabled: true, queries: ['team meeting office', 'customer support headset', 'business handshake'], filmSec: 30 });
    expect(out.scenes.filter(isBroll)).toHaveLength(2);
    checkRules(out);
    expect(out.scenes.filter((s) => !isBroll(s)).map((s) => s.recipeId)).toEqual(SITE);
    expect(out.scenes.filter(isBroll).map((s) => s.asset)).toEqual(['team meeting office', 'customer support headset']);
  });

  it('the allowance is one per 15 s', () => {
    expect(brollAllowance(14)).toBe(0);
    expect(brollAllowance(30)).toBe(2);
    expect(brollAllowance(60)).toBe(4);
    expect(placeBroll(plan(SITE), { enabled: true, queries: ['a b', 'c d'], filmSec: 12 }).scenes.some(isBroll)).toBe(false);
  });

  it('turned off, or "no stock footage" in the prompt, removes every cutaway (the director\'s too)', () => {
    const withOne = plan(['brand/url-scan', BROLL_ID, 'brand/hub', 'brand/logo-reveal']);
    expect(placeBroll(withOne, { enabled: false, queries: ['x y'], filmSec: 30 }).scenes.some(isBroll)).toBe(false);
    expect(wantsNoBroll('make a promo, no stock footage please')).toBe(true);
    expect(wantsNoBroll("don't use b-roll")).toBe(true);
    expect(wantsNoBroll('create a 30 second video for https://www.connections.com/')).toBe(false);
  });

  it("the director's misplaced B-roll is removed: first, last and back-to-back", () => {
    const bad = plan([BROLL_ID, 'brand/url-scan', BROLL_ID, BROLL_ID, 'brand/hub', 'brand/logo-reveal', BROLL_ID]);
    const out = placeBroll(bad, { enabled: true, queries: [], filmSec: 30 });
    checkRules(out);
    expect(out.scenes.filter(isBroll)).toHaveLength(1);
  });

  it('search words come from the brief, never a person\'s name', () => {
    const q = brollQueries({ kind: 'services', kindEvidence: ['IT support', 'darren'] });
    expect(q[0]).toBe('it support office');
    expect(q.join(' ')).not.toMatch(/darren/);
    expect(brollQueries({ kind: 'restaurant', kindEvidence: [] })).toContain('chef cooking kitchen');
  });

  it('when the film is full, B-roll makes way before any site scene', () => {
    const placed = placeBroll(plan(SITE), { enabled: true, queries: ['a b', 'c d'], filmSec: 30 });
    const fitted = fitNativeLengths(placed, 14);
    expect(fitted.scenes.some(isBroll)).toBe(false);
  });

  it('is a listed brand scene the director may choose, drawn by the video card', () => {
    expect(BRAND_SCENES[BROLL_ID].cardId).toBe('clip-card');
    expect(CARDS['clip-card']).toBeTruthy();
    expect(buildCatalogBrief()).toContain('brand/broll | Stock B-roll | Brand scenes | 2-3s');
  });
});

describe('finding, swapping and removing clips', () => {
  const placed = () => placeBroll(plan(SITE), { enabled: true, queries: ['team meeting office', 'customer support headset'], filmSec: 30 });

  it('fills every cutaway with a clip and lists the credits', async () => {
    const fetcher = vi.fn(async (q: string, pick: number) => clip(q, pick));
    const out = await fillBroll(placed(), fetcher, { sitePage: true });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(out.scenes.filter(isBroll).every((s) => s.broll?.url)).toBe(true);
    expect(brollCredits(out)).toEqual(['Stock video by Author 100 on Pexels: https://www.pexels.com/video/100/']);
  });

  it('a search that finds nothing, or fails, becomes a scene of the site\'s own page (and is said once)', async () => {
    const said: string[] = [];
    const fetcher = vi.fn(async (q: string) => (q === 'team meeting office' ? null : Promise.reject(new Error('down'))));
    const out = await fillBroll(placed(), fetcher, { sitePage: true, onFallback: (q, why) => said.push(`${q}: ${why}`) });
    expect(out.scenes.some(isBroll)).toBe(false);
    expect(out.scenes.filter((s) => s.recipeId === 'brand/feature-zoom')).toHaveLength(5);
    expect(said).toEqual(['team meeting office: no suitable clip found', 'customer support headset: down']);
  });

  it('without a captured page a failed cutaway is removed and its time goes to its neighbours', async () => {
    const p = placed();
    const total = p.scenes.reduce((n, s) => n + s.durationSec, 0);
    const out = await fillBroll(p, async () => null, { sitePage: false });
    expect(out.scenes).toHaveLength(SITE.length);
    expect(out.scenes.reduce((n, s) => n + s.durationSec, 0)).toBeCloseTo(total, 1);
  });

  it('Swap asks for the next result of the same search; Remove gives the seconds back', async () => {
    const filled = await fillBroll(placed(), async (q, pick) => clip(q, pick), { sitePage: true });
    const at = filled.scenes.findIndex(isBroll);
    const swapped = await swapBroll(filled, at, async (q, pick) => clip(q, pick));
    expect(swapped.scenes[at].broll).toMatchObject({ query: 'team meeting office', pick: 1 });
    const total = swapped.scenes.reduce((n, s) => n + s.durationSec, 0);
    const removed = removeBroll(swapped, at);
    expect(removed.scenes).toHaveLength(swapped.scenes.length - 1);
    expect(removed.scenes.reduce((n, s) => n + s.durationSec, 0)).toBeCloseTo(total, 1);
  });

  it('a found clip survives validatePlan; a forged address does not', () => {
    const good = { ...scene(BROLL_ID), broll: clip('team meeting office') };
    const forged = { ...scene(BROLL_ID), broll: { ...clip('x y'), url: 'javascript:alert(1)' } };
    const v = validatePlan({ title: 't', palette, scenes: [scene('brand/url-scan'), good, forged, scene('brand/logo-reveal')] }, { targetSec: 14 });
    expect(v.scenes[1].broll?.url).toBe('https://storage.test/team-meeting-office-0.mp4');
    expect(v.scenes[2].broll).toBeUndefined();
  });
});

describe('building the film', () => {
  it('a B-roll scene becomes a muted clip card in the spotlight camera, with its caption, cut in and out', () => {
    const p: DirectorPlan = { title: 't', summary: '', palette, scenes: [scene('brand/url-scan'), { ...scene(BROLL_ID, 2.5), caption: 'Help when you need it', transition: 'flash', broll: clip('customer support headset') }, scene('brand/hub'), scene('brand/logo-reveal')] };
    const project = planToProject(p, { aspectRatio: '16:9', capture: { screens: ['https://img/page.jpg'], crops: [], title: 'Acme' } });
    const clips = project.tracks.flatMap((t) => t.clips);
    const b = clips.find((c) => c.cardId === 'clip-card');
    expect(b?.props).toMatchObject({ file: 'https://storage.test/customer-support-headset-0.mp4', camera: 'spotlight', muted: true, caption: 'Help when you need it' });
    expect(b?.props.loopDurationInFrames).toBeGreaterThan(0);
    expect(clips.some((c) => c.cardId === 'video-clip')).toBe(false);
    expect(b?.duration).toBe(75);
    // No seam overlay (shot-transition card) touches the clip.
    const seams = clips.filter((c) => /seam|transition/.test(c.cardId) && c.start < b!.start + b!.duration && c.start + c.duration > b!.start);
    expect(seams).toEqual([]);
  });

  it('a B-roll scene without a clip keeps its time as a title card', () => {
    const p: DirectorPlan = { title: 't', summary: '', palette, scenes: [scene('brand/url-scan'), { ...scene(BROLL_ID, 2.5), caption: 'Team' }, scene('brand/logo-reveal')] };
    const project = planToProject(p, { aspectRatio: '16:9', capture: { screens: ['https://img/page.jpg'], crops: [], title: 'Acme' } });
    const clips = project.tracks.flatMap((t) => t.clips);
    expect(clips.some((c) => c.cardId === 'clip-card' || c.cardId === 'video-clip')).toBe(false);
    expect(clips.some((c) => c.cardId === 'inkpress-title-card')).toBe(true);
  });
});

describe('a full film (the connections.com storyboard: the site scenes fill the 30 s)', () => {
  const recipe = MOTION_TEMPLATES.find((t) => t.durationSec >= 4 && t.durationSec <= 6)!;
  const full = (): DirectorPlan => ({
    title: 't', summary: '', palette,
    scenes: [
      scene('', 2.6, 'title'), scene('brand/url-scan', 4.3), scene('brand/people-gallery', 3.5), scene(recipe.id, recipe.durationSec),
      scene('brand/feature-zoom', 3.6), scene('brand/hub', 4), scene('brand/logo-reveal', 3.6), scene('', 2.4, 'title'),
    ],
  });
  const sum = (p: DirectorPlan) => p.scenes.reduce((n, s) => n + s.durationSec, 0);

  it('gets cutaways from the other scenes\' slack: same length, the recipe keeps its whole motion, nothing under its minimum', () => {
    const before = full();
    const out = placeBroll(before, { enabled: true, queries: ['it support office', 'team meeting office'], filmSec: 30, fitted: true });
    expect(out.scenes.filter(isBroll).length).toBeGreaterThanOrEqual(1);
    checkRules(out);
    expect(sum(out)).toBeCloseTo(sum(before), 1);
    expect(out.scenes.find((s) => s.recipeId === recipe.id)?.durationSec).toBe(recipe.durationSec);
    for (const s of out.scenes) expect(s.durationSec + 0.01).toBeGreaterThanOrEqual(minSceneSec(s));
  });

  it('a film with no slack stays without B-roll rather than cutting a shot short', () => {
    const tight: DirectorPlan = { ...full(), scenes: full().scenes.map((s) => ({ ...s, durationSec: minSceneSec(s) })) };
    expect(placeBroll(tight, { enabled: true, queries: ['a b', 'c d'], filmSec: 30, fitted: true }).scenes.some(isBroll)).toBe(false);
  });
});
