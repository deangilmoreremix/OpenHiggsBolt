// Regression tests for the review findings on VO-07 (PR 505). Unit level: pure functions and mocked network.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { musicClips, sfxTracks, normalizeMusic, normalizeSfx, createSpeechResolver, DUCK_NEW, SFX_UNKNOWN_SECONDS } from '@vo/lib/outreach/audio/audioMix.js';
import { creditsFor } from '@vo/lib/outreach/audio/audioLicense.js';
import { searchAudio, resetSearchState } from '@vo/lib/outreach/audio/audioSearch.js';
import { downloadAudio } from '@vo/lib/outreach/audio/audioImport.js';
import { editProject, normalizeEdit, blankEdit, deferredMix, remapSpeech } from '@vo/lib/outreach/editTools.js';
import { finishedRangesToSource } from '@vo/lib/outreach/finishFilters.js';
import { voiceoverMixGraph } from '@vo/lib/outreach/mediaTools.js';
import { valueAt } from '@vo/lib/editor/remotion/keyframes.js';

const src = 'https://cdn.test/a.mp3';
const main = { src: 'https://cdn.test/rec.mp4', duration: 20, width: 1280, height: 720 };
const withAudio = (audio, extra = {}) => ({ ...normalizeEdit(blankEdit()), ...extra, audio: { ...normalizeEdit(blankEdit()).audio, ...audio } });
const musicOf = (edit, opts = {}) => editProject({ main, edit, ...opts }).project.tracks.find((t) => t.name === 'Music')?.items[0];

describe('ducking follows speech that runs through a trimmed video (finding 1)', () => {
  it('continuous speech 0 to 20 s with only 5 to 15 s kept still ducks the music', () => {
    const edit = withAudio({ music: { src, duration: 60 } }, { trimStart: 5, trimEnd: 15 });
    const music = musicOf(edit, { speech: [{ startMs: 0, endMs: 20000 }] });
    expect(music.keyframes, 'ducking must not silently turn off').toBeTruthy();
    expect(valueAt(music.keyframes.volume, 5, 1)).toBeCloseTo(0.35, 5);
  });
  it('remapSpeech cuts a line to the kept parts before moving it', () => {
    const segs = [{ src: main.src, from: 5, to: 15 }];
    expect(remapSpeech([{ startMs: 0, endMs: 20000 }], segs, main.src)).toEqual([{ startMs: 0, endMs: 10000 }]);
    expect(remapSpeech([{ startMs: 1000, endMs: 3000 }], segs, main.src)).toEqual([]);
    const two = [{ src: main.src, from: 0, to: 4 }, { src: main.src, from: 10, to: 14 }];
    expect(remapSpeech([{ startMs: 2000, endMs: 12000 }], two, main.src).map((l) => [l.startMs, l.endMs])).toEqual([[2000, 4000], [4000, 6000]]);
  });
});

describe('ducking sits where deferred voiceovers are actually mixed (finding 2)', () => {
  const vo = { id: 'v', src: 'https://cdn.test/vo.wav', at: 5, duration: 2, volume: 1 };
  it('at 2x speed a voiceover at 5 to 7 s of the finished video ducks the music at 10 to 14 s of the render', () => {
    const edit = withAudio({ music: { src, duration: 60 }, voiceovers: [vo] }, { finish: { speed: 2 } });
    const music = musicOf(edit, { deferVoiceovers: true });
    expect(valueAt(music.keyframes.volume, 12, 1)).toBeCloseTo(0.35, 5);
    expect(valueAt(music.keyframes.volume, 6, 1)).toBe(1);
  });
  it('after parts are reordered, the duck follows the part the voiceover sits over', () => {
    // finished = [10..20] then [0..10]; a voiceover at 2 to 4 s of the finished video is at 12 to 14 s of the render
    const edit = withAudio({ music: { src, duration: 60 }, voiceovers: [{ ...vo, at: 2, duration: 2 }] }, { finish: { segments: [[10, 20], [0, 10]] } });
    const music = musicOf(edit, { deferVoiceovers: true });
    expect(valueAt(music.keyframes.volume, 13, 1)).toBeCloseTo(0.35, 5);
    expect(valueAt(music.keyframes.volume, 3, 1)).toBe(1);
  });
  it('without deferral the voiceover is where it is placed', () => {
    const music = musicOf(withAudio({ music: { src, duration: 60 }, voiceovers: [vo] }));
    expect(valueAt(music.keyframes.volume, 6, 1)).toBeCloseTo(0.35, 5);
  });
  it('finishedRangesToSource maps through speed, order and a freeze frame', () => {
    expect(finishedRangesToSource([[5, 7]], { speed: 2 }, 20)).toEqual([[10, 14]]);
    expect(finishedRangesToSource([[2, 4]], { segments: [[10, 20], [0, 10]] }, 20)).toEqual([[12, 14]]);
    expect(finishedRangesToSource([[11, 12]], { segments: [[0, 10], [10, 20]], freeze: { at: 10, hold: 2 } }, 20)).toEqual([]); // inside the held frame
  });
});

