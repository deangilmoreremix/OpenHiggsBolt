import { NextRequest, NextResponse } from 'next/server'
import { clearContactVariant, setContactVariant } from '@/src/lib/landingPages/server/contactVariantAdmin.js'
import { errorResponse, limited, readJson, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string; contactId: string }> }

/**
 * One contact's approved personal page. Owner only; the contact must belong to a page the caller owns.
 *   PUT    { variant }  → { contact }   (validated and size-limited; the profile revision is read on the server)
 *   DELETE              → { contact }   (the link goes back to the generic page)
 */
export async function PUT(req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const blocked = limited(`lp-contact-variant:${userId}`, { windowMs: 10 * 60_000, max: 400 })
  if (blocked) return blocked
  const body = await readJson(req, 60_000)
  if (!body) return NextResponse.json({ error: 'Send JSON', code: 'BAD_BODY' }, { status: 400 })
  try {
    const { id, contactId } = await params
    return NextResponse.json({ contact: await setContactVariant(await serviceDb(), userId, id, contactId, body.variant) })
  } catch (err) {
    return errorResponse(err)
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const blocked = limited(`lp-contact-variant:${userId}`, { windowMs: 10 * 60_000, max: 400 })
  if (blocked) return blocked
  try {
    const { id, contactId } = await params
    return NextResponse.json({ contact: await clearContactVariant(await serviceDb(), userId, id, contactId) })
  } catch (err) {
    return errorResponse(err)
  }
}
