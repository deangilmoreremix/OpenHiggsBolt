import { afterEach, describe, expect, it, vi } from 'vitest';
import { MuapiClient } from '../svStudio/muapiClient';
import { setActiveClient, syncCatalog, loadModelSchema } from '../svStudio/modelRegistry';
import { estimateGeneration, missingRequired, preparePayload, submitGeneration } from '../svStudio/generationGateway';

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init });

const DETAIL = {
  name: 'demo-video', group_of: 'video', category: 'Image to Video', endpoint_url: 'demo-video-i2v',
  required_fields: ['prompt'],
  input_schema: { schemas: { input_data: { properties: {
    prompt: { type: 'string' }, image_url: { type: 'string' }, images_list: { type: 'array', items: { type: 'string' } },
    duration: { type: 'integer', enum: [5, 10] },
  } } } },
};

type Handler = (path: string, init: RequestInit) => Response | Promise<Response>;
async function setup(handler: Handler) {
  const calls: Array<{ path: string; init: RequestInit }> = [];
  const fetchImpl = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const path = String(url);
    calls.push({ path, init: init || {} });
    if (path === '/api/v1/models') return json({ models: [{ name: 'demo-video', group_of: 'video', category: 'Image to Video', endpoint_url: 'demo-video-i2v', cost: 0.2 }] });
    if (path === '/api/v1/models/demo-video') return json(DETAIL);
    return handler(path, init || {});
  });
  const client = new MuapiClient({ apiKey: 'k', fetchImpl: fetchImpl as unknown as typeof fetch });
  setActiveClient(client);
  await syncCatalog();
  await loadModelSchema('demo-video');
  return { client, calls };
}

afterEach(() => { setActiveClient(null); vi.unstubAllGlobals(); });

const fast = { wait: async () => {}, intervalMs: 1 };

