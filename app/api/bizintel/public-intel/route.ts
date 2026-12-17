/**
 * Public intel for a competitor or brand: POST /api/bizintel/public-intel
 *   { competitorUrl?, ownUrl?, competitorBlueskyHandle?, ownBlueskyHandle?, gdeltQuery?, ownText? }
 *   -> { ok: true, reports, ... } | { ok: false, error }
 *
 * Reads Open Graph tags and RSS/Atom/JSON feeds from the page (robots.txt honoured), public Bluesky data from the
 * unauthenticated AppView, and the GDELT DOC 2.0 news index. Every request goes through the SSRF guard (private, link-local
 * and metadata addresses refused, redirects re-validated, connections pinned), is capped in time and size, carries an
 * identifiable User-Agent, is cached for 10 to 15 minutes and is rate-limited per host and per client. Private analytics
 * (Instagram, TikTok, Meta insights) are not available and the output says so. The same route exists as a Netlify function
 * on smartvid.app.
 */
import { requireMotionStudioUser } from '../../motion-studio/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import * as net from '@/lib/networkSafety'
import { robotsFromResponse } from '@/server/businessEnrichment/robots'
import { createGuardedTextFetcher, createRobotsLookup, type NetSafety } from '@/lib/bizintel/content/guardedText'
import { createMemoryCache, HostLimiter, type PublicIntelDeps } from '@/lib/bizintel/content/publicIntelCore'
import { handlePublicIntel } from '@/lib/bizintel/content/publicIntelHandler'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export const USER_AGENT_STRING = 'OpenHiggsBoltPublicIntelBot/1.0 (+https://go.smartvid.app; reads public pages for a user-requested report)'

const fetchText = createGuardedTextFetcher(net as unknown as NetSafety, USER_AGENT_STRING)
const shared = {
  cache: createMemoryCache(),
  hostLimiter: new HostLimiter(Date.now),
  gdeltClock: { lastCallAt: 0 },
  robots: createRobotsLookup(fetchText, robotsFromResponse, 'OpenHiggsBoltPublicIntelBot'),
}

export async function POST(req: NextRequest) {
  const user = await requireMotionStudioUser(req)
  if (!user.ok) return user.response
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400, headers: { 'cache-control': 'no-store' } }) }
  const client = `user:${user.userId}`
  const deps: PublicIntelDeps = { fetchText, robots: shared.robots, now: Date.now, sleep: (ms) => new Promise((r) => setTimeout(r, ms)), cache: shared.cache, hostLimiter: shared.hostLimiter, gdeltClock: shared.gdeltClock }
  try {
    const out = await handlePublicIntel(body, client, deps)
    return NextResponse.json(out.body, { status: out.status, headers: { 'cache-control': 'no-store' } })
  } catch (e) {
    console.warn('[bizintel-public-intel] failed:', e instanceof Error ? e.message.split('\n')[0] : String(e))
    return NextResponse.json({ ok: false, error: 'The public sources could not be read.' }, { status: 502, headers: { 'cache-control': 'no-store' } })
  }
}

export async function GET() {
  return NextResponse.json({ ok: false, error: 'Method not allowed' }, { status: 405 })
}
