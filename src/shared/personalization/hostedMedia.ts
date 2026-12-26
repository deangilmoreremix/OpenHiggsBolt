/**
 * Personalize needs a link the server can fetch. A studio's result that only exists in the browser (a blob: or data:
 * URL: an uploaded reference, an in-browser render) is uploaded to the user's asset library first, and the lasting
 * https link replaces it, the same way the "Video page" button does (VideoPageStep `resolveUrl`).
 */

const EXT_BY_MIME: Record<string, string> = {
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif',
}

export const isHostedHttps = (url?: string | null): url is string =>
  typeof url === 'string' && /^https:\/\//i.test(url.trim()) && url.length <= 2048

export const isBrowserOnlyUrl = (url?: string | null): boolean =>
  typeof url === 'string' && /^(blob:|data:)/i.test(url.trim())

// One upload per browser-only source: reopening Personalize on the same reference reuses its link, so the project keeps its identity.
const uploaded = new Map<string, string>()
// Overlapping calls for the same source share one upload, so whichever click finishes first, they all get the same link.
const inFlight = new Map<string, Promise<string | null>>()

/** The https link for `url`: itself when already hosted, the uploaded copy for a blob:/data: URL, null when neither works. */
export async function ensureHostedMedia(url: string | null | undefined, mediaType: 'image' | 'video'): Promise<string | null> {
  if (isHostedHttps(url)) return url.trim()
  if (!isBrowserOnlyUrl(url)) return null
  const key = String(url)
  const known = uploaded.get(key)
  if (known) return known
  const pending = inFlight.get(key)
  if (pending) return pending
  const run = uploadBrowserOnly(key, mediaType).then((hosted) => {
    if (hosted) uploaded.set(key, hosted)
    return hosted
  }).finally(() => { inFlight.delete(key) })
  inFlight.set(key, run)
  return run
}

async function uploadBrowserOnly(url: string, mediaType: 'image' | 'video'): Promise<string | null> {
  try {
    const blob = await (await fetch(url)).blob()
    const type = blob.type || (mediaType === 'video' ? 'video/mp4' : 'image/png')
    const file = new File([blob], `personalize-${Date.now()}.${EXT_BY_MIME[type] ?? (mediaType === 'video' ? 'mp4' : 'png')}`, { type })
    const { saveUploadedFile } = (await import('studio/src/lib/assetStore.js')) as {
      saveUploadedFile: (f: File) => Promise<{ url?: string } | null>
    }
    const asset = await saveUploadedFile(file)
    return isHostedHttps(asset?.url) ? asset.url : null
  } catch {
    return null
  }
}
