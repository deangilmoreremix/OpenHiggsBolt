// VO-06 task 11: a saved project reopens with everything the editor and the export need. The studio keeps the draft in this browser (localStorage, an IndexedDB
// copy, and the Videos library); media is uploaded to the account's existing storage and referenced by https address; a generated campaign is published
// through the existing publish client. This tests the stand-in-free parts: the save/load/library/backup functions themselves.
import { describe, it, expect } from 'vitest';
import { defaultDraft, loadDraft, saveDraft, saveToLibrary, libraryDraft, listLibrary } from '../../apps/video-outreach/src/lib/outreach/draft.js';
import { normalizeEdit, savedClip, recipeKey, editProject, newOverlay, newBroll } from '../../apps/video-outreach/src/lib/outreach/editTools.js';
import { backupDraft, loadBackup, shouldOfferRestore, cleanForBackup } from '../../apps/video-outreach/src/lib/outreach/draftBackup.js';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, raw: m }; };
const VIDEO = { url: 'https://sb.example/storage/v1/object/public/uploads/rec.webm', duration: 20, hasAudio: true, type: 'upload', width: 1280, height: 720 };
const EDITED = { url: 'https://sb.example/storage/v1/object/public/uploads/edited.mp4', duration: 16.5, hasAudio: true, type: 'upload', width: 1920, height: 1080 };

function fullDraft() {
  const d = defaultDraft();
  Object.assign(d, {
    name: 'Spring outreach', video: EDITED, sourceVideo: VIDEO, appliedKey: 'key-1', videoSegs: [{ src: 'source', from: 1, to: 9 }],
    voice: { ...d.voice, mode: 'local', localVoice: 'af_heart', fallbackUrl: 'https://sb.example/storage/greeting.wav', fallbackDuration: 2.4 },
    captions: { lang: 'en', lines: [{ startMs: 500, endMs: 3000, text: 'Hello Acme' }], translations: {} },
    script: 'Hi {{firstname}}, thanks for taking a look.',
    background: { ...d.background, mode: 'image', image: 'https://sb.example/bg.png', bubble: { mode: 'fixed', corner: 'bottom-right' } },
    contacts: [{ id: 'c1', firstName: 'Ann', company: 'Acme', email: 'a@acme.example' }],
    chapters: [{ startMs: 0, title: 'Intro' }],
    campaign: { id: 'camp-1', url: 'https://watch.example/camp-1', links: [] },
  });
  d.edit = {
    ...normalizeEdit({
      trimStart: 1, trimEnd: 19, cuts: [[5, 6]], transition: 'fade', quality: 'small',
      look: { aspect: '9:16', brightness: 0.1, vignette: 0.2 },
      captions: { burn: true, preset: 'tiktok', position: 'middle', color: '#ffee00', size: 7 },
      audio: { volume: 0.8, louder: true, music: { src: 'https://sb.example/music.mp3', name: 'Bed', volume: 0.2, duration: 30 } },
      finish: { rnnoise: 0.7, noise: true, voice: true, fadeOut: 1.5 },
      background: { mode: 'blur', blur: 0.7 },
      output: { format: 'webm', resolution: '720p', fps: 24 },
      overlays: [
        { ...newOverlay('text', { start: 0.5, end: 4 }), id: 'ov-h', text: 'For {{company}}', left: 12, top: 11, width: 76, height: 12 },
        { ...newOverlay('logo', { start: 0, end: 16 }), id: 'ov-l', src: 'https://sb.example/logo.png' },
        { ...newOverlay('lower', { start: 1, end: 6 }), id: 'ov-n', text: 'Pat', title: 'Sales' },
      ],
      broll: [{ ...newBroll('image', { start: 4, end: 7, src: 'https://sb.example/b.jpg', mode: 'pip' }), id: 'br-1', x: -30, y: 30 }],
    }),
    before: savedClip({ src: 'https://sb.example/intro.mp4', duration: 3, name: 'intro.mp4' }),
    after: null,
  };
  return d;
}

