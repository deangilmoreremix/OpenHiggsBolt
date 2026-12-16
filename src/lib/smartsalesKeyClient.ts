// Browser side of the Advanced AI key connection. Talks ONLY to this app's /api/smartsales/key (same origin); the server relays to the
// hosted pod. No key, token or pod address ever passes through here: requests carry at most { consent: true }, responses are masked.
import type { KeyView } from './smartsalesKeySync'

export type { KeyView }
export const KEY_ENDPOINT = '/api/smartsales/key'

export class KeyRequestError extends Error {
  constructor(public readonly code: string, public readonly status: number) { super(code) }
}

async function call(method: 'GET' | 'POST' | 'DELETE', body?: Record<string, unknown>, fetchImpl: typeof fetch = fetch): Promise<KeyView> {
  const res = await fetchImpl(KEY_ENDPOINT, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new KeyRequestError(typeof data?.error === 'string' ? data.error : `http_${res.status}`, res.status)
  return data as KeyView
}

export const checkKeyConnection = (f?: typeof fetch) => call('GET', undefined, f)
/** The explicit consent action: send my saved SmartVideo OpenAI key to my Advanced AI workspace (server to server). */
export const connectSmartVideoKey = (f?: typeof fetch) => call('POST', { consent: true }, f)
export const removeAdvancedKey = (f?: typeof fetch) => call('DELETE', undefined, f)
