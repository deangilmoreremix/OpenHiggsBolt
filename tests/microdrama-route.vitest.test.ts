// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const auth = vi.hoisted(() => ({ user: vi.fn() }));
vi.mock('@/app/api/motion-studio/lib/auth', () => ({ requireMotionStudioUser: auth.user }));
vi.mock('@/app/api/design-agent/lib/auth', () => ({ getDesignAgentApiKey: async () => 'user-key' }));

import { POST, GET, PATCH } from '../app/api/microdrama/[[...path]]/route';

const ctx = (...path: string[]) => ({ params: Promise.resolve({ path }) });
const post = () => POST(new NextRequest('http://x/api/microdrama/jobs', { method: 'POST', body: JSON.stringify({ idea: 'a', aspect_ratio: '1:1', owner: 'someone-else' }) }), ctx('jobs'));

describe('/api/microdrama', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    auth.user.mockResolvedValue({ ok: true, userId: 'u1' });
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('MICRODRAMA_GATEWAY_URL', 'https://gw.example');
    vi.stubEnv('MICRODRAMA_GATEWAY_TOKEN', 'secret');
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('refuses signed-out users without calling the server', async () => {
    auth.user.mockResolvedValue({ ok: false, response: NextResponse.json({}, { status: 401 }) });
    expect((await post()).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the signed-in owner and their key, never a browser-supplied owner', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ job_id: 'j' })));
    expect((await post()).status).toBe(200);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ idea: 'a', aspect_ratio: '1:1', owner: 'u1', muapi_key: 'user-key' });
  });

  it('turns the gateway video path into a link and rejects other paths', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ status: 'completed', video_path: '/videos/a' })));
    const id = 'a'.repeat(32);
    const res = await GET(new NextRequest(`http://x/api/microdrama/jobs/${id}`), ctx('jobs', id));
    expect((await res.json()).video_url).toBe('https://gw.example/videos/a');
    expect((await GET(new NextRequest('http://x/api/microdrama/etc'), ctx('etc'))).status).toBe(404);
  });

  const pid = 'b'.repeat(32)
  const send = (handler: typeof POST, method: string, path: string, body?: unknown) =>
    handler(new NextRequest(`http://x/api/microdrama/${path}`, { method, body: body ? JSON.stringify(body) : undefined }), ctx(...path.split('/')));
  const sent = () => ({ url: fetchMock.mock.calls[0][0], method: fetchMock.mock.calls[0][1].method, body: fetchMock.mock.calls[0][1].body && JSON.parse(fetchMock.mock.calls[0][1].body) });
  const evil = { owner: 'other', muapi_key: 'stolen' };

  it('forwards each project route with only the allowed fields', async () => {
    fetchMock.mockImplementation(async () => new Response('{}'));
    const cases: [typeof POST, string, string, object, object][] = [
      [POST, 'POST', 'projects', { settings: { idea: 'a' } }, { settings: { idea: 'a' }, owner: 'u1' }],
      [PATCH, 'PATCH', `projects/${pid}`, { story: 's' }, { story: 's', owner: 'u1' }],
      [POST, 'POST', `projects/${pid}/actions`, { action: 'export', skip_missing: true }, { action: 'export', skip_missing: true, owner: 'u1', muapi_key: 'user-key' }],
      [POST, 'POST', `projects/${pid}/estimate`, { action: 'images', ids: ['a'] }, { action: 'images', ids: ['a'], owner: 'u1', muapi_key: 'user-key' }],
    ];
    for (const [handler, method, path, body, expected] of cases) {
      fetchMock.mockClear();
      await send(handler, method, path, { ...body, ...evil });
      expect(sent()).toEqual({ url: `https://gw.example/${path}`, method, body: expected });
    }
    for (const path of ['projects', `projects/${pid}`]) {
      fetchMock.mockClear();
      await send(GET, 'GET', path);
      expect(sent().url).toBe(`https://gw.example/${path}?owner=u1`);
    }
  });

  it('makes media links absolute, keeps 202 and the error text', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ story: '/media/not-a-link', shots: [{ video_url: '/media/p/a.mp4?sig=1' }], export: { srt_url: '/media/p/a.srt' } }), { status: 202 }));
    const res = await send(POST, 'POST', `projects/${pid}/actions`, { action: 'videos' });
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ story: '/media/not-a-link', shots: [{ video_url: 'https://gw.example/media/p/a.mp4?sig=1' }], export: { srt_url: 'https://gw.example/media/p/a.srt' } });
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Busy' }), { status: 409 }));
    const busy = await send(PATCH, 'PATCH', `projects/${pid}`, { story: 's' });
    expect([busy.status, (await busy.json()).error]).toEqual([409, 'Busy']);
    expect((await send(GET, 'GET', 'projects/nope')).status).toBe(404);
  });
});