describe('save and reopen', () => {
  it('every setting the editor and export use survives save → load (recording, edited clip, timeline, overlays, captions, audio, background, voice, export settings)', () => {
    const store = mem(); const d = fullDraft();
    saveDraft(d, store as never);
    const back = loadDraft(store as never) as any;
    expect(back.sourceVideo).toEqual(VIDEO); expect(back.video).toEqual(EDITED); expect(back.appliedKey).toBe('key-1'); expect(back.videoSegs).toEqual(d.videoSegs);
    expect(back.voice.fallbackUrl).toBe(d.voice.fallbackUrl); expect(back.voice.mode).toBe('local');
    expect(back.captions.lines[0].text).toBe('Hello Acme'); expect(back.script).toBe(d.script); expect(back.chapters).toEqual(d.chapters);
    expect(back.background.mode).toBe('image'); expect(back.background.bubble.corner).toBe('bottom-right');
    expect(back.edit).toEqual(d.edit);
    const e = normalizeEdit(back.edit);
    expect(e.output).toEqual({ format: 'webm', resolution: '720p', fps: 24 });
    expect(e.finish.rnnoise).toBe(0.7); expect(e.audio.music.src).toContain('music.mp3'); expect(e.captions.burn).toBe(true);
    expect(e.overlays.map((o: any) => o.id)).toEqual(['ov-h', 'ov-l', 'ov-n']); expect(e.broll[0].mode).toBe('pip');
  });
  it('the reopened edit builds the same project (so the same preview and export)', () => {
    const store = mem(); const d = fullDraft(); saveDraft(d, store as never);
    const main = { src: VIDEO.url, duration: VIDEO.duration, width: 1280, height: 720 };
    const a = editProject({ main, edit: { ...d.edit }, lines: d.captions.lines });
    const b = editProject({ main, edit: { ...(loadDraft(store as never) as any).edit }, lines: d.captions.lines });
    expect(b.project).toEqual(a.project);
    expect(recipeKey((loadDraft(store as never) as any).edit, VIDEO.url)).toBe(recipeKey(d.edit, VIDEO.url));
  });
  it('an older draft without export settings opens with the default output', () => {
    const store = mem(); store.setItem('outreach-draft-v1', JSON.stringify({ ...defaultDraft(), edit: { trimStart: 0, overlays: [] } }));
    expect(normalizeEdit((loadDraft(store as never) as any).edit).output).toEqual({ format: 'mp4', resolution: '1080p', fps: 30 });
  });
  it('the Videos library reopens a generated campaign with its edit', () => {
    const store = mem(); const d = fullDraft();
    expect(saveToLibrary(d, store as never)).toBe(true);
    expect(listLibrary(store as never)[0].name).toBe('Spring outreach');
    const re = libraryDraft('camp-1', store as never) as any;
    expect(re.edit).toEqual(d.edit); expect(re.sourceVideo).toEqual(VIDEO);
  });
});

describe('intro and outro clips', () => {
  it('only an uploaded clip (https) is saved; a local file (blob:) would be dead after a reload, so it is not', () => {
    expect(savedClip({ src: 'https://sb.example/i.mp4', duration: 3.12345, name: 'i.mp4' })).toEqual({ src: 'https://sb.example/i.mp4', duration: 3.123, name: 'i.mp4' });
    expect(savedClip({ src: 'blob:https://x/abc', duration: 3 })).toBeNull();
    expect(savedClip({ src: 'http://insecure/x.mp4', duration: 3 })).toBeNull();
    expect(savedClip(null)).toBeNull(); expect(savedClip({ src: '' })).toBeNull();
    expect(savedClip({ src: 'https://sb.example/i.mp4', duration: -1 })?.duration).toBe(0);
  });
});

describe('the second copy in IndexedDB (local only)', () => {
  const store = () => { const m = new Map<string, unknown>(); return { get: async (k: string) => m.get(k), set: async (k: string, v: unknown) => { m.set(k, v); }, del: async (k: string) => { m.delete(k); } }; };
  it('keeps the draft without temporary blob: links and offers it back only when the current draft is empty', async () => {
    const s = store(); const d = fullDraft(); d.video = { ...d.video, url: 'blob:https://x/unfinished' } as never;
    expect(await backupDraft(d, { store: s as never, now: 5 })).toBe(true);
    const b = await loadBackup({ store: s as never }); expect((b as any).draft.video.url).toBe('');
    expect(shouldOfferRestore(defaultDraft(), b)).toBe(true);
    expect(shouldOfferRestore(fullDraft(), b)).toBe(false);
    expect(JSON.stringify(cleanForBackup(d))).not.toContain('blob:');
  });
  it('never throws when storage fails', async () => {
    const bad = { get: async () => { throw new Error('x'); }, set: async () => { throw new Error('quota'); }, del: async () => { throw new Error('x'); } };
    expect(await backupDraft(fullDraft(), { store: bad as never })).toBe(false); expect(await loadBackup({ store: bad as never })).toBeNull();
  });
});
