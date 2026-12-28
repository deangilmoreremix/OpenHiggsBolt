import { NextRequest, NextResponse } from 'next/server'
import { regenerateContactLink } from '@/src/lib/landingPages/server/contactVariantAdmin.js'
import { errorResponse, limited, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string; contactId: string }> }

/** POST: replace ONE contact's personal link with a new one (the old link stops working). Owner only. */
export async function POST(_req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const blocked = limited(`lp-contact-regenerate:${userId}`, { windowMs: 10 * 60_000, max: 400 })
  if (blocked) return blocked
  try {
    const { id, contactId } = await params
    return NextResponse.json({ contact: await regenerateContactLink(await serviceDb(), userId, id, contactId) })
  } catch (err) {
    return errorResponse(err)
  }
}
