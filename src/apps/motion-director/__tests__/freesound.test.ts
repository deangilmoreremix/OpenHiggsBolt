import { describe, expect, it } from 'vitest';
import { energyPeak, retimeCue, soundCredits, sourceFilmSounds, sourcedVolume, type FreesoundSound } from '../lib/freesound';
import { OUTPUT_AUDIO_OFFSET_F, planToProject } from '../lib/buildFilm';
import { soundRecord } from '../lib/soundRecord';
import type { DirectorPlan } from '../lib/directorPlan';
import type { ClipData } from '../types';

const sound = (id: number, action = 'whoosh'): FreesoundSound => ({ id: `fs:${id}`, title: `${action} ${id}`, author: 'Qvantor', pageUrl: `https://freesound.org/people/Qvantor/sounds/${id}/`, license: 'CC0-1.0', licenseUrl: 'http://creativecommons.org/publicdomain/zero/1.0/', url: `https://storage.test/fs-${id}.mp3`, durationSec: 1.3, query: action, pick: 0 });
const analysis = { peakMs: 400, peakDb: -20, durationMs: 1300 };

const plan: DirectorPlan = {
  title: 't', summary: '', palette: { background: '#ffffff', text: '#111111', accent: '#ff5a1f' },
  scenes: [
    { kind: 'shot', recipeId: 'brand/url-scan', durationSec: 4, headline: 'Acme', caption: 'One', transition: 'whip' },
    { kind: 'shot', recipeId: 'brand/hub', durationSec: 3, headline: 'Hub', caption: 'Two', transition: 'flash' },
    { kind: 'shot', recipeId: 'brand/logo-reveal', durationSec: 3, headline: 'Logo', caption: 'Three' },
  ],
} as DirectorPlan;

describe('Freesound sounds for a film (upstream sfx-sourcing)', () => {
  it('finds the loudest 10 ms window and the sample peak', () => {
    const rate = 48_000;
    const ch = new Float32Array(rate);
    for (let i = 0; i < 480; i++) ch[24_000 + i] = 0.5;
    const a = energyPeak([ch], rate);
    expect(a.peakMs).toBeCloseTo(505, 0);
    expect(a.peakDb).toBeCloseTo(-6, 0);
    expect(a.durationMs).toBe(1000);
    expect(() => energyPeak([new Float32Array(100)], rate)).toThrow(/silent/);
  });

  it('lifts quiet sounds toward −8 dB and never past a −1 dB peak', () => {
    expect(sourcedVolume(0.6, -20)).toBeGreaterThan(0.6);
    expect(sourcedVolume(1, -0.5)).toBeLessThan(1);
    expect(sourcedVolume(0.6, -6)).toBe(0.6);
  });

  it('pins a sourced sound by its peak to the action frame, with the output offset', () => {
    const cue = { id: 'c', cardId: 'audio-clip', start: 80, duration: 20, inOffset: 0, speed: 1, props: { file: 'motion-studio/sfxlib/whoosh/a.mp3', volume: 0.6, intent: { action: 'whoosh', anchor: 'cut', need: 'required', frame: 90 } } } as unknown as ClipData;
    const out = retimeCue(cue, sound(1), analysis, 30);
    expect(out.start).toBe(Math.round(90 - 12 - OUTPUT_AUDIO_OFFSET_F));
    expect(out.props).toMatchObject({ file: 'https://storage.test/fs-1.mp3', peakMs: 400, libraryFile: 'motion-studio/sfxlib/whoosh/a.mp3' });
    expect((out.props.sfxSource as { license: string }).license).toBe('CC0-1.0');
  });

  it('sources every action cue (one sound per action), keeps the timing checks clean and credits each sound', async () => {
    const project = planToProject(plan, { aspectRatio: '16:9', capture: { screens: ['https://img/page.jpg'], crops: [], title: 'Acme' } });
    const asked: string[] = [];
    const { project: out, sounds, kept } = await sourceFilmSounds(project, async (q, _max, pick) => { asked.push(q); return sound(100 + asked.length, q.split(' ')[0]); }, async () => analysis);
    expect(Object.keys(sounds).length).toBeGreaterThan(0);
    expect(kept).toEqual([]);
    expect(new Set(asked).size).toBe(asked.length);
    const cues = out.tracks.flatMap((t) => t.clips).filter((c) => c.props?.intent);
    expect(cues.every((c) => c.props.sfxSource)).toBe(true);
    const rec = soundRecord(out, { plan });
    expect(rec.mistimed).toEqual([]);
    expect(rec.licence).toMatchObject({ source: expect.stringContaining('freesound'), perProjectSourcing: true });
    expect(soundCredits(out).length).toBe(Object.keys(sounds).length);
    expect(soundCredits(out)[0]).toMatch(/by Qvantor \(CC0\), Freesound: https:\/\/freesound\.org\//);
  });

  it('stops asking and reports it when the server says Freesound is disabled', async () => {
    const project = planToProject(plan, { aspectRatio: '16:9', capture: { screens: ['https://img/page.jpg'], crops: [], title: 'Acme' } });
    let asked = 0;
    const refuse = async () => { asked++; throw Object.assign(new Error('Freesound is disabled: no commercial agreement.'), { code: 'FREESOUND_DISABLED', status: 403 }); };
    const { project: out, sounds, kept, disabled } = await sourceFilmSounds(project, refuse, async () => analysis);
    expect(disabled).toBe(true);
    expect(asked).toBe(1);
    expect(Object.keys(sounds)).toEqual([]);
    expect(kept.length).toBeGreaterThan(0);
    expect(out).toEqual(project);
  });

  it('keeps the library sound where Freesound has nothing', async () => {
    const project = planToProject(plan, { aspectRatio: '16:9', capture: { screens: ['https://img/page.jpg'], crops: [], title: 'Acme' } });
    const { project: out, kept } = await sourceFilmSounds(project, async () => null, async () => analysis);
    expect(kept.length).toBeGreaterThan(0);
    expect(out).toEqual(project);
  });
});
