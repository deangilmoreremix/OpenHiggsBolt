/** Maps a failed entitlement check to the response an /api/outreach route returns. */
import { NextResponse } from 'next/server'
import { entitlementForbiddenResponse, type EntitlementCheckResult } from '@/access/apiRequireEntitlement'
import { ENTITLEMENTS } from '@/access/entitlements'

type Denied = Extract<EntitlementCheckResult, { allowed: false }>

/** 401 when signed out, 403 PAYMENT_REQUIRED when signed in without a Video Outreach purchase. */
export function outreachDenied(gate: Denied): NextResponse {
  if (gate.status === 401) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 })
  return entitlementForbiddenResponse(ENTITLEMENTS.VIDEO_OUTREACH)
}
