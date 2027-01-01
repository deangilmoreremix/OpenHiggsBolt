/**
 * The studio also runs inside the SmartVideo apps: a static export under NEXT_PUBLIC_BASE_PATH, in a same-origin
 * frame, calling the backend at NEXT_PUBLIC_API_ORIGIN. With neither set it behaves as the standalone app.
 */

/** The host apps share this origin's storage and may use `token` themselves. */
export const TOKEN_KEY = 'smartdrama:token'
export const USER_KEY = 'smartdrama:user-info'

export const apiOrigin = () => (process.env.NEXT_PUBLIC_API_ORIGIN || '').replace(/\/+$/, '')

/** Inside the main apps keys live in the host app's own API keys window; this asks the host to open it. */
export const OPEN_API_KEYS_MESSAGE = 'smartvid:open-api-keys'
export const askHostForApiKeys = () => window.parent.postMessage({ type: OPEN_API_KEYS_MESSAGE }, window.location.origin)

/** Browser only. */
export const apiBase = () => `${apiOrigin() || window.location.origin}/aid`

export const isEmbedded = () => typeof window !== 'undefined' && window.self !== window.top

export function stripBasePath(pathname: string): string {
  const base = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '')
  if (!base || (pathname !== base && !pathname.startsWith(`${base}/`))) return pathname
  return pathname.slice(base.length) || '/'
}

/** The backend sleeps when idle and takes a while to wake; defaults wait about four minutes. */
export async function retryColdStart<T>(task: () => Promise<T>, onWait: () => void, attempts = 48, delayMs = 5000): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await task()
    } catch (error) {
      if (attempt >= attempts) throw error
      onWait()
      await new Promise((resolve) => setTimeout(resolve, delayMs))
    }
  }
}

/** Inside the main apps people generate on their own MuAPI key (never charged in AID credits), so the balance and top-up entries are hidden. */
export function showsCredits(): boolean {
  return !isEmbedded()
}
