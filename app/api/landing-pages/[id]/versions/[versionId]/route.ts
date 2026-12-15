import { NextRequest, NextResponse } from 'next/server'
import { deleteVersion, getVersion } from '@/src/lib/landingPages/server/drafts.js'
import { errorResponse, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string; versionId: string }> }

/** One saved version with its page data. Reading it never changes the live page; the editor applies and saves it. */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  try {
    const { id, versionId } = await params
    return NextResponse.json({ version: await getVersion(await serviceDb(), userId, id, versionId) })
  } catch (err) {
    return errorResponse(err)
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  try {
    const { id, versionId } = await params
    await deleteVersion(await serviceDb(), userId, id, versionId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return errorResponse(err)
  }
}
