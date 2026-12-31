import { NextRequest, NextResponse } from 'next/server'
import { requireApiEntitlement, requireApiEntitlementForUser } from '@/access/apiRequireEntitlement'
import { resolveActorUser } from '@/src/lib/postmill/actorRoutes'
import { ENTITLEMENTS } from '@/access/entitlements'
import { outreachDenied } from '@/src/lib/outreach/gate'
import { errorResponse, limited, readJson, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'
import { createCampaign, listCampaigns } from '@/src/lib/outreach/server'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** GET /api/outreach/campaigns → { campaigns }   POST { name, video_url?, subject?, body? } → { campaign } */
export async function GET(req: NextRequest) {
  // The Postmill agent actor token (read only, src/lib/postmill/actorRoutes.ts) keeps the SAME paid check: the Video Outreach purchase,
  // evaluated for the token subject. A token alone (even of a paid Postmill customer) does not open this route.
  const actor = await resolveActorUser(req)
  if (actor.kind === 'refused') return actor.response
  const gate = actor.kind === 'user' ? await requireApiEntitlementForUser(ENTITLEMENTS.VIDEO_OUTREACH, actor.userId) : await requireApiEntitlement(ENTITLEMENTS.VIDEO_OUTREACH)
  if (!gate.allowed) return outreachDenied(gate)
  const userId = actor.kind === 'user' ? actor.userId : await signedInUser()
  if (!userId) return unauthenticated()
  try {
    return NextResponse.json({ campaigns: await listCampaigns(await serviceDb(), userId) })
  } catch (err) { return errorResponse(err) }
}

export async function POST(req: NextRequest) {
  const gate = await requireApiEntitlement(ENTITLEMENTS.VIDEO_OUTREACH)
  if (!gate.allowed) return outreachDenied(gate)
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const blocked = limited(`outreach-create:${userId}`, { windowMs: 10 * 60_000, max: 60 })
  if (blocked) return blocked
  const body = await readJson(req)
  if (!body) return NextResponse.json({ error: 'Send JSON', code: 'BAD_BODY' }, { status: 400 })
  try {
    return NextResponse.json({ campaign: await createCampaign(await serviceDb(), userId, body) }, { status: 201 })
  } catch (err) { return errorResponse(err) }
}
