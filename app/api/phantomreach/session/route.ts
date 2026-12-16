import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { entitlementForbiddenResponse, requireApiEntitlement } from '@/access/apiRequireEntitlement'
import { ENTITLEMENTS } from '@/access/entitlements'
// One signer for both sides: the gateway in the Phantom Reach pod verifies tokens with this same file (apps/phantomreach-brand/gateway).
import { MIN_SECRET_LENGTH, SSO_AUDIENCE, TOKEN_TTL_SECONDS, signToken } from '../../../../apps/phantomreach-brand/gateway/ssoToken.mjs'
import { pushUserKey } from '../../../../apps/phantomreach-brand/gateway/keyPush.mjs'
import { getOpenAiKeyForUser } from '@/src/lib/openaiKeyServer'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * POST /api/phantomreach/session → { url }
 *
 * Phantom Reach has no login page: this is how a customer gets in. The customer must be signed in with Clerk and have SmartVideo access (the
 * same rule as the tab: `smartvideo_go`, or the super user). The reply is a URL on the Phantom Reach origin carrying a token signed for
 * 60 seconds; the tab loads it in an iframe and the gateway in the pod sets its own session cookie. The same pod serves smartvid.app, which
 * signs with the same secret (netlify/functions/phantomreach-session.mjs in remix-new-editor).
 *
 * The person's own OpenAI key (saved encrypted with their account, read here on the server and never sent to the browser) is passed on to the
 * pod server to server before the URL is returned, so the free audit can write its summary with it. It is held in the pod's memory only. No key
 * means any earlier one is cleared. There is no platform key and no fallback.
 *
 * Environment: PHANTOMREACH_SSO_SECRET (>= 32 random characters, the same value as the Beam secret of that name) and PHANTOMREACH_URL
 * (https origin of the service, e.g. https://phantomreach.smartvid.app).
 */
const noStore = { 'Cache-Control': 'no-store' }

/** The service origin: https only (http://localhost is allowed outside production). */
export function phantomreachOrigin(env: Record<string, string | undefined> = process.env): string | null {
  const raw = (env.PHANTOMREACH_URL || '').trim()
  if (!raw) return null
  try {
    const u = new URL(raw)
    const local = u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname) && env.NODE_ENV !== 'production'
    return u.protocol === 'https:' || local ? u.origin : null
  } catch {
    return null
  }
}

export async function POST() {
  const gate = await requireApiEntitlement(ENTITLEMENTS.SMARTVIDEO_GO)
  if (!gate.allowed) {
    if (gate.status === 401) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401, headers: noStore })
    return entitlementForbiddenResponse(ENTITLEMENTS.SMARTVIDEO_GO)
  }

  const secret = process.env.PHANTOMREACH_SSO_SECRET
  const origin = phantomreachOrigin()
  if (!secret || secret.length < MIN_SECRET_LENGTH || !origin) {
    console.error('[phantomreach-session] not configured (PHANTOMREACH_SSO_SECRET >= 32 chars, PHANTOMREACH_URL https)')
    return NextResponse.json({ error: 'not_configured' }, { status: 503, headers: noStore })
  }

  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401, headers: noStore })

  const iat = Math.floor(Date.now() / 1000)
  const token = signToken(
    { v: 1, aud: SSO_AUDIENCE, iss: 'higgs', sub: userId, iat, exp: iat + TOKEN_TTL_SECONDS, jti: randomBytes(16).toString('hex') },
    secret,
  )
  // A failure here only means the audit has no written summary; the sign-in still works (so reading the saved key is guarded too). The key is never logged or returned.
  let userKey: string | null = null
  try {
    userKey = (await getOpenAiKeyForUser()) || null
  } catch {
    userKey = null
  }
  await pushUserKey({ origin, secret, sub: userId, key: userKey })
  return NextResponse.json({ url: `${origin}/_gate/exchange?token=${encodeURIComponent(token)}` }, { headers: noStore })
}
