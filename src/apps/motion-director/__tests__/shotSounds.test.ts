// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { SHOT_HITS } from '../demosrc/_generated/shotHits';
import { SFX_PEAKS } from '../demosrc/_generated/sfxPeaks';
import { CUE_PEAK_MAX_DB, SHOT_SOUNDS_MAX, cueVolume, planToProject, shotActionCues } from '../lib/buildFilm';
import { MOTION_TEMPLATES, motionCardId } from '@/data/motionRecipeCatalog';
import { CARDS } from '../cards/registry';
import type { ClipData } from '../types';
import type { DirectorPlan } from '../lib/directorPlan';

const shot = (over: Partial<ClipData>): ClipData => ({ id: 'c', cardId: 'demo:X', start: 100, duration: 120, inOffset: 0, speed: 1, opacity: 1, scale: 1, x: 0, y: 0, props: {}, ...over });
const intentFrame = (c: ClipData) => (c.props.intent as { frame: number }).frame;

describe('sound on the actions inside shots (sound-design 6.4)', () => {
  const added: string[] = [];
  const withHits = (stem: string, hits: Array<{ frame: number; kind: 'impact' | 'whoosh' | 'sparkle' | 'type' }>) => {
    (SHOT_HITS as Record<string, unknown>)[stem] = hits;
    added.push(stem);
  };
  afterEach(() => {
    for (const s of added.splice(0)) delete (SHOT_HITS as Record<string, unknown>)[s];
  });

  it('every hit in the table belongs to a real recipe and lands inside its native length', () => {
    const byStem = new Map(MOTION_TEMPLATES.map((t) => [t.componentName, t]));
    for (const [stem, hits] of Object.entries(SHOT_HITS)) {
      const t = byStem.get(stem);
      expect(t, stem).toBeTruthy();
      expect(hits.length, stem).toBeLessThanOrEqual(3);
      for (const h of hits) {
        expect(h.frame, stem).toBeGreaterThanOrEqual(0);
        expect(h.frame, stem).toBeLessThan(t!.durationInFrames);
        expect(['impact', 'whoosh', 'sparkle', 'type']).toContain(h.kind);
      }
    }
  });

  it('places each hit where it plays on the timeline, after the seam moved the in-point and at the card speed', () => {
    withHits('ZzTest', [{ frame: 40, kind: 'impact' }, { frame: 90, kind: 'whoosh' }]);
    const [a, b] = shotActionCues([{ clip: shot({ inOffset: 10, speed: 2 }), stem: 'ZzTest' }], []);
    expect(intentFrame(a)).toBe(100 + (40 - 10) / 2);
    expect(intentFrame(b)).toBe(100 + (90 - 10) / 2);
    expect(a.props.file).toMatch(/sfxlib\/impact\//);
    expect(b.props.file).toMatch(/sfxlib\/(transition|camera)\//);
  });

  it('skips a hit outside the visible part of the shot or on top of another cue, and caps the sounds per shot', () => {
    withHits('ZzTest', [{ frame: 5, kind: 'impact' }, { frame: 30, kind: 'impact' }, { frame: 60, kind: 'sparkle' }, { frame: 80, kind: 'whoosh' }, { frame: 500, kind: 'impact' }]);
    const cues = shotActionCues([{ clip: shot({ inOffset: 10 }), stem: 'ZzTest' }], [100 + 30 - 10 + 3]);
    const frames = cues.map(intentFrame);
    expect(frames).not.toContain(95); // frame 5 is before the in-point
    expect(frames).not.toContain(120); // frame 30 sits 3 f from a seam cue
    expect(frames).toEqual([150, 170].slice(0, SHOT_SOUNDS_MAX));
  });

  it('alternates the two samples of a kind across shots', () => {
    withHits('ZzTest', [{ frame: 20, kind: 'impact' }]);
    const cues = shotActionCues([{ clip: shot({}), stem: 'ZzTest' }, { clip: shot({ start: 300 }), stem: 'ZzTest' }], []);
    expect(cues).toHaveLength(2);
    expect(cues[0].props.file).not.toBe(cues[1].props.file);
  });

  it('a film with a recipe that has hits carries those cues on its sound track', () => {
    const t = MOTION_TEMPLATES.find((x) => (SHOT_HITS[x.componentName]?.length ?? 0) > 0 && CARDS[motionCardId(x)]);
    if (!t) return; // the table is empty only before it is filled
    const plan: DirectorPlan = { title: 't', summary: '', palette: { background: '#000', text: '#fff', accent: '#f00' }, scenes: [{ kind: 'shot', recipeId: t.id, durationSec: t.durationSec, headline: 'x', caption: '', transition: 'cut' }] };
    const clips = planToProject(plan, { aspectRatio: '16:9' }).tracks.flatMap((tr) => tr.clips);
    expect(clips.some((c) => c.cardId === 'audio-clip' && /^Shot /.test(c.label ?? ''))).toBe(true);
  });

  it('no cue in the library can clip: quiet files are lifted, never past the peak limit', () => {
    for (const [name, v] of Object.entries(SFX_PEAKS)) {
      if (typeof v.peakDb !== 'number') continue;
      const vol = cueVolume(name, 1);
      expect(20 * Math.log10(vol) + v.peakDb, name).toBeLessThanOrEqual(CUE_PEAK_MAX_DB + 1e-6);
    }
    const quiet = Object.entries(SFX_PEAKS).find(([, v]) => typeof v.peakDb === 'number' && v.peakDb < -20)?.[0];
    if (quiet) expect(cueVolume(quiet, 0.5)).toBeGreaterThan(0.5);
  });
});
