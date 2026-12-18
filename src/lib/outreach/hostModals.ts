/**
 * Video Outreach, host side of "open a completed host window". The studio (an iframe, apps/video-outreach) has copies of
 * some screens that drifted from the real ones. For the screens that must be the real thing, it asks this window:
 *
 *   window.__ovOpenVideoPages(request)     the Video Pages picker + Puck editor (the same window as everywhere else)
 *   window.__ovOpenPersonalization(request) the Personalization Modal (personalized images and videos)
 *   window.__ovOpenMyPages()               "My pages" (open, edit, publish, share, analytics)
 *
 * Each returns a Promise that settles once: with the result, or `null` when the user closed the window without choosing.
 * Inputs are validated here (https only, clipped text, known keys) because they come from an iframe; nothing secret goes
 * through: no tokens, no keys, only plain data. Only one window of a kind is open at a time (a second request is refused
 * with a clear error instead of stacking). Closing the studio settles anything still pending with `null`.
 * Nothing here publishes a page or sends a message.
 */

const https = (v: unknown, max = 2048) => (typeof v === 'string' && /^https:\/\/[^\s"'<>()\\]+$/i.test(v) && v.length <= max ? v : '')
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const ID_RE = /^[A-Za-z0-9_-]{6,64}$/

export interface OpenVideoPagesInput { video?: unknown; campaignId?: unknown; prospectId?: unknown; masterPageId?: unknown; customers?: unknown; edit?: unknown }
export interface OpenVideoPagesRequest {
  video: { url: string; title: string; posterUrl: string | null; kind: 'video' | 'image'; studio: string } | null
  campaignId: string
  prospectId: string
  masterPageId: string
  /** Open the page `masterPageId` in the editor (instead of starting a new page from a design). Needs a valid id. */
  edit: boolean
  customers: Record<string, unknown>[]
}
export interface PickedVideoPage { id: string; url: string; published: boolean; title: string }

const MAX_CUSTOMERS = 200
const CUSTOMER_KEYS = ['id', 'firstName', 'lastName', 'company', 'email', 'website', 'jobTitle', 'city', 'industry', 'address', 'image', 'label'] as const

/** What the studio sent, made safe. Never throws: bad parts are dropped, and the window opens with what is valid. */
export function cleanVideoPagesRequest(input: OpenVideoPagesInput | null | undefined): OpenVideoPagesRequest {
  const i = (input && typeof input === 'object' ? input : {}) as OpenVideoPagesInput
  const v = (i.video && typeof i.video === 'object' ? i.video : null) as Record<string, unknown> | null
  const url = https(v?.url)
  const image = v?.kind === 'image' || v?.type === 'image'
  const video = url
    ? { url, title: text(v?.title ?? v?.name, 120) || (image ? 'My picture' : 'My video'), posterUrl: https(v?.posterUrl ?? v?.thumbnail_url) || null, kind: (image ? 'image' : 'video') as 'video' | 'image', studio: text(v?.studio, 40) || 'outreach' }
    : null
  const customers = (Array.isArray(i.customers) ? i.customers : []).slice(0, MAX_CUSTOMERS).flatMap((c) => {
    if (!c || typeof c !== 'object') return []
    const out: Record<string, unknown> = {}
    for (const k of CUSTOMER_KEYS) { const x = (c as Record<string, unknown>)[k]; if (typeof x === 'string' && x.trim()) out[k] = k === 'website' || k === 'image' ? (https(x) || text(x, 200)) : text(x, 200) }
    return Object.keys(out).length ? [out] : []
  })
  return {
    video,
    campaignId: ID_RE.test(String(i.campaignId || '')) ? String(i.campaignId) : '',
    prospectId: text(i.prospectId, 64),
    masterPageId: ID_RE.test(String(i.masterPageId || '')) ? String(i.masterPageId) : '',
    edit: i.edit === true && ID_RE.test(String(i.masterPageId || '')),
    customers,
  }
}

/** The page the window saved, in the shape the studio keeps: ids and links only. null when it is not a usable page. */
export function cleanPickedPage(p: unknown, origin: string): PickedVideoPage | null {
  const o = (p && typeof p === 'object' ? p : null) as { id?: unknown; url?: unknown; published?: unknown; page?: { title?: unknown } } | null
  if (!o || !ID_RE.test(String(o.id || ''))) return null
  const id = String(o.id)
  return { id, url: https(o.url) || `${origin.replace(/\/+$/, '')}/p/${id}`, published: o.published === true, title: text(o.page?.title, 120) }
}

export interface OpenPersonalizationInput { media?: unknown; title?: unknown; business?: unknown; prospectId?: unknown; campaignId?: unknown }
export interface OpenPersonalizationRequest {
  media: { url: string; mediaType: 'image' | 'video'; poster: string | null }
  title: string
  business: Record<string, string>
  prospectId: string
  campaignId: string
}
export interface PersonalizationOutput { images: string[]; videos: string[]; projectId: string }

const BUSINESS_KEYS = ['name', 'website', 'industry', 'city', 'phone', 'email', 'description', 'logoUrl'] as const

/** Throws a plain Error when there is nothing to personalize (a window with no media would open to a dead end). */
export function cleanPersonalizationRequest(input: OpenPersonalizationInput | null | undefined): OpenPersonalizationRequest {
  const i = (input && typeof input === 'object' ? input : {}) as OpenPersonalizationInput
  const m = (i.media && typeof i.media === 'object' ? i.media : {}) as Record<string, unknown>
  const url = https(m.url)
  if (!url) throw new Error('Choose or record a video or picture with a permanent https link first')
  const b = (i.business && typeof i.business === 'object' ? i.business : {}) as Record<string, unknown>
  const business: Record<string, string> = {}
  for (const k of BUSINESS_KEYS) { const x = b[k]; if (typeof x !== 'string' || !x.trim()) continue; const v = k === 'website' || k === 'logoUrl' ? https(x) : text(x, 300); if (v) business[k] = v }
  return { media: { url, mediaType: m.mediaType === 'image' ? 'image' : 'video', poster: https(m.poster) || null }, title: text(i.title, 120) || 'Video Outreach', business, prospectId: text(i.prospectId, 64), campaignId: ID_RE.test(String(i.campaignId || '')) ? String(i.campaignId) : '' }
}

/** Only https pictures and videos from a finished run, bounded. */
export function cleanPersonalizationOutput(completion: unknown): PersonalizationOutput {
  const c = (completion && typeof completion === 'object' ? completion : {}) as { outputs?: { images?: unknown; videos?: unknown }; projectId?: unknown }
  const list = (x: unknown) => (Array.isArray(x) ? x : []).map((u) => https(u)).filter(Boolean).slice(0, 40)
  return { images: list(c.outputs?.images), videos: list(c.outputs?.videos), projectId: ID_RE.test(String(c.projectId || '')) ? String(c.projectId) : '' }
}

/**
 * One window of a kind at a time. `open` settles with whatever `settle` is called with; a second `open` while one is
 * pending is refused. `dispose` settles the pending one with null (the studio went away) and refuses later opens.
 */
export function createModalGate<Req, Res>(mount: (req: Req, settle: (r: Res | null) => void) => void, unmount: () => void) {
  let pending: ((r: Res | null) => void) | null = null
  let disposed = false
  const settle = (r: Res | null) => { const p = pending; pending = null; if (p) { unmount(); p(r) } }
  return {
    open(req: Req): Promise<Res | null> {
      if (disposed) return Promise.reject(new Error('The studio was closed'))
      if (pending) return Promise.reject(new Error('That window is already open'))
      return new Promise<Res | null>((resolve) => { pending = resolve; mount(req, settle) })
    },
    isOpen: () => pending !== null,
    settle,
    dispose() { disposed = true; settle(null) },
  }
}

export interface OutreachModalApi {
  openVideoPages: (req: OpenVideoPagesRequest) => Promise<PickedVideoPage | null>
  openPersonalization: (req: OpenPersonalizationRequest) => Promise<PersonalizationOutput | null>
  openMyPages: () => void
}

/** Put the hooks on the host window; returns a function that removes them (and nothing else on the window). */
export function installOutreachModalHooks(win: any, api: OutreachModalApi): () => void {
  win.__ovOpenVideoPages = (input: OpenVideoPagesInput) => api.openVideoPages(cleanVideoPagesRequest(input))
  win.__ovOpenPersonalization = async (input: OpenPersonalizationInput) => api.openPersonalization(cleanPersonalizationRequest(input))
  win.__ovOpenMyPages = () => api.openMyPages()
  return () => { delete win.__ovOpenVideoPages; delete win.__ovOpenPersonalization; delete win.__ovOpenMyPages }
}
