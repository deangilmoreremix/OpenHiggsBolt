import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { rateLimit, rateLimit429, resolveRateLimitKey } from '../../../../lib/rateLimit'
import { DomainCheckError, runDomainCheck, type DomainIo } from '@/src/lib/emailMarketing/domainCheck'
import { createNodeIo } from '@/src/lib/emailMarketing/domainCheckNode'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 30

const noStore = { 'cache-control': 'no-store' }
/** The dev-only e2e bypass, honoured only outside production, as middleware.js and motion-studio/lib/auth.ts do. */
const isDevBypass = (req: NextRequest) => process.env.NODE_ENV !== 'production' && req.cookies.get('__e2e_auth_bypass')?.value === '1'

/**
 * POST /api/bizintel/domain-check  { domain }  →  { ok, report } | { ok: false, error }
 *
 * Email-sending READINESS for a domain: SPF, DMARC, common DKIM selectors, MX, the website certificate (port 443 only)
 * and public registration data. It reads published records only, sends no mail and promises nothing about inbox
 * placement. Signed-in users only; the limit is per user. The hostname must be a public DNS name (no IPs, localhost or
 * internal names) and every address it resolves to must be public before a TLS connection is opened.
 * The Vite app has the same route as a Netlify function (netlify/functions/bizintel-domain-check.mts).
 */
async function handle(req: NextRequest, io: DomainIo, userId: string): Promise<Response> {
  const limit = rateLimit(`domain-check:${resolveRateLimitKey(userId, req.headers.get('x-forwarded-for')?.split(',')[0]?.trim())}`, { windowMs: 60_000, max: 10 })
  if (!limit.allowed) return rateLimit429(limit.retryAfterMs)
  let domain = ''
  try {
    const body = (await req.json()) as { domain?: unknown }
    domain = typeof body?.domain === 'string' ? body.domain : ''
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400, headers: noStore })
  }
  try {
    return NextResponse.json({ ok: true, report: await runDomainCheck(domain, io) }, { headers: noStore })
  } catch (e) {
    if (e instanceof DomainCheckError) return NextResponse.json({ ok: false, error: e.message }, { status: e.code === 'invalid-domain' ? 400 : 422, headers: noStore })
    console.warn('[bizintel/domain-check] failed:', e instanceof Error ? e.message.split('\n')[0] : String(e))
    return NextResponse.json({ ok: false, error: 'Could not run the check' }, { status: 502, headers: noStore })
  }
}

export async function POST(req: NextRequest) {
  const userId = isDevBypass(req) ? 'e2e-local' : (await auth()).userId
  if (!userId) return NextResponse.json({ ok: false, error: 'UNAUTHENTICATED' }, { status: 401, headers: noStore })
  return handle(req, createNodeIo(), userId)
}
