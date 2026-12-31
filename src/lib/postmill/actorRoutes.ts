/**
 * WHERE the Postmill agent actor token is accepted on OpenHiggsBolt (SmartVideo GO AI, app id `go`), and the one function routes call to use it.
 * Slice G; the same rules as remix-new-editor `netlify/functions/_shared/postmillActorAuth.js`.
 *
 * Rules:
 *  1. An exact METHOD + PATH allow-list (ACTOR_READ_ROUTES). Every other route, every write, spend, publish, approval, bridge-token and session
 *     route never calls this file; an actor-shaped token on any of them is not a Clerk session, so the route's own Clerk check answers 401.
 *  2. The user id is ONLY the verified token subject. A `userId` in the query or body is ignored by the routes (they read the id from here).
 *  3. Entitlement and signature checks are `actorAuth.ts` (the existing helpers); this file adds the allow-list, the jti replay guard and
 *     the Clerk lookup (`clerkClient`), and turns a refusal into a response.
 *  4. Clerk session tokens are untouched: a bearer that is not actor-shaped (audience `smartvid-bridge` plus a `scope` array) returns `none`
 *     and the route carries on with `auth()` exactly as before.
 */
import { NextResponse } from 'next/server'
import { verifyActorRequest, type ActorAuthDeps } from './actorAuth'
import { BRIDGE_AUDIENCE } from '../../../services/postmill/bridge/src/protocol'

/** The only places an actor token is honoured. find-businesses is a POST only because it takes a search body (free OpenStreetMap data, saves nothing). */
export const ACTOR_READ_ROUTES: readonly string[] = Object.freeze([
  'GET /api/postmill/agent-entitlement',
  'GET /api/assets/library',
  'GET /api/landing-pages',
  'GET /api/outreach/campaigns',
  'GET /api/personalization/business-profiles',
  'GET /api/personalization/bulk-campaigns',
  'POST /api/personalization/find-businesses',
])

export function actorMayUseRoute(method: string, pathname: string): boolean {
  const path = String(pathname || '').replace(/\/+$/, '') || '/'
  return ACTOR_READ_ROUTES.includes(`${String(method || '').toUpperCase()} ${path}`)
}

function payloadOf(token: string): Record<string, unknown> | null {
  try {
    const part = token.split('.')[1]
    const parsed = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch { return null }
}

const bearer = (req: Request): string => req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ?? ''

/**
 * Does this request LOOK like it carries an actor token (bridge-token audience and a `scope` array; Clerk session tokens have neither)?
 * Only chooses which verifier runs; nothing here is trusted until the signature is verified.
 */
export function looksLikeActorRequest(req: Request): boolean {
  const p = payloadOf(bearer(req))
  return !!p && p.aud === BRIDGE_AUDIENCE && Array.isArray(p.scope)
}

/**
 * jti replay guard. A Next route on Netlify/Node has no shared store without new infrastructure, so this is per-instance memory: a token
 * already seen by THIS warm instance is refused until its own expiry. It does NOT span instances or restarts (a replay landing on another
 * instance inside the 60 s window is stopped only by TLS and the short life; there is no early revocation). The Postmill backend mints a fresh
 * token per request, so honest traffic never trips it. Capped (default 5000 entries): at capacity new tokens are refused (fail closed)
 * rather than old ones forgotten.
 */
export function createReplayGuard({ max = 5000 }: { max?: number } = {}) {
  const seen = new Map<string, number>() // jti -> expiry (ms)
  return {
    /** true = first use (recorded); false = replayed, malformed jti or no room. */
    claim(jti: unknown, expSec: number, nowMs: number): boolean {
      for (const [k, exp] of seen) if (exp <= nowMs) seen.delete(k)
      if (typeof jti !== 'string' || !jti || seen.has(jti) || seen.size >= max) return false
      seen.set(jti, Math.max(expSec * 1000, nowMs + 1000))
      return true
    },
    size: () => seen.size,
  }
}
export type ReplayGuard = ReturnType<typeof createReplayGuard>
const defaultGuard = createReplayGuard()

export interface ActorRouteDeps extends Partial<ActorAuthDeps> { replay?: ReplayGuard }

/** The Clerk user with this id, null when it does not exist (404). Dynamic import so route tests that mock only `auth` are unaffected. */
async function clerkUserById(userId: string) {
  try {
    const { clerkClient } = await import('@clerk/nextjs/server')
    const u = await (await clerkClient()).users.getUser(userId)
    return { public_metadata: (u.publicMetadata ?? {}) as Record<string, unknown> }
  } catch (err) {
    if ((err as { status?: number })?.status === 404) return null
    throw err
  }
}

export type ActorResolution =
  | { kind: 'none' }
  | { kind: 'user'; userId: string }
  | { kind: 'refused'; response: NextResponse }

const refuse = (status: number, code: string): ActorResolution =>
  ({ kind: 'refused', response: NextResponse.json({ error: status === 401 ? 'UNAUTHENTICATED' : code, code }, { status, headers: { 'Cache-Control': 'no-store' } }) })

/**
 * Resolve an actor-token request. `none`: not an actor token, carry on with Clerk. `user`: a verified, entitled, first-use token for an allowed
 * route; use ONLY this userId. `refused`: answer with this response (401 wrong route, bad/expired/wrong-scope/replayed token; 403 unpaid;
 * 502 lookup failed; 503 not configured).
 */
export async function resolveActorUser(req: Request, deps: ActorRouteDeps = {}): Promise<ActorResolution> {
  if (!looksLikeActorRequest(req)) return { kind: 'none' }
  if (!actorMayUseRoute(req.method, new URL(req.url).pathname)) return refuse(401, 'actor_token_not_allowed_here')
  const now = deps.now ?? Date.now
  const v = await verifyActorRequest(req, { env: deps.env, now, getClerkUser: deps.getClerkUser ?? clerkUserById })
  if (!v.ok) return refuse(v.status, v.code)
  const claims = payloadOf(bearer(req))
  if (!(deps.replay ?? defaultGuard).claim(claims?.jti, Number(claims?.exp) || 0, now())) return refuse(401, 'replayed_token')
  return { kind: 'user', userId: v.userId }
}

/** GET /api/postmill/agent-entitlement with the replay guard: 200 `{ ok: true, entitled: true }` only for a verified, first-use token of a paid customer. */
export async function handleAgentEntitlementGuarded(req: Request, deps: ActorRouteDeps = {}): Promise<Response> {
  const now = deps.now ?? Date.now
  const v = await verifyActorRequest(req, { env: deps.env, now, getClerkUser: deps.getClerkUser ?? clerkUserById })
  const headers = { 'Cache-Control': 'no-store' }
  if (!v.ok) return Response.json({ ok: false, error: v.code }, { status: v.status, headers })
  const claims = payloadOf(bearer(req))
  if (!(deps.replay ?? defaultGuard).claim(claims?.jti, Number(claims?.exp) || 0, now())) return Response.json({ ok: false, error: 'replayed_token' }, { status: 401, headers })
  return Response.json({ ok: true, entitled: true }, { headers })
}
