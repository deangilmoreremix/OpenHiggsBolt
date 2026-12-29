import { NextRequest, NextResponse } from 'next/server'
import { loadPublicPage } from '@/src/lib/landingPages/server/publicAccess.js'
import { armChanges } from '@/src/lib/landingPages/enhance/experiments.js'
import { sanitizeConfig } from '@/src/lib/landingPages/templates.js'
import { limitedSharedByAddress, serviceDb } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const ID = /^[A-Za-z0-9_-]{1,40}$/

/**
 * Public: the words of ONE arm of a running A/B test on a live page (`?exp=<test>&arm=<arm>`), for the visitor whose browser
 * was given that arm. Nothing else is returned (no other arm, no labels, no results). `{ changes: null }` for the original
 * page, an unknown arm, a test that is not running, or a page that is not live. Never an error the page has to handle.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = await limitedSharedByAddress('arm', req, { windowMs: 60_000, max: 60 })
  if (blocked) return blocked
  const url = new URL(req.url)
  const exp = url.searchParams.get('exp') || ''
  const arm = url.searchParams.get('arm') || ''
  const none = NextResponse.json({ changes: null }, { headers: { 'Cache-Control': 'no-store' } })
  if (!ID.test(exp) || !ID.test(arm)) return none
  try {
    const { page, decision } = await loadPublicPage(await serviceDb(), (await params).id, null)
    if (!page || !decision.allowed) return none
    const changes = armChanges(sanitizeConfig(page.config).experiments, exp, arm)
    return NextResponse.json({ changes }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return none
  }
}
