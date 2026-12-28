// postMessage contract between the studio (parent) and the hosted SmartSales AI pod (iframe).
//
// Only two typed, payload-free messages are accepted from the pod (see HostSsoController::reauth):
//   { type: 'smartsales:reauth' }  the pod's session ended; ask for a fresh sign-in link
//   { type: 'smartsales:ready' }   optional: the pod's UI has painted
// The channel NEVER carries API keys, tokens or customer data: unknown types, extra fields and long strings are rejected, and the
// parent never posts anything to the frame. A message is also only honoured when event.origin is the pod's origin AND
// event.source is that iframe's own window.
export type PodMessage = { type: 'smartsales:reauth' } | { type: 'smartsales:ready' }

const ALLOWED = new Set<PodMessage['type']>(['smartsales:reauth', 'smartsales:ready'])

export function parsePodMessage(data: unknown): PodMessage | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const keys = Object.keys(data)
  if (keys.length !== 1 || keys[0] !== 'type') return null
  const type = (data as { type?: unknown }).type
  if (typeof type !== 'string' || type.length > 40 || !ALLOWED.has(type as PodMessage['type'])) return null
  return { type } as PodMessage
}

export function acceptPodMessage(
  event: { origin: string; source: unknown; data: unknown },
  podOrigin: string | null,
  frameWindow: unknown,
): PodMessage | null {
  if (!podOrigin || !frameWindow) return null
  if (event.origin !== podOrigin || event.source !== frameWindow) return null
  return parsePodMessage(event.data)
}

/**
 * Logging out of the pod. The pod's POST /api/host/logout checks that the request is same-origin, so a call from the SmartVideo
 * origin is refused unless the pod also answers CORS for it. We therefore only attempt it when the deployment says it does
 * (NEXT_PUBLIC_SMARTSALES_LOGOUT_CORS=1); in every case the caller also destroys the iframe, sign-in tokens live 60 seconds and a
 * new customer's own exchange replaces the pod session.
 */
export async function logoutPod(origin: string | null, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  if (!origin || process.env.NEXT_PUBLIC_SMARTSALES_LOGOUT_CORS !== '1') return false
  try {
    const res = await fetchImpl(`${origin}/api/host/logout`, { method: 'POST', credentials: 'include', mode: 'cors', headers: { 'Content-Type': 'application/json' }, body: '{}' })
    return res.ok
  } catch {
    return false
  }
}
