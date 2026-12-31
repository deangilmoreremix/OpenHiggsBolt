/**
 * Mints the short-lived, scoped token the SmartVideo <-> Postmill rendering bridge needs (services/postmill/bridge, Bulk Create
 * "Personalized video" output). Served by app/api/postmill/bridge-token/route.ts; the page calls it from the bridge's `issueToken`
 * when the Postmill dialog says `hello`. The remix-new-editor twin is netlify/functions/postmill-bridge-token.js.
 *
 *   1. The customer is whoever Clerk's server-side session says (`auth()`); a user id, app id or scope sent by the browser is
 *      never believed. The body is read for exactly three fields.
 *   2. They must hold the same entitlement as the Postmill sign-in (netlify/functions/postmill-session.mjs, reused here so the two
 *      cannot drift): Clerk Billing feature `smartvideo_full_access`, or `legacy_access` in public metadata.
 *   3. Body `{ appId, origin, batchId }`, as the bridge's `issueToken` sends it:
 *        appId    must be this app ('go'); the other app's endpoint refuses it and its tokens fail verification here.
 *        origin   must be one of the configured Postmill origins (exact match, https; loopback http outside production). The
 *                 token is bound to it.
 *        batchId  the id Postmill chose for this dialog session (it is in every bridge message, so the token must carry the
 *                 same one). Format-checked only.
 *   4. Returns `{ token, expiresAt }`: an Ed25519 compact JWT (services/postmill/bridge/src/token.ts) valid for 10 minutes (the
 *      bridge refuses anything over 15) with scope ['render'] ONLY, unless paid generation is switched on (next point).
 *   5. Hybrid / Full AI: the body may also carry `spend: { maxJobs, maxSpendUsd }`, the limits the person approved in SmartVideo for
 *      ONE batch. It is honoured only when the operator set POSTMILL_BRIDGE_PAID_GENERATION=1 with both ceilings
 *      (services/postmill/bridge/src/spendPolicy.ts); then the token gets scope ['render', 'generate'] and a `spend` claim equal to the
 *      request clamped to the ceilings (echoed as `spend` in the response). Otherwise it is ignored and the token is render-only.
 *      The ceilings bound each batch; there is NO per-account running total (that needs a server-side spend record, which does not exist).
 *
 * Environment (server only):
 *   POSTMILL_BRIDGE_PRIVATE_KEY  Ed25519 private key, PKCS8 PEM (newlines may be written as \n). NOT the SSO key: its public
 *                                half is shipped to browsers. Unset = 503 (fails closed).
 *   POSTMILL_BRIDGE_ORIGINS      comma-separated exact Postmill origins that may receive a token. Default: the origin of
 *                                POSTMILL_URL. None configured = 503 (fails closed).
 * The public key goes to the page as NEXT_PUBLIC_POSTMILL_BRIDGE_PUBLIC_KEY with NEXT_PUBLIC_POSTMILL_BRIDGE_ORIGINS.
 */
import { randomBytes } from 'node:crypto'
// One definition of "who may use Postmill" for both the sign-in and this token.
import { hasPostmillAccess, postmillOrigin } from '../../../netlify/functions/postmill-session.mjs'
import { BRIDGE_AUDIENCE, normalizeOrigin, type BridgeAppId } from '../../../services/postmill/bridge/src/protocol'
import { MAX_BRIDGE_TOKEN_TTL_SEC, signBridgeToken, type BridgeScope } from '../../../services/postmill/bridge/src/token'
import { grantSpend } from '../../../services/postmill/bridge/src/spendPolicy'
import { createPostgrestLedgerStore, createSpendLedger, ledgerCapsFromEnv, type SpendLedger } from '../../../services/postmill/host-core/src/spendLedger'
import { postgrestConfigFromEnv } from '../../../services/postmill/host-core/src/postgrestStore'
import { createAgentSweeperFromEnv } from '../../../services/postmill/host-core/src/config'
import type { AgentReservationSweeper } from '../../../services/postmill/host-core/src/agentReservations'
import { handleSettleRequest } from '../../../services/postmill/host-core/src/bridgeSettle'

/** This host's id in the bridge. The other app ('smartvid') has its own copy of this file with its own value. */
export const BRIDGE_APP_ID: BridgeAppId = 'go'
export const BRIDGE_TOKEN_TTL_SEC = 600
/** The scope every token gets. `generate` is added only with a granted spend authorization (see the header, point 5). */
export const ISSUED_SCOPES: readonly BridgeScope[] = Object.freeze(['render'] as BridgeScope[])
const BATCH_ID = /^[A-Za-z0-9_-]{8,64}$/
const MAX_BODY_BYTES = 2048

