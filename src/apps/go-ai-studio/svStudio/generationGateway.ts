/**
 * GO AI Studio: generation gateway
 *
 * Submits a generation through the user's own MuAPI key (see muapiClient.ts), waits for it, and returns the
 * finished job. Local files picked in the form (blob: and data: URLs) are uploaded first so MuAPI can read them.
 */

import { normalizeSchema, type SmartFieldType } from './schemaNormalizer';
import { getActiveClient, getModelById, loadModelSchema, OUTPUT_TYPE_BY_TAB, type ModelMeta } from './modelRegistry';
import { pollUntilDone, type MuapiClient, type PollOptions, type PollResult } from './muapiClient';

export interface GenerationJob {
  id: string;
  /** MuAPI's request id once the job was accepted; the same as `id` for a finished job. */
  requestId?: string;
  modelId: string;
  modelName: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  input: Record<string, unknown>;
  output?: unknown;
  /** Every output URL (some models return several). */
  outputs?: string[];
  /** image | video | audio | 3d, when known from the model's mode. */
  outputType?: string;
  /** The studio mode (image, video, audio, avatar, 3d, tools) the model belongs to. */
  mode?: string;
  error?: string;
  /** Cost in USD when the API reported it. */
  cost?: number;
  /** The request was accepted but the studio lost contact while waiting: it may still finish on MuAPI. */
  pollLost?: boolean;
  createdAt: string;
  updatedAt: string;
}

// A real local file is a blob: URL (no spaces) or a base64 data URL of an image, video or audio type, so a prompt that
// merely starts with "data:" (even "data:text/plain,...") stays text.
const LOCAL_URL = /^(?:blob:\S+|data:(?:image|video|audio)\/[\w.+-]+(?:;[\w=.+-]+)*;base64,[\s\S]*)$/;
/** Field kinds that take a file the user picked. Only these can carry a browser-local URL that has to be hosted. */
const UPLOAD_TYPES: ReadonlySet<SmartFieldType> = new Set<SmartFieldType>([
  'image-upload', 'multi-image-upload', 'video-upload', 'audio-upload', 'reference-image', 'first-frame', 'last-frame', 'mask-picker',
]);

/** The keys of the schema's upload fields, so a prompt or any other text field is never taken for a file. */
function uploadKeysOf(schema: Record<string, unknown> | undefined): Set<string> {
  const keys = new Set<string>();
  if (!schema) return keys;
  for (const f of normalizeSchema(schema, {}).fields) {
    if (UPLOAD_TYPES.has(f.type)) { keys.add(f.rawKey); keys.add(f.key); }
  }
  return keys;
}

const isLocalUrl = (v: unknown): v is string => typeof v === 'string' && LOCAL_URL.test(v);
const hasLocalUrl = (v: unknown): boolean => (Array.isArray(v) ? v.some(hasLocalUrl) : isLocalUrl(v));

/** blob:/data: URLs from the upload fields are local to this tab; upload them so the API can read them. */
async function hostMedia(value: unknown, upload: (file: File) => Promise<string>): Promise<unknown> {
  if (Array.isArray(value)) return Promise.all(value.map(v => hostMedia(v, upload)));
  if (!isLocalUrl(value)) return value;
  const blob = await (await fetch(value)).blob();
  const ext = (blob.type.split('/')[1] || 'bin').split(';')[0];
  return upload(new File([blob], `upload.${ext}`, { type: blob.type || 'application/octet-stream' }));
}

/**
 * Drops empty values, uploads browser-local media, and matches each value's shape to the schema:
 * array fields get an array, single fields get one value, numeric fields get numbers.
 */
export async function preparePayload(
  schema: Record<string, unknown> | undefined,
  values: Record<string, unknown>,
  upload: (file: File) => Promise<string>,
): Promise<Record<string, unknown>> {
  const fields = (schema || {}) as Record<string, { type?: string } | undefined>;
  const uploadKeys = uploadKeysOf(schema);
  const payload: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(values)) {
    if (raw === undefined || raw === null || raw === '') continue;
    if (Array.isArray(raw) && raw.length === 0) continue;
    let value = uploadKeys.has(key) && hasLocalUrl(raw) ? await hostMedia(raw, upload) : raw;
    const fieldType = fields[key]?.type;
    if (fieldType === 'array' && !Array.isArray(value)) value = [value];
    else if (fieldType && fieldType !== 'array' && Array.isArray(value)) value = value[0];
    if ((fieldType === 'integer' || fieldType === 'number') && typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
      value = Number(value);
    }
    payload[key] = value;
  }
  return payload;
}

