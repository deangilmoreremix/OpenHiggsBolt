import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/lib/identity.js', () => ({ initIdentity: vi.fn(async () => null), getUserId: vi.fn(() => 'user_1') }));

import { saveGenerationToAccount, claimLocalHistory } from '../src/lib/accountGenerations.js';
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
