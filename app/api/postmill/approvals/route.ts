import { clerkApprovalsDeps, createApprovalsPost } from '@/lib/postmill/approvalsEndpoint'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * POST /api/postmill/approvals: server-signed Publish Now approvals and spend authorizations for the Postmill / MuAPI layers.
 * Everything (Clerk check, entitlement, recomputed hash / price, Ed25519 signing, single-use store, environment names) is documented in
 * src/lib/postmill/approvalsEndpoint.ts; the shared logic is services/postmill/host-core.
 */
export async function POST(request: Request) {
  return createApprovalsPost(clerkApprovalsDeps())(request)
}
