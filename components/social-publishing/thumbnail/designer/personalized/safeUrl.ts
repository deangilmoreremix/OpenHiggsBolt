/** Accepts only a well-formed http(s) address (or a site-relative path) and returns it normalised; anything else is null. */
export function sanitizeUrl(url: unknown, options: { allowedProtocols?: string[] } = {}): string | null {
  const allowed = options.allowedProtocols ?? ['https:', 'http:']
  if (!url || typeof url !== 'string') return null
  try {
    const parsed = new URL(url)
    return allowed.includes(parsed.protocol) ? parsed.href : null
  } catch {
    return url.startsWith('/') && !url.startsWith('//') ? url : null
  }
}
