// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { directorPost } from '../lib/directorClient';

/** On the host the slow director steps run as background jobs (a web request is cut off at ~30 s there): the app polls them. */
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('directorPost', () => {
  it('returns the answer when the server answered inside the request', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { plan: { scenes: [] } })));
    await expect(directorPost({ mode: 'plan' })).resolves.toEqual({ plan: { scenes: [] } });
  });

  it('polls a background job until it is done, through a failed poll, and returns its answer', async () => {
    const statuses = [json(200, { state: 'running' }), json(503, { code: 'STORAGE_UNAVAILABLE' }), json(200, { state: 'done', status: 200, body: { plan: { title: 'Acme' } } })];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => (String(input).includes('/status') ? statuses.shift()! : json(202, { jobId: 'job-1', state: 'running' })));
    vi.stubGlobal('fetch', fetchMock);
    await expect(directorPost({ mode: 'plan' }, 0, { pollMs: 1 })).resolves.toEqual({ plan: { title: 'Acme' } });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(String(fetchMock.mock.calls[1][0])).toBe('/api/motion-studio/director/status?jobId=job-1');
  });

  it('throws the job\'s own error answer, as the request itself would have', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes('/status')
        ? json(200, { state: 'done', status: 429, body: { code: 'OPENAI_RATE_LIMITED', error: 'OpenAI rate limit', retryAfterMs: 5000 } })
        : json(202, { jobId: 'j', state: 'running' })));
    await expect(directorPost({ mode: 'adapt' }, 0, { pollMs: 1 })).rejects.toMatchObject({ code: 'OPENAI_RATE_LIMITED', status: 429, retryAfterMs: 5000 });
  });

  it('a signed-out poll fails at once; a job that never ends times out', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => (String(input).includes('/status') ? json(401, { error: 'UNAUTHORIZED' }) : json(202, { jobId: 'j', state: 'running' }))));
    await expect(directorPost({ mode: 'plan' }, 0, { pollMs: 1 })).rejects.toMatchObject({ status: 401 });
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => (String(input).includes('/status') ? json(200, { state: 'running' }) : json(202, { jobId: 'j', state: 'running' }))));
    await expect(directorPost({ mode: 'plan' }, 0, { pollMs: 5, maxWaitMs: 30 })).rejects.toMatchObject({ code: 'TIMEOUT' });
  });
});
