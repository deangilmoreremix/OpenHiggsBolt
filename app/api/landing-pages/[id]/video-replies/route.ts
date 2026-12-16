import { NextRequest, NextResponse } from 'next/server'
import { deleteReply, listReplies, setReplyStatus, signReply } from '@/src/lib/landingPages/server/videoReplies.js'
import { errorResponse, limited, readJson, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

/**
 * Owner only: the video replies visitors sent to this page. Visitors cannot reach this route; their recordings arrive through
 * the video-response edge function. The file is never read from the browser: POST { action: 'sign' } returns a link that works for 2 minutes.
 */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  try {
    return NextResponse.json({ replies: await listReplies(await serviceDb(), userId, (await params).id) })
  } catch (err) {
    return errorResponse(err)
  }
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const blocked = limited(`lp-video-sign:${userId}`, { windowMs: 60_000, max: 60 })
  if (blocked) return blocked
  const body = await readJson(req, 2_000)
  if (!body || body.action !== 'sign') return NextResponse.json({ error: 'Unknown action', code: 'BAD_BODY' }, { status: 400 })
  try {
    return NextResponse.json(await signReply(await serviceDb(), userId, (await params).id, String(body.id || '')))
  } catch (err) {
    return errorResponse(err)
  }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const body = await readJson(req, 2_000)
  if (!body) return NextResponse.json({ error: 'Send JSON', code: 'BAD_BODY' }, { status: 400 })
  try {
    return NextResponse.json({ reply: await setReplyStatus(await serviceDb(), userId, (await params).id, String(body.id || ''), String(body.status || '')) })
  } catch (err) {
    return errorResponse(err)
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  try {
    await deleteReply(await serviceDb(), userId, (await params).id, req.nextUrl.searchParams.get('replyId') || '')
    return NextResponse.json({ ok: true })
  } catch (err) {
    return errorResponse(err)
  }
}
