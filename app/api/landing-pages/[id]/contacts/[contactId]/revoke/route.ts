import { NextRequest, NextResponse } from 'next/server'
import { setLinkRevoked } from '@/src/lib/landingPages/server/contactVariantAdmin.js'
import { errorResponse, limited, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string; contactId: string }> }

async function toggle(revoked: boolean, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const blocked = limited(`lp-contact-revoke:${userId}`, { windowMs: 10 * 60_000, max: 400 })
  if (blocked) return blocked
  try {
    const { id, contactId } = await params
    return NextResponse.json({ contact: await setLinkRevoked(await serviceDb(), userId, id, contactId, revoked) })
  } catch (err) {
    return errorResponse(err)
  }
}

/** POST revokes one contact's personal link (generic page only); DELETE restores it. Owner only. */
export const POST = (_req: NextRequest, ctx: Ctx) => toggle(true, ctx)
export const DELETE = (_req: NextRequest, ctx: Ctx) => toggle(false, ctx)
