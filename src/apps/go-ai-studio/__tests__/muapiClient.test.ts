import { describe, expect, it, vi } from 'vitest';
import { ApiError, MuapiClient, describeFailure, errorMessage, isKeyRejection, normalizeStatus, pollUntilDone } from '../svStudio/muapiClient';

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init });

const make = (handler: (url: string, init: RequestInit) => Response | Promise<Response>, extra = {}) => {
  const fetchImpl = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => handler(String(url), init || {}));
  const client = new MuapiClient({ apiKey: '  key-123  ', fetchImpl: fetchImpl as unknown as typeof fetch, ...extra });
  return { client, fetchImpl };
};

describe('MuapiClient key handling', () => {
  it('sends the trimmed key as x-api-key to the same-origin proxy', async () => {
    const { client, fetchImpl } = make(() => json({ models: [{ name: 'm' }] }));
    await client.models();
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('/api/v1/models');
    expect(new Headers((init as RequestInit).headers).get('x-api-key')).toBe('key-123');
  });

  it('refuses to call anything without a key, and does not hit the network', async () => {
    const { client, fetchImpl } = make(() => json({}), {});
    const keyless = new MuapiClient({ apiKey: '   ', fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(keyless.hasKey).toBe(false);
    await expect(keyless.balance()).rejects.toMatchObject({ status: 401 });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(client.hasKey).toBe(true);
  });

  it('reports a rejected key (401, or 403 naming the key) but not other 403s', async () => {
    const onKeyRejected = vi.fn();
    const { client } = make((url) => (url.includes('balance')
      ? json({ error: 'Unauthorized' }, { status: 401 })
      : url.includes('history') ? json({ detail: 'Invalid API key' }, { status: 403 })
        : json({ error: 'SMARTVIDEO_GO required' }, { status: 403 })), { onKeyRejected });
    await expect(client.balance()).rejects.toMatchObject({ status: 401 });
    expect(onKeyRejected).toHaveBeenCalledTimes(1);
    await expect(client.history()).rejects.toBeInstanceOf(ApiError);
    expect(onKeyRejected).toHaveBeenCalledTimes(2);
    await expect(client.model('x')).rejects.toMatchObject({ status: 403 });
    expect(onKeyRejected).toHaveBeenCalledTimes(2);
  });

  it('classifies key rejections', () => {
    expect(isKeyRejection(401, null)).toBe(true);
    expect(isKeyRejection(403, { error: 'bad x-api-key' })).toBe(true);
    expect(isKeyRejection(403, { error: 'forbidden' })).toBe(false);
    expect(isKeyRejection(500, null, 'api key')).toBe(false);
  });
});

describe('MuapiClient requests', () => {
  it('reads the catalog once per client and retries after a failure', async () => {
    let calls = 0;
    const { client } = make(() => (++calls === 1 ? json({ error: 'down' }, { status: 502 }) : json({ models: [{ name: 'a' }, { name: 'b' }] })));
    await expect(client.models()).rejects.toMatchObject({ status: 502 });
    expect((await client.models()).map((m) => m.name)).toEqual(['a', 'b']);
    await client.models();
    expect(calls).toBe(2);
  });

  it('does not cache a catalog that is not a model list', async () => {
    let calls = 0;
    const { client } = make(() => (++calls === 1 ? json({ message: '<html>bad gateway</html>' }) : json({ models: [] })));
    await expect(client.models()).rejects.toMatchObject({ status: 502 });
    expect(await client.models()).toEqual([]);
    expect(calls).toBe(2);
  });

  it('accepts a bare array as the catalog', async () => {
    const { client } = make(() => json([{ name: 'a' }]));
    expect(await client.models()).toEqual([{ name: 'a' }]);
  });

  it('loads one model, encoding its name', async () => {
    const { client, fetchImpl } = make(() => json({ name: 'a/b' }));
    await client.model('a/b');
    expect(fetchImpl.mock.calls[0][0]).toBe('/api/v1/models/a%2Fb');
  });

  it('estimates cost with a JSON body', async () => {
    const { client, fetchImpl } = make(() => json({ cost: 0.12 }));
    expect(await client.estimate('m', { prompt: 'x' })).toEqual({ cost: 0.12 });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('/api/v1/models/m/estimate-cost');
    expect((init as RequestInit).method).toBe('POST');
    expect((init as RequestInit).body).toBe('{"prompt":"x"}');
  });

  it('submits to the endpoint_url (with or without the /api/v1 prefix) and returns the request id', async () => {
    const { client, fetchImpl } = make(() => json({ request_id: 'r1', cost: { amount_usd: 0.5 } }));
    expect(await client.submit('veo3-text-to-video', { prompt: 'p' })).toEqual({ requestId: 'r1', cost: 0.5 });
    await client.submit('/api/v1/other', {});
    await client.submit('/slash', {});
    expect(fetchImpl.mock.calls.map((c) => c[0])).toEqual(['/api/v1/veo3-text-to-video', '/api/v1/other', '/api/v1/slash']);
  });

  it('fails when a submit returns no request id', async () => {
    const { client } = make(() => json({ ok: true }));
    await expect(client.submit('m', {})).rejects.toMatchObject({ status: 502 });
  });

  it('reads the balance as a number, or null when it is missing', async () => {
    expect(await make(() => json({ balance: 12.5 })).client.balance()).toBe(12.5);
    expect(await make(() => json({})).client.balance()).toBeNull();
    expect(await make(() => json({ balance: 'n/a' })).client.balance()).toBeNull();
  });

  it('uploads a file as multipart and accepts the url in any known place', async () => {
    const { client, fetchImpl } = make(() => json({ data: { url: 'https://cdn.example.com/u.png' } }));
    expect(await client.upload(new File(['x'], 'a.png', { type: 'image/png' }))).toBe('https://cdn.example.com/u.png');
    const init = fetchImpl.mock.calls[0][1] as RequestInit;
    expect(init.body).toBeInstanceOf(FormData);
    expect(new Headers(init.headers).get('content-type')).toBeNull();
    const none = make(() => json({}));
    await expect(none.client.upload(new Blob(['x']))).rejects.toThrow('Upload returned no URL');
  });

  describe('files over 4.5 MB', () => {
    const MB = 1024 * 1024;
    const sized = (name: string, type: string, bytes: number) => Object.defineProperty(new File(['x'], name, { type }), 'size', { value: bytes });
    const slot = { assetId: 'a', bucket: 'personalization-assets', path: 'user_1/a/clip.mp4', token: 'tok' };

    const large = (handler: (url: string, init: RequestInit) => Response, extra: Record<string, unknown> = {}) => {
      const putSigned = vi.fn(async () => undefined);
      return { putSigned, ...make(handler, { putSigned, ...extra }) };
    };

    it('signs a slot, writes the file there, then asks the server to host the stored copy', async () => {
      const { client, fetchImpl, putSigned } = large((url) => (url.endsWith('durable=sign')
        ? json(slot)
        : json({ url: 'https://cdn.example.com/big.mp4' })));
      const file = sized('clip.mp4', 'video/mp4', 20 * MB);
      expect(await client.upload(file)).toBe('https://cdn.example.com/big.mp4');

      const calls = fetchImpl.mock.calls.map((c) => [c[0], (c[1] as RequestInit).method]);
      expect(calls).toEqual([
        ['/api/v1/upload_file?durable=sign', 'POST'],
        ['/api/v1/upload_file?durable=resolve', 'POST'],
      ]);
      const sign = JSON.parse(String((fetchImpl.mock.calls[0][1] as RequestInit).body));
      expect(sign).toMatchObject({ name: 'clip.mp4', type: 'video/mp4', size: 20 * MB });
      expect(sign.durable_asset_id).toMatch(/^goai-[A-Za-z0-9-]+$/);
      expect(JSON.parse(String((fetchImpl.mock.calls[1][1] as RequestInit).body))).toEqual({ durable_asset_id: sign.durable_asset_id });
      expect(new Headers((fetchImpl.mock.calls[1][1] as RequestInit).headers).get('x-api-key')).toBe('key-123');
      // The file's bytes never ride a function request: only the signed slot receives them.
      expect(putSigned).toHaveBeenCalledWith(slot, file);
      for (const [, init] of fetchImpl.mock.calls) expect((init as RequestInit).body).not.toBeInstanceOf(FormData);
    });

    it('keeps files up to 4.5 MB on the single-request route', async () => {
      const { client, fetchImpl, putSigned } = large(() => json({ url: 'https://cdn.example.com/small.mp4' }));
      await client.upload(sized('s.mp4', 'video/mp4', 4 * MB));
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      expect(fetchImpl.mock.calls[0][0]).toBe('/api/v1/upload_file');
      expect(putSigned).not.toHaveBeenCalled();
    });

    it('refuses a file over its limit before any request: video 50 MB, images and audio 10 MB', async () => {
      const { client, fetchImpl } = large(() => json({}));
      await expect(client.upload(sized('v.mp4', 'video/mp4', 51 * MB))).rejects.toMatchObject({ status: 413, message: expect.stringContaining('over 50 MB') });
      await expect(client.upload(sized('p.png', 'image/png', 11 * MB))).rejects.toMatchObject({ status: 413, message: expect.stringContaining('over 10 MB') });
      await expect(client.upload(sized('a.mp3', 'audio/mpeg', 11 * MB))).rejects.toMatchObject({ status: 413 });
      expect(fetchImpl).not.toHaveBeenCalled();
    });

    it('says to sign in when the server has no session, without calling it a key problem', async () => {
      const onKeyRejected = vi.fn();
      const { client, putSigned } = large(() => json({ error: 'Sign in to upload files larger than 4.5 MB.', code: 'SIGN_IN_REQUIRED' }, { status: 401 }), { onKeyRejected });
      await expect(client.upload(sized('clip.mp4', 'video/mp4', 20 * MB))).rejects.toMatchObject({ status: 401, message: expect.stringContaining('Sign in') });
      expect(onKeyRejected).not.toHaveBeenCalled();
      expect(putSigned).not.toHaveBeenCalled();
    });

    it('stops when the file cannot be written to storage, and never asks the server to host it', async () => {
      const { client, fetchImpl } = large(() => json(slot), {
        putSigned: async () => { throw new ApiError('The file could not be saved for upload.', 502); },
      });
      await expect(client.upload(sized('clip.mp4', 'video/mp4', 20 * MB))).rejects.toMatchObject({ status: 502 });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it('still reports a rejected MuAPI key when hosting the stored copy fails with 401', async () => {
      const onKeyRejected = vi.fn();
      const { client } = large((url) => (url.endsWith('durable=sign') ? json(slot) : json({ error: 'Unauthorized' }, { status: 401 })), { onKeyRejected });
      await expect(client.upload(sized('clip.mp4', 'video/mp4', 20 * MB))).rejects.toMatchObject({ status: 401 });
      expect(onKeyRejected).toHaveBeenCalledTimes(1);
    });
  });

  it('pages through history with a cursor', async () => {
    const { client, fetchImpl } = make(() => json({ items: [], next_cursor: null }));
    await client.history();
    await client.history('abc', 10);
    expect(fetchImpl.mock.calls.map((c) => c[0])).toEqual(['/api/v1/history?limit=30', '/api/v1/history?limit=10&cursor=abc']);
  });
});

describe('error handling', () => {
  it('picks the best message from the shapes MuAPI and the proxy return', () => {
    expect(errorMessage({ detail: { error: { message: 'nested' } } }, 'f')).toBe('nested');
    expect(errorMessage({ detail: 'plain' }, 'f')).toBe('plain');
    expect(errorMessage({ error: 'proxy' }, 'f')).toBe('proxy');
    expect(errorMessage({ message: 'm' }, 'f')).toBe('m');
    expect(errorMessage(null, 'fallback')).toBe('fallback');
  });

  it('carries the status and Retry-After, and rejects non-JSON success bodies', async () => {
    const { client } = make((url) => (url.includes('history')
      ? new Response('slow down', { status: 429, headers: { 'retry-after': '7' } })
      : new Response('<html>', { status: 200 })));
    await expect(client.history()).rejects.toMatchObject({ status: 429, retryAfterMs: 7000 });
    await expect(client.balance()).rejects.toMatchObject({ status: 502, message: 'Unexpected non-JSON response from the server' });
  });

  it('describes a failed generation whatever shape the error has', () => {
    expect(describeFailure('boom')).toBe('boom');
    expect(describeFailure({ message: 'obj' })).toBe('obj');
    expect(describeFailure({ code: 1 })).toBe('{"code":1}');
    expect(describeFailure(undefined)).toBeUndefined();
  });

  it('maps statuses', () => {
    expect(['succeeded', 'success', 'completed'].map(normalizeStatus)).toEqual(['completed', 'completed', 'completed']);
    expect(['error', 'cancelled', 'failed'].map(normalizeStatus)).toEqual(['failed', 'failed', 'failed']);
    expect(normalizeStatus('pending')).toBe('pending');
    expect(normalizeStatus('queued')).toBe('processing');
  });
});

describe('poll', () => {
  const poll = (statuses: Array<Record<string, unknown> | ApiError>) => {
    const calls: unknown[] = [];
    const { client } = make(() => {
      const next = statuses.shift();
      calls.push(next);
      if (next instanceof ApiError) return json({ error: next.message }, { status: next.status, headers: next.retryAfterMs ? { 'retry-after': String(next.retryAfterMs / 1000) } : {} });
      return json(next);
    });
    return { client, calls };
  };

  it('reads outputs from `outputs` or a single `url`', async () => {
    expect(await poll([{ status: 'completed', outputs: ['a', 'b'], cost: { amount_usd: 0.1 } }]).client.poll('r')).toEqual({ status: 'completed', outputs: ['a', 'b'], error: undefined, cost: 0.1 });
    expect((await poll([{ status: 'success', url: 'u' }]).client.poll('r')).outputs).toEqual(['u']);
  });

  it('polls until completed and reports each update', async () => {
    const { client } = poll([{ status: 'pending' }, { status: 'processing' }, { status: 'completed', outputs: ['https://x/o.png'] }]);
    const wait = vi.fn(async (_ms: number) => {});
    const updates: string[] = [];
    const r = await pollUntilDone(client, 'r1', { wait, onUpdate: (u) => updates.push(u.status) });
    expect(r.outputs).toEqual(['https://x/o.png']);
    expect(updates).toEqual(['pending', 'processing', 'completed']);
    expect(wait).toHaveBeenCalledTimes(2);
    expect(wait.mock.calls[1][0]).toBeGreaterThan(wait.mock.calls[0][0] as number);
  });

  it('returns a failed run with its error', async () => {
    const { client } = poll([{ status: 'failed', error: { message: 'bad prompt' } }]);
    expect(await pollUntilDone(client, 'r', { wait: async () => {} })).toMatchObject({ status: 'failed', error: 'bad prompt' });
  });

  it('waits for Retry-After on a 429 and then carries on', async () => {
    const { client } = poll([new ApiError('slow', 429, 9000), { status: 'completed', outputs: ['o'] }]);
    const wait = vi.fn(async () => {});
    const r = await pollUntilDone(client, 'r', { wait });
    expect(r.status).toBe('completed');
    expect(wait).toHaveBeenCalledWith(9000, undefined);
  });

  it('retries transient errors and gives up on the fifth in a row', async () => {
    const boom = () => new ApiError('boom', 500);
    const ok = poll([boom(), boom(), { status: 'completed', outputs: ['o'] }]);
    expect((await pollUntilDone(ok.client, 'r', { wait: async () => {} })).status).toBe('completed');
    const bad = poll([boom(), boom(), boom(), boom(), boom(), boom()]);
    await expect(pollUntilDone(bad.client, 'r', { wait: async () => {} })).rejects.toMatchObject({ status: 500 });
    expect(bad.calls).toHaveLength(5);
  });

  it('stops at once when the key is refused', async () => {
    const { client, calls } = poll([new ApiError('no', 401), { status: 'completed', outputs: ['o'] }]);
    await expect(pollUntilDone(client, 'r', { wait: async () => {} })).rejects.toMatchObject({ status: 401 });
    expect(calls).toHaveLength(1);
  });

  it('can be aborted', async () => {
    const { client } = poll([{ status: 'processing' }, { status: 'processing' }]);
    const controller = new AbortController();
    const wait = vi.fn(async () => { controller.abort(); });
    await expect(pollUntilDone(client, 'r', { wait, signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('rejects when cancelled during the wait that ends the deadline', async () => {
    const { client } = poll([{ status: 'processing' }]);
    const controller = new AbortController();
    const wait = vi.fn(async () => { await new Promise((r) => setTimeout(r, 15)); controller.abort(); });
    await expect(pollUntilDone(client, 'r', { timeoutMs: 5, intervalMs: 1, wait, signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('reports a timeout as a failed run', async () => {
    const { client } = poll([{ status: 'processing' }]);
    expect(await pollUntilDone(client, 'r', { timeoutMs: 0, wait: async () => {} })).toMatchObject({ status: 'failed', error: 'Timed out waiting for the result', timedOut: true });
  });
});
