import { NextRequest, NextResponse } from 'next/server'
import { pageLeads } from '@/src/lib/landingPages/server/leadsHeat.js'
import { reviewVideoReply } from '@/src/lib/landingPages/server/videoReply.js'
import { errorResponse, readJson, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** Owner: this page's leads, each matched to the personal link it came from. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  try {
    return NextResponse.json({ leads: await pageLeads(await serviceDb(), userId, (await params).id) })
  } catch (err) {
    return errorResponse(err)
  }
}

/** Owner: approve, reject or reset the review of one video reply. Body `{ leadId, review: 'approved' | 'rejected' | 'pending' }`; nothing else is read. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const body = await readJson(req, 2_000)
  if (!body) return NextResponse.json({ error: 'Send JSON', code: 'BAD_BODY' }, { status: 400 })
  try {
    return NextResponse.json(await reviewVideoReply(await serviceDb(), userId, (await params).id, body), { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return errorResponse(err)
  }
}
