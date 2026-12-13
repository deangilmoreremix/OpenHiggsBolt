import { afterEach, describe, expect, it, vi } from 'vitest';
import { normalizeSchema } from '../svStudio/schemaNormalizer';
import { MuapiClient } from '../svStudio/muapiClient';
import {
  entryToMeta, getModelById, getModelsForTab, loadModelSchema, schemaFromEntry, searchModels, setActiveClient, syncCatalog,
} from '../svStudio/modelRegistry';

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init });

const DETAIL = {
  name: 'demo-video', group_of: 'video', category: 'Image to Video', endpoint_url: 'demo-video-i2v',
  required_fields: ['prompt', 'image_url'],
  input_schema: { schemas: { input_data: {
    'x-order-properties': ['prompt', 'image_url', 'duration', 'aspect_ratio', 'seed', 'audio'],
    properties: {
      prompt: { type: 'string', title: 'Prompt', examples: ['A dog'] },
      image_url: { type: 'string', title: 'Image' },
      duration: { type: 'int', enum: [5, 10], default: 5 },
      aspect_ratio: { type: 'string', enum: ['16:9', '9:16'], default: '16:9' },
      seed: { type: 'integer', minValue: 0, maxValue: 100 },
      audio: { type: 'boolean' },
      notes: { type: 'string', maxLength: 900 },
    },
  } } },
};

const LIST = [
  { name: 'demo-image', group_of: 'image', category: 'Text to Image', cost: 0.04, is_enabled: true, endpoint_url: 'demo-image' },
  { name: 'demo-video', group_of: 'video', category: 'Image to Video', cost: 0.5, sale: { from: 0.3 }, is_enabled: true, endpoint_url: 'demo-video-i2v' },
  { name: 'old-model', group_of: 'video', category: 'Text to Video', is_enabled: false },
  { name: 'soon-model', group_of: 'video', category: 'Text to Video', is_coming_soon: true },
  { name: 'chat-model', group_of: 'text', category: 'Text to Text' },
  { name: 'bytedance-seedance', group_of: 'avatar', category: 'Audio to Video' },
  { name: 'tripo3d-x', group_of: '3d', category: 'Image to 3D' },
  { name: 'ai-background-remover', group_of: 'ai-tools', category: 'Image to Image' },
  { name: 'suno-song', group_of: 'music', category: 'Text to Audio' },
];

function setup(handler?: (url: string) => Response) {
  const fetchImpl = vi.fn(async (url: RequestInfo | URL) => (handler ? handler(String(url)) : String(url).endsWith('/api/v1/models') ? json({ models: LIST }) : json(DETAIL)));
  const client = new MuapiClient({ apiKey: 'k', fetchImpl: fetchImpl as unknown as typeof fetch });
  setActiveClient(client);
  return { client, fetchImpl };
}

afterEach(() => setActiveClient(null));

describe('catalog', () => {
  it('lists enabled models under the right mode and hides the rest', async () => {
    setup();
    const all = await syncCatalog();
    expect(all.map((m) => m.id).sort()).toEqual(['ai-background-remover', 'bytedance-seedance', 'demo-image', 'demo-video', 'suno-song', 'tripo3d-x']);
    expect(getModelsForTab('image').map((m) => m.id)).toEqual(['demo-image']);
    expect(getModelsForTab('video').map((m) => m.id)).toEqual(['demo-video']);
    expect(getModelsForTab('audio').map((m) => m.id)).toEqual(['suno-song']);
    expect(getModelsForTab('avatar').map((m) => m.id)).toEqual(['bytedance-seedance']);
    expect(getModelsForTab('3d').map((m) => m.id)).toEqual(['tripo3d-x']);
    expect(getModelsForTab('tools').map((m) => m.id)).toEqual(['ai-background-remover']);
  });

  it('keeps the category, the submit path, the price (sale first) and a family', async () => {
    setup();
    await syncCatalog();
    expect(getModelById('demo-video')).toMatchObject({ category: 'Image to Video', endpoint: 'demo-video-i2v', cost: 0.3, family: 'Demo' });
    expect(getModelById('bytedance-seedance')?.family).toBe('ByteDance');
    expect(getModelById('demo-image')?.endpoint).toBe('demo-image');
  });

  it('loads the list once even when asked twice at the same time, and searches it', async () => {
    const { fetchImpl } = setup();
    await Promise.all([syncCatalog(), syncCatalog()]);
    await syncCatalog();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(searchModels('seedance').map((m) => m.id)).toEqual(['bytedance-seedance']);
    expect(searchModels('').length).toBe(6);
  });

  it('empties the registry when the key (client) changes', async () => {
    setup();
    await syncCatalog();
    expect(getModelById('demo-image')).toBeDefined();
    setActiveClient(new MuapiClient({ apiKey: 'another' }));
    expect(getModelById('demo-image')).toBeUndefined();
  });

  it('fails to sync without a key and surfaces catalog errors', async () => {
    setActiveClient(null);
    await expect(syncCatalog()).rejects.toThrow('Add your MuAPI key');
    setup(() => json({ error: 'down' }, { status: 502 }));
    await expect(syncCatalog()).rejects.toMatchObject({ status: 502 });
  });

  it('does not treat a catalog schema with no properties map as ready, so the detail is still fetched', () => {
    const meta = entryToMeta({ name: 'x', group_of: 'video', endpoint_url: 'x-run', input_schema: {} as never });
    expect(meta?.input_schema).toBeUndefined();
    const empty = entryToMeta({ name: 'y', group_of: 'video', endpoint_url: 'y-run', input_schema: { schemas: { input_data: { properties: {} } } } });
    expect(empty?.input_schema).toEqual({});
  });

  it('drops an empty property definition even when the model\'s field order leaves it out', () => {
    const entry = {
      name: 'broken', group_of: 'image', endpoint_url: 'broken',
      input_schema: { schemas: { input_data: {
        'x-order-properties': ['prompt'],
        properties: { prompt: { type: 'string' }, bad: null },
      } } },
    } as never;
    expect(Object.keys(schemaFromEntry(entry))).toEqual(['prompt']);
    expect(Object.keys(schemaFromEntry({ ...(entry as object), input_schema: { schemas: { input_data: {
      'x-order-properties': [], properties: { bad: null },
    } } } } as never))).toEqual([]);
  });

  it('skips entries with no usable group or name', () => {
    expect(entryToMeta({ name: 'x', group_of: 'training' })).toBeNull();
    expect(entryToMeta({ name: '', group_of: 'video' })).toBeNull();
  });
});

