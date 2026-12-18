import { describe, it, expect, vi, beforeEach } from 'vitest';

const state: { userId: string | null; known: any[]; upserted: any[]; uploads: string[]; fetchImpl: () => Promise<any> } =
  { userId: 'user_1', known: [], upserted: [], uploads: [], fetchImpl: async () => ({}) };

vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: state.userId }) }));
vi.mock('@/server/downloadImage', () => ({ fetchWithValidatedRedirects: () => state.fetchImpl() }));
vi.mock('../src/lib/supabaseServer', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ or: async () => ({ data: state.known, error: null }) }) }),
      upsert: async (rows: any[]) => { state.upserted.push(...rows); return { error: null }; },
    }),
    storage: { from: () => ({
      upload: async (path: string) => { state.uploads.push(path); return { error: null }; },
      getPublicUrl: (path: string) => ({ data: { publicUrl: `https://store.test/${path}` } }),
    }) },
  }),
}));

import { POST } from '../app/api/generations/route';

const post = (items: any[]) => POST(new Request('http://x/api/generations', { method: 'POST', body: JSON.stringify({ items }) }));
const ok = (type: string, size = 10) => async () => ({ response: { headers: { 'content-type': type }, data: new Uint8Array(size) } });

beforeEach(() => { Object.assign(state, { userId: 'user_1', known: [], upserted: [], uploads: [], fetchImpl: ok('image/png') }); });

describe('POST /api/generations', () => {
  it('needs a signed-in user', async () => {
    state.userId = null;
    expect((await post([{ url: 'https://p.test/a.png' }])).status).toBe(401);
  });

  it('keeps a permanent copy and remembers the provider link', async () => {
    const res = await post([{ url: 'https://p.test/a.png', studio: 'image', type: 'image' }]);
    expect(await res.json()).toMatchObject({ saved: 1, stored: 1 });
    expect(state.uploads[0]).toMatch(/^go\/user_1\/.+\.png$/);
    expect(state.upserted[0]).toMatchObject({ clerk_user_id: 'user_1', parameters: { source_url: 'https://p.test/a.png', stored: true } });
    expect(state.upserted[0].url).toMatch(/^https:\/\/store\.test\/go\/user_1\//);
  });

  it('falls back to the provider link when the copy fails or the type is not allowed', async () => {
    state.fetchImpl = async () => { throw new Error('boom'); };
    await post([{ url: 'https://p.test/a.png' }]);
    state.fetchImpl = ok('text/html');
    await post([{ url: 'https://p.test/b.png' }]);
    expect(state.upserted.map((r) => r.url)).toEqual(['https://p.test/a.png', 'https://p.test/b.png']);
    expect(state.uploads).toEqual([]);
  });

  it('does not copy a result it already has', async () => {
    state.known = [{ url: 'https://store.test/go/user_1/x.png', parameters: { source_url: 'https://p.test/a.png' } }];
    const res = await post([{ url: 'https://p.test/a.png' }]);
    expect(await res.json()).toEqual({ saved: 0 });
    expect(state.uploads).toEqual([]);
  });
});
