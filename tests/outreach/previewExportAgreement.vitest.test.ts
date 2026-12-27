// Preview and export are drawn from ONE project. The editor's preview model (720p, 30 fps, with the personal tracks of the sample prospect) and the
// export model (the chosen size and frame rate, burned-in items only) must agree on position, size, timing and style for everything burned in.
// This compares the two models built from the same project JSON. (The pixels of both are compared in real Chromium: scripts/e2e-outreach-vo06.)
import { describe, it, expect } from 'vitest';
import { timelineToComposition } from '../../apps/video-outreach/src/lib/editor/remotion/timelineToComposition.js';
import { editProject, normalizeEdit, newOverlay, newBroll, personalTracks, isPersonal } from '../../apps/video-outreach/src/lib/outreach/editTools.js';
import { contactProfile } from '../../apps/video-outreach/src/lib/outreach/draft.js';

const main = { src: 'https://x.test/main.mp4', duration: 20, width: 1280, height: 720 };
const lines = [{ startMs: 500, endMs: 3000, text: 'Hello Acme, thanks for watching this short video' }, { startMs: 3200, endMs: 6000, text: 'Here is how we can help your team' }];

function project() {
  const edit = normalizeEdit({
    trimStart: 1, cuts: [[8, 10]],
    before: { src: 'https://x.test/intro.mp4', duration: 3 }, after: { src: 'https://x.test/outro.mp4', duration: 2.5 },
    transition: 'fade',
    look: { aspect: '16:9', brightness: 0.1, vignette: 0.3 },
    captions: { burn: true, preset: 'tiktok', position: 'bottom', color: '#FFFFFF', size: 6 },
    audio: { music: { src: 'https://x.test/music.mp3', volume: 0.2, duration: 30 } },
    overlays: [
      { ...newOverlay('text', { start: 0.5, end: 4 }), id: 'ov-headline', text: 'A few ideas for the team', left: 12, top: 11, width: 76, height: 12 },
      { ...newOverlay('lower', { start: 1, end: 6 }), id: 'ov-lower', text: 'Pat Sender', title: 'Account manager' },
      { ...newOverlay('logo', { start: 0, end: 20 }), id: 'ov-logo', src: 'https://x.test/logo.png', left: 82, top: 12.5, width: 14, height: 14 },
      { ...newOverlay('image', { start: 2, end: 8 }), id: 'ov-product', src: 'https://x.test/product.jpg', left: 55, top: 30, width: 38, height: 38 },
      { ...newOverlay('sticker', { start: 3, end: 6 }), id: 'ov-sticker', left: 78, top: 60 },
      { ...newOverlay('text', { start: 5, end: 9 }), id: 'ov-cta', text: 'Book a quick call', left: 20, top: 80, width: 60, height: 10, color: '#d9ff00', size: 4 },
      // personal text (a {{token}}): not burned in, rides on the published campaign and is filled in per prospect
      { ...newOverlay('text', { start: 0, end: 5 }), id: 'ov-personal', text: 'For {{company}}', left: 12, top: 26, width: 50, height: 10 },
    ],
    broll: [
      { ...newBroll('image', { start: 4, end: 7, src: 'https://x.test/b1.jpg', mode: 'pip' }), id: 'br-pip', x: -30, y: 30 },
      { ...newBroll('image', { start: 9, end: 11, src: 'https://x.test/b2.jpg', mode: 'full' }), id: 'br-full' },
      { ...newBroll('website', { start: 2, end: 6, mode: 'pip' }), id: 'br-site' },
    ],
  });
  return edit;
}

const strip = (l: any) => ({ id: l.id, kind: l.kind, type: l.type, trackIndex: l.trackIndex, geometry: l.options?.geometry, transform: l.clipTransform, fit: l.fit, src: l.src, text: l.options?.text, fontSize: l.options?.fontSize, color: l.options?.fontColor, bg: l.options?.background, accent: l.options?.accentColor, style: l.style });
const sec = (frames: number, fps: number) => frames / fps;