describe('field types', () => {
  it('edits an array of objects as JSON even when the field is named like media', () => {
    const fields = normalizeSchema(
      { video_clips: { type: 'array', items: { type: 'object' } }, audio_list: { type: 'array', items: { type: 'string' } } },
      {},
    ).fields;
    expect(fields.find((f) => f.normalizedKey === 'video_clips')?.type).toBe('json');
    expect(fields.find((f) => f.normalizedKey === 'audio_list')?.type).toBe('audio-upload');
  });

  it('keeps an object array as JSON even for a key that is normally an upload control', () => {
    const fields = normalizeSchema(
      { video_input: { type: 'array', items: { type: 'object' } }, audio_input: { type: 'array', items: { type: 'object' } }, first_frame: { type: 'array', items: { type: 'object' } } },
      {},
    ).fields;
    for (const k of ['video_input', 'audio_input', 'first_frame']) {
      expect(fields.find((f) => f.normalizedKey === k)?.type).toBe('json');
    }
  });
});

describe('lora weight without bounds', () => {
  it('takes typed numbers, so a fraction like 0.5 can be chosen', () => {
    const f = normalizeSchema({ lora_weight: { type: 'float', default: 1 } }, {}).fields.find((x) => x.normalizedKey === 'lora_weight');
    expect(f?.type).toBe('number');
  });

  it('keeps a slider when the model declares bounds', () => {
    const f = normalizeSchema({ lora_weight: { type: 'float', min: 0, max: 2, default: 1 } }, {}).fields.find((x) => x.normalizedKey === 'lora_weight');
    expect([f?.type, f?.min, f?.max]).toEqual(['slider', 0, 2]);
  });
});

describe('strength without bounds', () => {
  it('is a 0-1 slider in hundredths, so a fraction like 0.8 can be chosen', () => {
    const f = normalizeSchema({ strength: { type: 'float', default: 0.8 } }, {}).fields.find((x) => x.normalizedKey === 'strength');
    expect([f?.type, f?.min, f?.max, f?.step]).toEqual(['slider', 0, 1, 0.01]);
  });

  it('leaves declared bounds and a declared step alone', () => {
    const f = normalizeSchema({ strength: { type: 'float', min: 0, max: 2, step: 0.5 } }, {}).fields.find((x) => x.normalizedKey === 'strength');
    expect([f?.min, f?.max, f?.step]).toEqual([0, 2, 0.5]);
  });
});

describe('long array enums', () => {
  it('stay multi-select past eight choices, while a scalar enum stays a select', () => {
    const many = Array.from({ length: 12 }, (_, i) => `c${i}`);
    const fields = normalizeSchema({ tags: { type: 'array', enum: many }, style: { type: 'string', enum: many } }, {}).fields;
    expect(fields.find((f) => f.normalizedKey === 'tags')?.type).toBe('multi-select');
    expect(fields.find((f) => f.normalizedKey === 'style')?.type).toBe('select');
  });
});

