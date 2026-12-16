import { auth, currentUser } from '@clerk/nextjs/server'
import { handleBridgeTokenRequest } from '../../../../src/lib/postmill/bridgeToken'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * POST /api/postmill/bridge-token  { appId, origin, batchId }  ->  { token, expiresAt }
 *
 * Short-lived (10 min), render-only, Ed25519 token for the Postmill Bulk Create render bridge. Clerk session + the existing
 * full-access entitlement required; all rules live in src/lib/postmill/bridgeToken.ts.
 */
export async function POST(req: Request) {
  return handleBridgeTokenRequest(req, {
    auth: async () => {
      const a = await auth()
      return { userId: a.userId, sessionClaims: (a.sessionClaims ?? null) as Record<string, unknown> | null }
    },
    getPublicMetadata: async () => ((await currentUser())?.publicMetadata ?? null) as Record<string, unknown> | null,
  })
}
