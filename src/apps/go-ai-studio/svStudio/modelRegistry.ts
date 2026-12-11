/**
 * GO AI Studio: model registry
 *
 * Client-side catalog built from the live MuAPI model list that this app's /api/v1 proxy exposes
 * (see muapiClient.ts). Each model's input schema is fetched on demand and converted into the flat field map
 * that schemaNormalizer.ts reads.
 */

import { type CatalogEntry, type MuapiClient } from './muapiClient';

export const STUDIO_TABS = [
  { id: 'image', label: 'Image', icon: 'image' },
  { id: 'video', label: 'Video', icon: 'video' },
  { id: 'audio', label: 'Audio', icon: 'audio' },
  { id: 'avatar', label: 'Avatar', icon: 'avatar' },
  { id: '3d', label: '3D', icon: 'cube' },
  { id: 'tools', label: 'Tools', icon: 'wrench' },
] as const;

/** Which mode each MuAPI catalog group belongs to. Groups not listed here (text, utility, training...) are not shown. */
export const TAB_BY_GROUP: Record<string, string> = {
  image: 'image',
  'photo-pack': 'image',
  video: 'video',
  'video-tools': 'video',
  'video-edit': 'video',
  'ai-effects': 'video',
  music: 'audio',
  audio: 'audio',
  avatar: 'avatar',
  '3d': '3d',
  'ai-tools': 'tools',
  'image-tools': 'tools',
};

/** The kind of file a mode produces, used to pick how a finished job is shown. */
export const OUTPUT_TYPE_BY_TAB: Record<string, string | undefined> = {
  image: 'image', video: 'video', audio: 'audio', avatar: 'video', '3d': '3d',
};

export interface ModelCapabilities {
  textInput: boolean;
  imageInput: boolean;
  multipleImages: boolean;
  videoInput: boolean;
  audioInput: boolean;
  firstFrame: boolean;
  lastFrame: boolean;
  duration: boolean;
  aspectRatio: boolean;
  resolution: boolean;
  audioGeneration: boolean;
  seed: boolean;
  lora: boolean;
  cameraMotion: boolean;
}

export interface ModelMeta {
  /** The MuAPI model name; it is also the id in this registry. */
  id: string;
  provider: string;
  model_name: string;
  name: string;
  display_name?: string;
  description?: string;
  /** MuAPI's own category label, e.g. "Text to Video". */
  category: string;
  subcategory?: string;
  /** The studio mode (see STUDIO_TABS) this model is listed under. */
  tab: string;
  enabled: boolean;
  capabilities: ModelCapabilities;
  input_schema?: Record<string, unknown>;
  output_schema?: Record<string, unknown>;
  ui_overrides?: Record<string, unknown>;
  family: string;
  group_of: string[];
  /** The path to submit to (MuAPI's `endpoint_url`). */
  endpoint: string;
  /** True once `endpoint` came from MuAPI (the catalog entry or the model detail), not the model-name fallback. */
  endpoint_confirmed?: boolean;
  estimate_endpoint: string;
  cost: number;
  cost_currency: string;
  dynamic_pricing: boolean;
  studios: string[];
  tags: string[];
  synced_at?: string;
  created_at: string;
  updated_at: string;
}

// ---------------------------------------------------------------------------
// Active client and in-memory registry
// ---------------------------------------------------------------------------

let client: MuapiClient | null = null;
const registry = new Map<string, ModelMeta>();
const schemaCache = new Map<string, Record<string, unknown>>();
let inflight: Promise<ModelMeta[]> | null = null;

/** The client the registry, gateway and cost estimator use. A different client (another key) empties the registry. */
export function setActiveClient(next: MuapiClient | null): void {
  if (next === client) return;
  client = next;
  registry.clear();
  schemaCache.clear();
  inflight = null;
}

export function getActiveClient(): MuapiClient {
  if (!client) throw new Error('Add your MuAPI key to use this studio.');
  return client;
}

// ---------------------------------------------------------------------------
// Catalog entry and schema conversion
// ---------------------------------------------------------------------------

const TYPE_ALIASES: Record<string, string> = { int: 'integer', float: 'number', double: 'number', bool: 'boolean', text: 'string' };
const PROMPT_LIKE = /^(prompt|negative_prompt|system_prompt|user_prompt|text|script|lyrics|instruction|instructions|description|input|content|message|query|code|html|markdown)$/i;
const MEDIA_NAME = /(?:^|_)(images?|videos?|audios?|masks?|files?|photos?|faces?|voices?|references?)(_url|_urls|_list)?$/i;

const mediaKindFor = (key: string, hint?: unknown): 'image' | 'video' | 'audio' => {
  if (hint === 'image' || hint === 'video' || hint === 'audio') return hint;
  const k = key.toLowerCase();
  if (k.includes('video')) return 'video';
  if (k.includes('audio') || k.includes('voice') || k.includes('music') || k.includes('speech')) return 'audio';
  return 'image';
};

