/**
 * POST /api/postmill/approvals (app/api/postmill/approvals/route.ts): issues the SERVER-SIGNED approvals the Postmill / MuAPI layers
 * require before anything is published or paid for.
 *   approve_publish  a "Publish Now" approval for ONE exact post (content + media + destinations), valid for at most 1 hour
 *   preview_spend    the server-recomputed price of a generation plan (read only; signs nothing)
 *   approve_spend    a spend authorization for ONE exact plan (maxSpendUsd, maxJobs, planHash), valid for at most 24 hours
 *   redeem           single-use consumption of an issued approval (the browser's MuAPI `verifyApproval` calls this)
 * Contract and every refusal: services/postmill/host-core/src/service.ts (shared, identical in both apps).
 *
 *   1. The Clerk session is verified server side (`auth()`); `approvedBy` is that user and nothing the browser sends. A tenant,
 *      price, estimate, plan hash or approver in the body is never believed.
 *   2. The customer needs the same entitlement as the Postmill sign-in (netlify/functions/postmill-session.mjs): the Clerk Billing
 *      feature `smartvideo_full_access` in the session claims, or `legacy_access` in public metadata.
 *   3. The content hash and the generation plan are RECOMPUTED here (MuAPI's own computeContentHash / planner).
 *   4. The document is signed with Ed25519 and stored in public.postmill_approvals (service role) for atomic single-use redemption.
 *      Fails closed: no key, no database settings, or a database error = nothing is signed.
 *
 * Environment (names only; no secret lives in the repo):
 *   POSTMILL_APPROVAL_SIGNING_KEY  Ed25519 private key, PKCS8 PEM (newlines may be written as \n). A DIFFERENT key from the SSO and
 *                                  bridge keys. Unset = 503 not_configured.
 *   POSTMILL_APPROVAL_PUBLIC_KEY   optional SPKI PEM (derived from the private key when absent)
 *   NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL) + SUPABASE_SERVICE_ROLE_KEY   for public.postmill_approvals
 *   POSTMILL_APPROVAL_MAX_SPEND_USD / POSTMILL_APPROVAL_MAX_JOBS             optional caps (defaults 100 / 200)
 * Database: supabase/migrations/20261216120000_postmill_approvals.sql (written, NOT applied by the change that added it).
 */
import { ApprovalConfigError, createApprovalServiceFromEnv } from '../../../services/postmill/host-core/src/server'

export const FULL_ACCESS_FEATURE = 'smartvideo_full_access'
const MAX_BODY_BYTES = 128 * 1024
const noStore = { 'Cache-Control': 'no-store' }

type Claims = Record<string, unknown> | null | undefined

/** Mirrors netlify/functions/postmill-session.mjs: the billing feature in the session claims, or legacy access in public metadata. */
export function claimsHaveFeature(claims: Claims, feature = FULL_ACCESS_FEATURE): boolean {
  const raw = claims?.fea
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : []
  return list.some((entry) => String(entry).trim().replace(/^[a-z]+:/, '') === feature)
}
export const hasPostmillAccess = (claims: Claims, publicMetadata: Claims): boolean => claimsHaveFeature(claims) || publicMetadata?.legacy_access === true

export interface ApprovalsEndpointDeps {
  /** The verified Clerk session: user id and session claims. */
  getAuth(): Promise<{ userId: string | null; claims?: Record<string, unknown> | null }>
  /** The signed-in user's Clerk public metadata (only read when the session claims alone do not settle access). */
  getPublicMetadata(): Promise<Record<string, unknown> | null>
  /** Throws ApprovalConfigError when the deployment is not configured. */
  getService(): { handle(userId: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> }
}

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...noStore } })
const fail = (status: number, code: string, message: string) => reply(status, { ok: false, error: { code, message } })

export function createApprovalsPost(deps: ApprovalsEndpointDeps) {
  return async function POST(request: Request): Promise<Response> {
    const { userId, claims } = await deps.getAuth()
    if (!userId) return fail(401, 'not_signed_in', 'Sign in first.')

    let service: ReturnType<ApprovalsEndpointDeps['getService']>
    try {
      service = deps.getService()
    } catch (err) {
      console.error('[postmill-approvals] not configured:', err instanceof Error ? err.message : 'unknown')
      return fail(503, 'not_configured', 'Approvals are not configured on this deployment.')
    }

    let entitled = hasPostmillAccess(claims, null)
    if (!entitled) {
      try {
        entitled = hasPostmillAccess(claims, await deps.getPublicMetadata())
      } catch (err) {
        console.error('[postmill-approvals] access check failed:', err instanceof Error ? err.message : 'unknown')
        return fail(502, 'clerk_unavailable', 'Could not check your access. Try again.')
      }
    }
    if (!entitled) return fail(403, 'not_entitled', 'Your plan does not include this.')

    let body: unknown
    try {
      const text = await request.text()
      if (Buffer.byteLength(text) > MAX_BODY_BYTES) return fail(400, 'bad_request', 'The body must be a JSON object under 128 KB.')
      body = JSON.parse(text)
    } catch {
      return fail(400, 'bad_request', 'The body must be a JSON object under 128 KB.')
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'bad_request', 'The body must be a JSON object under 128 KB.')

    try {
      const res = await service.handle(userId, body)
      return reply(res.status, res.body)
    } catch (err) {
      // A database outage or any unexpected error: nothing was approved.
      console.error('[postmill-approvals] failed:', err instanceof Error ? err.message : 'unknown')
      return fail(503, 'approval_store_unavailable', 'The approval could not be recorded. Nothing was approved; try again.')
    }
  }
}

let cachedService: ReturnType<typeof createApprovalServiceFromEnv>['service'] | null = null
/** The approval service for this deployment, built once from the environment. Throws ApprovalConfigError (-> 503) when not configured. */
export function defaultGetService() {
  if (!cachedService) {
    cachedService = createApprovalServiceFromEnv(process.env, { audit: (e) => console.info('[postmill-approvals]', JSON.stringify(e)) }).service
  }
  return cachedService
}

/** Real Clerk wiring (lazy imports keep the module testable without Clerk). */
export function clerkApprovalsDeps(): ApprovalsEndpointDeps {
  return {
    async getAuth() {
      const { auth } = await import('@clerk/nextjs/server')
      const a = await auth()
      return { userId: a.userId ?? null, claims: (a.sessionClaims as Record<string, unknown> | null) ?? null }
    },
    async getPublicMetadata() {
      const { currentUser } = await import('@clerk/nextjs/server')
      const user = await currentUser()
      return (user?.publicMetadata as Record<string, unknown> | undefined) ?? null
    },
    getService: defaultGetService,
  }
}

export { ApprovalConfigError }
