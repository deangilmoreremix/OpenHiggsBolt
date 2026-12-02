import { NextRequest, NextResponse } from 'next/server'
import { requireApiEntitlement } from '@/access/apiRequireEntitlement'
import { ENTITLEMENTS } from '@/access/entitlements'
import { outreachDenied } from '@/src/lib/outreach/gate'
import { errorResponse, readJson, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'
import { deleteCampaign, getCampaign, updateCampaign } from '@/src/lib/outreach/server'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
type Ctx = { params: Promise<{ id: string }> }

/** GET → { campaign, recipients }   PATCH { name?, video_url?, subject?, body? } → { campaign }   DELETE */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const gate = await requireApiEntitlement(ENTITLEMENTS.VIDEO_OUTREACH)
  if (!gate.allowed) return outreachDenied(gate)
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  try { return NextResponse.json(await getCampaign(await serviceDb(), userId, (await params).id)) } catch (err) { return errorResponse(err) }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const gate = await requireApiEntitlement(ENTITLEMENTS.VIDEO_OUTREACH)
  if (!gate.allowed) return outreachDenied(gate)
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const body = await readJson(req)
  if (!body) return NextResponse.json({ error: 'Send JSON', code: 'BAD_BODY' }, { status: 400 })
  try { return NextResponse.json({ campaign: await updateCampaign(await serviceDb(), userId, (await params).id, body) }) } catch (err) { return errorResponse(err) }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const gate = await requireApiEntitlement(ENTITLEMENTS.VIDEO_OUTREACH)
  if (!gate.allowed) return outreachDenied(gate)
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  try { await deleteCampaign(await serviceDb(), userId, (await params).id); return NextResponse.json({ ok: true }) } catch (err) { return errorResponse(err) }
}
