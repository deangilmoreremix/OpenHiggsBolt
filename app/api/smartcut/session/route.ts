import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { entitlementForbiddenResponse } from '@/access/apiRequireEntitlement'
import { ENTITLEMENTS, isQualifyingStatus, type AccessState } from '@/access/entitlements'
import { resolveSmartVideoAccessForUser } from '@/access/resolveAccess'
// One signer for both sides: the editor's gate on Beam verifies tokens with this same file (apps/openchatcut/hosted).
import { signToken } from '../../../../apps/openchatcut/hosted/token.mjs'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * POST /api/smartcut/session → { url, token }
 *
 * Single sign-on for the hosted SmartChat editor (apps/openchatcut, served from its own origin behind hosted/gate.mjs). The editor has no
 * login page: this is how a customer gets in. The customer must be signed in with Clerk and have paid (or be the super user). The reply
 * is the editor's sign-in address and a one-use token, signed for 60 seconds and for that editor's origin alone. The tab loads the
 * address in its frame and posts the token to it (postMessage, never in the address: whoever can choose the address of a frame on this
 * site could sign their own editor in there). The gate then sets its own session cookie.
 *
 * Environment (server only): SMARTCUT_SSO_SECRET (>= 32 random characters, the same value as the Beam secret of that name) and
 * SMARTCUT_URL (https address of the editor). See apps/openchatcut/BEAM_DEPLOY.md.
 */
const MIN_SECRET_LENGTH = 32
const noStore = { 'Cache-Control': 'no-store' }
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: noStore })

/** The editor's origin: https only (http://localhost is allowed outside production). */
export function smartcutOrigin(env: Record<string, string | undefined> = process.env): string | null {
  try {
    const u = new URL((env.SMARTCUT_URL || '').trim())
    const local = u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname) && env.NODE_ENV !== 'production'
    return u.protocol === 'https:' || local ? u.origin : null
  } catch {
    return null
  }
}

/**
 * Paid users only. Base SmartVideo GO access (hasSmartVideoGo, state 'paid') is true for every signed-in account and each editor costs
 * server time and disk, so it does not count: the customer's row must be in good standing AND grant something.
 */
function hasPaid(access: AccessState | null): boolean {
  if (!access) return false
  if (access.isSuperUser) return true
  return isQualifyingStatus(access.status) && Object.values(access.entitlements || {}).some((v) => v === true)
}

export async function POST() {
  let userId: string | null
  try {
    userId = (await auth()).userId
    if (!userId) return reply({ error: 'UNAUTHENTICATED' }, 401)
    if (!hasPaid(await resolveSmartVideoAccessForUser(userId, { throwOnReadError: true }))) {
      const refused = entitlementForbiddenResponse(ENTITLEMENTS.SMARTVIDEO_GO)
      refused.headers.set('Cache-Control', 'no-store')
      return refused
    }
  } catch (err) {
    console.error('[smartcut-session] access check failed:', err instanceof Error ? err.message : err)
    return reply({ error: 'clerk_unavailable' }, 502)
  }

  const secret = process.env.SMARTCUT_SSO_SECRET
  const origin = smartcutOrigin()
  if (!secret || secret.length < MIN_SECRET_LENGTH || !origin) {
    console.error('[smartcut-session] not configured (SMARTCUT_SSO_SECRET >= 32 chars, SMARTCUT_URL https)')
    return reply({ error: 'not_configured' }, 503)
  }
  return reply({ url: `${origin}/_gate/exchange`, token: signToken(userId, secret, origin) })
}
