import { NextRequest, NextResponse } from 'next/server'
import { listInteractions } from '@/src/lib/landingPages/server/interactions.js'
import { errorResponse, serviceDb, signedInUser, unauthenticated } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * Owner: this page's anonymous visit events (one row per event, a random per-visit id, no personal data) for the Insights
 * panel. `?days=` (1..400, default 30). `available: false` means the events table is not set up yet; the panel then shows totals only.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const userId = await signedInUser()
  if (!userId) return unauthenticated()
  const days = Math.max(1, Math.min(400, Number(new URL(req.url).searchParams.get('days')) || 30))
  try {
    const out = await listInteractions(await serviceDb(), userId, (await params).id, { since: new Date(Date.now() - days * 86_400_000) })
    return NextResponse.json(out)
  } catch (err) {
    return errorResponse(err)
  }
}
