/**
 * Video Outreach, host side of "open the finished Video Pages window".
 *
 * The studio (an iframe, apps/video-outreach) carries an older copy of the landing page picker with no Puck editor. For the full,
 * completed Video Pages experience (Puck visual editor, the whole template library, saved pages, media chooser, business profile review,
 * personal links) it asks this window through `window.__ovOpenVideoPages(request)`. This module only validates what crosses the iframe
 * boundary and drives the host's existing picker (`LandingPagePickerProvider.open` in src/apps/video-pages/LandingPagePicker.tsx).
 * It builds no picker of its own, and it never publishes: a saved page is a draft until its owner publishes it in Video Pages.
 *
 * Rules: https-only media, capped and trimmed text, one picker at a time, no credentials in either direction, and the result is a plain
 * object (never a handle to host state).
 */

export const OV_BRIDGE_VERSION = 1
export const MAX_PROSPECTS = 200

export interface OpenVideoPagesRequest {
  /** Opaque ids the studio gets back unchanged, so a saved page is tied to the right campaign and prospect. */
  campaignId?: string
  prospectId?: string
  video?: { url?: string; title?: string; posterUrl?: string; duration?: number | null; studio?: string } | null
  prospects?: Array<Record<string, unknown>>
}

export interface PickedPageLike { id: string; url: string; published: boolean; page?: unknown }

export interface OpenVideoPagesResult {
  status: 'saved' | 'cancelled'
  campaignId: string
  prospectId: string
  page: { id: string; url: string; published: boolean } | null
}

/** What the host picker takes (src/apps/video-pages/LandingPagePicker.tsx PickerRequest). */
export interface PickerOpenArgs {
  video: Record<string, unknown> | null
  customers: unknown[]
  onPick: (p: PickedPageLike) => void
  onClose: () => void
}

export interface VideoPagesDeps {
  openPicker: (req: PickerOpenArgs) => void
  /** customerProfile.normalizeCustomer */
  normalizeCustomer: (raw: Record<string, unknown>, kind: string, extra?: Record<string, unknown>) => unknown
}

const ID_RE = /^[A-Za-z0-9_.:-]{1,128}$/
const httpsUrl = (v: unknown): string => (typeof v === 'string' && /^https:\/\/[^\s"'<>()\\]+$/i.test(v) && v.length <= 2048 ? v : '')
const text = (v: unknown, max = 200): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const idOf = (v: unknown): string => (typeof v === 'string' && ID_RE.test(v) ? v : '')

/** The video the page is built around, or null. A temporary blob is refused: the page needs a link that outlives this tab. */
export function sanitizeVideo(v: OpenVideoPagesRequest['video']): Record<string, unknown> | null {
  if (!v || typeof v !== 'object') return null
  const url = httpsUrl(v.url)
  if (!url) return null
  const poster = httpsUrl(v.posterUrl)
  const duration = Number(v.duration)
  return {
    url, title: text(v.title, 120) || 'My outreach video', studio: 'outreach',
    ...(poster && poster !== url ? { thumbnail_url: poster } : {}),
    ...(Number.isFinite(duration) && duration > 0 ? { duration } : {}),
  }
}

const PROSPECT_TEXT = ['name', 'businessName', 'industry', 'location', 'offer', 'callToAction', 'brandDescription', 'phone'] as const

/** Prospects the studio already holds, as the picker's customers. Only whitelisted, trimmed fields; nothing is looked up or invented. */
export function sanitizeProspects(list: OpenVideoPagesRequest['prospects'], normalize: VideoPagesDeps['normalizeCustomer']): unknown[] {
  if (!Array.isArray(list)) return []
  const out: unknown[] = []
  for (const raw of list.slice(0, MAX_PROSPECTS)) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as Record<string, unknown>
    const clean: Record<string, unknown> = { id: idOf(r.id) || undefined }
    for (const k of PROSPECT_TEXT) { const t = text(r[k]); if (t) clean[k] = t }
    const site = text(r.website, 300); if (site) clean.website = site
    const email = text(r.email, 200); if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) clean.email = email
    if (!clean.name && !clean.businessName) continue
    const logo = httpsUrl(r.logoUrl)
    const c = normalize(clean, 'client', logo ? { assets: { primaryLogo: { url: logo } } } : {})
    if (c) out.push(c)
  }
  return out
}

