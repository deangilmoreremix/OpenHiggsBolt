/**
 * Browser helper for the Social page: asks the Postmill sign-in function for a URL on the Postmill origin carrying a 60-second
 * signed token (netlify/functions/postmill-session.mjs: Clerk session + existing full access + verified email).
 * Resolves to `{ url }` or `{ error }` (a server error code, or `signed_out` / `network` / `http_<status>`).
 */
export const POSTMILL_SESSION_ENDPOINT = '/.netlify/functions/postmill-session'

export type PostmillUrlResult =
  | { url: string; error?: undefined; starting?: undefined }
  | { url?: undefined; error: string; starting?: undefined }
  /** The service was asleep and is starting (the server's health check is what woke it): ask again after `retryAfter` seconds. */
  | { url?: undefined; error?: undefined; starting: true; retryAfter: number }

export async function requestPostmillUrl(
  getToken: () => Promise<string | null | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<PostmillUrlResult> {
  try {
    const token = await getToken()
    if (!token) return { error: 'signed_out' }
    const res = await fetchImpl(POSTMILL_SESSION_ENDPOINT, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
    const body = (await res.json().catch(() => ({}))) as { url?: unknown; error?: unknown; status?: unknown; retry_after?: unknown }
    if (res.ok && typeof body.url === 'string') return { url: body.url }
    if (res.status === 202 && (body as { status?: unknown }).status === 'starting') {
      const wait = Number((body as { retry_after?: unknown }).retry_after)
      return { starting: true, retryAfter: wait > 0 ? wait : 3 }
    }
    return { error: typeof body.error === 'string' && body.error ? body.error : `http_${res.status}` }
  } catch {
    return { error: 'network' }
  }
}

export const POSTMILL_ERROR_LINES: Record<string, string> = {
  signed_out: 'Sign in to open Social.',
  not_signed_in: 'Sign in to open Social.',
  not_entitled: 'Social is part of SmartVideo GO AI full access.',
  email_not_verified: 'Confirm your email address in your SmartVideo GO AI account to open Social.',
  not_configured: 'Social is not set up on this site yet.',
  not_responding: 'Social is not responding. Try again in a minute.',
}
export const POSTMILL_GENERIC_ERROR = 'Could not open Social.'

export const POSTMILL_STARTING_NOTE = 'Starting Social… the first open after a quiet period can take up to a minute.'
export const POSTMILL_NOT_RESPONDING_NOTE = 'Social is not responding. Try again in a minute.'
export const POSTMILL_START_WAIT_LIMIT_MS = 120_000

/**
 * Like requestPostmillUrl, but waits while the service wakes from sleep: asks again after the server's retry delay, calls
 * `onStarting` each time, and gives up with `{ error: 'not_responding' }` after POSTMILL_START_WAIT_LIMIT_MS. Stops quietly
 * (resolves `{ error: 'cancelled' }`) as soon as `isCancelled()` is true, so leaving the page ends the polling.
 */
export async function waitForPostmillUrl(
  getToken: () => Promise<string | null | undefined>,
  opts: {
    fetchImpl?: typeof fetch
    sleep?: (ms: number) => Promise<void>
    now?: () => number
    onStarting?: () => void
    isCancelled?: () => boolean
  } = {},
): Promise<PostmillUrlResult> {
  const { fetchImpl = fetch, sleep = (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)), now = () => Date.now(), onStarting, isCancelled = () => false } = opts
  const startedAt = now()
  for (;;) {
    const result = await requestPostmillUrl(getToken, fetchImpl)
    if (isCancelled()) return { error: 'cancelled' }
    if (!result.starting) return result
    if (now() - startedAt > POSTMILL_START_WAIT_LIMIT_MS) return { error: 'not_responding' }
    onStarting?.()
    await sleep(result.retryAfter * 1000)
    if (isCancelled()) return { error: 'cancelled' }
  }
}
