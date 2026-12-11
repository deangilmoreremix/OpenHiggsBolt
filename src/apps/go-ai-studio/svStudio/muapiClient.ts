/**
 * GO AI Studio: MuAPI client
 *
 * Talks to this app's same-origin /api/v1 proxy (app/api/v1/[...slug]/route.ts) with the signed-in user's own
 * MuAPI key in the x-api-key header. The proxy applies the entitlement check and forwards to MuAPI, so nothing
 * here ever talks to MuAPI directly and no key is stored by this module.
 *
 * Endpoints used (all forwarded by the proxy):
 *   GET  /api/v1/models                         model list
 *   GET  /api/v1/models/<name>                  one model with its input schema
 *   POST /api/v1/models/<name>/estimate-cost    price for a set of inputs
 *   POST /api/v1/<endpoint_url>                 submit a generation
 *   GET  /api/v1/predictions/<id>/result        poll a generation
 *   GET  /api/v1/history                        the account's past generations
 *   GET  /api/v1/account/balance                balance in USD
 *   POST /api/v1/upload_file                    upload a local file, returns a hosted URL
 */

import { formatUploadLimit, getUploadLimit } from '../../../lib/uploadConfig';

/**
 * The most a file can weigh and still go through the upload route in one request. The host buffers a
 * function request at about 6 MB, multipart overhead included. Bigger files go to storage first and
 * the route re-uploads them from there (see `uploadLarge`).
 */
export const MAX_LOCAL_UPLOAD_BYTES = 4.5 * 1024 * 1024;

/** The most a file from this device may weigh at all: video 50 MB, everything else 10 MB. */
export const localUploadLimit = (file: { type?: string }) => getUploadLimit(file);

export const tooLargeMessage = (name?: string, limit: number = MAX_LOCAL_UPLOAD_BYTES) =>
  `${name ? `${name} is` : 'That file is'} over ${formatUploadLimit(limit).replace(/MB$/, ' MB')}, the most that can be uploaded from your device. Paste a link to it instead, or use a smaller file.`;

