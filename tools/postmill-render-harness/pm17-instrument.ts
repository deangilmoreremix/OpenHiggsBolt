/**
 * QA instrumentation, imported FIRST by pm17-main.tsx: wraps window.fetch so that every request the host page makes is
 * visible, and any call to a paid-generation endpoint (MuAPI, OpenAI, Beam) is counted and logged to the QA server.
 * It never blocks or alters a request.
 */
const PAID = /muapi|openai\.com|api\.beam\.cloud|\/api\/timeline-ai|\/api\/muapi/i
const realFetch = window.fetch.bind(window)
export { realFetch }
export const paid = { count: 0, urls: [] as string[] }
export const external: string[] = []
export function logToServer(kind: string, data: unknown): void {
  try { void realFetch('/__pm17/log', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ t: Date.now(), kind, data }) }) } catch { /* diagnostics only */ }
}
window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (!url.startsWith('data:') && !url.startsWith('blob:')) {
    let abs = url
    try { abs = new URL(url, location.href).href } catch { /* keep */ }
    if (new URL(abs).origin !== location.origin && !external.includes(abs)) { external.push(abs); logToServer('external-fetch', abs.slice(0, 200)) }
    if (PAID.test(abs)) { paid.count++; paid.urls.push(abs.slice(0, 200)); logToServer('PAID-REQUEST', abs.slice(0, 200)) }
  }
  return realFetch(input, init)
}) as typeof fetch
