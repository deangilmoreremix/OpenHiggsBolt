import { NextRequest, NextResponse } from 'next/server'
import { requireApiEntitlement } from '@/access/apiRequireEntitlement'
import { ENTITLEMENTS } from '@/access/entitlements'
import { outreachDenied } from '@/src/lib/outreach/gate'
import { errorResponse, limited, readJson, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'
import { addRecipients, deleteRecipient, updateRecipient } from '@/src/lib/outreach/server'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
type Ctx = { params: Promise<{ id: string }> }

/** POST { recipients: [{ fields, video_url? }] } → { recipients }   PATCH { recipientId, status?, video_url?, fields? }   DELETE { recipientId } */
export async function POST(req: NextRequest, { params }: Ctx) {
  const gate = await requireApiEntitlement(ENTITLEMENTS.VIDEO_OUTREACH)
  if (!gate.allowed) return outreachDenied(gate)
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const blocked = limited(`outreach-import:${userId}`, { windowMs: 10 * 60_000, max: 30 })
  if (blocked) return blocked
  const body = await readJson(req, 1_500_000)
  if (!body) return NextResponse.json({ error: 'Send JSON', code: 'BAD_BODY' }, { status: 400 })
  try { return NextResponse.json({ recipients: await addRecipients(await serviceDb(), userId, (await params).id, body.recipients) }, { status: 201 }) } catch (err) { return errorResponse(err) }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const gate = await requireApiEntitlement(ENTITLEMENTS.VIDEO_OUTREACH)
  if (!gate.allowed) return outreachDenied(gate)
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const body = await readJson(req)
  if (!body) return NextResponse.json({ error: 'Send JSON', code: 'BAD_BODY' }, { status: 400 })
  try { return NextResponse.json({ recipient: await updateRecipient(await serviceDb(), userId, (await params).id, body.recipientId, body) }) } catch (err) { return errorResponse(err) }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const gate = await requireApiEntitlement(ENTITLEMENTS.VIDEO_OUTREACH)
  if (!gate.allowed) return outreachDenied(gate)
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const body = await readJson(req)
  if (!body) return NextResponse.json({ error: 'Send JSON', code: 'BAD_BODY' }, { status: 400 })
  try { await deleteRecipient(await serviceDb(), userId, (await params).id, body.recipientId); return NextResponse.json({ ok: true }) } catch (err) { return errorResponse(err) }
}