describe('a failed silence scan is not remembered as "no speech" (finding 3)', () => {
  it('reports the failure, tries again next time, and then remembers the answer', async () => {
    const resolve = createSpeechResolver();
    const detect = vi.fn().mockRejectedValueOnce(new Error('decode')).mockResolvedValue([{ start: 0, end: 2 }]);
    const call = () => resolve({ lines: [], wantDuck: true, src: 'a', duration: 10, detect });
    expect(await call()).toEqual({ speech: [], failed: true });
    const ok = await call();
    expect(ok.failed).toBe(false); expect(ok.speech.length).toBeGreaterThan(0);
    await call();
    expect(detect).toHaveBeenCalledTimes(2); // the failure was retried, the success was kept
  });
  it('callers waiting on one scan share it, and captions skip the scan', async () => {
    const resolve = createSpeechResolver();
    const detect = vi.fn(async () => []);
    await Promise.all([1, 2, 3].map(() => resolve({ lines: [], wantDuck: true, src: 'a', duration: 10, detect })));
    expect(detect).toHaveBeenCalledTimes(1);
    expect(await resolve({ lines: [{ startMs: 0, endMs: 1 }], wantDuck: true, src: 'b', duration: 10, detect })).toEqual({ speech: [{ startMs: 0, endMs: 1 }], failed: false });
  });
});

describe('the deferred mix carries what the preview plays (finding 4)', () => {
  const fx = { id: 's', src, at: 5, duration: 3, trimIn: 1, fadeIn: 0.2, fadeOut: 0.5, volume: 0.7 };
  it('keeps trim, fades and the length an effect plays for, and leaves out one that starts after the end', () => {
    const edit = withAudio({ sfx: [fx, { ...fx, id: 't', at: 30 }] }, { finish: { speed: 2 } });
    expect(deferredMix(edit, { seconds: 10 })).toEqual([{ src, name: 'Sound effect', at: 5, volume: 0.7, duration: 3, trimIn: 1, fadeIn: 0.2, fadeOut: 0.5, playSeconds: 2 }]);
  });
  it('the FFmpeg graph trims and fades the effect, and a voiceover is mixed exactly as before', () => {
    const [fxItem] = deferredMix(withAudio({ sfx: [fx] }), { seconds: 10 });
    const g = voiceoverMixGraph([fxItem], { base: '[a1]' }).join('\n');
    expect(g).toContain('atrim=start=1:duration=2'); expect(g).toContain('asetpts=PTS-STARTPTS'); expect(g).toContain('afade=t=in:st=0:d=0.2'); expect(g).toContain('afade=t=out:st=1.5:d=0.5');
    expect(voiceoverMixGraph([{ at: 1, volume: 1 }], { base: '[a1]' })[0]).toBe('[1:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=1000|1000,volume=1,apad[vo0]');
  });
});

