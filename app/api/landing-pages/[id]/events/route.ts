import { NextRequest, NextResponse } from 'next/server'
import { recordEvent } from '@/src/lib/landingPages/server/pages.js'
import { recordInteractions } from '@/src/lib/landingPages/server/interactions.js'
import { isPageOwner } from '@/src/lib/landingPages/server/publicAccess.js'
import { errorResponse, limitedShared, limitedSharedByAddress, serviceDb, signedInUser } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

function parse(text: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(text)
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/**
 * Public: a viewer of a PUBLISHED page reports events. No sign-in.
 *  - old shape  { kind, contactId }: one coarse event (view / play / progress / cta / like), counted in the page totals.
 *  - new shape  { session, events: [...up to 20 detail events], contactId }: anonymous detail events for the Insights panel.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const raw = await req.text().catch(() => '')
  const body = raw.length <= 12_000 ? parse(raw) : null
  // Batches carry up to 20 events, so they get their own, more generous bucket; the single-event limit is unchanged.
  const isBatch = !!body && Array.isArray(body.events)
  const blocked = isBatch ? await limitedSharedByAddress('events', req, { windowMs: 60_000, max: 60 }) : await limitedSharedByAddress('event', req, { windowMs: 60_000, max: 90 })
  if (blocked) return blocked
  // One page cannot be flooded from many addresses either: a generous per-page ceiling on top of the per-address limit.
  const pageBlocked = await limitedShared('events-page', (await params).id, { windowMs: 60_000, max: 1200 })
  if (pageBlocked) return pageBlocked
  // the single-event shape keeps its original 2 kB cap
  if (!body || (!isBatch && raw.length > 2_000)) return NextResponse.json({ error: 'Send JSON', code: 'BAD_BODY' }, { status: 400 })
  try {
    const contactId = typeof body.contactId === 'string' ? body.contactId : null
    // The signed-in owner of the page is not a visitor: their own views, plays and clicks are never stored (the page also sends nothing for them).
    const viewer = await signedInUser().catch(() => null)
    if (viewer && (await isPageOwner(await serviceDb(), (await params).id, viewer))) return NextResponse.json({ ok: true, ignored: 'owner' })
    if (isBatch) {
      await recordInteractions(await serviceDb(), (await params).id, body, contactId)
      return NextResponse.json({ ok: true })
    }
    // A lead is counted only by the server, after the form submission is stored (submitLead). A browser cannot report one.
    if (body.kind === 'lead') return NextResponse.json({ error: 'Leads are counted when the form is sent', code: 'BAD_KIND' }, { status: 400 })
    await recordEvent(await serviceDb(), (await params).id, String(body.kind || ''), contactId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return errorResponse(err)
  }
}
