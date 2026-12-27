// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const auth = vi.hoisted(() => ({ user: vi.fn() }));
vi.mock('@/app/api/motion-studio/lib/auth', () => ({ requireMotionStudioUser: auth.user }));
vi.mock('@/app/api/design-agent/lib/auth', () => ({ getDesignAgentApiKey: async () => 'user-key' }));

import { POST, GET } from '../app/api/microdrama/[[...path]]/route';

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
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ idea: 'a', aspect_ratio: '1:1', characters: [], images: [], owner: 'u1', muapi_key: 'user-key' });
  });

  it('forwards the chosen model but never an endpoint from the browser', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ job_id: 'j' })));
    await POST(new NextRequest('http://x/api/microdrama/jobs', { method: 'POST', body: JSON.stringify({ idea: 'a', video_model: 'veo3-image-to-video', clip_seconds: null, endpoint: 'anything' }) }), ctx('jobs'));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ idea: 'a', video_model: 'veo3-image-to-video', clip_seconds: null, characters: [], images: [], owner: 'u1', muapi_key: 'user-key' });
  });

  const upload = (body: object) => POST(new NextRequest('http://x/api/microdrama/jobs', { method: 'POST', body: JSON.stringify({ idea: 'a', ...body }) }), ctx('jobs'));

  it('forwards only the name and MuAPI link of an upload', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ job_id: 'j' })));
    await upload({ characters: [{ name: ' Maya ', url: 'https://cdn.muapi.ai/a.png', extra: 1 }] });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).characters).toEqual([{ name: 'Maya', url: 'https://cdn.muapi.ai/a.png' }]);
  });

  it('refuses links that are not MuAPI uploads, bad names and too many', async () => {
    const url = 'https://cdn.muapi.ai/a.png';
    for (const body of [
      { characters: [{ name: 'A', url: 'https://evil.example/a.png' }] },
      { images: [{ name: 'A', url: 'http://cdn.muapi.ai/a.png' }] },
      { characters: [{ name: '', url }] },
      { images: [{ name: 'x'.repeat(41), url }] },
      { characters: ['A', 'B', 'C', 'D'].map((name) => ({ name, url })) },
      { characters: 'nope' },
    ]) expect((await upload(body)).status, JSON.stringify(body)).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('turns the gateway video path into a link and rejects other paths', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ status: 'completed', video_path: '/videos/a' })));
    const id = 'a'.repeat(32);
    const res = await GET(new NextRequest(`http://x/api/microdrama/jobs/${id}`), ctx('jobs', id));
    expect((await res.json()).video_url).toBe('https://gw.example/videos/a');
    expect((await GET(new NextRequest('http://x/api/microdrama/etc'), ctx('etc'))).status).toBe(404);
  });
});