describe('a search sent again while the first is loading (finding 5)', () => {
  beforeEach(() => resetSearchState());
  it('does not join the request that was just cancelled', async () => {
    const f = vi.fn((url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(Object.assign(new Error('x'), { name: 'AbortError' })));
      setTimeout(() => resolve({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ results: [] }) }), 30);
    }));
    const first = new AbortController();
    const a = searchAudio('openverse', { query: 'rain', signal: first.signal }, { fetchImpl: f }).catch((e) => e);
    first.abort(); // the user submits the same search again: the pane cancels the old one and starts the new one
    const b = await searchAudio('openverse', { query: 'rain', signal: new AbortController().signal }, { fetchImpl: f });
    expect(b.items).toEqual([]);
    expect((await a).name).toBe('AbortError');
    expect(f).toHaveBeenCalledTimes(2);
  });
});

describe('left-out counts (finding 6)', () => {
  beforeEach(() => resetSearchState());
  const hit = (o) => ({ id: 'a', title: 'T', url: 'https://cdn.test/a.mp3', creator: 'C', license: 'by', license_version: '4.0', source: 'jamendo', category: 'music', duration: 61500, filesize: 9, filetype: 'mp3', mature: false, ...o });
  const ok = (results, extra = {}) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ results, ...extra }) });
  it('a usable result of another length is not counted as left out for its licence', async () => {
    const out = await searchAudio('openverse', { query: 'x', length: 'short' }, { fetchImpl: async () => ok([hit({ id: 'p' }), hit({ id: 'q', license: 'by-nc' })]) });
    expect(out).toMatchObject({ items: [], hidden: 1, lengthHidden: 1 });
  });
  it('Commons files the proxy dropped for their licence are counted; format drops are not', async () => {
    const out = await searchAudio('wikimedia', { query: 'x' }, { fetchImpl: async () => ok([], { hiddenByLicense: 3, hiddenByFormat: 2 }) });
    expect(out.hidden).toBe(3);
  });
  it('asks the proxy for share-alike only with the explicit flag', async () => {
    const f = vi.fn(async () => ok([]));
    await searchAudio('openverse', { query: 'x', allowShareAlike: true }, { fetchImpl: f });
    expect(new URL(f.mock.calls[0][0], 'http://x').searchParams.get('allow_share_alike')).toBe('true');
    await searchAudio('openverse', { query: 'y' }, { fetchImpl: f });
    expect(new URL(f.mock.calls[1][0], 'http://x').searchParams.get('allow_share_alike')).toBeNull();
  });
});

describe('sound effects and music never run past their file (finding 9)', () => {
  it('an effect of unknown length plays for a safe default, not to the end of the video', () => {
    const [t] = sfxTracks([{ id: 's', src, at: 2, duration: 0 }], 60);
    expect(t.items[0].end).toBe(2 + SFX_UNKNOWN_SECONDS);
    expect(sfxTracks([{ id: 's', src, at: 55, duration: 0 }], 60)[0].items[0].end).toBe(60);
  });
  it('a trim past the end of the file is clamped, and a file used up by its trim is left out', () => {
    expect(normalizeSfx([{ src, duration: 2, trimIn: 5 }])[0].trimIn).toBeLessThan(2);
    expect(sfxTracks([{ id: 's', src, at: 0, duration: 2, trimIn: 5 }], 60)).toEqual([]);
    expect(normalizeMusic({ src, duration: 30, trimIn: 99 }).trimIn).toBe(29);
    const [c] = musicClips({ src, duration: 30, trimIn: 99 }, { seconds: 60, duck: DUCK_NEW });
    expect(c.end - c.start).toBeLessThanOrEqual(1.001); // at most what the file has left
    expect(c.end - c.start).toBeGreaterThan(0);
  });
});

