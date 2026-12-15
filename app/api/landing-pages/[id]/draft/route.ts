import { NextRequest, NextResponse } from 'next/server'
import { discardDraft, getDraft, saveDraft } from '@/src/lib/landingPages/server/drafts.js'
import { errorResponse, limited, readJson, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

/** The signed-in owner's private autosave draft for one page. It never changes the live page. */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  try {
    return NextResponse.json({ draft: await getDraft(await serviceDb(), userId, (await params).id) })
  } catch (err) {
    return errorResponse(err)
  }
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const blocked = limited(`lp-draft:${userId}`, { windowMs: 60_000, max: 90 })
  if (blocked) return blocked
  const body = await readJson(req, 320_000)
  if (!body) return NextResponse.json({ error: 'Send JSON', code: 'BAD_BODY' }, { status: 400 })
  try {
    return NextResponse.json({ draft: await saveDraft(await serviceDb(), userId, (await params).id, body) })
  } catch (err) {
    return errorResponse(err)
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  try {
    await discardDraft(await serviceDb(), userId, (await params).id)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return errorResponse(err)
  }
}
