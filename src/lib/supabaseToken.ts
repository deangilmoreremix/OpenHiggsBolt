// Verified-identity token for the browser Supabase client (go.smartvid.app).
//
// owner_notifications and similar tables grant SELECT only to the `authenticated` role, so a request that carries just the
// public anon key is refused with HTTP 401 ("permission denied"). The studios solve this by exchanging the Clerk session for a
// short-lived Supabase JWT through the `supabase-token` Netlify function; this does the same for the root-layout client, which
// used to send the anon key only.

export type TokenSupplierOptions = {
  /** Clerk user id of the current session, or null when signed out. */
  getUserId: () => string | null
  /** Clerk session token (RS256), or null when it is not ready. */
  getClerkToken: () => Promise<string | null>
  endpoint?: string
  fetchImpl?: typeof fetch
  now?: () => number
}

const REFRESH_SKEW_MS = 5 * 60 * 1000
const FAILURE_BACKOFF_MS = 30 * 1000
const EXCHANGE_TIMEOUT_MS = 10 * 1000
const DEFAULT_ENDPOINT = '/.netlify/functions/supabase-token'

function expiryOf(token: string, expiresInSeconds: number, now: number): number {
  try {
    const payload = token.split('.')[1]
    if (payload) {
      const exp = Number(JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))).exp)
      if (Number.isFinite(exp) && exp > 0) return exp * 1000
    }
  } catch {
    /* malformed payload: trust expires_in */
  }
  return now + Math.max(1, expiresInSeconds || 3600) * 1000
}

/**
 * Returns `() => Promise<string | null>` for supabase-js `accessToken`. It yields the minted token for the signed-in user and
 * null when signed out, when Clerk is not ready, or when the exchange fails (supabase-js then sends the anon key, as before).
 * Never throws, never logs token material. A token is only reused for the user it was minted for.
 */
export function createTokenSupplier(opts: TokenSupplierOptions): () => Promise<string | null> {
  const now = opts.now ?? (() => Date.now())
  let cached: { value: string; userId: string; expiresAt: number } | null = null
  let inFlight: { userId: string; promise: Promise<string | null> } | null = null
  let slot = 0 // identifies the exchange that owns `inFlight`
  let failedAt: { userId: string; at: number } | null = null

  return async function getToken() {
    const userId = opts.getUserId()
    if (!userId) return null
    if (cached && cached.userId === userId && cached.expiresAt > now() + REFRESH_SKEW_MS) return cached.value
    if (inFlight && inFlight.userId === userId) return inFlight.promise
    if (failedAt && failedAt.userId === userId && now() - failedAt.at < FAILURE_BACKOFF_MS) return null

    const mine = ++slot
    const promise = (async () => {
      let timer: ReturnType<typeof setTimeout> | undefined
      let controller: AbortController | undefined
      try {
        const clerkToken = await opts.getClerkToken()
        if (!clerkToken) return null // Clerk not ready yet: not a failure, ask again next time
        const doFetch = opts.fetchImpl ?? (typeof fetch === 'function' ? fetch : null)
        if (!doFetch) return null
        // A stalled request must not leave the shared promise pending (it would block the Supabase client's accessToken callback).
        // The abort signal cancels a real fetch; the race also settles when an implementation ignores the signal.
        controller = new AbortController()
        const signal = controller.signal
        const aborted = new Promise<never>((_, reject) => {
          signal.addEventListener('abort', () => reject(new Error('token exchange timed out')), { once: true })
        })
        aborted.catch(() => {})
        timer = setTimeout(() => controller?.abort(), EXCHANGE_TIMEOUT_MS)
        const res = await Promise.race([
          doFetch(opts.endpoint ?? DEFAULT_ENDPOINT, { method: 'GET', headers: { Authorization: `Bearer ${clerkToken}` }, signal }),
          aborted,
        ])
        if (!res || !res.ok) {
          failedAt = { userId, at: now() }
          return null
        }
        const body = await Promise.race([res.json(), aborted])
        const value = typeof body?.token === 'string' ? body.token : ''
        if (!value) {
          failedAt = { userId, at: now() }
          return null
        }
        // The account changed while the exchange ran: this token may belong to either, so it is never used or kept.
        if (opts.getUserId() !== userId) return null
        cached = { value, userId, expiresAt: expiryOf(value, Number(body?.expires_in), now()) }
        failedAt = null
        return value
      } catch {
        failedAt = { userId, at: now() }
        return null
      } finally {
        if (timer !== undefined) clearTimeout(timer)
        if (slot === mine) inFlight = null
      }
    })()
    inFlight = { userId, promise }
    return promise
  }
}

type ClerkLike = { user?: { id?: string } | null; session?: { getToken?: () => Promise<string | null> } | null }

/** Token supplier wired to the Clerk singleton in the browser. */
export function createClerkTokenSupplier(): () => Promise<string | null> {
  const clerk = () => (typeof window === 'undefined' ? undefined : (window as unknown as { Clerk?: ClerkLike }).Clerk)
  return createTokenSupplier({
    getUserId: () => clerk()?.user?.id ?? null,
    getClerkToken: async () => {
      try {
        const getToken = clerk()?.session?.getToken
        return typeof getToken === 'function' ? (await getToken.call(clerk()?.session)) || null : null
      } catch {
        return null
      }
    },
  })
}