describe('looping music (CodeRabbit on audioMix)', () => {
  it('a one-second track repeats through a 300 second video (no stop at 200 repeats)', () => {
    const clips = musicClips({ src, duration: 1, loop: true }, { seconds: 300, duck: DUCK_NEW });
    expect(clips.length).toBe(300);
    expect(clips.at(-1).end).toBe(300);
  });
  it('a fade-out longer than the last repeat is spread over the repeats it reaches', () => {
    const clips = musicClips({ src, duration: 9.6, loop: true, fadeIn: 0, fadeOut: 1.5 }, { seconds: 20, duck: DUCK_NEW });
    const [, prev, last] = clips;
    expect(last.end - last.start).toBeCloseTo(0.8, 5);
    expect(last.fadeOut).toBeUndefined();
    expect(prev.keyframes.volume.at(-1).v).toBeCloseTo((0.8 / 1.5) , 2); // the repeat before it ends part way down the same slope
    expect(last.keyframes.volume[0].v).toBeCloseTo(0.8 / 1.5, 2);
    expect(last.keyframes.volume.at(-1).v).toBe(0);
    expect(clips[0].fadeOut).toBeUndefined(); // the first repeat is untouched
  });
  it('a fade that fits in the last repeat stays the clip\'s own fade', () => {
    const clips = musicClips({ src, duration: 4, loop: true, fadeIn: 0.5, fadeOut: 1 }, { seconds: 10, duck: DUCK_NEW });
    expect(clips.map((c) => c.fadeOut ?? 0)).toEqual([0, 0, 1]);
  });
  it('speech that goes on across a loop join keeps the music ducked there', () => {
    const [a, b] = musicClips({ src, duration: 4, loop: true }, { seconds: 8, ranges: [[1, 7]], duck: { on: true, amount: 0.35 } });
    expect(a.keyframes.volume.at(-1).v).toBeCloseTo(0.35, 5);
    expect(b.keyframes.volume[0].v).toBeCloseTo(0.35, 5);
    expect(valueAt(a.keyframes.volume, 3.9, 1)).toBeCloseTo(0.35, 2);
  });
});

describe('credits are one per distinct asset (CodeRabbit on audioLicense)', () => {
  const lic = (url) => ({ kind: 'cc', code: 'by', version: '4.0', label: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/', title: 'Whoosh', creator: 'Ann', sourceUrl: url, attributionRequired: true, attribution: 'Whoosh by Ann, CC BY 4.0' });
  it('two different files with the same title and creator both get a credit; the same file twice gets one', () => {
    const edit = normalizeEdit(withAudio({ sfx: [{ id: 'a', src, license: lic('https://x.test/1') }, { id: 'b', src, license: lic('https://x.test/2') }, { id: 'c', src, license: lic('https://x.test/1') }] }));
    expect(creditsFor(edit).map((c) => c.sourceUrl)).toEqual(['https://x.test/1', 'https://x.test/2']);
  });
});

describe('the download is capped before the body is read (finding 11)', () => {
  const res = (headers, extra = {}) => ({ ok: true, status: 200, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, arrayBuffer: vi.fn(async () => new ArrayBuffer(4)), ...extra });
  it('without a stream it needs a declared size within the cap, and never buffers a body it was not told the size of', async () => {
    const noSize = res({ 'content-type': 'audio/mpeg' });
    await expect(downloadAudio('https://cdn.test/a.mp3', { fetchImpl: async () => noSize })).rejects.toMatchObject({ code: 'unknown-size' });
    expect(noSize.arrayBuffer).not.toHaveBeenCalled();
    const big = res({ 'content-type': 'audio/mpeg', 'content-length': '999999999' });
    await expect(downloadAudio('https://cdn.test/a.mp3', { fetchImpl: async () => big })).rejects.toMatchObject({ code: 'too-large' });
    expect(big.arrayBuffer).not.toHaveBeenCalled();
    const fine = res({ 'content-type': 'audio/mpeg', 'content-length': '4' });
    expect((await downloadAudio('https://cdn.test/a.mp3', { fetchImpl: async () => fine })).blob.size).toBe(4);
  });
  it('a body bigger than it said is refused after reading', async () => {
    const lie = res({ 'content-type': 'audio/mpeg', 'content-length': '2' }, { arrayBuffer: vi.fn(async () => new ArrayBuffer(10)) });
    await expect(downloadAudio('https://cdn.test/a.mp3', { fetchImpl: async () => lie, maxBytes: 5 })).rejects.toMatchObject({ code: 'too-large' });
  });
});