export class ApiError extends Error {
  status: number;
  retryAfterMs?: number;
  constructor(message: string, status: number, retryAfterMs?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

/** A 401, or a 403 that names the key, means the key itself was refused. */
export function isKeyRejection(status: number, body: unknown, raw = ''): boolean {
  if (status === 401) return true;
  if (status !== 403) return false;
  const b = body as { error?: unknown; detail?: unknown } | null;
  const text = typeof b?.error === 'string' ? b.error : typeof b?.detail === 'string' ? b.detail : raw;
  return /api[ -]?key|invalid key|x-api-key/i.test(text);
}

function retryAfter(value: string | null | undefined): number | undefined {
  const n = Number(value);
  return value && Number.isFinite(n) && n >= 0 ? Math.min(n, 120) * 1000 : undefined;
}

/** Best human-readable message from the error shapes MuAPI and the proxy return. */
export function errorMessage(body: unknown, fallback: string): string {
  const b = body as { detail?: unknown; error?: unknown; message?: unknown } | null;
  const detail = b?.detail as { error?: { message?: string } } | string | undefined;
  if (detail && typeof detail === 'object' && detail.error?.message) return detail.error.message;
  if (typeof detail === 'string' && detail) return detail;
  if (typeof b?.error === 'string' && b.error) return b.error;
  if (typeof b?.message === 'string' && b.message) return b.message;
  return fallback;
}

/** A failed generation's `error` can be a string or an object. */
export function describeFailure(error: unknown): string | undefined {
  if (!error) return undefined;
  if (typeof error === 'string') return error;
  const e = error as { message?: unknown; detail?: unknown };
  if (typeof e.message === 'string') return e.message;
  if (typeof e.detail === 'string') return e.detail;
  try {
    return JSON.stringify(error);
  } catch {
    return 'Generation failed';
  }
}

export interface CatalogEntry {
  name: string;
  description?: string;
  blurb?: string;
  category?: string;
  family?: string;
  group_of?: string;
  is_enabled?: boolean;
  is_coming_soon?: boolean;
  endpoint_url?: string;
  endpoint?: string;
  estimate_endpoint?: string;
  cost?: number;
  cost_currency?: string;
  dynamic_pricing?: boolean;
  sale?: { from?: number; from_original?: number };
  input_fields?: string[];
  required_fields?: string[];
  input_schema?: {
    schemas?: {
      input_data?: { properties?: Record<string, Record<string, unknown>>; 'x-order-properties'?: string[] };
    };
  };
}

export type RunStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface PollResult {
  status: RunStatus;
  outputs: string[];
  error?: string;
  cost?: number;
  /** The wait ran out before MuAPI finished: the request may still complete. */
  timedOut?: boolean;
}

export interface HistoryItem {
  request_id: string;
  model: string;
  status: string;
  created_at?: string;
  output?: { inputs?: Record<string, unknown>; outputs?: string[]; error?: unknown; cost?: { amount_usd?: number } };
}

export interface MuapiClientOptions {
  apiKey?: string;
  fetchImpl?: typeof fetch;
  /** Called when the proxy or MuAPI refuses the key, so the UI can ask for a new one. */
  onKeyRejected?: () => void;
  /** Origin prefix for the proxy; empty for same-origin. */
  base?: string;
  /** Sends a large file to the storage slot the server signed. Defaults to the Supabase browser client. */
  putSigned?: (slot: SignedSlot, file: File | Blob) => Promise<void>;
}

/** What the server hands back for one large upload: where it may be written, and the one-shot token. */
export interface SignedSlot {
  assetId: string;
  bucket: string;
  path: string;
  token: string;
}

/** The default way a large file reaches storage: the Supabase client writes it to the signed path. */
async function putToSignedSlot(slot: SignedSlot, file: File | Blob): Promise<void> {
  const { supabase } = await import('../../../lib/supabase');
  const { error } = await supabase.storage.from(slot.bucket).uploadToSignedUrl(slot.path, slot.token, file, {
    upsert: true,
    contentType: file.type || 'application/octet-stream',
  });
  if (error) throw new ApiError('The file could not be saved for upload. Try again, or paste a link to it instead.', 502);
}

const newAssetId = () => {
  const c = typeof crypto !== 'undefined' ? crypto : undefined;
  const rand = c?.randomUUID ? c.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `goai-${rand}`;
};

const DONE = ['completed', 'succeeded', 'success'];
const FAILED = ['failed', 'error', 'cancelled', 'canceled'];

export function normalizeStatus(raw: unknown): RunStatus {
  const s = String(raw || '').toLowerCase();
  if (DONE.includes(s)) return 'completed';
  if (FAILED.includes(s)) return 'failed';
  return s === 'pending' ? 'pending' : 'processing';
}

export class MuapiClient {
  private readonly apiKey: string;
  private readonly fetchImpl: typeof fetch;
  private readonly onKeyRejected?: () => void;
  private readonly base: string;
  private readonly putSigned: (slot: SignedSlot, file: File | Blob) => Promise<void>;
  private catalog?: Promise<CatalogEntry[]>;

  constructor(opts: MuapiClientOptions = {}) {
    this.apiKey = (opts.apiKey || '').trim();
    this.fetchImpl = opts.fetchImpl ?? ((input, init) => fetch(input, init));
    this.onKeyRejected = opts.onKeyRejected;
    this.base = (opts.base || '').replace(/\/$/, '');
    this.putSigned = opts.putSigned ?? putToSignedSlot;
  }

  get hasKey(): boolean {
    return this.apiKey.length > 0;
  }

  async request<T = unknown>(path: string, init: RequestInit = {}, opts: { keyAware?: boolean } = {}): Promise<T> {
    if (!this.hasKey) throw new ApiError('Add your MuAPI key to use this studio.', 401);
    const headers = new Headers(init.headers);
    headers.set('x-api-key', this.apiKey);
    const res = await this.fetchImpl(this.base + path, { ...init, headers });
    const text = await res.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    if (!res.ok) {
      if (opts.keyAware !== false && isKeyRejection(res.status, body, text)) this.onKeyRejected?.();
      throw new ApiError(
        errorMessage(body, `${res.status} ${res.statusText}`.trim()),
        res.status,
        retryAfter(res.headers?.get?.('retry-after')),
      );
    }
    if (body === null && text.trim()) throw new ApiError('Unexpected non-JSON response from the server', 502);
    return body as T;
  }

  /** The model list, fetched once per client. A failure is not cached. */
  models(): Promise<CatalogEntry[]> {
    if (!this.catalog) {
      this.catalog = this.request<{ models?: CatalogEntry[] } | CatalogEntry[]>('/api/v1/models')
        .then((data) => {
          // A 200 that is not a model list (an HTML error page the proxy wrapped) must not be cached as an empty catalog.
          if (Array.isArray(data)) return data;
          if (data && Array.isArray(data.models)) return data.models;
          throw new ApiError('The model list came back in an unexpected shape. Try again.', 502);
        })
        .catch((err) => {
          this.catalog = undefined;
          throw err;
        });
    }
    return this.catalog;
  }

  model(name: string): Promise<CatalogEntry> {
    return this.request<CatalogEntry>(`/api/v1/models/${encodeURIComponent(name)}`);
  }

  estimate(name: string, payload: Record<string, unknown>): Promise<{ cost: number; original_cost?: number }> {
    return this.request(`/api/v1/models/${encodeURIComponent(name)}/estimate-cost`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  /** Submit with the model's `endpoint_url` (the catalog's `endpoint` field can be wrong). */
  async submit(endpointUrl: string, payload: Record<string, unknown>): Promise<{ requestId: string; cost?: number }> {
    const path = endpointUrl.replace(/^\/?(api\/v1\/)?/, '');
    const data = await this.request<{ request_id?: string; id?: string; cost?: { amount_usd?: number } }>(`/api/v1/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const requestId = data?.request_id || data?.id;
    if (!requestId) throw new ApiError('The API did not return a request id', 502);
    return { requestId, cost: data.cost?.amount_usd };
  }

  async poll(requestId: string, signal?: AbortSignal): Promise<PollResult> {
    const data = await this.request<{
      status?: string; outputs?: string[]; url?: string; error?: unknown; cost?: { amount_usd?: number };
    }>(`/api/v1/predictions/${encodeURIComponent(requestId)}/result`, signal ? { signal } : {});
    const outputs = Array.isArray(data.outputs) ? data.outputs : data.url ? [data.url] : [];
    return { status: normalizeStatus(data.status), outputs, error: describeFailure(data.error), cost: data.cost?.amount_usd };
  }

  history(cursor?: string, limit = 30): Promise<{ items: HistoryItem[]; next_cursor?: string | null }> {
    const q = new URLSearchParams({ limit: String(limit) });
    if (cursor) q.set('cursor', cursor);
    return this.request(`/api/v1/history?${q}`);
  }

  /** Account balance in USD, or null when the response has no number. */
  async balance(): Promise<number | null> {
    const data = await this.request<{ balance?: unknown }>('/api/v1/account/balance');
    const n = Number(data?.balance);
    return data?.balance !== undefined && data?.balance !== null && Number.isFinite(n) ? n : null;
  }

  /** Hosts a local file and returns its URL. Small files go in one request; large ones via storage. */
  async upload(file: File | Blob): Promise<string> {
    const name = (file as File).name || undefined;
    const limit = localUploadLimit(file);
    if (file.size > limit) throw new ApiError(tooLargeMessage(name, limit), 413);
    if (file.size > MAX_LOCAL_UPLOAD_BYTES) return this.uploadLarge(file);
    const form = new FormData();
    form.append('file', file);
    const data = await this.request<{ url?: string; file_url?: string; data?: { url?: string } }>('/api/v1/upload_file', {
      method: 'POST',
      body: form,
    });
    return this.hostedUrl(data);
  }

  /**
   * A file over 4.5 MB cannot ride a function request, so it takes three steps: the server signs a slot in
   * the signed-in user's own storage folder, the browser writes the file there, and the server re-uploads
   * that stored copy to MuAPI. Only the asset id crosses the function boundary.
   */
  private async uploadLarge(file: File | Blob): Promise<string> {
    const assetId = newAssetId();
    const json = { 'content-type': 'application/json' };
    // A refusal here is about the sign-in, not the MuAPI key, so it must not ask for a new key.
    const slot = await this.request<SignedSlot>(
      '/api/v1/upload_file?durable=sign',
      {
        method: 'POST',
        headers: json,
        body: JSON.stringify({
          durable_asset_id: assetId,
          name: (file as File).name || 'upload',
          type: file.type || 'application/octet-stream',
          size: file.size,
        }),
      },
      { keyAware: false },
    );
    if (!slot?.token || !slot.path || !slot.bucket) throw new ApiError('The upload could not be started. Try again.', 502);
    await this.putSigned(slot, file);
    const data = await this.request<{ url?: string; file_url?: string; data?: { url?: string } }>(
      '/api/v1/upload_file?durable=resolve',
      { method: 'POST', headers: json, body: JSON.stringify({ durable_asset_id: assetId }) },
    );
    return this.hostedUrl(data);
  }

  private hostedUrl(data: { url?: string; file_url?: string; data?: { url?: string } } | null): string {
    const url = data?.url || data?.file_url || data?.data?.url;
    if (!url) throw new ApiError('Upload returned no URL', 502);
    return url;
  }
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    }
    signal?.addEventListener('abort', done);
  });

export interface PollOptions {
  intervalMs?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  onUpdate?: (r: PollResult) => void;
  /** Overridable for tests. */
  wait?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

const abortError = () => new DOMException('Aborted', 'AbortError');

/**
 * Polls until the generation completes or fails. The delay grows 15% per poll (capped at 6 s); a 429 waits for
 * the server's Retry-After (default 30 s); a refused key (401/403) is thrown at once; other errors are retried and the fifth in a row is thrown.
 */
export async function pollUntilDone(
  client: Pick<MuapiClient, 'poll'>,
  requestId: string,
  opts: PollOptions = {},
): Promise<PollResult> {
  const { intervalMs = 2000, timeoutMs = 15 * 60 * 1000, signal, onUpdate, wait = sleep } = opts;
  const started = Date.now();
  let failures = 0;
  let delay = intervalMs;
  while (Date.now() - started < timeoutMs) {
    if (signal?.aborted) throw abortError();
    let nextWait = delay;
    try {
      const result = await client.poll(requestId, signal);
      if (signal?.aborted) throw abortError();
      failures = 0;
      onUpdate?.(result);
      if (result.status === 'completed' || result.status === 'failed') return result;
      delay = Math.min(Math.round(delay * 1.15), 6000);
      nextWait = delay;
    } catch (err) {
      if (signal?.aborted) throw abortError();
      if (err instanceof ApiError && err.status === 429) nextWait = err.retryAfterMs ?? 30000;
      else if (err instanceof ApiError && (err.status === 401 || err.status === 403)) throw err;
      else if (++failures >= 5) throw err;
    }
    await wait(nextWait, signal);
    if (signal?.aborted) throw abortError();
  }
  return { status: 'failed', outputs: [], error: 'Timed out waiting for the result', timedOut: true };
}
