/**
 * How this host (OpenHiggsBolt = SmartVideo GO AI, app id `go`) recognises ONE customer acting through the Postmill backend (agent tools).
 * The Postmill backend sends `Authorization: Bearer <actor token>`: an Ed25519, 60-second, `agent`-scope token whose subject is the Clerk user id,
 * signed with a key DEDICATED to this purpose (POSTMILL_AGENT_ACTOR_PRIVATE_KEY on the Postmill side; the public half is here as
 * POSTMILL_AGENT_ACTOR_PUBLIC_KEY, origins as POSTMILL_AGENT_ACTOR_ORIGINS or POSTMILL_URL). This file adds the Clerk step: the subject must be a real
 * Clerk user who holds the paid entitlement, or nothing is answered. Verification code: services/postmill/host-core/src/actorToken.ts (the bridge
 * token code, `agent` scope). A route that wants to serve the agent calls `verifyActorRequest` and uses ONLY the returned user id.
 *
 * Billing-only customers: the actor token carries no session claims (the Billing `fea` claim lives in the customer's own session token), so after
 * legacy access (`public_metadata.legacy_access`) the check looks the customer's Clerk Billing subscription up server side with THIS app's own
 * CLERK_SECRET_KEY, keyed by the verified token subject (never by email): some item must be active, not ended, on a plan that lists the feature
 * `smartvideo_full_access` (host-core/src/billingAccess.ts). This is the same rule as the Postmill sign-in, not the Supabase `user_entitlements`
 * product rows (those gate other products and are never consulted here). A failed or unknown lookup is a refusal. Without CLERK_SECRET_KEY in `env`
 * (tests, an unconfigured host) the Billing step is skipped and only legacy access counts.
 */
import { hasPostmillAccess } from '../../../netlify/functions/postmill-session.mjs'
import { actorVerifyConfigFromEnv, handleAgentEntitlement, verifyActorToken, type ActorVerdict, type ActorVerifyConfig } from '../../../services/postmill/host-core/src/actorToken'
import { billingGrantsFeature } from '../../../services/postmill/host-core/src/billingAccess'
import type { BridgeAppId } from '../../../services/postmill/bridge/src/protocol'

export const ACTOR_APP_ID: BridgeAppId = 'go'
/** The Clerk Billing feature of this app's paid access (same slug the Postmill sign-in checks). */
export const BILLING_FEATURE = 'smartvideo_full_access'
const CLERK_API = 'https://api.clerk.com/v1'
const BILLING_TIMEOUT_MS = 3000
const BILLING_USER_ID = /^[A-Za-z0-9_.-]{3,128}$/

export interface ActorAuthDeps {
  env?: Record<string, string | undefined>
  now?: () => number
  /** The Clerk user with this id (`clerkClient.users.getUser`), or null when there is none. Never takes an id from the request body. */
  getClerkUser: (userId: string) => Promise<{ public_metadata?: Record<string, unknown> | null } | null>
  /**
   * The user's Clerk Billing subscription JSON (`GET /v1/users/{id}/billing/subscription`), or null when the user has none. Throws when the lookup fails.
   * Default: that REST call with `env.CLERK_SECRET_KEY` (skipped, answering null, when no key is configured). Never takes an id from the request.
   */
  getBillingSubscription?: (userId: string) => Promise<unknown | null>
  fetchImpl?: typeof fetch
}

/** The default Billing lookup: this app's own Clerk instance, the verified user id only. 404 = no subscription; anything else not ok throws. */
export function clerkBillingLookup(env: Record<string, string | undefined>, fetchImpl: typeof fetch = fetch) {
  return async (userId: string): Promise<unknown | null> => {
    const secret = env.CLERK_SECRET_KEY
    if (!secret || !BILLING_USER_ID.test(userId)) return null
    const res = await fetchImpl(`${CLERK_API}/users/${encodeURIComponent(userId)}/billing/subscription`, { headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(BILLING_TIMEOUT_MS) })
    if (res.status === 404) return null
    if (!res.ok) throw new Error(`Clerk billing lookup failed (${res.status})`)
    return res.json()
  }
}

export function actorConfig(deps: ActorAuthDeps): ActorVerifyConfig | null {
  const env = deps.env ?? process.env
  return actorVerifyConfigFromEnv(env, ACTOR_APP_ID, async (userId) => {
    let user: Awaited<ReturnType<ActorAuthDeps['getClerkUser']>>
    try { user = await deps.getClerkUser(userId) } catch { return { ok: false, code: 'check_failed' } }
    if (!user) return { ok: false, code: 'unknown_user' }
    if (hasPostmillAccess(null, { public_metadata: user.public_metadata ?? {} })) return { ok: true }
    // Billing-only customers: the subscription, server side, for exactly this verified Clerk user.
    try {
      const sub = await (deps.getBillingSubscription ?? clerkBillingLookup(env, deps.fetchImpl))(userId)
      return sub && billingGrantsFeature(sub, BILLING_FEATURE, (deps.now ?? Date.now)()) ? { ok: true } : { ok: false, code: 'not_entitled' }
    } catch { return { ok: false, code: 'check_failed' } }
  }, deps.now)
}

/** Verify the actor token on a request. Not configured = 503-equivalent verdict (refused). */
export async function verifyActorRequest(req: Request, deps: ActorAuthDeps): Promise<ActorVerdict | { ok: false; status: 503; code: 'not_configured' }> {
  const cfg = actorConfig(deps)
  if (!cfg) return { ok: false, status: 503, code: 'not_configured' }
  return verifyActorToken(req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '', cfg)
}

/** GET /api/postmill/agent-entitlement: 200 `{ ok: true, entitled: true }` only for a verified token whose customer is paid. */
export async function handleAgentEntitlementRequest(req: Request, deps: ActorAuthDeps): Promise<Response> {
  const r = await handleAgentEntitlement(req.headers.get('authorization'), actorConfig(deps))
  return Response.json(r.body, { status: r.status, headers: { 'Cache-Control': 'no-store' } })
}

// Slice G: the replay guard and the method+path allow-list live in actorRoutes.ts (`resolveActorUser`), which wraps `verifyActorRequest` above.