/** One MuAPI schema property -> the field shape schemaNormalizer.ts reads. */
export function toFieldSchema(key: string, prop: Record<string, unknown>, required: boolean): Record<string, unknown> {
  const rawType = typeof prop.type === 'string' ? prop.type : undefined;
  const type = rawType ? TYPE_ALIASES[rawType] || rawType : undefined;
  const out: Record<string, unknown> = { ...prop };
  if (type) out.type = type;
  const min = prop.minValue ?? prop.minimum ?? prop.min;
  const max = prop.maxValue ?? prop.maximum ?? prop.max;
  if (typeof min === 'number') out.min = min;
  if (typeof max === 'number') out.max = max;
  if (!Array.isArray(prop.enum) || prop.enum.length === 0) delete out.enum;
  if (required) out.required = true;
  else delete out.required;

  const items = prop.items as { type?: string } | undefined;
  const listOfStrings = type === 'array' && (!items || items.type === 'string');
  const scalarString = !type || type === 'string';
  const hint = prop.field;
  const looksLikeMedia = hint === 'image' || hint === 'video' || hint === 'audio'
    || (!out.enum && (/_url$/.test(key) || MEDIA_NAME.test(key)));
  if (looksLikeMedia && (scalarString || listOfStrings) && !out.enum) {
    out.media = mediaKindFor(key, hint);
    if (listOfStrings && !items) out.items = { type: 'string' };
  } else if (scalarString && !out.enum && (PROMPT_LIKE.test(key) || Number(prop.maxLength) > 500)) {
    out.multiline = true;
  }
  return out;
}

/** The model's input fields in display order, as the flat map the form uses. */
export function schemaFromEntry(entry: CatalogEntry): Record<string, unknown> {
  const data = entry.input_schema?.schemas?.input_data;
  const props = data?.properties ?? {};
  const order = data?.['x-order-properties'] ?? entry.input_fields ?? Object.keys(props);
  const keys = [...order.filter((k) => props[k]), ...Object.keys(props).filter((k) => props[k] && !order.includes(k))];
  const required = new Set(entry.required_fields ?? []);
  const schema: Record<string, unknown> = {};
  for (const key of keys) schema[key] = toFieldSchema(key, props[key], required.has(key));
  return schema;
}

function capabilitiesFor(schema: Record<string, unknown> | undefined, tab: string): ModelCapabilities {
  const keys = Object.keys(schema || {});
  const has = (k: string) => keys.some((f) => f.includes(k));
  const multi = Object.values(schema || {}).some((f) => {
    const field = f as { type?: string; media?: string };
    return field.type === 'array' && field.media === 'image';
  });
  return {
    textInput: has('prompt') || has('text'),
    imageInput: has('image'),
    multipleImages: multi,
    videoInput: has('video'),
    audioInput: has('audio'),
    firstFrame: false,
    lastFrame: has('last'),
    duration: has('duration'),
    aspectRatio: has('aspect_ratio'),
    resolution: has('resolution'),
    audioGeneration: tab === 'audio',
    seed: has('seed'),
    lora: has('lora'),
    cameraMotion: false,
  };
}

const FAMILY_NAMES: Record<string, string> = {
  bytedance: 'ByteDance', openai: 'OpenAI', minimax: 'MiniMax', elevenlabs: 'ElevenLabs', ltx: 'LTX', xai: 'xAI',
  gpt: 'OpenAI', veo: 'Google', gemini: 'Google', nano: 'Google', imagen: 'Google', flux: 'Black Forest Labs',
  kling: 'Kling', seedance: 'ByteDance', seedream: 'ByteDance', wan: 'Wan', runway: 'Runway', sora: 'OpenAI',
};

function familyOf(entry: CatalogEntry): string {
  const first = entry.name.toLowerCase().split(/[-_.\s]/)[0] || '';
  if (FAMILY_NAMES[first]) return FAMILY_NAMES[first];
  if (first.length < 2 || first === 'ai') return 'MuAPI';
  return first.charAt(0).toUpperCase() + first.slice(1);
}

