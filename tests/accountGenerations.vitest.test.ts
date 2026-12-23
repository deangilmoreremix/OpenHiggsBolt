import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/lib/identity.js', () => ({ initIdentity: vi.fn(async () => null), getUserId: vi.fn(() => 'user_1') }));

import { saveGenerationToAccount, claimLocalHistory, itemsFromCompletion, saveCompletedToAccount, liveStudioHistory } from '../src/lib/accountGenerations.js';
import { getUserId } from '../src/lib/identity.js';

const store = new Map<string, string>();
const fetchMock = vi.fn();

beforeEach(() => {
  store.clear();
  fetchMock.mockReset();
  vi.mocked(getUserId).mockReturnValue('user_1');
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal('fetch', fetchMock);
});

const posted = () => fetchMock.mock.calls.flatMap((c) => JSON.parse(c[1].body).items);

describe('accountGenerations', () => {
  it('sends a finished result to the account', async () => {
    fetchMock.mockResolvedValue({ ok: true });
    await saveGenerationToAccount('image', 'image', { id: 'a', url: 'https://x.test/a.png', prompt: 'p', model: 'm' });
    expect(posted()).toMatchObject([{ url: 'https://x.test/a.png', studio: 'image', type: 'image', prompt: 'p' }]);
  });

  it('keeps a result in the retry queue when the upload fails, and sends it next time', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    await saveGenerationToAccount('video', 'video', { id: 'a', url: 'https://x.test/a.mp4' });
    expect(JSON.parse(store.get('sv_go_history_unsent:user_1')!)).toHaveLength(1);
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true });
    await saveGenerationToAccount('video', 'video', { id: 'b', url: 'https://x.test/b.mp4' });
    expect(posted().map((i: any) => i.url)).toEqual(['https://x.test/b.mp4', 'https://x.test/a.mp4']);
    expect(store.has('sv_go_history_unsent:user_1')).toBe(false);
  });

  it('ignores signed-out use and non-https results', async () => {
    vi.mocked(getUserId).mockReturnValue(null as any);
    await saveGenerationToAccount('image', 'image', { url: 'https://x.test/a.png' });
    vi.mocked(getUserId).mockReturnValue('user_1');
    await saveGenerationToAccount('image', 'image', { url: 'blob:abc' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uploads browser history once per account, reading Cinema prompt and numeric time', async () => {
    fetchMock.mockResolvedValue({ ok: true });
    store.set('cinema_history', JSON.stringify([{ url: 'https://x.test/c.png', timestamp: 1700000000000, settings: { prompt: 'cine' } }]));
    store.set('video_history', JSON.stringify([{ id: 'v', url: 'https://x.test/v.mp4' }]));
    await claimLocalHistory();
    const items = posted();
    expect(items).toHaveLength(2);
    expect(items.find((i: any) => i.studio === 'cinema')).toMatchObject({ type: 'image', prompt: 'cine', timestamp: '2023-11-14T22:13:20.000Z' });
    fetchMock.mockClear();
    await claimLocalHistory();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('completions reported by the studios', () => {
  it('reads the common { url, model, prompt, type } shape', () => {
    expect(itemsFromCompletion('video', { url: 'https://x.test/v.mp4', model: 'm', prompt: 'p', type: 'video' }))
      .toMatchObject([{ studio: 'video', type: 'video', url: 'https://x.test/v.mp4', prompt: 'p', model: 'm' }]);
  });

  it('maps Cinema to an image and falls back to the tab or the file type when type is missing', () => {
    expect(itemsFromCompletion('cinema', { url: 'https://x.test/c', type: 'cinema' })[0].type).toBe('image');
    expect(itemsFromCompletion('lipsync', { url: 'https://x.test/l.mp4' })[0].type).toBe('video');
    expect(itemsFromCompletion('recast', { url: 'https://x.test/r.webm' })[0].type).toBe('video');
    expect(itemsFromCompletion('audio', { url: 'https://x.test/a.mp3' })[0].type).toBe('audio');
    expect(itemsFromCompletion('layers', { url: 'https://x.test/l' })[0].type).toBe('image');
  });

  it('keeps every output of a multi-output result (Layers, GO AI Studio) once', () => {
    const items = itemsFromCompletion('layers', { images: ['https://x.test/1.png', { url: 'https://x.test/2.png' }, 'https://x.test/1.png'] });
    expect(items.map((i) => i.url)).toEqual(['https://x.test/1.png', 'https://x.test/2.png']);
    expect(itemsFromCompletion('muapi-studio', { outputs: ['https://x.test/a.mp4', 'https://x.test/b.mp4'], type: 'video' })).toHaveLength(2);
  });

  it('reads the Edit shape and Motion Control entries', () => {
    expect(itemsFromCompletion('edit', { url: 'https://x.test/e.png', tool: 'upscale', model: 'u' })[0]).toMatchObject({ parameters: { tool: 'upscale' } });
    expect(itemsFromCompletion('motion-control', { id: 1, url: 'https://x.test/m.mp4', aspectRatio: '9:16', timestamp: 1700000000000 })[0])
      .toMatchObject({ parameters: { aspectRatio: '9:16' }, timestamp: '2023-11-14T22:13:20.000Z' });
  });

  it('imports the live studios\' browser history once, from every history field', async () => {
    (globalThis as any).localStorage.key = (i: number) => [...store.keys()][i] ?? null;
    Object.defineProperty(globalThis.localStorage, 'length', { get: () => store.size, configurable: true });
    store.set('hg_image_studio_persistent:abc', JSON.stringify({ localHistory: [{ url: 'https://x.test/i.png', prompt: 'p' }] }));
    store.set('hg_lipsync_studio_persistent', JSON.stringify({ internalHistory: [{ url: 'https://x.test/l.mp4' }] }));
    store.set('hg_motion_control_studio_persistent', JSON.stringify({ history: [{ url: 'https://x.test/m.mp4' }] }));
    store.set('hg_video_studio_other', JSON.stringify({ localHistory: [{ url: 'https://x.test/no.mp4' }] }));
    expect(liveStudioHistory().map((i: any) => [i.studio, i.type])).toEqual([['image', 'image'], ['lipsync', 'video'], ['motion-control', 'video']]);
    fetchMock.mockResolvedValue({ ok: true });
    await claimLocalHistory();
    expect(posted()).toHaveLength(3);
  });

  it('ignores results with no https url (blob, data, missing)', () => {
    expect(itemsFromCompletion('image', { url: 'blob:abc' })).toEqual([]);
    expect(itemsFromCompletion('image', { url: 'data:image/png;base64,AAAA' })).toEqual([]);
    expect(itemsFromCompletion('image', undefined)).toEqual([]);
  });

  it('sends the items to the account and does nothing when signed out', async () => {
    fetchMock.mockResolvedValue({ ok: true });
    await saveCompletedToAccount('image', { url: 'https://x.test/i.png', prompt: 'p', type: 'image' });
    expect(posted()).toMatchObject([{ url: 'https://x.test/i.png', studio: 'image' }]);
    fetchMock.mockClear();
    vi.mocked(getUserId).mockReturnValue(null as any);
    await saveCompletedToAccount('image', { url: 'https://x.test/j.png' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