describe('submitGeneration', () => {
  it('submits the cleaned payload, polls, and returns the finished job', async () => {
    let polls = 0;
    const { client, calls } = await setup((path) => {
      if (path === '/api/v1/demo-video-i2v') return json({ request_id: 'req-1' });
      if (path === '/api/v1/predictions/req-1/result') return json(++polls < 2 ? { status: 'processing' } : { status: 'completed', outputs: ['https://cdn.example.com/o.mp4'], cost: { amount_usd: 0.21 } });
      return json({}, { status: 404 });
    });
    const job = await submitGeneration({ modelId: 'demo-video', values: { prompt: 'a dog', image_url: '', images_list: [], duration: '10' } }, { client, ...fast });
    expect(job).toMatchObject({ id: 'req-1', requestId: 'req-1', status: 'completed', output: 'https://cdn.example.com/o.mp4', outputType: 'video', mode: 'video', cost: 0.21, modelName: 'demo-video' });
    const submit = calls.find((c) => c.path === '/api/v1/demo-video-i2v')!;
    expect(JSON.parse(String(submit.init.body))).toEqual({ prompt: 'a dog', duration: 10 });
    expect(polls).toBe(2);
  });

  it('loads the model detail first, so a retry of an unopened model posts to its real endpoint_url', async () => {
    const calls: string[] = [];
    const fetchImpl = vi.fn(async (url: RequestInfo | URL) => {
      const path = String(url);
      calls.push(path);
      if (path === '/api/v1/models') return json({ models: [{ name: 'demo-video', group_of: 'video', category: 'Image to Video', cost: 0.2 }] });
      if (path === '/api/v1/models/demo-video') return json(DETAIL);
      if (path === '/api/v1/demo-video-i2v') return json({ request_id: 'r9' });
      if (path === '/api/v1/predictions/r9/result') return json({ status: 'completed', outputs: ['https://cdn.example.com/o.mp4'] });
      return json({}, { status: 404 });
    });
    const client = new MuapiClient({ apiKey: 'k', fetchImpl: fetchImpl as unknown as typeof fetch });
    setActiveClient(client);
    await syncCatalog();
    // the form never opened this model, as with Retry on an old history card
    const job = await submitGeneration({ modelId: 'demo-video', values: { prompt: 'again' } }, { client, ...fast });
    expect(job.status).toBe('completed');
    expect(calls).toContain('/api/v1/models/demo-video');
    expect(calls).toContain('/api/v1/demo-video-i2v');
    expect(calls).not.toContain('/api/v1/demo-video');
  });

  it('treats a wait that ran out as lost contact, not a plain failure', async () => {
    const { client } = await setup((path) => (path === '/api/v1/demo-video-i2v' ? json({ request_id: 'req-slow' }) : json({ status: 'processing' })));
    const job = await submitGeneration({ modelId: 'demo-video', values: { prompt: 'p' } }, { client, ...fast, timeoutMs: 0 });
    expect(job).toMatchObject({ status: 'failed', pollLost: true, requestId: 'req-slow' });
  });

  it('does not send a paid request once the studio was closed or the key changed', async () => {
    const { client, calls } = await setup(() => json({ request_id: 'never' }));
    const controller = new AbortController();
    controller.abort();
    await expect(submitGeneration({ modelId: 'demo-video', values: { prompt: 'p' } }, { client, signal: controller.signal, ...fast })).rejects.toMatchObject({ name: 'AbortError' });
    expect(calls.some((c) => c.path === '/api/v1/demo-video-i2v')).toBe(false);
  });

  it('uploads browser-local files first and sends their hosted urls in the shape the schema wants', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Blob(['x'], { type: 'image/png' }))));
    const { client, calls } = await setup((path) => {
      if (path === '/api/v1/upload_file') return json({ url: 'https://cdn.example.com/up.png' });
      if (path === '/api/v1/demo-video-i2v') return json({ request_id: 'r2' });
      return json({ status: 'completed', outputs: ['https://cdn.example.com/o.mp4'] });
    });
    // the gateway's own fetch of the blob: URL goes through the stubbed global, MuAPI calls through the client
    const job = await submitGeneration({ modelId: 'demo-video', values: { prompt: 'p', image_url: ['blob:abc'], images_list: 'blob:def' } }, { client, ...fast });
    expect(job.status).toBe('completed');
    expect(calls.filter((c) => c.path === '/api/v1/upload_file')).toHaveLength(2);
    const body = JSON.parse(String(calls.find((c) => c.path === '/api/v1/demo-video-i2v')!.init.body));
    expect(body.image_url).toBe('https://cdn.example.com/up.png');
    expect(body.images_list).toEqual(['https://cdn.example.com/up.png']);
  });

  it('keeps the accepted request id and cost when polling breaks after a successful submit', async () => {
    const { client } = await setup((path) => {
      if (path === '/api/v1/demo-video-i2v') return json({ request_id: 'req-lost', cost: { amount_usd: 0.3 } });
      throw new TypeError('network down');
    });
    const job = await submitGeneration({ modelId: 'demo-video', values: { prompt: 'p' } }, { client, ...fast });
    expect(job).toMatchObject({ status: 'failed', pollLost: true, requestId: 'req-lost', id: 'req-lost' });
    expect(job.error).toMatch(/may still finish/i);
  });

  it('returns a failed job (not a throw) when MuAPI rejects the request, with its message', async () => {
    const { client } = await setup(() => json({ detail: 'Insufficient balance' }, { status: 402 }));
    const job = await submitGeneration({ modelId: 'demo-video', values: { prompt: 'p' } }, { client, ...fast });
    expect(job).toMatchObject({ status: 'failed', error: 'Insufficient balance' });
  });

  it('returns a failed job when the run fails, or finishes without an output', async () => {
    const failed = await setup((path) => (path.endsWith('demo-video-i2v') ? json({ request_id: 'a' }) : json({ status: 'failed', error: 'content policy' })));
    expect(await submitGeneration({ modelId: 'demo-video', values: { prompt: 'p' } }, { client: failed.client, ...fast })).toMatchObject({ status: 'failed', error: 'content policy' });
    const empty = await setup((path) => (path.endsWith('demo-video-i2v') ? json({ request_id: 'b' }) : json({ status: 'completed', outputs: [] })));
    expect(await submitGeneration({ modelId: 'demo-video', values: { prompt: 'p' } }, { client: empty.client, ...fast })).toMatchObject({ status: 'failed', error: 'The model finished but returned no output URL.' });
  });

  it('fails clearly for an unknown model or a missing key, and re-throws an abort', async () => {
    const { client } = await setup(() => json({ request_id: 'c' }));
    await expect(submitGeneration({ modelId: 'nope', values: {} }, { client })).rejects.toThrow('not found');
    await expect(submitGeneration({ modelId: 'demo-video', values: {} }, { client: new MuapiClient({ apiKey: '' }) })).rejects.toThrow('Add your MuAPI key');
    const controller = new AbortController();
    controller.abort();
    const running = await setup((path) => (path.endsWith('demo-video-i2v') ? json({ request_id: 'd' }) : json({ status: 'processing' })));
    await expect(submitGeneration({ modelId: 'demo-video', values: { prompt: 'p' } }, { client: running.client, signal: controller.signal, ...fast })).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('estimateGeneration', () => {
  it('uses the estimate endpoint and ignores browser-local files', async () => {
    const { calls } = await setup((path) => (path.endsWith('/estimate-cost') ? json({ cost: 0.75 }) : json({})));
    const r = await estimateGeneration({ modelId: 'demo-video', values: { prompt: 'p', image_url: 'blob:x', duration: 5 } });
    expect(r).toEqual({ estimatedCost: 0.75, modelName: 'demo-video' });
    expect(JSON.parse(String(calls.find((c) => c.path.endsWith('/estimate-cost'))!.init.body))).toEqual({ prompt: 'p', duration: 5 });
  });

  it('falls back to the catalog price when the estimate fails', async () => {
    await setup(() => json({ error: 'x' }, { status: 500 }));
    expect(await estimateGeneration({ modelId: 'demo-video', values: { prompt: 'p' } })).toEqual({ estimatedCost: 0.2, modelName: 'demo-video' });
    expect(await estimateGeneration({ modelId: 'unknown', values: {} })).toEqual({ estimatedCost: 0, modelName: 'unknown' });
  });
});

describe('helpers', () => {
  it('preparePayload drops empties and matches shapes', async () => {
    const upload = vi.fn(async () => 'https://h/x');
    const out = await preparePayload({ a: { type: 'array' }, b: { type: 'string' }, n: { type: 'number' } }, { a: 'one', b: ['x', 'y'], n: '2.5', empty: '', none: null, list: [] }, upload);
    expect(out).toEqual({ a: ['one'], b: 'x', n: 2.5 });
    expect(upload).not.toHaveBeenCalled();
  });

  it('preparePayload keeps a prompt that merely starts with data: as text, and still hosts real local files', async () => {
    const upload = vi.fn(async () => 'https://h/x');
    const fetchMock = vi.fn(async () => new Response(new Blob(['x'], { type: 'image/png' })));
    vi.stubGlobal('fetch', fetchMock);
    const out = await preparePayload({ prompt: { type: 'string' }, image_url: { type: 'string' } }, { prompt: 'data: describe this table', image_url: 'blob:http://x/abc' }, upload);
    const textual = await preparePayload({ prompt: { type: 'string' } }, { prompt: 'data:text/plain,describe this table' }, upload);
    // Even text that is shaped like a real data URL stays text outside an upload field.
    const lookalike = await preparePayload({ prompt: { type: 'string' }, image_url: { type: 'string' } }, { prompt: 'data:image/png;base64,SGVsbG8=', image_url: 'data:image/png;base64,SGVsbG8=' }, upload);
    vi.unstubAllGlobals();
    expect(textual).toEqual({ prompt: 'data:text/plain,describe this table' });
    expect(lookalike).toEqual({ prompt: 'data:image/png;base64,SGVsbG8=', image_url: 'https://h/x' });
    expect(out).toEqual({ prompt: 'data: describe this table', image_url: 'https://h/x' });
    expect(upload).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('missingRequired names the first empty required input', () => {
    const schema = { prompt: { required: true, title: 'Prompt' }, image_url: { required: true, title: 'Image' }, seed: {} };
    expect(missingRequired(schema, { prompt: 'x' })).toBe('Image');
    expect(missingRequired(schema, { prompt: 'x', image_url: ['a'] })).toBeNull();
    expect(missingRequired(schema, { prompt: ' '.trim(), image_url: 'a' })).toBe('Prompt');
    expect(missingRequired(undefined, {})).toBeNull();
  });
});
