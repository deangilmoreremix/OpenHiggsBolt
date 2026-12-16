/**
 * Browser helper for the Social page: asks the Postmill sign-in function for a URL on the Postmill origin carrying a 60-second
 * signed token (netlify/functions/postmill-session.js: Clerk session + existing full access + verified email).
 * Resolves to `{ url }` or `{ error }` (a server error code, or `signed_out` / `network` / `http_<status>`).
 */
export const POSTMILL_SESSION_ENDPOINT = '/.netlify/functions/postmill-session'

export type PostmillUrlResult = { url: string; error?: undefined } | { url?: undefined; error: string }

export async function requestPostmillUrl(
  getToken: () => Promise<string | null | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<PostmillUrlResult> {
  try {
    const token = await getToken()
    if (!token) return { error: 'signed_out' }
    const res = await fetchImpl(POSTMILL_SESSION_ENDPOINT, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
    const body = (await res.json().catch(() => ({}))) as { url?: unknown; error?: unknown }
    if (res.ok && typeof body.url === 'string') return { url: body.url }
    return { error: typeof body.error === 'string' && body.error ? body.error : `http_${res.status}` }
  } catch {
    return { error: 'network' }
  }
}

export const POSTMILL_ERROR_LINES: Record<string, string> = {
  signed_out: 'Sign in to open Social.',
  not_signed_in: 'Sign in to open Social.',
  not_entitled: 'Social is part of SmartVideo full access.',
  email_not_verified: 'Confirm your email address in your SmartVideo account to open Social.',
  not_configured: 'Social is not set up on this site yet.',
}
export const POSTMILL_GENERIC_ERROR = 'Could not open Social.'
