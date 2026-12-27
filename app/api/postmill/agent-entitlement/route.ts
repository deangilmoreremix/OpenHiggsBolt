import { handleAgentEntitlementGuarded } from '../../../../src/lib/postmill/actorRoutes'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * GET /api/postmill/agent-entitlement
 * Called by the Postmill backend (agent tools) with a 60-second actor token for ONE customer. Answers { ok: true, entitled: true } only for a
 * verified, first-use token whose Clerk user holds the paid entitlement; everything else is refused. Not reachable with a browser session: this
 * route reads only the actor token. Rules, allow-list and replay guard: src/lib/postmill/actorRoutes.ts; Billing-only customers are looked up server side in actorAuth.ts.
 */
export async function GET(req: Request) {
  return handleAgentEntitlementGuarded(req)
}
