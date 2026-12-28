import { NextRequest, NextResponse } from 'next/server'
import { frameAncestorsFor } from '@/src/lib/landingPages/server/publicAccess.js'
import { serviceDb } from '@/src/lib/landingPages/server/http'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * Internal: the CSP `frame-ancestors` value for /p/<key> (VP-110). middleware.js asks for it when a /p/ page is loaded inside
 * a frame (or with ?embed=1), because middleware cannot read the database itself. The answer is derived from the owner's
 * published embed settings only (https origins), so it carries nothing private. '' means "no restriction". Fails open: an
 * error here must never stop a page from loading.
 */
export async function GET(req: NextRequest) {
  const key = (req.nextUrl.searchParams.get('key') || '').slice(0, 80)
  let value = ''
  try {
    if (key) value = await frameAncestorsFor(await serviceDb(), key)
  } catch {
    value = ''
  }
  return NextResponse.json({ frameAncestors: value }, { headers: { 'cache-control': 'no-store' } })
}
