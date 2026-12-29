import { NextRequest, NextResponse, after } from 'next/server'
import { readBodyCapped, saveVideoReply, signVideoReply } from '@/src/lib/landingPages/server/videoReply.js'
import { recordLeadInteraction, SESSION_RE } from '@/src/lib/landingPages/server/interactions.js'
import { deliverLead } from '@/src/lib/landingPages/server/leadsHeat.js'
import { REPLY_MAX_BYTES, parseReplyHeaders } from '@/src/lib/landingPages/videoReply.js'
import { errorResponse, limitedSharedByAddress, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const json = (error: string, code: string, status: number) => NextResponse.json({ error, code }, { status })

/**
 * Public: a visitor of a PUBLISHED page sends one recorded video answer. The raw video is the body; the small text answers travel
 * in X-Reply-* headers (URL-encoded, capped: see parseReplyHeaders), never in the URL. Limited per client (the platform's own
 * client-IP header first, see clientIpOf) and per page (30 replies an hour). The size is bounded twice: a Content-Length is
 * required and checked before anything is read, and the body is then read as a stream that stops at REPLY_MAX_BYTES whatever the
 * header claimed.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = await limitedSharedByAddress('reply', req, { windowMs: 10 * 60_000, max: 4 })
  if (blocked) return blocked
  const header = req.headers.get('content-length')
  if (header === null || header.trim() === '') return json('Send the video with a Content-Length.', 'LENGTH_REQUIRED', 411)
  const declared = Number(header)
  if (!Number.isInteger(declared) || declared <= 0) return json('That upload is not valid.', 'BAD_LENGTH', 400)
  if (declared > REPLY_MAX_BYTES) return json('That video is too large. Please record a shorter answer.', 'TOO_LARGE', 413)
  try {
    const bytes = await readBodyCapped(req.body, REPLY_MAX_BYTES)
    const id = (await params).id
    const db = await serviceDb()
    const f = parseReplyHeaders((name) => req.headers.get(name))
    const saved = await saveVideoReply(db, id, {
      bytes, mime: req.headers.get('content-type') || '',
      contactId: f.contactId || null, consentText: f.consent, durationS: Number(f.duration), name: f.name, email: f.email, message: f.message, submissionId: f.submissionId, attribution: f.attribution,
    })
    if (saved.status === 'stored') {
      // The key in the URL may be a custom link name; everything after the save uses the real page id.
      const pageId = saved.pageId
      if (SESSION_RE.test(f.session)) await recordLeadInteraction(db, pageId, f.session, saved.contactId).catch(() => false)
      const send = () => deliverLead(db, { pageId, contactId: saved.contactId, data: saved.data, kind: saved.kind }).catch((e: unknown) => console.warn('[landing-pages] reply delivery failed:', (e as Error)?.message))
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
