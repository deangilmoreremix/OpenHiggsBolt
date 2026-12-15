/**
 * Video Outreach, host side of "open the app's finished windows". The studio is a same-origin iframe (apps/video-outreach) and must not
 * rebuild or copy the app's completed features, so it asks this window to open them:
 *
 *   window.__ovOpenVideoPages({ video, contacts })       the Video Pages window: all designs, search, the Puck editor, save / publish,
 *                                                         a personal link per customer.       -> Promise<picked page | null>
 *   window.__ovOpenMyPages()                             "My pages": reopen, edit, publish a saved page.
 *   window.__ovOpenPersonalization({ media, ... })        the Personalization window (images and video: templates, business profile,
 *                                                         logos, brand, screenshots, bulk).     -> Promise<completion | null>
 *   window.__ovOpenThumbnailDesigner({ ... })            the Thumbnail Designer with its 30 personalized templates, play-button styles,
 *                                                         quality checks, PNG / JPEG / WebP and animated GIF export.
 *                                                                                              -> Promise<design | null>
 * Every call returns a Promise that settles when the window closes: with the result, or `null` when it was closed without one. The studio only
 * ever receives plain data. Inputs are checked here (https links only, bounded text) because they come from another document.
 * The openers are supplied by VideoOutreachHostModals.tsx; this file has no React so it can be unit tested.
 */

export interface HostPickedPage { id: string; url: string; published: boolean; page?: unknown; contacts?: unknown[]; contactError?: string }
export interface HostDesign { dataUrl: string; type: string; width: number; height: number; project: unknown; file?: File; /** An animated GIF (and its still JPEG) made for exactly this design, when one was. */ gif?: { gif: Blob; still: Blob } }

export interface HostModalOpeners {
  /** Open the Video Pages window; call `done(picked)` once a page is saved and `done(null)` when it closes without one. */
  videoPages: (req: { video: Record<string, unknown> | null; customers: Record<string, string>[]; preselect?: 'active' | 'all' }, done: (p: HostPickedPage | null) => void) => void
  myPages: () => void
  personalization: (options: Record<string, unknown>, done: (c: unknown | null) => void) => void
  thumbnailDesigner: (req: { personalization: Record<string, unknown>; videoUrl?: string; aspectRatio?: string; initialProject?: unknown; headline?: string }, done: (d: HostDesign | null) => void) => void
}

