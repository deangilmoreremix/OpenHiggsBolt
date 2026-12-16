import { NextRequest, NextResponse } from 'next/server'
import { recentDeliveries } from '@/src/lib/landingPages/server/leadsHeat.js'
import { errorResponse, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** Owner only: the latest delivery results (webhooks and the e-mail alert) for this page. Hosts only, never full webhook addresses. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  try {
    return NextResponse.json({ deliveries: await recentDeliveries(await serviceDb(), userId, (await params).id) })
  } catch (err) {
    return errorResponse(err)
  }
}
