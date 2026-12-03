/**
 * Brand Kit deep scan: POST /api/brand-kit { url } -> { ok, profile } | { ok: false, error }
 * Plain SSRF-validated fetches of the business's own pages (no browser, no paid crawler).
 * Used by Video Outreach. Mirrors remix-new-editor's netlify/functions/brand-kit.mts.
 */
import { NextRequest, NextResponse } from 'next/server'
import { crawlBrandSite } from '@/src/server/brandKitCrawl'
import { assertSafeUrlString } from '@/src/lib/networkSafety'
import { rateLimit, rateLimit429 } from '@/lib/rateLimit'
import { clientIpFromHeaders } from '@/src/server/clientIp'

export const runtime = 'nodejs'
export const maxDuration = 30

const BUDGET_MS = 24_000
const MAX_URL_LENGTH = 2048
const json = (status: number, body: Record<string, unknown>) =>
  NextResponse.json(body, { status, headers: { 'cache-control': 'no-store' } })

export async function POST(req: NextRequest) {
  const limited = rateLimit(`brand-kit:${clientIpFromHeaders(req.headers) ?? 'anon'}`, { windowMs: 60_000, max: 8 })
  if (!limited.allowed) return rateLimit429(limited.retryAfterMs)

  let url = ''
  try {
    const body = await req.json()
    url = typeof body?.url === 'string' ? body.url.trim() : ''
  } catch {
    return json(400, { ok: false, error: 'Invalid JSON body' })
  }
  if (!url || url.length > MAX_URL_LENGTH) return json(400, { ok: false, error: 'A website url is required' })
  try {
    url = assertSafeUrlString(url).toString()
  } catch {
    return json(400, { ok: false, error: 'This website URL is not allowed' })
  }
  try {
    const profile = await crawlBrandSite(url, Date.now() + BUDGET_MS)
    if (!profile) return json(502, { ok: false, error: 'Could not read that website' })
    return json(200, { ok: true, profile })
  } catch (error) {
    console.warn('[brand-kit] failed:', error instanceof Error ? error.message.split('\n')[0] : String(error))
    return json(502, { ok: false, error: 'Could not read that website' })
  }
}
