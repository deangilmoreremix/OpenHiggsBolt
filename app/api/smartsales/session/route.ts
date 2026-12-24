import { NextResponse } from 'next/server'
import { practiceContext, withContext } from '@/src/lib/smartsalesContext'
import { authorizeSmartSales, mintToken, noStore } from '@/src/lib/smartsalesServer'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * POST /api/smartsales/session → { url }
 *
 * Single sign-on for the hosted SmartSales AI (Advanced AI). The studio calls it ONLY when the customer clicks "Start Advanced AI"
 * (Free Practice, Local AI, Academy, Library, Progress and Settings never reach it, so the pod stays asleep). The customer must be
 * signed in with Clerk and have a Clerk-verified primary email (SmartSales AI is free: nothing is purchased). The reply is a URL on the
 * pod origin carrying an HMAC token valid for 60 seconds, single use; a fresh one is minted per click.
 *
 * Optional body: { context: { source, businessId, businessName, videoId, industryId, objectionId, difficulty, lessonId, scenarioId, playbookId, dealValue } }. playbookId is a scenario of the studio's 40-scenario registry; scenarioId stays the pod's own integer id.
 * It is re-validated and length-capped here and travels as query parameters next to the token (the pod keeps it server-side).
 *
 * Environment: SMARTSALES_SSO_SECRET (>= 32 random characters, the same value as the Beam secret of that name) and SMARTSALES_URL
 * (https origin of the pod; NEXT_PUBLIC_SMARTSALES_URL is used when it is not set). Tokens and the secret are never logged.
 */
export async function POST(request?: Request) {
  const gate = await authorizeSmartSales()
  if (!gate.ok) return gate.response
  const { caller } = gate

  let context = {}
  try {
    const text = request ? await request.text() : ''
    if (text && text.length <= 8192) context = practiceContext((JSON.parse(text) as { context?: unknown })?.context)
  } catch {
    context = {} // a malformed body never costs the customer their sign-in
  }

  const token = mintToken(caller, 'sso')
  const base = `${caller.origin}/api/host/sso/exchange?token=${encodeURIComponent(token)}&brand=ohb`
  return NextResponse.json({ url: withContext(base, context) }, { headers: noStore })
}
