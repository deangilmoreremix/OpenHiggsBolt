import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { entitlementForbiddenResponse, requireApiEntitlement } from '@/access/apiRequireEntitlement'
import { ENTITLEMENTS } from '@/access/entitlements'
// One signer for both sides: the editor's gate on Beam verifies tokens with this same file (apps/openchatcut/hosted).
import { signToken } from '../../../../apps/openchatcut/hosted/token.mjs'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * POST /api/smartcut/session → { url }
 *
 * Single sign-on for the hosted SmartChat editor (apps/openchatcut, served from its own origin behind hosted/gate.mjs). The editor has no
 * login page: this is how a customer gets in. The customer must be signed in with Clerk and have SmartVideo GO access (or be the super
 * user). The reply is a URL on the editor carrying a one-use token signed for 60 seconds; the tab loads it in its frame and the gate
 * sets its own session cookie.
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

export async function POST() {
  let userId: string | null = null
  try {
    const gate = await requireApiEntitlement(ENTITLEMENTS.SMARTVIDEO_GO)
    if (!gate.allowed) {
      if (gate.status === 401) return reply({ error: 'UNAUTHENTICATED' }, 401)
      const refused = entitlementForbiddenResponse(ENTITLEMENTS.SMARTVIDEO_GO)
      refused.headers.set('Cache-Control', 'no-store')
      return refused
    }
    userId = (await auth()).userId
  } catch (err) {
    console.error('[smartcut-session] access check failed:', err instanceof Error ? err.message : err)
    return reply({ error: 'clerk_unavailable' }, 502)
  }
  if (!userId) return reply({ error: 'UNAUTHENTICATED' }, 401)

  const secret = process.env.SMARTCUT_SSO_SECRET
  const origin = smartcutOrigin()
  if (!secret || secret.length < MIN_SECRET_LENGTH || !origin) {
    console.error('[smartcut-session] not configured (SMARTCUT_SSO_SECRET >= 32 chars, SMARTCUT_URL https)')
    return reply({ error: 'not_configured' }, 503)
  }
  return reply({ url: `${origin}/_gate/exchange?token=${encodeURIComponent(signToken(userId, secret))}` })
}
