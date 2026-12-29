// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { isCutsOnly } from '@vo/lib/outreach/editPath.js';
import { blankEdit, normalizeEdit, isPersonal, hasRenderableEdits, editProject } from '@vo/lib/outreach/editTools.js';
import { needsFinish } from '@vo/lib/outreach/mediaTools.js';

const deps = () => ({ blank: blankEdit(), isPersonal });
const withFinish = (patch) => { const e = normalizeEdit(blankEdit()); Object.assign(e.finish, patch); return normalizeEdit(e); };

describe('which render path Apply edits takes', () => {
  it('a plain trim/cut recipe stays on the quick path', () => {
    const e = normalizeEdit({ ...blankEdit(), trimStart: 1, cuts: [[2, 3]] });
    expect(isCutsOnly(e, deps())).toBe(true);
  });
  // Regression: these used to be "cuts only", so the FFmpeg finishing pass (the processed audio) never ran and the export ignored them.
  it.each([
    ['model noise removal', { rnnoise: 0.8 }], ['bass', { bass: 0.4 }], ['treble', { treble: -0.3 }], ['speed', { speed: 1.25 }],
    ['split + reorder', { segments: [[5, 9], [0, 5]] }], ['freeze frame', { freeze: { at: 2, hold: 1 } }], ['mute section', { mute: [[1, 2]] }],
    ['voice clarity', { voice: true }], ['fade', { fadeOut: 1 }],
  ])('%s is not cuts-only and does need the finishing pass', (_n, patch) => {
    const e = withFinish(patch);
    expect(isCutsOnly(e, deps())).toBe(false);
    expect(hasRenderableEdits(e, { src: 'a.mp4', duration: 10 })).toBe(true);
    expect(needsFinish({ finish: e.finish })).toBe(true);
  });
  it('loudness, music, a voiceover and a different quality leave the quick path too', () => {
    const base = () => normalizeEdit(blankEdit());
    const a = base(); a.audio.louder = true; expect(isCutsOnly(normalizeEdit(a), deps())).toBe(false);
    const b = base(); b.audio.voiceovers = [{ src: 'https://x/v.wav', at: 1, duration: 2 }]; expect(isCutsOnly(normalizeEdit(b), deps())).toBe(false);
    const c = base(); c.quality = 'small'; expect(isCutsOnly(normalizeEdit(c), deps())).toBe(false);
  });
});

describe('voiceover insertion', () => {
  it('adds a positioned audio track to the timeline project (preview and render play the same mix)', () => {
    const e = normalizeEdit(blankEdit());
    e.audio.voiceovers = [{ id: 'a', src: 'https://x/v.wav', name: 'Intro', at: 2.5, duration: 4, volume: 1 }, { src: 'javascript:alert(1)', at: 1 }, { src: 'https://x/late.wav', at: 99, duration: 2 }];
    const n = normalizeEdit(e);
    expect(n.audio.voiceovers).toHaveLength(2); // the unsafe address is dropped
    const { project } = editProject({ main: { src: 'm.mp4', duration: 20, width: 1280, height: 720 }, edit: n, lines: [] });
    const t = project.tracks.find((x) => x.id === 'track-voiceover');
    expect(t.type).toBe('audio');
    expect(t.items).toHaveLength(1); // the one that starts after the video ends is not placed
    expect(t.items[0]).toMatchObject({ src: 'https://x/v.wav', start: 2.5, end: 6.5, volume: 1 });
  });
  it('a recipe without voiceovers makes no voiceover track', () => {
    const { project } = editProject({ main: { src: 'm.mp4', duration: 20, width: 1280, height: 720 }, edit: normalizeEdit(blankEdit()), lines: [] });
    expect(project.tracks.some((x) => x.id === 'track-voiceover')).toBe(false);
  });
});
