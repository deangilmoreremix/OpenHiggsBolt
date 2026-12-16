import { NextRequest, NextResponse } from 'next/server'
import { deletePage, getOwnedPage, updatePage } from '@/src/lib/landingPages/server/pages.js'
import { readClaimedSlug, withClaimedSlug } from '@/src/lib/landingPages/server/slugs.js'
import { errorResponse, limited, readJson, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  try {
    const db = await serviceDb()
    const id = (await params).id
    const page = await getOwnedPage(db, userId, id)
    return NextResponse.json({ page: withClaimedSlug(page, await readClaimedSlug(db, userId, id)) })
  } catch (err) {
    return errorResponse(err)
  }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const blocked = limited(`lp-save:${userId}`, { windowMs: 60_000, max: 120 })
  if (blocked) return blocked
  const body = await readJson(req)
  if (!body) return NextResponse.json({ error: 'Send JSON', code: 'BAD_BODY' }, { status: 400 })
  try {
    const db = await serviceDb()
    const id = (await params).id
    const page = await updatePage(db, userId, id, body)
    // `slug` is the name the database claimed (absent when none, or when custom links are not switched on): the editor builds share links from it.
    return NextResponse.json({ page: withClaimedSlug(page, await readClaimedSlug(db, userId, id)) })
  } catch (err) {
    return errorResponse(err)
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  try {
    const done = await deletePage(await serviceDb(), userId, (await params).id)
    return NextResponse.json({ ok: true, ...(done?.warning ? { warning: done.warning } : {}) })
  } catch (err) {
    return errorResponse(err)
  }
}