describe('preview and export agree on the same project', () => {
  const edit = project();
  const { project: built, seconds, aspect } = editProject({ main, edit, lines });
  const sample = contactProfile({ id: 'c1', firstName: 'Ann', company: 'Acme Plumbing', website: '' }, {});
  const previewProject = { ...built, tracks: [...built.tracks, ...personalTracks(edit, seconds, { fallbackShot: 'https://x.test/shot.png' })] };
  const preview = timelineToComposition(previewProject, { quality: '720p', aspect, profile: sample });

  it('personal items ride only on the preview/published campaign and are never burned into the export', () => {
    const exp = timelineToComposition(built, { quality: '1080p', aspect, fps: 30 });
    expect(isPersonal(edit.overlays.find((o: any) => o.id === 'ov-personal'))).toBe(true);
    expect(preview.layers.some((l: any) => l.id === 'ov-personal')).toBe(true);
    expect(preview.layers.find((l: any) => l.id === 'ov-personal').options.text).toBe('For Acme Plumbing');
    expect(exp.layers.some((l: any) => l.id === 'ov-personal')).toBe(false);
    expect(exp.layers.some((l: any) => l.id === 'br-site')).toBe(false);
  });

  for (const [res, fps] of [['720p', 30], ['1080p', 30], ['720p', 24], ['1080p', 60]] as const) {
    describe(`export at ${res}, ${fps} fps`, () => {
      const exp = timelineToComposition(built, { quality: res, aspect, fps });
      const burned = preview.layers.filter((l: any) => !['ov-personal', 'br-site'].includes(l.id));

      it('has the same shape (aspect) and the same duration in seconds', () => {
        expect(exp.width / exp.height).toBeCloseTo(preview.width / preview.height, 3);
        expect(Math.abs(exp.durationInSeconds - seconds)).toBeLessThan(1 / fps + 1e-6);
        expect(Math.abs(preview.durationInSeconds - seconds)).toBeLessThan(1 / 30 + 1e-6);
      });
      it('draws the same layers in the same order', () => {
        expect(exp.layers.map((l: any) => l.id)).toEqual(burned.map((l: any) => l.id));
      });
      it('every layer has the same position, size, style and source (all as % of the frame)', () => {
        exp.layers.forEach((l: any, i: number) => expect(strip(l)).toEqual(strip(burned[i])));
      });
      it('every layer starts and ends at the same second, to within one frame', () => {
        exp.layers.forEach((l: any, i: number) => {
          const p = burned[i];
          expect(Math.abs(sec(l.from, fps) - sec(p.from, 30))).toBeLessThanOrEqual(1 / Math.min(fps, 30) + 1e-6);
          expect(Math.abs(sec(l.from + l.durationInFrames, fps) - sec(p.from + p.durationInFrames, 30))).toBeLessThanOrEqual(1 / Math.min(fps, 30) + 1e-6);
        });
      });
      it('transitions, music and sound sit at the same seconds', () => {
        expect(exp.transitions.length).toBe(preview.transitions.length);
        exp.transitions.forEach((t: any, i: number) => {
          expect(t.name).toBe(preview.transitions[i].name);
          expect(Math.abs(sec(t.from, fps) - sec(preview.transitions[i].from, 30))).toBeLessThanOrEqual(1 / Math.min(fps, 30) + 1e-6);
        });
        expect(exp.audio.map((a: any) => [a.id, a.src, a.volume])).toEqual(preview.audio.map((a: any) => [a.id, a.src, a.volume]));
        exp.audio.forEach((a: any, i: number) => expect(Math.abs(sec(a.from, fps) - sec(preview.audio[i].from, 30))).toBeLessThanOrEqual(1 / Math.min(fps, 30) + 1e-6));
      });
    });
  }

  it('the comparison covers every kind of burned-in item (so an empty comparison cannot pass)', () => {
    const e = timelineToComposition(built, { quality: '1080p', aspect, fps: 30 });
    const types = new Set(e.layers.map((l: any) => l.type || l.kind));
    for (const t of ['video', 'image', 'overlay-text', 'overlay-lower-third', 'overlay-image', 'overlay-sticker', 'captions']) expect(types.has(t), t).toBe(true);
    expect(e.layers.filter((l: any) => l.kind === 'overlay').length).toBe(6);
    expect(e.transitions.length).toBeGreaterThan(0); expect(e.audio.length).toBeGreaterThan(0);
  });
  it('the intro and outro clips are in the export in order, with their own length', () => {
    const exp = timelineToComposition(built, { quality: '1080p', aspect, fps: 30 });
    const videos = exp.layers.filter((l: any) => l.kind === 'video');
    expect(videos[0].src).toBe('https://x.test/intro.mp4');
    expect(videos.at(-1).src).toBe('https://x.test/outro.mp4');
    expect(videos[0].durationInFrames).toBe(90);
    expect(videos.at(-1).durationInFrames).toBe(75);
  });
});