describe('schemas', () => {
  it('fetches the model detail once and caches it', async () => {
    const { fetchImpl } = setup();
    await syncCatalog();
    const a = await loadModelSchema('demo-video');
    const b = await loadModelSchema('demo-video');
    expect(a).toBe(b);
    expect(fetchImpl.mock.calls.filter((c) => String(c[0]).endsWith('/api/v1/models/demo-video'))).toHaveLength(1);
    expect(getModelById('demo-video')?.endpoint).toBe('demo-video-i2v');
  });

  it('drops a detail that arrives after the key changed, and loads the new key\'s own', async () => {
    let releaseA: (r: Response) => void = () => {};
    const detailA = new Promise<Response>((res) => { releaseA = res; });
    const list = { models: [{ name: 'demo-video', group_of: 'video', category: 'Image to Video' }] };
    const mk = (detail: () => Promise<Response> | Response) => new MuapiClient({
      apiKey: 'k', fetchImpl: (async (url: RequestInfo | URL) => (String(url).endsWith('/api/v1/models') ? json(list) : detail())) as unknown as typeof fetch,
    });
    const schemaOf = (field: string) => ({ ...DETAIL, input_schema: { schemas: { input_data: { properties: { [field]: { type: 'string' } } } } } });
    const clientA = mk(() => detailA);
    setActiveClient(clientA);
    await syncCatalog();
    const pending = loadModelSchema('demo-video');
    setActiveClient(mk(() => json(schemaOf('from_b'))));
    await syncCatalog();
    releaseA(json(schemaOf('from_a')));
    const schema = await pending;
    expect(Object.keys(schema)).toEqual(['from_b']);
    expect(Object.keys(getModelById('demo-video')?.input_schema || {})).toEqual(['from_b']);
  });

  it('does not cache a detail with no schema, so opening the model again retries', async () => {
    let broken = true;
    setup((url) => (url.endsWith('/api/v1/models') ? json({ models: LIST }) : broken ? json({ message: 'Service unavailable' }) : json(DETAIL)));
    await syncCatalog();
    await expect(loadModelSchema('demo-video')).rejects.toThrow(/Could not load the inputs/);
    broken = false;
    expect(Object.keys(await loadModelSchema('demo-video'))).toContain('prompt');
  });

  it('rejects a detail whose properties is a list, not a map', async () => {
    setup((url) => (url.endsWith('/api/v1/models') ? json({ models: LIST }) : json({ ...DETAIL, input_schema: { schemas: { input_data: { properties: [] } } } })));
    await syncCatalog();
    await expect(loadModelSchema('demo-video')).rejects.toThrow(/Could not load the inputs/);
  });

  it('accepts a detail whose properties map is explicitly empty (a model with no inputs)', async () => {
    setup((url) => (url.endsWith('/api/v1/models') ? json({ models: LIST }) : json({ ...DETAIL, input_schema: { schemas: { input_data: { properties: {} } } } })));
    await syncCatalog();
    expect(await loadModelSchema('demo-video')).toEqual({});
  });

  it('rejects an unknown model', async () => {
    setup();
    await syncCatalog();
    await expect(loadModelSchema('nope')).rejects.toThrow('not found in registry');
  });

  it('keeps field order, required flags, defaults, ranges and normalises type names', () => {
    const schema = schemaFromEntry(DETAIL as never) as Record<string, Record<string, unknown>>;
    expect(Object.keys(schema)).toEqual(['prompt', 'image_url', 'duration', 'aspect_ratio', 'seed', 'audio', 'notes']);
    expect(schema.prompt).toMatchObject({ required: true, examples: ['A dog'] });
    expect(schema.duration).toMatchObject({ type: 'integer', default: 5, enum: [5, 10] });
    expect(schema.seed).toMatchObject({ min: 0, max: 100 });
    expect(schema.audio.required).toBeUndefined();
    expect(schema.image_url).toMatchObject({ required: true, media: 'image' });
    expect(schema.notes.multiline).toBe(true);
  });

  it('turns into the right form fields', () => {
    const schema = schemaFromEntry(DETAIL as never);
    const { fields } = normalizeSchema(schema, { imageInput: true });
    const type = (key: string) => fields.find((f) => f.key === key)?.type;
    expect(type('prompt')).toBe('textarea');
    expect(type('image_url')).toBe('image-upload');
    expect(type('duration')).toBe('duration');
    expect(type('aspect_ratio')).toBe('aspect-ratio');
    expect(type('audio')).toBe('toggle');
    expect(type('notes')).toBe('textarea');
    expect(fields.find((f) => f.key === 'prompt')?.required).toBe(true);
  });

  it('detects video, audio and list media inputs', () => {
    const entry = { name: 'm', input_schema: { schemas: { input_data: { properties: {
      video_url: { type: 'string' }, voice_url: { type: 'string' }, images_list: { type: 'array', items: { type: 'string' } },
      style: { type: 'string', enum: ['a', 'b'] }, mask_url: { type: 'string' },
    } } } } };
    const s = schemaFromEntry(entry as never) as Record<string, Record<string, unknown>>;
    expect(s.video_url.media).toBe('video');
    expect(s.voice_url.media).toBe('audio');
    expect(s.images_list).toMatchObject({ media: 'image', type: 'array' });
    expect(s.mask_url.media).toBe('image');
    expect(s.style.media).toBeUndefined();
  });
});
