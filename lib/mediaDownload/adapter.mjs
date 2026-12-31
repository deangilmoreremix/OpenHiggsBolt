/**
 * OpenGrab media downloader: the app-side door to the shared opengrab-worker (built in remix-new-editor, services/opengrab-worker).
 *
 * Browsers call app/api/media-download/* with their normal Clerk session. The route checks the user, then calls the worker
 * server-to-server with this app's secret and the Clerk user id, so the worker can keep each user's downloads private.
 * Neither the worker's address nor its secret ever reaches the browser, and the browser cannot choose the user id.
 *
 * Off by default: MEDIA_DOWNLOADER=opengrab turns it on; otherwise the SmartDownloader tab keeps the Smartvid Downloader iframe.
 *   MEDIA_WORKER_URL     optional: pin the worker's address. Leave it unset to use the address the deploy script registered in
 *                        public.service_endpoints (needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY)
 *   MEDIA_WORKER_SECRET  this app's secret (the worker's WORKER_APP_SECRETS entry for "ohb")
 *   MEDIA_APP_ID         app id the worker knows this app by (default "ohb")
 */
import { createEndpointResolver } from './endpoint.mjs'

export const APP_ID_DEFAULT = 'ohb'
export const QUALITIES = ['best', '1080p', '720p', '480p', 'audio']
export const JOB_ID = /^[0-9a-fA-F-]{8,64}$/

export const isEnabled = (env = process.env) => String(env.MEDIA_DOWNLOADER || '').toLowerCase() === 'opengrab'

const num = (v) => (v === undefined || v === null || v === '' ? undefined : Number(v))

/** Whitelist and type-check what is forwarded: nothing else from the request body reaches the worker. */
export function cleanJobBody(body = {}) {
  const input = body && typeof body === 'object' ? body : {}
  const url = String(input.url ?? '').trim()
  if (!url) return { error: 'url_required' }
  const quality = input.quality === undefined ? 'best' : String(input.quality)
  if (!QUALITIES.includes(quality)) return { error: 'quality_invalid' }
  const out = { url, quality }
  for (const k of ['clip_start', 'clip_end']) {
    const n = num(input[k])
    if (n !== undefined) {
      if (!Number.isFinite(n) || n < 0) return { error: 'clip_invalid_range' }
      out[k] = n
    }
  }
  out.subs = input.subs === true
  out.thumb = input.thumb === true
  return { body: out }
}

/** The registry-backed address of the worker, cached. Build one per process and pass it to callWorker. */
export const workerResolver = (env = process.env, fetchImpl = globalThis.fetch) => createEndpointResolver({
  name: 'opengrab-worker',
  pinned: env.MEDIA_WORKER_URL,
  supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL,
  anonKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY,
  fetchImpl,
})

/**
 * Call the worker for one user. Returns { status, json }. Network problems become 503 with a stable code, and worker
 * crashes (other 5xx) are not passed on, so internal error text never reaches the browser. If the worker cannot be
 * reached its address is looked up again and the call retried once, so a redeploy heals itself.
 */
export async function callWorker({ userId, method, path, body, timeoutMs = 20000, env = process.env, fetchImpl = globalThis.fetch, resolver = workerResolver(env, fetchImpl) }) {
  if (!env.MEDIA_WORKER_SECRET) return { status: 503, json: { error: 'worker_not_configured' } }
  let base = await resolver.get()
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (!base) return { status: 503, json: { error: 'worker_not_configured' } }
    try {
      const res = await fetchImpl(`${base}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${env.MEDIA_WORKER_SECRET}`,
          'X-App-Id': env.MEDIA_APP_ID || APP_ID_DEFAULT,
          'X-User-Id': String(userId),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: globalThis.AbortSignal.timeout(timeoutMs),
      })
      if (res.status === 204) return { status: 204, json: null }
      const json = await res.json().catch(() => ({ error: 'bad_worker_response' }))
      if (res.status >= 500 && res.status !== 503 && res.status !== 504) return { status: 502, json: { error: 'worker_error' } }
      return { status: res.status, json }
    } catch {
      resolver.invalidate()
      const next = await resolver.get()
      if (!next || next === base) break
      base = next
    }
  }
  return { status: 503, json: { error: 'worker_unavailable' } }
}

/**
 * Map an incoming request (method + path segments after /api/media-download) to a worker call, or to a stable error.
 * Returns { error, status } or { path, method, body?, timeoutMs?, limit? } where limit names a rate-limit bucket.
 */
export function planRequest(method, segments, { body, search } = {}) {
  const [a, b, c] = segments
  if (a === 'config' && !b && method === 'GET') return { local: 'config' }
  if (a === 'analyze' && !b && method === 'POST') {
    const url = String(body?.url ?? '').trim()
    if (!url) return { error: 'url_required', status: 400 }
    return { method: 'POST', path: '/v1/analyze', body: { url }, timeoutMs: 90000, limit: 'analyze' }
  }
  if (a === 'jobs' && !b) {
    if (method === 'GET') {
      const limit = Math.max(1, Math.min(Number(new URLSearchParams(search || '').get('limit')) || 50, 100))
      return { method: 'GET', path: `/v1/jobs?limit=${limit}` }
    }
    if (method === 'POST') {
      const { body: clean, error } = cleanJobBody(body)
      if (error) return { error, status: 400 }
      return { method: 'POST', path: '/v1/jobs', body: clean, timeoutMs: 90000, limit: 'create' }
    }
  }
  if (a === 'jobs' && b) {
    if (!JOB_ID.test(b)) return { error: 'not_found', status: 404 }
    if (!c && method === 'GET') return { method: 'GET', path: `/v1/jobs/${b}` }
    if (!c && method === 'DELETE') return { method: 'DELETE', path: `/v1/jobs/${b}` }
    if (c === 'cancel' && method === 'POST') return { method: 'POST', path: `/v1/jobs/${b}/cancel` }
    if (c === 'download-url' && method === 'GET') return { method: 'GET', path: `/v1/jobs/${b}/download-url` }
  }
  return { error: 'not_found', status: 404 }
}