/** Null when the entry is not usable here (disabled, coming soon, or in a group this studio does not show). */
export function entryToMeta(entry: CatalogEntry, nowIso = new Date().toISOString()): ModelMeta | null {
  if (!entry?.name || entry.is_enabled === false || entry.is_coming_soon) return null;
  const tab = TAB_BY_GROUP[entry.group_of || ''];
  if (!tab) return null;
  // A catalog schema without a properties map is incomplete, not empty: leave it unset so the detail is fetched.
  const inlineProps = entry.input_schema?.schemas?.input_data?.properties as unknown;
  const hasInlineSchema = typeof inlineProps === 'object' && inlineProps !== null && !Array.isArray(inlineProps);
  const schema = hasInlineSchema ? schemaFromEntry(entry) : undefined;
  const cost = typeof entry.sale?.from === 'number' ? entry.sale.from : typeof entry.cost === 'number' ? entry.cost : 0;
  const category = entry.category || 'other';
  return {
    id: entry.name,
    provider: 'muapi',
    model_name: entry.name,
    name: entry.name,
    display_name: entry.name,
    description: entry.description || entry.blurb || undefined,
    category,
    subcategory: category,
    tab,
    enabled: true,
    capabilities: capabilitiesFor(schema, tab),
    input_schema: schema,
    ui_overrides: { generationType: OUTPUT_TYPE_BY_TAB[tab] },
    family: familyOf(entry),
    group_of: entry.group_of ? [entry.group_of] : [],
    endpoint: entry.endpoint_url || entry.name,
    endpoint_confirmed: Boolean(entry.endpoint_url),
    estimate_endpoint: entry.estimate_endpoint || '',
    cost,
    cost_currency: entry.cost_currency || 'USD',
    dynamic_pricing: entry.dynamic_pricing !== false,
    studios: [],
    tags: [],
    synced_at: nowIso,
    created_at: nowIso,
    updated_at: nowIso,
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function loadModelSchema(modelId: string): Promise<Record<string, unknown>> {
  const meta = registry.get(modelId);
  if (!meta) {
    throw new Error(`Model "${modelId}" not found in registry. Run syncCatalog() first.`);
  }
  const cached = schemaCache.get(meta.id);
  if (cached && meta.endpoint_confirmed) return cached;
  // A catalog entry can carry a schema but no endpoint_url: the detail is then still needed to know where to submit.
  if (!cached && meta.input_schema && meta.endpoint_confirmed) {
    schemaCache.set(meta.id, meta.input_schema);
    return meta.input_schema;
  }

  const requestClient = getActiveClient();
  const entry = await requestClient.model(meta.model_name);
  // The key or the model list changed while this was loading: this detail belongs to the old registry.
  if (client !== requestClient || registry.get(modelId) !== meta) return loadModelSchema(modelId);
  // A detail with no schema structure (an HTML page or an error body the proxy wrapped) is a failed load: keep it
  // out of the cache so opening the model again retries. An explicitly empty properties map is a model with no inputs.
  const inputData = (entry as { input_schema?: { schemas?: { input_data?: { properties?: unknown } } } })?.input_schema?.schemas?.input_data;
  if (!inputData || typeof inputData.properties !== 'object' || inputData.properties === null || Array.isArray(inputData.properties)) {
    throw new Error(`Could not load the inputs for "${meta.display_name || meta.name || modelId}".`);
  }
  const schema = schemaFromEntry(entry);
  schemaCache.set(meta.id, schema);
  // Keep the loaded schema and what it implies on the model, so cost, submit and the form agree.
  meta.input_schema = schema;
  meta.capabilities = capabilitiesFor(schema, meta.tab);
  if (entry.endpoint_url) {
    meta.endpoint = entry.endpoint_url;
    meta.endpoint_confirmed = true;
  }
  return schema;
}

export async function syncCatalog(force = false): Promise<ModelMeta[]> {
  if (!force && registry.size > 0) return Array.from(registry.values());
  // Studio and ModelSelector both sync on mount: share one request.
  if (inflight) return inflight;

  const active = getActiveClient();
  const run = (async () => {
    const entries = await active.models();
    // The key changed while this was loading: do not fill the new key's registry with the old key's list.
    if (client !== active) return [];
    const now = new Date().toISOString();
    // Convert everything first: a bad row must not leave a half-filled registry behind.
    const next = new Map<string, ModelMeta>();
    for (const entry of entries) {
      const meta = entryToMeta(entry, now);
      if (meta) next.set(meta.id, meta);
    }
    registry.clear();
    schemaCache.clear();
    for (const [id, meta] of next) registry.set(id, meta);
    return Array.from(registry.values());
  })();
  inflight = run;
  try {
    return await run;
  } finally {
    if (inflight === run) inflight = null;
  }
}

export function getModelsForTab(tabId: string): ModelMeta[] {
  const result: ModelMeta[] = [];
  for (const meta of registry.values()) {
    if (meta.enabled && meta.tab === tabId) result.push(meta);
  }
  return result;
}

export function getModelById(id: string): ModelMeta | undefined {
  return registry.get(id);
}

export function getEnabledModels(): ModelMeta[] {
  return Array.from(registry.values()).filter(m => m.enabled);
}

export function searchModels(query: string): ModelMeta[] {
  const q = query.toLowerCase().trim();
  if (!q) return getEnabledModels();

  return getEnabledModels().filter(m => {
    const haystack = `${m.model_name || ''} ${m.display_name || ''} ${m.description || ''} ${m.family || ''} ${m.category || ''} ${m.group_of || ''}`.toLowerCase();
    return haystack.includes(q);
  });
}
