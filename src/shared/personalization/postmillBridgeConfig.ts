/**
 * Browser-side configuration of the Postmill Bulk Create render bridge (services/postmill/bridge).
 *
 * Two PUBLIC values, both set at build time (no secret is ever read here; the Ed25519 private key lives only on the server in
 * src/lib/postmill/bridgeToken.ts, behind app/api/postmill/bridge-token/route.ts):
 *   NEXT_PUBLIC_POSTMILL_BRIDGE_PUBLIC_KEY   Ed25519 public key, SPKI PEM (newlines may be written as \n).
 *   NEXT_PUBLIC_POSTMILL_BRIDGE_ORIGINS   comma-separated exact Postmill origins allowed to talk to this page,
 *                                     e.g. https://social.smartvid.app (no wildcards; http only for localhost, never in a production build).
 * If either is missing or invalid the bridge is NOT started (fails closed): the verifier is never given a default origin.
 */
import { normalizeOrigin, type BridgeAppId } from '../../../services/postmill/bridge/src/protocol'
import type { HostVerifierConfig } from '../../../services/postmill/bridge/src/verifier'

/** This app's id in the bridge. remix-new-editor's copy of this file says 'smartvid'. */
export const POSTMILL_BRIDGE_APP_ID: BridgeAppId = 'go'
/** Same-origin endpoint that mints the token (app/api/postmill/bridge-token/route.ts). */
export const POSTMILL_BRIDGE_TOKEN_ENDPOINT = '/api/postmill/bridge-token'

/** Pure: raw env strings in, a verifier config or null out. */
export function buildBridgeVerifierConfig(
  appId: BridgeAppId,
  publicKey: string | undefined | null,
  origins: string | undefined | null,
  opts: { allowLoopbackHttp?: boolean } = {},
): HostVerifierConfig | null {
  const pem = String(publicKey ?? '').replace(/\\n/g, '\n').trim()
  if (!/^-----BEGIN PUBLIC KEY-----[\s\S]+-----END PUBLIC KEY-----$/.test(pem)) return null
  const list: string[] = []
  for (const raw of String(origins ?? '').split(',')) {
    const origin = normalizeOrigin(raw.trim())
    if (!origin) continue
    if (origin.startsWith('http:') && !opts.allowLoopbackHttp) continue
    if (!list.includes(origin)) list.push(origin)
  }
  if (list.length === 0) return null
  return { apps: { [appId]: { origins: list, key: { alg: 'EdDSA', publicKey: pem } } } }
}

/**
 * Whether this build offers Hybrid / Full AI in Bulk Create (NEXT_PUBLIC_POSTMILL_BRIDGE_PAID_GENERATION=1). Off by default. The server
 * must ALSO allow it (POSTMILL_BRIDGE_PAID_GENERATION, ceilings) before it signs any spend authorization, so this flag alone spends nothing.
 */
export function paidGenerationFromEnv(): boolean {
  return process.env.NEXT_PUBLIC_POSTMILL_BRIDGE_PAID_GENERATION === '1'
}

/** The configuration baked into this build, or null when the bridge is not configured. */
export function bridgeConfigFromEnv(appId: BridgeAppId = POSTMILL_BRIDGE_APP_ID): HostVerifierConfig | null {
  // Literal `process.env.NEXT_PUBLIC_*` reads: Next inlines these at build time.
  return buildBridgeVerifierConfig(
    appId,
    process.env.NEXT_PUBLIC_POSTMILL_BRIDGE_PUBLIC_KEY,
    process.env.NEXT_PUBLIC_POSTMILL_BRIDGE_ORIGINS,
    { allowLoopbackHttp: process.env.NODE_ENV !== 'production' },
  )
}
