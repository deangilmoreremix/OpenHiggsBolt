import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { currentUser } from '@clerk/nextjs/server'
import { entitlementForbiddenResponse, requireApiEntitlement } from '@/access/apiRequireEntitlement'
import { ENTITLEMENTS } from '@/access/entitlements'
// One signer for both sides: this is the file the pod verifies tokens with (apps/agentsdr/host/README.md).
import { MIN_SECRET_LENGTH, SSO_AUDIENCE, signSsoToken } from '../../../../apps/agentsdr/host/overlay/src/lib/auth/ssoToken'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * POST /api/smartagentsdr/session → { url }
 *
 * SmartAgentSDR has no login page: this is how a customer gets in. The customer must be signed in with Clerk, have BOUGHT SmartAgentSDR
 * (the `smart_agent_sdr` entitlement, or be the super user) and have a Clerk-verified primary email. The reply is a URL on the SmartAgentSDR
 * origin carrying a token signed for 60 seconds; the tab loads it in an iframe and the pod signs the customer in to their own private workspace.
 *
 * Environment: SMARTAGENTSDR_SSO_SECRET (>= 32 random characters, the same value as the Beam secret of that name) and SMARTAGENTSDR_URL
 * (https origin of the pod, e.g. https://agentsdr.smartvid.app; NEXT_PUBLIC_AGENTSDR_URL is used when it is not set).
 */
const TOKEN_TTL_SECONDS = 60

/** The pod's origin: https only (http://localhost is allowed outside production). */
export function agentsdrOrigin(env: Record<string, string | undefined> = process.env): string | null {
  const raw = (env.SMARTAGENTSDR_URL || env.NEXT_PUBLIC_AGENTSDR_URL || '').trim()
  if (!raw) return null
  try {
    const u = new URL(raw)
    const local = u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname) && env.NODE_ENV !== 'production'
    return u.protocol === 'https:' || local ? u.origin : null
  } catch {
    return null
  }
}

const noStore = { 'Cache-Control': 'no-store' }

export async function POST() {
  const gate = await requireApiEntitlement(ENTITLEMENTS.SMART_AGENT_SDR)
  if (!gate.allowed) {
    if (gate.status === 401) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401, headers: noStore })
    return entitlementForbiddenResponse(ENTITLEMENTS.SMART_AGENT_SDR)
  }

  const secret = process.env.SMARTAGENTSDR_SSO_SECRET
  const origin = agentsdrOrigin()
  if (!secret || secret.length < MIN_SECRET_LENGTH || !origin) {
    console.error('[smartagentsdr-session] not configured (SMARTAGENTSDR_SSO_SECRET >= 32 chars, SMARTAGENTSDR_URL https)')
    return NextResponse.json({ error: 'not_configured' }, { status: 503, headers: noStore })
  }

  const user = await currentUser()
  if (!user) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401, headers: noStore })
  const primary = user.emailAddresses?.find((e) => e.id === user.primaryEmailAddressId)
  if (!primary?.emailAddress || primary.verification?.status !== 'verified') {
    return NextResponse.json({ error: 'email_not_verified' }, { status: 403, headers: noStore })
  }

  const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username || ''
  const iat = Math.floor(Date.now() / 1000)
  const token = signSsoToken(
    {
      v: 1, aud: SSO_AUDIENCE, iss: 'higgs', sub: user.id, email: primary.emailAddress.trim().toLowerCase(), name,
      iat, exp: iat + TOKEN_TTL_SECONDS, jti: randomBytes(16).toString('hex'),
    },
    secret,
  )
  return NextResponse.json({ url: `${origin}/api/auth/sso/exchange?token=${encodeURIComponent(token)}&brand=ohb` }, { headers: noStore })
}