const https = (v: unknown, max = 2048): string => (typeof v === 'string' && /^https:\/\/[^\s"'<>()\\]+$/i.test(v) && v.length <= max ? v : '')
/** The studio may also hand over a blob: URL of a recording it holds in memory (same origin as this window, so the designer can read it). */
const httpsOrBlob = (v: unknown): string => https(v) || (typeof v === 'string' && /^blob:https?:\/\/[^\s"'<>()\\]+$/i.test(v) && v.length <= 2048 ? v : '')
const text = (v: unknown, max = 300): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '')
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 86400 ? v : undefined)
const HEX = /^#[0-9a-f]{3,8}$/i
const CONTACT_KEYS = ['id', 'firstName', 'lastName', 'company', 'email', 'jobTitle', 'website', 'phone', 'linkedin'] as const

export function cleanContacts(list: unknown, limit = 500): Record<string, string>[] {
  if (!Array.isArray(list)) return []
  const out: Record<string, string>[] = []
  for (const c of list.slice(0, limit)) {
    if (!c || typeof c !== 'object') continue
    const row: Record<string, string> = {}
    for (const k of CONTACT_KEYS) { const v = text((c as Record<string, unknown>)[k], k === 'website' || k === 'linkedin' ? 500 : 200); if (v) row[k] = v }
    if (Object.keys(row).length) out.push(row)
  }
  return out
}

/** The designer's start values (same names as ThumbData): text is bounded, picture links must be https, nothing else gets through. */
export function cleanThumbData(input: unknown): Record<string, unknown> {
  const src = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const k of ['firstName', 'lastName', 'fullName', 'businessName', 'website', 'domain', 'industry', 'location', 'headline', 'subtitle', 'greeting', 'offer', 'cta', 'brandFont']) {
    const v = text(src[k], k === 'website' ? 500 : 200); if (v) out[k] = v
  }
  for (const k of ['landingUrl', 'logoUrl', 'screenshotUrl', 'presenterUrl', 'contactPhotoUrl', 'beforeUrl', 'afterUrl', 'qrUrl']) { const v = https(src[k]); if (v) out[k] = v }
  for (const k of ['photoUrls', 'productUrls', 'serviceUrls']) { const v = Array.isArray(src[k]) ? (src[k] as unknown[]).map((u) => https(u)).filter(Boolean).slice(0, 12) : []; if (v.length) out[k] = v }
  for (const k of ['brandColor', 'accentColor']) { const v = text(src[k], 9); if (HEX.test(v)) out[k] = v }
  const d = num(src.durationSeconds); if (d) out.durationSeconds = d
  return out
}

export function cleanVideo(input: unknown): Record<string, unknown> | null {
  const v = (input && typeof input === 'object' ? input : null) as Record<string, unknown> | null
  const url = https(v?.url)
  if (!v || !url) return null
  const poster = https(v.thumbnail_url || v.posterUrl)
  return {
    url, kind: v.kind === 'image' ? 'image' : 'video', name: text(v.name || v.title, 120) || undefined,
    ...(poster ? { thumbnail_url: poster } : {}), studio: text(v.studio, 40) || 'outreach', ...(num(v.duration) ? { duration: num(v.duration) } : {}),
  }
}

type Win = Record<string, unknown> & { location?: { origin?: string } }

/** Put the hooks on the host window; returns a function that removes them. A second call while a window is still open from the same hook is refused. */
export function installHostModalHooks(win: Win, open: HostModalOpeners): () => void {
  const busy = new Set<string>()
  const once = <T,>(name: string, start: (done: (v: T | null) => void) => void): Promise<T | null> => {
    if (busy.has(name)) return Promise.reject(new Error('That window is already open.'))
    busy.add(name)
    return new Promise<T | null>((resolve) => {
      let settled = false
      const done = (v: T | null) => { if (settled) return; settled = true; busy.delete(name); resolve(v) }
      try { start(done) } catch (e) { busy.delete(name); settled = true; throw e }
    })
  }

  win.__ovOpenVideoPages = (input: any) => {
    const video = cleanVideo(input?.video)
    if (!video) return Promise.reject(new Error('Add or upload your campaign video first: Video Pages needs a video with a permanent https link.'))
    return once<HostPickedPage>('pages', (done) => open.videoPages({ video, customers: cleanContacts(input?.contacts), preselect: input?.preselect === 'all' ? 'all' : 'active' }, done))
  }
  win.__ovOpenMyPages = () => { open.myPages() }
  win.__ovOpenPersonalization = (input: any) => {
    const media = input?.media || {}
    const url = https(media.url)
    if (!url) return Promise.reject(new Error('Personalization needs a video or picture with a permanent https link.'))
    const options = {
      originStudio: 'video-outreach' as const,
      media: { mediaType: media.mediaType === 'image' ? 'image' : 'video', url, poster: https(media.poster) || null, aspectRatio: text(media.aspectRatio, 12) || undefined, duration: num(media.duration) },
      title: text(input?.title, 120) || 'Video Outreach',
      studioProjectId: text(input?.projectId, 80) || 'outreach',
      prompt: { text: text(input?.prompt, 1000) || 'Personalize for each prospect' },
    }
    return once<unknown>('personalization', (done) => open.personalization(options, done))
  }
  win.__ovOpenThumbnailDesigner = (input: any) =>
    once<HostDesign>('thumbnail', (done) => open.thumbnailDesigner({
      personalization: cleanThumbData(input?.personalization),
      videoUrl: httpsOrBlob(input?.videoUrl) || undefined,
      aspectRatio: /^\d{1,2}:\d{1,2}$/.test(String(input?.aspectRatio || '')) ? String(input.aspectRatio) : undefined,
      headline: text(input?.headline, 200) || undefined,
      initialProject: input?.initialProject && typeof input.initialProject === 'object' ? input.initialProject : undefined,
    }, done))

  return () => { delete win.__ovOpenVideoPages; delete win.__ovOpenMyPages; delete win.__ovOpenPersonalization; delete win.__ovOpenThumbnailDesigner }
}
