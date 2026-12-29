import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { entitlementForbiddenResponse, requireApiEntitlement } from '@/access/apiRequireEntitlement'
import { ENTITLEMENTS } from '@/access/entitlements'
// One signer for both sides: the SmartReports pod verifies requests with the same file (apps/smartreports-brand/gateway/serverAuth.mjs).
import { MIN_SECRET_LENGTH, USER_SHAPE, signRequest } from '../../../../../apps/smartreports-brand/gateway/serverAuth.mjs'
// What both sites share: path checks, same-site writes, the signed forward and the safe answer (apps/smartreports-brand/bff/bff.mjs).
import { createForwarder, fail, isRead, isWrite, podOrigin, restOf, sameSiteWrite } from '../../../../../apps/smartreports-brand/bff/bff.mjs'
import { getOpenAiKeyForUser } from '@/src/lib/openaiKeyServer'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 30

/**
 * /api/smartreports/v1/<rest>: the SmartReports studio's server side on this site.
 *
 * The studio is part of this app's own page (no iframe, no separate site). Everything it needs from the reporting service comes through here:
 *   browser -> this route -> the Beam pod's /_api/v1/<rest> (signed, server to server). See docs/SMARTREPORTS_NATIVE_STUDIO.md.
 *
 * The caller must be signed in with Clerk and have SmartVideo access (the same rule as the tab: `smartvideo_go`, or the super user). The pod trusts
 * only the person id signed here, so one customer can never read another's reports. Writes need `X-Requested-With: smartreports` and a same-site Origin.
 *
 * The person's own OpenAI key (saved encrypted with their account, read here on the server and never sent to the browser) is passed on as a signed
 * header on every request, so deleting the key stops its use at the next request. It is held in the pod's memory only. There is no platform key and
 * no fallback. Nothing else of the browser's request is forwarded: no cookies, no Authorization, no X-SR-* headers.
 *
 * Environment: SMARTREPORTS_SSO_SECRET (>= 32 random characters, the same value as the Beam secret of that name) and SMARTREPORTS_URL (https
 * origin of the pod).
 */
const SITE = 'go'
const KEY_CACHE_MS = 30_000
const KEY_CACHE_MAX = 500
const keyCache = new Map<string, { key: string; at: number }>()

/** The signed-in person's own key, looked up at most once every 30 s per person (polling would otherwise read it every second). Errors mean no key. */
async function personalKey(userId: string, now = Date.now()): Promise<string> {
  const hit = keyCache.get(userId)
  if (hit && now - hit.at < KEY_CACHE_MS) return hit.key
  let key = ''
  try {
    key = (await getOpenAiKeyForUser()) || ''
  } catch {
    key = ''
  }
  if (keyCache.size >= KEY_CACHE_MAX) keyCache.delete(keyCache.keys().next().value as string)
  keyCache.set(userId, { key, at: now })
  return key
}

export function smartreportsOrigin(env: Record<string, string | undefined> = process.env): string | null {
  return podOrigin(env.SMARTREPORTS_URL, { production: env.NODE_ENV === 'production' })
}

export function _resetKeyCacheForTests() {
  keyCache.clear()
}

const forward = createForwarder({ signRequest, site: SITE })

async function handle(req: Request): Promise<Response> {
  const method = req.method.toUpperCase()
  if (!isRead(method) && !isWrite(method)) return fail(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.')
  const rest = restOf(req.url)
  if (!rest) return fail(404, 'NOT_FOUND', 'Not found.')
  if (isWrite(method) && !sameSiteWrite(req)) return fail(403, 'CROSS_SITE', 'This request was not made from the SmartReports studio.')

  const gate = await requireApiEntitlement(ENTITLEMENTS.SMARTVIDEO_GO)
  if (!gate.allowed) {
    if (gate.status === 401) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
    return entitlementForbiddenResponse(ENTITLEMENTS.SMARTVIDEO_GO)
  }
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
  if (!USER_SHAPE.test(userId)) return fail(403, 'PAID_ACCESS_REQUIRED', 'Your account could not be checked.')

  const secret = process.env.SMARTREPORTS_SSO_SECRET
  const origin = smartreportsOrigin()
  if (!secret || secret.length < MIN_SECRET_LENGTH || !origin) {
    console.error('[smartreports-api] not configured (SMARTREPORTS_SSO_SECRET >= 32 chars, SMARTREPORTS_URL https)')
    return fail(503, 'NOT_CONFIGURED', 'SmartReports is not set up yet.')
  }
  return forward({ req, rest, userId, secret, origin, openaiKey: await personalKey(userId) })
}

export const GET = handle
export const HEAD = handle
export const POST = handle
export const PUT = handle
export const PATCH = handle
export const DELETE = handle
