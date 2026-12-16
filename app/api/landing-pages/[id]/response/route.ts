import { NextRequest, NextResponse, after } from 'next/server'
import { saveVideoReply, signVideoReply } from '@/src/lib/landingPages/server/videoReply.js'
import { recordLeadInteraction, SESSION_RE } from '@/src/lib/landingPages/server/interactions.js'
import { deliverLead } from '@/src/lib/landingPages/server/leadsHeat.js'
import { REPLY_MAX_BYTES } from '@/src/lib/landingPages/videoReply.js'
import { errorResponse, limited, publicKey, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const tag = (v: string | null, n: number) => (v || '').slice(0, n)

/**
 * Public: a visitor of a PUBLISHED page sends one recorded video answer (the raw video is the body; the small text answers
 * travel in the query string). Limited per client; the size is checked before the body is read and again on the bytes.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = limited(publicKey('lp-reply', req), { windowMs: 10 * 60_000, max: 4 })
  if (blocked) return blocked
  const declared = Number(req.headers.get('content-length') || 0)
  if (declared > REPLY_MAX_BYTES) return NextResponse.json({ error: 'That video is too large. Please record a shorter answer.', code: 'TOO_LARGE' }, { status: 413 })
  try {
    const bytes = new Uint8Array(await req.arrayBuffer())
    const q = req.nextUrl.searchParams
    const id = (await params).id
    const db = await serviceDb()
    let attribution: unknown
    try { attribution = JSON.parse(tag(q.get('attribution'), 1500) || 'null') } catch { attribution = undefined }
    const saved = await saveVideoReply(db, id, {
      bytes, mime: req.headers.get('content-type') || '',
      contactId: tag(q.get('contactId'), 40) || null, name: tag(q.get('name'), 120), email: tag(q.get('email'), 200), message: tag(q.get('message'), 400),
      submissionId: tag(q.get('submissionId'), 80), attribution,
    })
    if (saved.status === 'stored') {
      const session = tag(q.get('session'), 64)
      if (SESSION_RE.test(session)) await recordLeadInteraction(db, id, session, saved.contactId).catch(() => false)
      const send = () => deliverLead(db, { pageId: id, contactId: saved.contactId, data: saved.data, kind: saved.kind }).catch((e: unknown) => console.warn('[landing-pages] reply delivery failed:', (e as Error)?.message))
      try { after(send) } catch { await send() }
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    return errorResponse(err)
  }
}

/** Owner only: a 10-minute link to play one stored reply (`?path=<pageId>/<file>`). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  try {
    const out = await signVideoReply(await serviceDb(), userId, (await params).id, req.nextUrl.searchParams.get('path') || '')
    return NextResponse.json(out, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return errorResponse(err)
  }
}
