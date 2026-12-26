/**
 * How this host (OpenHiggsBolt = SmartVideo GO AI, app id `go`) recognises ONE customer acting through the Postmill backend (agent tools).
 * The Postmill backend sends `Authorization: Bearer <actor token>`: an Ed25519, 60-second, `agent`-scope token whose subject is the Clerk user id,
 * signed with a key DEDICATED to this purpose (POSTMILL_AGENT_ACTOR_PRIVATE_KEY on the Postmill side; the public half is here as
 * POSTMILL_AGENT_ACTOR_PUBLIC_KEY, origins as POSTMILL_AGENT_ACTOR_ORIGINS or POSTMILL_URL). This file adds the Clerk step: the subject must be a real
 * Clerk user who holds the paid entitlement, or nothing is answered. Verification code: services/postmill/host-core/src/actorToken.ts (the bridge
 * token code, `agent` scope). A route that wants to serve the agent calls `verifyActorRequest` and uses ONLY the returned user id.
 *
 * Known gap (documented in docs/postmill/AGENT_TOOLS_HOOK.md): server-side, without the customer's session token, the Billing `fea` claim is not
 * available, so entitlement here is `public_metadata.legacy_access` only; a Billing-only customer is DENIED (fail closed) until a server-side Billing check exists.
 */
import { hasPostmillAccess } from '../../../netlify/functions/postmill-session.js'
import { actorVerifyConfigFromEnv, handleAgentEntitlement, verifyActorToken, type ActorVerdict, type ActorVerifyConfig } from '../../../services/postmill/host-core/src/actorToken'
import type { BridgeAppId } from '../../../services/postmill/bridge/src/protocol'

export const ACTOR_APP_ID: BridgeAppId = 'go'

export interface ActorAuthDeps {
  env?: Record<string, string | undefined>
  now?: () => number
  /** The Clerk user with this id (`clerkClient.users.getUser`), or null when there is none. Never takes an id from the request body. */
  getClerkUser: (userId: string) => Promise<{ public_metadata?: Record<string, unknown> | null } | null>
}

export function actorConfig(deps: ActorAuthDeps): ActorVerifyConfig | null {
  return actorVerifyConfigFromEnv(deps.env ?? process.env, ACTOR_APP_ID, async (userId) => {
    let user: Awaited<ReturnType<ActorAuthDeps['getClerkUser']>>
    try { user = await deps.getClerkUser(userId) } catch { return { ok: false, code: 'check_failed' } }
    if (!user) return { ok: false, code: 'unknown_user' }
    return hasPostmillAccess(null, { public_metadata: user.public_metadata ?? {} }) ? { ok: true } : { ok: false, code: 'not_entitled' }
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