if (BRIDGE_TOKEN_TTL_SEC > MAX_BRIDGE_TOKEN_TTL_SEC) throw new Error('bridge token TTL above the bridge maximum')

type Env = Record<string, string | undefined>
export interface BridgeTokenDeps {
  /** Clerk's server-side session (`auth()` from @clerk/nextjs/server). */
  auth: () => Promise<{ userId?: string | null; sessionClaims?: Record<string, unknown> | null }>
  /** Public metadata of the SIGNED-IN user (`currentUser()`), for `legacy_access`. Never takes an id from the request. */
  getPublicMetadata: () => Promise<Record<string, unknown> | null | undefined>
  env?: Env
  now?: () => number
  /**
   * The per-account running spend total (daily and monthly caps per customer, migration 0005). A paid grant reserves its maximum here BEFORE a
   * spend claim is signed. Default: built from POSTMILL_SPEND_*_CAP_USD + SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY; null/none = paid grants refused.
   */
  getLedger?: () => SpendLedger | null
  /**
   * Release-on-read of this customer's expired or abandoned AI-agent reservations (host-core/src/agentReservations.ts), run before a paid grant is
   * reserved so an old unused one is not what makes a new batch pass a cap. Best effort: it never blocks a token. Default: built from the
   * environment (null unless POSTMILL_AGENT_PAID_GENERATION=1).
   */
  getSweeper?: (ledger: SpendLedger) => AgentReservationSweeper | null
}

let cachedSweeper: AgentReservationSweeper | null | undefined
function defaultSweeper(env: Env, ledger: SpendLedger): AgentReservationSweeper | null {
  if (env !== process.env) return createAgentSweeperFromEnv(env, ledger)
  if (cachedSweeper === undefined) cachedSweeper = createAgentSweeperFromEnv(env, ledger)
  return cachedSweeper
}

let cachedLedger: SpendLedger | null | undefined
function defaultLedger(env: Env): SpendLedger | null {
  if (env !== process.env) {
    const caps = ledgerCapsFromEnv(env)
    return caps ? createSpendLedger({ store: createPostgrestLedgerStore(postgrestConfigFromEnv(env)), caps }) : null
  }
  if (cachedLedger === undefined) {
    const caps = ledgerCapsFromEnv(env)
    cachedLedger = caps ? createSpendLedger({ store: createPostgrestLedgerStore(postgrestConfigFromEnv(env)), caps }) : null
  }
  return cachedLedger
}

const reply = (status: number, body: unknown) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

/** Origins allowed to receive a token: POSTMILL_BRIDGE_ORIGINS, else the Postmill service origin. Invalid entries are dropped, never widened. */
export function bridgeOrigins(env: Env = process.env): string[] {
  const listed = String(env.POSTMILL_BRIDGE_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean)
  const raw: string[] = listed.length ? listed : ([postmillOrigin(env as NodeJS.ProcessEnv)] as Array<string | null>).filter((o): o is string => !!o)
  const out = new Set<string>()
  for (const o of raw) {
    const n = normalizeOrigin(o)
    if (!n) continue
    if (n.startsWith('http:') && (env.CONTEXT === 'production' || env.NODE_ENV === 'production')) continue
    out.add(n)
  }
  return [...out]
}

const keyCache = new Map<string, { alg: 'EdDSA'; privateKey: string }>()
function signingKey(pem: string) {
  const normalized = String(pem).replace(/\\n/g, '\n')
  let cfg = keyCache.get(normalized)
  if (!cfg) { cfg = { alg: 'EdDSA', privateKey: normalized }; keyCache.set(normalized, cfg) }
  return cfg
}

async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  const type = req.headers.get('content-type') || ''
  if (!/^application\/json\b/i.test(type)) return null
  let raw: string
  try { raw = await req.text() } catch { return null }
  if (!raw || new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return null
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
  } catch { return null }
}

