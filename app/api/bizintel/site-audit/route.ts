import { NextRequest, NextResponse } from 'next/server'
import { rateLimit, rateLimit429 } from '@/lib/rateLimit'
import { BrowserSsrfError, createSsrfGuard, isBrowserDiscoveryAvailable } from '@/src/server/browserDiscovery'
import { requireMotionStudioUser } from '../../motion-studio/lib/auth'
import { runSiteAudit } from '@/src/lib/bizintel/audit/runAudit.js'
import { createGuardedFetcher } from '@/src/server/bizintel/audit/guardedFetcher'
import { captureAuditShots, type AuditShots } from '@/src/server/bizintel/audit/auditCapture'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

/**
 * POST /api/bizintel/site-audit  { url, maxPages?, screenshots? }
 *   -> { ok: true, report, shots? } | { ok: false, code, error }
 *
 * "Audit a prospect's site" (Lead Finder / Video Outreach). Reads up to `maxPages` (default 8, max 12) public pages of one
 * site: robots.txt honoured, every request behind the SSRF guard, identifiable User-Agent, time- and size-capped. A time
 * budget that runs out returns what was read with `report.truncated`. A login wall answers 422 CONTENT_RESTRICTED.
 * `screenshots: true` also captures desktop (1440) and mobile (390) pictures with the rectangles the client draws on.
 */
const SCREENSHOT_BUDGET_MS = 20_000

export async function POST(req: NextRequest) {
  const user = await requireMotionStudioUser(req)
  if (!user.ok) return user.response
  let body: { url?: unknown; maxPages?: unknown; screenshots?: unknown } = {}
  try { body = await req.json() } catch { /* validated below */ }
  const url = typeof body.url === 'string' ? body.url.trim() : ''
  if (!url || url.length > 2048) return NextResponse.json({ ok: false, code: 'INVALID_URL', error: 'Enter a website address such as https://example.com.' }, { status: 400 })
  const withShots = body.screenshots === true
  const limit = rateLimit(`bizintel-site-audit:${user.userId}`, { windowMs: 10 * 60_000, max: withShots ? 6 : 12 })
  if (!limit.allowed) return rateLimit429(limit.retryAfterMs)

  const target = /^https?:\/\//i.test(url) ? url : `https://${url}`
  const maxPages = Number.isFinite(Number(body.maxPages)) ? Number(body.maxPages) : undefined
  let shots: AuditShots | undefined
  let shotsNote = ''
  try {
    if (withShots) {
      if (!isBrowserDiscoveryAvailable()) shotsNote = 'Screenshots are not available on this server; the HTML audit ran without them.'
      else {
        try { shots = await captureAuditShots(target, { guard: createSsrfGuard(), deadlineMs: SCREENSHOT_BUDGET_MS }) }
        catch (e) {
          if (e instanceof BrowserSsrfError) return NextResponse.json({ ok: false, code: 'ADDRESS_NOT_ALLOWED', error: e.message }, { status: 400 })
          shotsNote = 'Screenshots could not be captured for this site; the HTML audit ran without them.'
        }
      }
    }
    const result = await runSiteAudit({ url: target, fetcher: createGuardedFetcher(), maxPages, budgetMs: withShots ? 22_000 : 28_000, shots: shots ? { desktop: shots.desktop, mobile: shots.mobile, note: shots.note } : undefined })
    if (!result.ok) return NextResponse.json({ ok: false, code: result.code, error: result.error }, { status: result.code === 'CONTENT_RESTRICTED' ? 422 : result.code === 'UNREACHABLE' ? 502 : 400 })
    return NextResponse.json({ ok: true, report: result.report, shots: shots ? { desktop: shots.desktop, mobile: shots.mobile } : undefined, shotsNote: shotsNote || shots?.note || '' })
  } catch (e) {
    console.warn('[bizintel/site-audit] failed:', e instanceof Error ? e.message.split('\n')[0] : String(e))
    return NextResponse.json({ ok: false, code: 'AUDIT_FAILED', error: 'The audit could not be run.' }, { status: 502 })
  }
}
