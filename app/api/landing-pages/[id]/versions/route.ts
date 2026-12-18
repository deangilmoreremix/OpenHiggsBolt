import { NextRequest, NextResponse } from 'next/server'
import { addVersion, listVersions } from '@/src/lib/landingPages/server/drafts.js'
import { errorResponse, limited, readJson, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

/** Saved versions of one page for its signed-in owner (newest first, without the page data). */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  try {
    return NextResponse.json({ versions: await listVersions(await serviceDb(), userId, (await params).id) })
  } catch (err) {
    return errorResponse(err)
  }
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const blocked = limited(`lp-version:${userId}`, { windowMs: 60_000, max: 30 })
  if (blocked) return blocked
  const body = await readJson(req, 320_000)
  if (!body) return NextResponse.json({ error: 'Send JSON', code: 'BAD_BODY' }, { status: 400 })
  try {
    const result = await addVersion(await serviceDb(), userId, (await params).id, body)
    return NextResponse.json(result, { status: result.added ? 201 : 200 })
  } catch (err) {
    return errorResponse(err)
  }
}
