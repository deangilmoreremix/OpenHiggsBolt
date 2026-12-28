// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CAPTURE_POLL_TIMEOUT_MS, captureSite } from '../lib/directorClient';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const capture = { url: 'https://acme.io/', title: 'Acme', page: { url: 'p', width: 1, height: 1 }, crops: [], brand: {} };

afterEach(() => vi.unstubAllGlobals());

describe('captureSite', () => {
  it('returns the capture when the server captured inside the request', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, capture)));
    await expect(captureSite('acme.io')).resolves.toMatchObject({ title: 'Acme' });
  });

  it('polls a background capture until it is done and reports progress', async () => {
    const statuses = [json(200, { state: 'running' }), json(404, { code: 'NOT_FOUND', error: 'No such capture' }), json(200, { state: 'done', capture })];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => (String(input).includes('/status') ? statuses.shift()! : json(202, { jobId: 'job-1', state: 'running' })));
    vi.stubGlobal('fetch', fetchMock);
    const progress: number[] = [];
    await expect(captureSite('acme.io', { pollMs: 1, onProgress: (s) => progress.push(s) })).resolves.toMatchObject({ title: 'Acme' });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(String(fetchMock.mock.calls[1][0])).toContain('jobId=job-1');
    expect(progress.length).toBe(3);
  });

  it('retries once after a bare gateway 502 (the first request after a deploy), never after the app\'s own capture failure', async () => {
    const answers = [new Response('Bad Gateway', { status: 502 }), json(200, capture)];
    const fetchMock = vi.fn(async () => answers.shift()!);
    vi.stubGlobal('fetch', fetchMock);
    await expect(captureSite('acme.io', { pollMs: 1 })).resolves.toMatchObject({ title: 'Acme' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const own = vi.fn(async () => json(502, { code: 'CAPTURE_FAILED', error: 'The page could not be captured' }));
    vi.stubGlobal('fetch', own);
    await expect(captureSite('acme.io', { pollMs: 1 })).rejects.toMatchObject({ code: 'CAPTURE_FAILED' });
    expect(own).toHaveBeenCalledTimes(1);
  });

  it('fails at once with the job\'s own error', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => (String(input).includes('/status') ? json(200, { state: 'error', code: 'URL_REJECTED', error: 'That address cannot be captured.' }) : json(202, { jobId: 'j' }))));
    await expect(captureSite('acme.io', { pollMs: 1 })).rejects.toMatchObject({ code: 'URL_REJECTED', message: 'That address cannot be captured.' });
  });

  it('stops waiting when cancelled, and gives up after the longest wait', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => (String(input).includes('/status') ? json(200, { state: 'running' }) : json(202, { jobId: 'j' })));
    vi.stubGlobal('fetch', fetchMock);
    await expect(captureSite('acme.io', { pollMs: 1, cancelled: () => true })).rejects.toMatchObject({ code: 'CANCELLED' });
    await expect(captureSite('acme.io', { pollMs: 5, maxWaitMs: 30 })).rejects.toMatchObject({ code: 'TIMEOUT' });
  });

  it('drops a status request that never answers and polls again (review on #216)', async () => {
    vi.useFakeTimers();
    try {
      let polls = 0;
      const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        if (!String(input).includes('/status')) return Promise.resolve(json(202, { jobId: 'j' }));
        polls += 1;
        if (polls === 1) return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
        return Promise.resolve(json(200, { state: 'done', capture }));
      });
      vi.stubGlobal('fetch', fetchMock);
      const run = captureSite('acme.io', { pollMs: 10 });
      await vi.advanceTimersByTimeAsync(CAPTURE_POLL_TIMEOUT_MS + 50);
      await expect(run).resolves.toMatchObject({ title: 'Acme' });
      expect(polls).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a stopped build aborts the status request in flight', async () => {
    const stop = new AbortController();
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL, init?: RequestInit) => (String(input).includes('/status') ? new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))) : Promise.resolve(json(202, { jobId: 'j' })))));
    const run = captureSite('acme.io', { pollMs: 1, signal: stop.signal });
    setTimeout(() => stop.abort(), 20);
    await expect(run).rejects.toMatchObject({ code: 'CANCELLED' });
  });
});
