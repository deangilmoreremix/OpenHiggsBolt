import { NextResponse } from 'next/server'
import { directorFailureReply, type DirectorReply } from './directorReply'

export { directorFailureReply, type DirectorReply }

/** As a Response (the route). */
export function directorFailure(err: unknown): NextResponse {
  const r = directorFailureReply(err)
  const retryAfterMs = (r.body as { retryAfterMs?: number })?.retryAfterMs
  return NextResponse.json(r.body, { status: r.status, ...(retryAfterMs ? { headers: { 'Retry-After': String(Math.ceil(retryAfterMs / 1000)) } } : {}) })
}
