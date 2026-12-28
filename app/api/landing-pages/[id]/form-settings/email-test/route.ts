import { NextRequest, NextResponse } from 'next/server'
import { testOwnerAlert } from '@/src/lib/landingPages/server/leadsHeat.js'
import { errorResponse, limited, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** Owner only: send one sample lead alert to the owner's own verified address (never to an address from the request). */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const blocked = limited(`lp-emailtest:${userId}`, { windowMs: 60_000, max: 3 })
  if (blocked) return blocked
  try {
    const r = await testOwnerAlert(await serviceDb(), userId, (await params).id)
    return NextResponse.json({ result: { ok: r.ok, error: r.error } })
  } catch (err) {
    return errorResponse(err)
  }
}
