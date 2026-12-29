import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createHash } from 'node:crypto'
import { rateLimit, rateLimit429, resolveRateLimitKey } from '@/lib/rateLimit'
import { HttpError } from './pages.js'

/** Shared plumbing for the landing page routes. */
export async function signedInUser(): Promise<string | null> {
  const { userId } = await auth()
  return userId || null
}

export const unauthenticated = () => NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 })

export async function serviceDb() {
  const { createServerClient } = await import('@/lib/supabase')
  return createServerClient()
}

export function clientIpOf(req: NextRequest): string | undefined {
  // Netlify sets x-nf-client-connection-ip itself (a caller cannot supply it through the platform), so it is trusted first.
  // Otherwise the first x-forwarded-for entry; a direct caller can forge that one, so the limit is defence in depth, and
  // unkeyed callers share one bucket (same idiom as the demo routes).
  const trusted = req.headers.get('x-nf-client-connection-ip')?.trim()
  if (trusted) return trusted
  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0].trim()
    if (first) return first
  }
  return req.headers.get('x-real-ip')?.trim() || undefined
}

export function limited(key: string, opts: { windowMs: number; max: number }) {
  const r = rateLimit(key, opts)
  return r.allowed ? null : rateLimit429(r.retryAfterMs)
}

/** Short, one-way hash of a rate-limit key: the shared limiter table never stores a raw address. */
export function hashLimitKey(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 32)
}

const SHARED_LIMIT_TIMEOUT_MS = 1500

/**
 * One check against the production `rate_limit_check(p_scope, p_key, p_limit, p_window_seconds)` function, which counts across
 * every server instance. Returns true (allowed), false (over the limit) or null (unavailable: error, timeout, missing function
 * or an answer without `allowed`). Never throws.
 */
async function sharedAllowed(scope: string, key: string, max: number, windowMs: number): Promise<boolean | null> {
  try {
    const db = await serviceDb()
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), SHARED_LIMIT_TIMEOUT_MS) })
    const call = Promise.resolve(db.rpc('rate_limit_check', { p_scope: scope, p_key: key, p_limit: max, p_window_seconds: Math.max(1, Math.round(windowMs / 1000)) }))
    const res = (await Promise.race([call, timeout])) as { data?: { allowed?: unknown } | null; error?: unknown } | null
    if (timer) clearTimeout(timer)
    if (!res || res.error) return null
    const allowed = res.data?.allowed
    return typeof allowed === 'boolean' ? allowed : null
  } catch {
    return null
  }
}

/**
 * Public-route limit that is shared across serverless instances. `scope` names the limit (stored as `ohb-<scope>`), `identity`
 * is hashed before it leaves this process (the caller's address, or a page id). The in-memory limiter (same limit) is the
 * FALLBACK: it decides only when the database function is unavailable, so a failing database never blocks all traffic
 * (fail open to the per-instance limit) and a working one is the single source of truth.
 */
export async function limitedShared(scope: string, identity: string, opts: { windowMs: number; max: number }) {
  const verdict = await sharedAllowed(`ohb-${scope}`, hashLimitKey(identity), opts.max, opts.windowMs)
  if (verdict === true) return null
  if (verdict === false) return rateLimit429(opts.windowMs)
  return limited(`${scope}:${identity}`, opts)
}

/** Per-address variant: the identity is the same client address (or shared fallback bucket) `publicKey` uses. */
export const limitedSharedByAddress = (scope: string, req: NextRequest, opts: { windowMs: number; max: number }) =>
  limitedShared(scope, resolveRateLimitKey(null, clientIpOf(req)), opts)

export const publicKey =(prefix: string, req: NextRequest) => `${prefix}:${resolveRateLimitKey(null, clientIpOf(req))}`

export async function readJson(req: NextRequest, maxBytes = 300_000): Promise<Record<string, unknown> | null> {
  try {
    const text = await req.text()
    if (text.length > maxBytes) return null
    const body = JSON.parse(text)
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export function errorResponse(err: unknown) {
  if (err instanceof HttpError) return NextResponse.json({ error: err.message, code: err.code, ...((err as { extra?: object }).extra || {}) }, { status: err.status })
  console.error('[landing-pages]', err instanceof Error ? err.message : 'unknown error')
  return NextResponse.json({ error: 'Something went wrong', code: 'SERVER_ERROR' }, { status: 500 })
}
