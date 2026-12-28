import { beforeEach, describe, expect, it, vi } from 'vitest';

const state: any = {};
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: state.userId }) }));
vi.mock('../src/lib/supabaseServer', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({ eq: (_c: string, user: string) => ({ eq: () => ({ maybeSingle: async () => ({ data: user === 'owner' ? { id: 1, thumbnail_url: state.saved?.() } : null }) }) }) }),
      update: (values: any) => ({ eq: (_c: string, user: string) => ({ eq: async () => { state.updated = { user, values }; return { error: state.fail }; } }) }),
    }),
    storage: { from: () => ({ upload: async (path: string) => { state.path = path; return {}; }, remove: async (paths: string[]) => { state.removed = paths; return {}; }, getPublicUrl: (path: string) => ({ data: { publicUrl: `https://files/${path}` } }) }) },
  }),
}));

import { POST } from '../app/api/generations/thumbnail/route';

const url = 'https://cdn.example.com/a.mp4';
const jpeg = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64')}`;
const post = (body: any) => POST(new Request('http://x/api/generations/thumbnail', { method: 'POST', body: JSON.stringify(body) }));

describe('POST /api/generations/thumbnail', () => {
  beforeEach(() => { state.userId = 'owner'; state.updated = undefined; state.path = undefined; state.fail = undefined; state.removed = undefined; state.saved = undefined; });
  it('stores the picture under the account and saves its address', async () => {
    const res = await post({ url, image: jpeg });
    expect(res.status).toBe(200);
    expect(state.path).toMatch(/^go\/owner\/thumb-.+\.jpg$/);
    expect(state.updated).toEqual({ user: 'owner', values: { thumbnail_url: `https://files/${state.path}` } });
  });
  it('does not keep a picture the video could not be pointed at', async () => {
    state.fail = { message: 'no' };
    expect((await post({ url, image: jpeg })).status).toBe(500);
    expect(state.removed).toEqual([state.path]);
  });
  it('keeps the picture when the write landed but the reply was lost', async () => {
    state.fail = { message: 'timeout' };
    state.saved = () => (state.path ? `https://files/${state.path}` : null);
    expect((await post({ url, image: jpeg })).status).toBe(500);
    expect(state.removed).toBeUndefined();
  });
  it('removes the thumbnail', async () => {
    await post({ url, image: null });
    expect(state.updated.values).toEqual({ thumbnail_url: null });
    expect(state.path).toBeUndefined();
  });
  it('refuses signed-out people, other people\'s videos and anything that is not a JPEG', async () => {
    state.userId = null;
    expect((await post({ url, image: jpeg })).status).toBe(401);
    state.userId = 'someone-else';
    expect((await post({ url, image: jpeg })).status).toBe(404);
    state.userId = 'owner';
    expect((await post({ url, image: 'data:image/png;base64,AAAA' })).status).toBe(400);
    expect((await post({ url, image: 'data:image/jpeg;base64,AAAA' })).status).toBe(400);
    expect(state.updated).toBeUndefined();
  });
});
