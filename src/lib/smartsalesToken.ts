// Signs (and, for tests, verifies) the SmartSales AI single sign-on token.
//
// Wire format shared with the pod's PHP verifier (apps/decroche/host/overlay/src/Host/SsoToken.php):
//   base64url(JSON claims) + "." + base64url(HMAC-SHA256(secret, base64url(JSON claims)))
// Claims: { v:1, aud:'smartsalesai', iss:'remix', sub:<clerk user id>, email, name, iat, exp, jti }
// Ported from the reference implementation (netlify/functions/_shared/smartsalesToken.js).
import { createHmac, timingSafeEqual } from 'node:crypto'

export const AUDIENCE = 'smartsalesai'
/** The pod's key endpoint is cross-origin and answers ACAO '*', so cookies cannot carry it: a short-lived scoped token does. */
export const AUDIENCE_KEY = 'smartsales-key'
export const ISSUER = 'remix'
export const TOKEN_TTL_SECONDS = 60
export const KEY_TOKEN_TTL_SECONDS = 300
export const MIN_SECRET_LENGTH = 32

export interface SsoClaims {
  v: 1
  aud: string
  iss: string
  sub: string
  email: string
  name: string
  iat: number
  exp: number
  jti: string
}

export function signToken(claims: SsoClaims, secret: string): string {
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url')
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`
}

export type VerifyResult = { ok: true; claims: SsoClaims } | { ok: false; reason: string }

/** Mirrors the PHP checks: signature, version, audience, issuer, expiry, issue time. */
export function verifyToken(token: string, secret: string, nowMs = Date.now(), audience = AUDIENCE): VerifyResult {
  if (typeof token !== 'string' || !secret) return { ok: false, reason: 'malformed' }
  const dot = token.indexOf('.')
  if (dot <= 0 || dot === token.length - 1) return { ok: false, reason: 'malformed' }
  const body = token.slice(0, dot)
  const expected = createHmac('sha256', secret).update(body).digest('base64url')
  const a = Buffer.from(token.slice(dot + 1))
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, reason: 'signature' }
  let claims: SsoClaims
  try {
    claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
  } catch {
    return { ok: false, reason: 'malformed' }
  }
  if (claims?.v !== 1) return { ok: false, reason: 'version' }
  if (claims.aud !== audience) return { ok: false, reason: 'audience' }
  if (claims.iss !== ISSUER) return { ok: false, reason: 'issuer' }
  const now = Math.floor(nowMs / 1000)
  if (typeof claims.exp !== 'number' || claims.exp < now) return { ok: false, reason: 'expired' }
  if (typeof claims.iat !== 'number' || claims.iat > now + 120) return { ok: false, reason: 'issued_at' }
  if (!claims.sub || !claims.jti) return { ok: false, reason: 'claims' }
  return { ok: true, claims }
}