export async function handleBridgeTokenRequest(req: Request, deps: BridgeTokenDeps): Promise<Response> {
  const env = deps.env ?? process.env
  const now = deps.now ?? Date.now

  // The session cookie authenticates this call, so a page on another site must not be able to make the browser send it.
  const site = req.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin' && site !== 'none') return reply(403, { error: 'cross_site' })

  const session = await deps.auth()
  const userId = session?.userId
  if (!userId) return reply(401, { error: 'not_signed_in' })

  const key = env.POSTMILL_BRIDGE_PRIVATE_KEY
  const origins = bridgeOrigins(env)
  if (!key || origins.length === 0) {
    console.error('[postmill-bridge-token] not configured (POSTMILL_BRIDGE_PRIVATE_KEY, POSTMILL_BRIDGE_ORIGINS or POSTMILL_URL https)')
    return reply(503, { error: 'not_configured' })
  }

  // Same entitlement as the Postmill sign-in. Public metadata is read only when the session token alone does not settle it.
  const claims = session.sessionClaims ?? {}
  let entitled = hasPostmillAccess(claims, null) as boolean
  if (!entitled) {
    let metadata: Record<string, unknown> | null | undefined
    try { metadata = await deps.getPublicMetadata() } catch (err) {
      console.error('[postmill-bridge-token]', err instanceof Error ? err.message : 'user lookup failed')
      return reply(502, { error: 'clerk_unavailable' })
    }
    entitled = hasPostmillAccess(claims, { public_metadata: metadata ?? {} }) as boolean
  }
  if (!entitled) return reply(403, { error: 'not_entitled' })

  const body = await readBody(req)
  if (!body) return reply(400, { error: 'bad_request' })
  if (body.release !== undefined) {
    const out = await handleSettleRequest(userId, body.release, () => (deps.getLedger ? deps.getLedger() : defaultLedger(env)))
    return reply(out.status, out.body)
  }
  if (body.appId !== BRIDGE_APP_ID) return reply(400, { error: 'wrong_app' })
  if (typeof body.origin !== 'string' || !origins.includes(body.origin)) return reply(403, { error: 'origin_not_allowed' })
  if (typeof body.batchId !== 'string' || !BATCH_ID.test(body.batchId)) return reply(400, { error: 'bad_batch_id' })

  const iat = Math.floor(now() / 1000)
  const exp = iat + BRIDGE_TOKEN_TTL_SEC
  const jti = randomBytes(16).toString('hex')
  // The authorization id is the token id, so one batch's spend is traceable to one token.
  let spend = grantSpend(env, body.spend, jti)
  let spendRefused: string | undefined
  let reservedIn: SpendLedger | null = null
  if (spend) {
    // The running total comes first: a spend claim is signed only after its maximum fits this customer's daily and monthly caps.
    let ledger: SpendLedger | null = null
    try { ledger = deps.getLedger ? deps.getLedger() : defaultLedger(env) } catch (err) { console.error('[postmill-bridge-token] ledger not available:', err instanceof Error ? err.message : 'error') }
    if (!ledger) { spend = null; spendRefused = 'ledger_not_configured' } else {
      try {
        try { await (deps.getSweeper ? deps.getSweeper(ledger) : defaultSweeper(env, ledger))?.sweep(userId) } catch (err) { console.error('[postmill-bridge-token] reservation sweep skipped:', err instanceof Error ? err.message : 'error') }
        const r = await ledger.reserve({ userId, ref: `bridge:${jti}`, amountUsd: spend.maxSpendUsd, source: 'bridge' })
        if (!r.ok) { spend = null; spendRefused = r.code } else reservedIn = ledger
      } catch (err) {
        console.error('[postmill-bridge-token] ledger error:', err instanceof Error ? err.message : 'error')
        spend = null
        spendRefused = 'ledger_unavailable'
      }
    }
  }
  try {
    const token = await signBridgeToken(signingKey(key), {
      iss: BRIDGE_APP_ID, aud: BRIDGE_AUDIENCE, iat, exp, jti,
      batchId: body.batchId, origin: body.origin, scope: spend ? [...ISSUED_SCOPES, 'generate'] : [...ISSUED_SCOPES], sub: userId,
      ...(spend ? { spend } : {}),
    })
    return reply(200, { token, expiresAt: exp * 1000, ...(spend ? { spend } : {}), ...(spendRefused ? { spendRefused } : {}) })
  } catch (err) {
    console.error('[postmill-bridge-token] cannot sign (check POSTMILL_BRIDGE_PRIVATE_KEY):', err instanceof Error ? err.message : 'sign failed')
    // No token left the server, so nothing can spend against the reservation: give it back whole.
    if (spend && reservedIn) await reservedIn.release(userId, `bridge:${jti}`).catch(() => false)
    return reply(503, { error: 'not_configured' })
  }
}
