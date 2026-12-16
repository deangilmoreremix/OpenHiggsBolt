import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { f2us, jianyingTimeline, jianyingZip, plateProject } from '../lib/jianyingExport';
import { OUTPUT_AUDIO_OFFSET_F, planToProject } from '../lib/buildFilm';
import type { DirectorPlan } from '../lib/directorPlan';
import type { ProjectData } from '../types';

const plan: DirectorPlan = {
  title: 'Acme film', summary: '', palette: { background: '#ffffff', text: '#111111', accent: '#ff5a1f' },
  scenes: [
    { kind: 'shot', recipeId: 'brand/url-scan', durationSec: 4, headline: 'Acme', caption: 'Help when you need it', transition: 'whip' },
    { kind: 'shot', recipeId: 'ui-entrance/deck-deal-flyin/DeckDealFlyin', durationSec: 3, headline: 'Deck', caption: 'Help when you need it', transition: 'cut' },
    { kind: 'shot', recipeId: 'ui-entrance/deck-deal-flyin/DeckDealFlyin', durationSec: 3, headline: 'Deck', caption: 'Help when you need it', transition: 'flash' },
    { kind: 'shot', recipeId: 'brand/logo-reveal', durationSec: 3, headline: 'Logo', caption: 'Call us today' },
  ],
} as DirectorPlan;
const film = (): ProjectData => ({ ...planToProject(plan, { aspectRatio: '16:9', capture: { screens: ['https://img/page.jpg'], crops: [], title: 'Acme' } }), name: 'Acme film' });

describe('JianYing draft export (upstream jianying-export)', () => {
  it('cuts the plate into one segment per shot, back to back over the whole film', () => {
    const { timeline } = jianyingTimeline(film());
    expect(timeline.shots.length).toBe(4);
    expect(timeline.shots[0][1]).toBe(0);
    for (let i = 1; i < timeline.shots.length; i++) expect(timeline.shots[i][1]).toBe(timeline.shots[i - 1][2]);
    expect(timeline.shots[timeline.shots.length - 1][2]).toBe(timeline.totalFrames);
    // Upstream's microsecond rule: both ends rounded on their own, so neighbours never overlap or leave a gap.
    const us = timeline.shots.map(([, a, b]) => [f2us(a, timeline.fps), f2us(b, timeline.fps)]);
    for (let i = 1; i < us.length; i++) expect(us[i][0]).toBe(us[i - 1][1]);
  });

  it('merges the same caption line across neighbouring shots', () => {
    const { timeline } = jianyingTimeline(film());
    const help = timeline.captions.filter((c) => /Help when you need it/i.test(c[0]));
    expect(help.length).toBe(1);
    // It runs over both shots that carry it.
    expect(help[0][2] - help[0][1]).toBeGreaterThan(timeline.fps * 5);
  });

  it('places each sound where JianYing plays it: without the app encoder offset, with its volume and head trim', () => {
    const p = film();
    const { timeline } = jianyingTimeline(p);
    const sfx = p.tracks.flatMap((t) => t.clips).filter((c) => c.cardId === 'audio-clip' && /sfxlib/.test(String(c.props.file)));
    expect(timeline.sfx.length).toBe(sfx.length);
    const first = sfx.sort((a, b) => a.start - b.start)[0];
    expect(timeline.sfx.map((s) => s[1])).toContain(Math.round(first.start + OUTPUT_AUDIO_OFFSET_F));
    expect(timeline.sfx.every(([file]) => file.startsWith('audio/') && file.endsWith('.mp3'))).toBe(true);
  });

  it('renders the plate with no captions and no sound', () => {
    const plate = plateProject(film());
    const clips = plate.tracks.flatMap((t) => t.clips);
    expect(clips.some((c) => c.cardId === 'inkpress-caption' || c.cardId === 'audio-clip')).toBe(false);
    expect(clips.some((c) => c.cardId.startsWith('brand-'))).toBe(true);
  });

  it('zips the plate, the sounds, the timeline and the scripts', async () => {
    const fetched: string[] = [];
    const { zip, filename, timeline } = await jianyingZip(film(), {
      renderPlate: async (p) => { expect(p.tracks.flatMap((t) => t.clips).some((c) => c.cardId === 'audio-clip')).toBe(false); return new Blob([new Uint8Array([0, 0, 0, 24])]); },
      fetchFile: async (url) => { fetched.push(url); return new TextEncoder().encode(url); },
    });
    expect(filename).toBe('Acme-film-jianying.zip');
    const text = new TextDecoder('latin1').decode(zip);
    for (const f of ['README.md', 'timeline.json', 'build_draft.py', 'mac_draft.py', 'windows_draft.py', 'NOTICE', 'plate.mp4']) expect(text).toContain(`Acme-film/${f}`);
    expect(fetched).toContain('/motion-studio/jianying/build_draft.py');
    expect(fetched.filter((u) => /sfxlib/.test(u)).length).toBe(new Set(timeline.sfx.map((s) => s[0])).size);
  });

  // The draft really builds with upstream's library (pyJianYingDraft 0.3.x). Runs where JY_PYTHON names a Python
  // that has it and ffmpeg is installed (the plate and sounds are stand-ins of the right lengths).
  it.skipIf(!process.env.JY_PYTHON)('builds a valid draft with pyJianYingDraft: no overlapping segments', () => {
    const { timeline } = jianyingTimeline(film());
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jy-'));
    fs.writeFileSync(path.join(dir, 'timeline.json'), JSON.stringify(timeline));
    fs.copyFileSync(path.resolve('public/motion-studio/jianying/build_draft.py'), path.join(dir, 'build_draft.py'));
    const sec = timeline.totalFrames / timeline.fps;
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `color=c=gray:s=${timeline.width}x${timeline.height}:r=${timeline.fps}:d=${sec}`, '-pix_fmt', 'yuv420p', path.join(dir, 'plate.mp4')]);
    fs.mkdirSync(path.join(dir, 'audio'));
    for (const [file] of [...timeline.sfx, ...timeline.music]) {
      if (!fs.existsSync(path.join(dir, file))) execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', path.join(dir, file)]);
    }
    const out = execFileSync(process.env.JY_PYTHON as string, [path.join(dir, 'build_draft.py')], { cwd: dir }).toString();
    expect(out).toContain('Draft built');
    const content = JSON.parse(fs.readFileSync(path.join(dir, 'staging', timeline.name, 'draft_content.json'), 'utf8'));
    const video = content.tracks.find((t: { type: string }) => t.type === 'video');
    expect(video.segments.length).toBe(timeline.shots.length);
    for (const t of content.tracks) {
      const segs = t.segments.map((s: { target_timerange: { start: number; duration: number } }) => s.target_timerange).sort((a: { start: number }, b: { start: number }) => a.start - b.start);
      for (let i = 1; i < segs.length; i++) expect(segs[i].start).toBeGreaterThanOrEqual(segs[i - 1].start + segs[i - 1].duration);
    }
    expect(content.tracks.filter((t: { type: string }) => t.type === 'text').length).toBe(1);
  });
});
