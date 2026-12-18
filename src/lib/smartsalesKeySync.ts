// SmartSales AI "use my SmartVideo OpenAI key for Advanced AI" (reference: src/lib/smartsalesKeySync.js, Phase 6).
//
// Where the reference pushed the key from the BROWSER with a scoped token, this port does it from the SERVER: the customer's key
// already lives encrypted in SmartVideo's API settings (app_users.openai_key, see /api/auth/openai-key), so the browser never
// holds the plaintext key at all, and the scoped `smartsales-key` token (5 minutes, its own audience, bound to the customer's
// Clerk id) never reaches the browser either. The browser only ever sees MASKED status. The pod contract is
// apps/decroche/host/overlay/src/Host/HostKeyController.php: GET|PUT|DELETE /api/host/key with `Authorization: Bearer <token>`.
//
// Rules this file keeps: the key is never put in a URL, never logged, and never copied into an error or status object.

export type KeyStatus = 'connected' | 'missing' | 'invalid' | 'replaced' | 'removed' | 'expired' | 'unsupported' | 'error'

export interface KeyView {
  status: KeyStatus
  /** The pod's masked key ("sk-p…4f9a"), or null. */
  mask: string | null
  checkedAt: string | null
  /** Whether the customer has a key saved in SmartVideo API settings (masked below); lets the studio offer the consent action. */
  smartvideoKeySaved: boolean
  smartvideoMask: string | null
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>
interface PodArgs { origin: string; token: string; fetchImpl?: FetchLike }

const ENDPOINT = '/api/host/key'

/** Same shape the PHP side shows: first four, ellipsis, last four. */
export function maskKey(key: unknown): string | null {
  const value = typeof key === 'string' ? key.trim() : ''
  if (!value) return null
  return value.length > 12 ? `${value.slice(0, 4)}…${value.slice(-4)}` : `…${value.slice(-2)}`
}

async function json(res: Response): Promise<Record<string, unknown>> {
  try {
    const body = await res.json()
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function view(state: Record<string, unknown>, override?: KeyStatus): Omit<KeyView, 'smartvideoKeySaved' | 'smartvideoMask'> {
  const configured = state.configured === true
  const mask = typeof state.mask === 'string' ? state.mask : null
  const checkedAt = typeof state.checkedAt === 'string' ? state.checkedAt : null
  if (state.supported === false) return { status: 'unsupported', mask: null, checkedAt }
  if (override) return { status: override, mask, checkedAt }
  if (!configured) return { status: 'missing', mask: null, checkedAt }
  // The pod marks the last provider check: ok | invalid | unverified. An unverified key is still connected (provider was unreachable).
  return { status: state.status === 'invalid' ? 'invalid' : 'connected', mask, checkedAt }
}

const base = (a: PodArgs, method: string, body?: string) => {
  const f: FetchLike = a.fetchImpl || ((u, i) => fetch(u, i))
  return f(`${a.origin}${ENDPOINT}`, {
    method,
    credentials: 'omit',
    cache: 'no-store',
    headers: { Authorization: `Bearer ${a.token}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body } : {}),
  })
}

/** The pod's masked key state for this customer. 401/403 means the workspace is not open (never started, or the token lapsed): "expired". */
export async function readPodKey(a: PodArgs): Promise<Omit<KeyView, 'smartvideoKeySaved' | 'smartvideoMask'>> {
  let res: Response
  try { res = await base(a, 'GET') } catch { return { status: 'error', mask: null, checkedAt: null } }
  if (res.status === 401 || res.status === 403) return { status: 'expired', mask: null, checkedAt: null }
  if (!res.ok) return { status: 'error', mask: null, checkedAt: null }
  return view(await json(res))
}

/**
 * Pushes the customer's key to their own pod workspace. `previousMask` (from a prior GET) lets the result say `replaced` instead of
 * `connected` when a different key was stored before. 422 = the provider refused the key (`invalid`, nothing stored).
 */
export async function pushKeyToPod(a: PodArgs & { key: string; previousMask?: string | null }): Promise<Omit<KeyView, 'smartvideoKeySaved' | 'smartvideoMask'>> {
  let res: Response
  try { res = await base(a, 'PUT', JSON.stringify({ key: a.key })) } catch { return { status: 'error', mask: null, checkedAt: null } }
  const body = await json(res)
  if (res.ok) {
    const next = view(body)
    const replaced = a.previousMask && next.mask && a.previousMask !== next.mask
    return replaced && next.status === 'connected' ? { ...next, status: 'replaced' } : next
  }
  if (res.status === 422 || body.error === 'key_rejected') return { status: 'invalid', mask: null, checkedAt: null }
  if (res.status === 503 || body.error === 'byok_not_configured') return { status: 'unsupported', mask: null, checkedAt: null }
  if (res.status === 401 || res.status === 403) return { status: 'expired', mask: null, checkedAt: null }
  return { status: 'error', mask: null, checkedAt: null }
}

export async function removePodKey(a: PodArgs): Promise<Omit<KeyView, 'smartvideoKeySaved' | 'smartvideoMask'>> {
  let res: Response
  try { res = await base(a, 'DELETE', JSON.stringify({})) } catch { return { status: 'error', mask: null, checkedAt: null } }
  if (res.status === 401 || res.status === 403) return { status: 'expired', mask: null, checkedAt: null }
  if (!res.ok) return { status: 'error', mask: null, checkedAt: null }
  return { status: 'removed', mask: null, checkedAt: null }
}