/** Names the first required input that has no value, so the form can say what is missing. */
export function missingRequired(schema: Record<string, unknown> | undefined, values: Record<string, unknown>): string | null {
  for (const [key, def] of Object.entries(schema || {})) {
    const field = def as { required?: boolean; title?: string } | undefined;
    if (!field?.required) continue;
    const v = values[key];
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) return field.title || key;
  }
  return null;
}

function outputTypeFor(meta: ModelMeta): string | undefined {
  return OUTPUT_TYPE_BY_TAB[meta.tab];
}

export interface SubmitOptions extends Pick<PollOptions, 'signal' | 'wait' | 'intervalMs' | 'timeoutMs'> {
  /** Defaults to the registry's active client. */
  client?: MuapiClient;
  /** Called with each poll result while the job runs. */
  onUpdate?: (r: PollResult, requestId: string) => void;
}

export async function submitGeneration(
  params: { modelId: string; values: Record<string, unknown> },
  opts: SubmitOptions = {},
): Promise<GenerationJob> {
  const client = opts.client ?? getActiveClient();
  const meta = getModelById(params.modelId);
  if (!meta) throw new Error(`Model "${params.modelId}" not found.`);
  if (!client.hasKey) throw new Error('Add your MuAPI key to generate. No key is configured yet.');

  const now = new Date().toISOString();
  const job: GenerationJob = {
    id: `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    modelId: meta.id,
    modelName: meta.display_name || meta.name,
    status: 'processing',
    input: params.values,
    outputType: outputTypeFor(meta),
    mode: meta.tab,
    createdAt: now,
    updatedAt: now,
  };

  let accepted: { requestId: string; cost?: number } | null = null;
  try {
    // A retry of an older card can reach here before the form ever loaded this model: get its detail so the
    // submit path is MuAPI's endpoint_url, not the model-name fallback.
    const stopIfAborted = () => { if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError'); };
    stopIfAborted();
    if (!meta.endpoint_confirmed || !meta.input_schema) await loadModelSchema(meta.id);
    stopIfAborted();
    const payload = await preparePayload(meta.input_schema, params.values, (file) => { stopIfAborted(); return client.upload(file); });
    if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const { requestId, cost } = await client.submit(meta.endpoint, payload);
    accepted = { requestId, cost };
    const result = await pollUntilDone(client, requestId, {
      signal: opts.signal, wait: opts.wait, intervalMs: opts.intervalMs, timeoutMs: opts.timeoutMs,
      onUpdate: (r) => opts.onUpdate?.(r, requestId),
    });
    if (result.timedOut) throw new Error('Timed out waiting for the result');
    const base = { ...job, id: requestId, requestId, cost: result.cost ?? cost, updatedAt: new Date().toISOString() };
    if (result.status !== 'completed') {
      return { ...base, status: 'failed', error: result.error || 'The generation failed.' };
    }
    if (!result.outputs.length) {
      return { ...base, status: 'failed', error: 'The model finished but returned no output URL.' };
    }
    return { ...base, status: 'completed', output: result.outputs[0], outputs: result.outputs };
  } catch (e) {
    if ((e as { name?: string })?.name === 'AbortError') throw e;
    if (accepted) {
      // Paid and accepted, only the waiting broke: keep the request so it can still be found in the history.
      return {
        ...job, id: accepted.requestId, requestId: accepted.requestId, cost: accepted.cost, status: 'failed', pollLost: true,
        error: 'Lost contact while waiting for the result. Your request was accepted and may still finish: check your history shortly. Retrying starts a new paid generation.',
        updatedAt: new Date().toISOString(),
      };
    }
    return { ...job, status: 'failed', error: e instanceof Error ? e.message : String(e), updatedAt: new Date().toISOString() };
  }
}

export async function estimateGeneration(params: {
  modelId: string;
  values: Record<string, unknown>;
}): Promise<{ estimatedCost: number; modelName: string }> {
  const meta = getModelById(params.modelId);
  const fallback = { estimatedCost: meta?.cost ?? 0, modelName: meta?.display_name || meta?.name || params.modelId };
  if (!meta) return fallback;
  try {
    // Local files have no hosted URL yet; leave them out, the price does not depend on them.
    const uploadKeys = uploadKeysOf(meta.input_schema);
    const values = Object.fromEntries(Object.entries(params.values).filter(([k, v]) => !(uploadKeys.has(k) && hasLocalUrl(v))));
    const payload = await preparePayload(meta.input_schema, values, async () => '');
    const data = await getActiveClient().estimate(meta.model_name, payload);
    const cost = Number(data?.cost);
    return { estimatedCost: Number.isFinite(cost) ? cost : fallback.estimatedCost, modelName: fallback.modelName };
  } catch {
    return fallback;
  }
}
