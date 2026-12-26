import { clerkClient } from '@clerk/nextjs/server'
import { handleAgentEntitlementRequest } from '../../../../src/lib/postmill/actorAuth'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * GET /api/postmill/agent-entitlement
 * Called by the Postmill backend (agent tools) with a 60-second actor token for ONE customer. Answers { ok: true, entitled: true } only for a
 * verified token whose Clerk user holds the paid entitlement; everything else is refused. Not reachable with a browser session: this route reads
 * only the actor token. Rules and the known Billing gap: src/lib/postmill/actorAuth.ts.
 */
export async function GET(req: Request) {
  return handleAgentEntitlementRequest(req, {
    getClerkUser: async (userId) => {
      try {
        const client = await clerkClient()
        const u = await client.users.getUser(userId)
        return { public_metadata: (u.publicMetadata ?? {}) as Record<string, unknown> }
      } catch (err) {
        if ((err as { status?: number })?.status === 404) return null
        throw err
      }
    },
  })
}
