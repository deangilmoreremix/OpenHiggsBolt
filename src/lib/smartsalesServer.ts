// Server-only helpers shared by /api/smartsales/session and /api/smartsales/key.
// Nothing here logs a token, a secret or a key.
import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { currentUser } from '@clerk/nextjs/server'
import { entitlementForbiddenResponse, requireApiEntitlement } from '@/access/apiRequireEntitlement'
import { ENTITLEMENTS } from '@/access/entitlements'
import {
  AUDIENCE, AUDIENCE_KEY, ISSUER, KEY_TOKEN_TTL_SECONDS, MIN_SECRET_LENGTH, TOKEN_TTL_SECONDS, signToken, type SsoClaims,
} from './smartsalesToken'

export const noStore = { 'Cache-Control': 'no-store' }

/** The pod's origin: https only (http://localhost is allowed outside production). */
export function smartsalesOrigin(env: Record<string, string | undefined> = process.env): string | null {
  const raw = (env.SMARTSALES_URL || env.NEXT_PUBLIC_SMARTSALES_URL || '').trim()
  if (!raw) return null
  try {
    const u = new URL(raw)
    const local = u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname) && env.NODE_ENV !== 'production'
    return u.protocol === 'https:' || local ? u.origin : null
  } catch {
    return null
  }
}

export type SmartSalesCaller = { userId: string; email: string; name: string; secret: string; origin: string }

/**
 * Clerk sign-in + the `smartsalesai` entitlement (super user passes) + configuration + a Clerk-verified primary email.
 * Returns the caller, or the response to send (401 / 403 / 503).
 */
export async function authorizeSmartSales(): Promise<{ ok: true; caller: SmartSalesCaller } | { ok: false; response: Response }> {
  const gate = await requireApiEntitlement(ENTITLEMENTS.SMART_SALES_AI)
  if (!gate.allowed) {
    if (gate.status === 401) return { ok: false, response: NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401, headers: noStore }) }
    const res = entitlementForbiddenResponse(ENTITLEMENTS.SMART_SALES_AI)
    res.headers.set('Cache-Control', 'no-store')
    return { ok: false, response: res }
  }

  const secret = process.env.SMARTSALES_SSO_SECRET
  const origin = smartsalesOrigin()
  if (!secret || secret.length < MIN_SECRET_LENGTH || !origin) {
    console.error('[smartsales-session] not configured (SMARTSALES_SSO_SECRET >= 32 chars, SMARTSALES_URL https)')
    return { ok: false, response: NextResponse.json({ error: 'not_configured' }, { status: 503, headers: noStore }) }
  }

  const user = await currentUser()
  if (!user) return { ok: false, response: NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401, headers: noStore }) }
  const primary = user.emailAddresses?.find((e) => e.id === user.primaryEmailAddressId)
  if (!primary?.emailAddress || primary.verification?.status !== 'verified') {
    return { ok: false, response: NextResponse.json({ error: 'email_not_verified' }, { status: 403, headers: noStore }) }
  }
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username || ''
  return { ok: true, caller: { userId: user.id, email: primary.emailAddress.trim().toLowerCase(), name, secret, origin } }
}

/** A fresh single-use sign-in token (60 s) and, when asked, a key-push token (five minutes, its own audience). */
export function mintToken(caller: SmartSalesCaller, kind: 'sso' | 'key', nowMs = Date.now()): string {
  const iat = Math.floor(nowMs / 1000)
  const claims: SsoClaims = {
    v: 1,
    aud: kind === 'sso' ? AUDIENCE : AUDIENCE_KEY,
    iss: ISSUER,
    sub: caller.userId,
    email: caller.email,
    name: caller.name,
    iat,
    exp: iat + (kind === 'sso' ? TOKEN_TTL_SECONDS : KEY_TOKEN_TTL_SECONDS),
    jti: randomBytes(16).toString('hex'),
  }
  return signToken(claims, caller.secret)
}
