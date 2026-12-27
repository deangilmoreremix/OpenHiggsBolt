import { NextRequest, NextResponse } from 'next/server'
import { listLibrary, removeLibraryItem, saveLibraryItem } from '@/src/lib/landingPages/server/library.js'
import { errorResponse, limited, readJson, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * The signed-in owner's saved sections, templates and brand kits (VP-038, VP-039, VP-031). Owner only: another account's items are never
 * returned or touched. Answers 503 LIBRARY_UNAVAILABLE until the landing_page_library migration is applied; the editor then keeps using this browser.
 */
export async function GET() {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  try {
    return NextResponse.json(await listLibrary(await serviceDb(), userId))
  } catch (err) {
    return errorResponse(err)
  }
}

export async function PUT(req: NextRequest) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const blocked = limited(`lp-library:${userId}`, { windowMs: 60_000, max: 120 })
  if (blocked) return blocked
  const body = await readJson(req, 320_000)
  if (!body) return NextResponse.json({ error: 'Send JSON', code: 'BAD_BODY' }, { status: 400 })
  try {
    const out = await saveLibraryItem(await serviceDb(), userId, String(body.kind || ''), body.item)
    return NextResponse.json({ ok: true, item: out.item, replaced: out.replaced })
  } catch (err) {
    return errorResponse(err)
  }
}

export async function DELETE(req: NextRequest) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const blocked = limited(`lp-library:${userId}`, { windowMs: 60_000, max: 120 })
  if (blocked) return blocked
  const params = new URL(req.url).searchParams
  try {
    await removeLibraryItem(await serviceDb(), userId, params.get('kind') || '', params.get('id') || '')
    return NextResponse.json({ ok: true })
  } catch (err) {
    return errorResponse(err)
  }
}