export interface VideoPagesBridge { open: (req: OpenVideoPagesRequest) => Promise<OpenVideoPagesResult>; isOpen: () => boolean; dispose: () => void }

export function createVideoPagesBridge(deps: VideoPagesDeps): VideoPagesBridge {
  let pending: { settle: (r: OpenVideoPagesResult) => void } | null = null
  let disposed = false
  return {
    isOpen: () => pending !== null,
    open(req) {
      if (disposed) return Promise.reject(new Error('Video Pages is not available any more on this screen'))
      if (pending) return Promise.reject(new Error('Video Pages is already open'))
      const request = req && typeof req === 'object' ? req : {}
      const campaignId = idOf(request.campaignId), prospectId = idOf(request.prospectId)
      const video = sanitizeVideo(request.video)
      const customers = sanitizeProspects(request.prospects, deps.normalizeCustomer)
      return new Promise<OpenVideoPagesResult>((resolve, reject) => {
        let saved: OpenVideoPagesResult['page'] = null
        let done = false
        const settle = (r: OpenVideoPagesResult) => { if (done) return; done = true; pending = null; resolve(r) }
        pending = { settle }
        try {
          deps.openPicker({
            video, customers,
            // Saving can happen more than once (save, then "update"): the last one is what comes back.
            onPick: (p) => { if (p && typeof p.id === 'string' && p.id) saved = { id: p.id, url: String(p.url || ''), published: !!p.published } },
            onClose: () => settle({ status: saved ? 'saved' : 'cancelled', campaignId, prospectId, page: saved }),
          })
        } catch (e) { pending = null; done = true; reject(e instanceof Error ? e : new Error(String(e))) }
      })
    },
    // The screen unmounted: free the waiting caller instead of leaving a callback that can fire on the next screen.
    dispose() { disposed = true; pending?.settle({ status: 'cancelled', campaignId: '', prospectId: '', page: null }) },
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// Personalized Images: the host's complete Personalization Modal (templates, brand assets, background removal, editing, export) through the
// existing `useStudioPersonalize().open`. The studio gets back only https picture/video addresses of what the user finished.
// ---------------------------------------------------------------------------------------------------------------------------------------

export interface OpenPersonalizationRequest {
  campaignId?: string
  prospectId?: string
  title?: string
  media?: { mediaType?: string; url?: string; poster?: string; duration?: number | null; aspectRatio?: string } | null
}

export interface OpenPersonalizationResult {
  status: 'completed' | 'cancelled'
  campaignId: string
  prospectId: string
  images: string[]
  videos: string[]
  projectId: string
}

export interface PersonalizeOpenArgs {
  originStudio: 'video-outreach'
  studioProjectId: string
  title: string
  media: { mediaType: 'image' | 'video'; url: string; poster?: string; duration?: number; aspectRatio?: string }
  onComplete: (c: { outputs?: { images?: string[]; videos?: string[] }; projectId?: string }) => void
}

export interface PersonalizationDeps { open: (a: PersonalizeOpenArgs) => Promise<unknown> | void }

/** The media to personalize: a permanent https picture or video. Anything else is refused with the reason, never opened empty. */
export function sanitizePersonalizeMedia(m: OpenPersonalizationRequest['media']): PersonalizeOpenArgs['media'] {
  const url = httpsUrl(m?.url)
  if (!url) throw new Error('Add or upload a video or picture with a permanent https link before personalizing it')
  const mediaType = m?.mediaType === 'image' ? 'image' : 'video'
  const poster = httpsUrl(m?.poster)
  const duration = Number(m?.duration)
  const aspect = typeof m?.aspectRatio === 'string' && /^\d{1,2}:\d{1,2}$/.test(m.aspectRatio) ? m.aspectRatio : undefined
  return { mediaType, url, ...(poster ? { poster } : {}), ...(Number.isFinite(duration) && duration > 0 ? { duration } : {}), ...(aspect ? { aspectRatio: aspect } : {}) }
}

export interface PersonalizationBridge {
  open: (req: OpenPersonalizationRequest) => Promise<OpenPersonalizationResult>
  /** The host calls this when the modal opens / closes (its `isOpen` flips). */
  notifyOpened: () => void
  notifyClosed: () => void
  isOpen: () => boolean
  dispose: () => void
}

/** After the host's open call returns, the modal must show within this long, else the open was refused (not entitled, bad source) and the caller is freed. */
export const OPEN_GRACE_MS = 2500

export function createPersonalizationBridge(deps: PersonalizationDeps): PersonalizationBridge {
  let sawOpen = false
  let pending: { settle: (r: OpenPersonalizationResult) => void; done: () => OpenPersonalizationResult } | null = null
  let disposed = false
  const idLike = (v: unknown) => idOf(v) || 'none'
  return {
    isOpen: () => pending !== null,
    open(req) {
      if (disposed) return Promise.reject(new Error('Personalized Images is not available any more on this screen'))
      if (pending) return Promise.reject(new Error('Personalized Images is already open'))
      const request = req && typeof req === 'object' ? req : {}
      const campaignId = idOf(request.campaignId), prospectId = idOf(request.prospectId)
      let media: PersonalizeOpenArgs['media']
      try { media = sanitizePersonalizeMedia(request.media) } catch (e) { return Promise.reject(e) }
      return new Promise<OpenPersonalizationResult>((resolve, reject) => {
        const got = { images: [] as string[], videos: [] as string[], projectId: '' }
        let finished = false
        const result = (status: OpenPersonalizationResult['status']): OpenPersonalizationResult => ({ status, campaignId, prospectId, images: got.images, videos: got.videos, projectId: got.projectId })
        const settle = (r: OpenPersonalizationResult) => { if (finished) return; finished = true; pending = null; resolve(r) }
        sawOpen = false
        pending = { settle, done: () => result(got.images.length || got.videos.length ? 'completed' : 'cancelled') }
        try {
          // The project key ties the saved design to THIS campaign and prospect, so reopening it later finds the same work.
          const maybe = deps.open({
            originStudio: 'video-outreach', studioProjectId: `outreach-${idLike(campaignId)}-${idLike(prospectId)}`,
            title: text(request.title, 120) || 'Personalized images', media,
            onComplete: (c) => {
              const keep = (l: unknown) => (Array.isArray(l) ? l.map(httpsUrl).filter(Boolean) : [])
              got.images = keep(c?.outputs?.images); got.videos = keep(c?.outputs?.videos)
              got.projectId = idOf(c?.projectId)
            },
          })
          const refusedIfNotShown = () => setTimeout(() => { if (!finished && !sawOpen) settle(result('cancelled')) }, OPEN_GRACE_MS)
          if (maybe && typeof (maybe as Promise<unknown>).then === 'function') (maybe as Promise<unknown>).then(refusedIfNotShown, (e) => { if (!finished) { pending = null; finished = true; reject(e instanceof Error ? e : new Error(String(e))) } })
          else refusedIfNotShown()
        } catch (e) { pending = null; finished = true; reject(e instanceof Error ? e : new Error(String(e))) }
      })
    },
    notifyOpened() { sawOpen = true },
    notifyClosed() { if (pending) pending.settle(pending.done()) },
    dispose() { disposed = true; pending?.settle({ status: 'cancelled', campaignId: '', prospectId: '', images: [], videos: [], projectId: '' }) },
  }
}

/** Puts the hooks on the host window; returns a function that removes them. */
export function installStudioHostHooks(win: Record<string, unknown>, bridge: VideoPagesBridge, personalization?: PersonalizationBridge): () => void {
  win.__ovBridgeVersion = OV_BRIDGE_VERSION
  win.__ovOpenVideoPages = (req: OpenVideoPagesRequest) => bridge.open(req)
  if (personalization) win.__ovOpenPersonalization = (req: OpenPersonalizationRequest) => personalization.open(req)
  return () => { delete win.__ovOpenVideoPages; delete win.__ovOpenPersonalization; delete win.__ovBridgeVersion; bridge.dispose(); personalization?.dispose() }
}
