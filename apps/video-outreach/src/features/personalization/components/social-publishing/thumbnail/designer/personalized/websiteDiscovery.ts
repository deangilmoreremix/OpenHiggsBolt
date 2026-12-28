/**
 * Finds a business's own pictures on its website, for the designer's "Find pictures" section.
 *
 * It uses the discovery service the Personalization Hub and Video Outreach already use (`/api/personalization/discover-assets`,
 * the Business Asset Finder, quick depth): same endpoint, same job statuses, same owner-scoped jobs. The server does the fetching
 * (it is the part that guards against requests to private addresses); this file only starts the job, follows it and tidies the
 * answer. Nothing here spends credits and no second backend is involved.
 */
// @ts-expect-error plain JS module
import { createResearchClient as createResearchClientJs } from '../../../../../../../lib/outreach/research/client.js'

/** The shape of the shared research client (a plain JS module, `apps/video-outreach/src/lib/outreach/research/client.js`) as this file uses it. */
export interface ResearchClient {
  start(o: { website: string; depth?: 'quick' | 'deep'; maxPages?: number; jobId?: string; signal?: AbortSignal }): Promise<{ ok: boolean; status?: number; error?: string; jobId: string; immediate: any }>
  cancel(jobId: string): Promise<unknown>
  follow(jobId: string, o?: { signal?: AbortSignal; onUpdate?: (u: { status: string; pagesCrawled: number }) => void }): Promise<{ state: 'complete' | 'failed' | 'cancelled' | 'resumable'; body?: any; error?: string }>
}
export const createResearchClient = (deps: { fetchImpl?: typeof fetch; sleep?: (ms: number) => Promise<void> } = {}): ResearchClient => (createResearchClientJs as unknown as (d: typeof deps) => ResearchClient)(deps)

export const EXPIRED_MESSAGE = 'Your session expired. Sign in again, then search again.'

export type PictureKind = 'logo' | 'product' | 'reference' | 'other'
export interface FoundPicture { url: string; kind: PictureKind }

/** The longest website address accepted (the Hub caps it too). */
export const MAX_URL_LENGTH = 2048

/** The most pictures kept from one search, so the grid stays usable. */
export const MAX_PICTURES = 60

/** The finder's categories -> the four groups the designer lists. A picture the finder judged irrelevant is never offered. */
const KIND_FOR_CATEGORY: Record<string, PictureKind> = {
  logo: 'logo', product: 'product', service: 'product', completed_work: 'product',
  storefront: 'reference', office: 'reference', brand: 'reference', branded_vehicle: 'reference', team: 'other', person: 'other',
}

export class DiscoveryError extends Error {
  constructor(message: string) { super(message); this.name = 'DiscoveryError' }
}

export interface DiscoveryDeps { client?: ResearchClient }

/** A website address typed by a person: add https:// when missing and refuse anything that is not a web address. */
export function normalizeSiteUrl(raw: string): string | null {
  const text = (raw || '').trim()
  if (!text || text.length > MAX_URL_LENGTH || /\s/.test(text)) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    if (url.username || url.password) return null
    if (!url.hostname.includes('.')) return null
    // A person types a business's domain name. Numeric and bracketed addresses are never that (the server is the real guard).
    if (/^\[/.test(url.hostname) || /^\d{1,3}(\.\d{1,3}){3}$/.test(url.hostname)) return null
    return url.toString()
  } catch {
    return null
  }
}

const webUrl = (v: unknown): string => { try { const u = new URL(String(v).trim()); return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '' } catch { return '' } }

/** The finder's asset list -> one list of pictures: each address once, a logo staying a logo, irrelevant ones dropped, best first as the finder ordered them. */
export function picturesFromAssets(assets: unknown): FoundPicture[] {
  const list = Array.isArray(assets) ? assets : []
  const seen = new Set<string>()
  const out: FoundPicture[] = []
  for (const a of list) {
    if (!a || typeof a !== 'object') continue
    const asset = a as Record<string, unknown>
    if (asset.rejected === true || asset.category === 'irrelevant') continue
    const url = webUrl(asset.sourceUrl) || webUrl(asset.url)
    if (!url || seen.has(url)) continue
    seen.add(url)
    out.push({ url, kind: asset.isSiteLogo === true ? 'logo' : KIND_FOR_CATEGORY[String(asset.category)] ?? 'other' })
    if (out.length >= MAX_PICTURES) break
  }
  return out
}

/**
 * Starts a quick discovery job for `siteUrl` and waits for it. Resolves with the pictures found (possibly none).
 * Rejects with a DiscoveryError whose message is fit to show. Aborting stops the job on the server, best effort.
 */
export async function discoverWebsitePictures(
  siteUrl: string,
  options: { signal?: AbortSignal; onStatus?: (message: string) => void } & DiscoveryDeps = {},
): Promise<FoundPicture[]> {
  const { signal, onStatus } = options
  const client = options.client ?? createResearchClient()
  const url = normalizeSiteUrl(siteUrl)
  if (!url) throw new DiscoveryError('Enter the business website, like nairdental.com.')

  onStatus?.(`Looking at ${new URL(url).hostname}…`)
  const started = await client.start({ website: url, depth: 'quick', signal })
  if (!started.ok) {
    if (started.error === 'cancelled' || signal?.aborted) throw new DiscoveryError('Search cancelled.')
    if (started.status === 401) throw new DiscoveryError(EXPIRED_MESSAGE)
    if (started.status === 0) throw new DiscoveryError('The search service could not be reached. Try again in a moment.')
    if (started.status === 429 || started.status === 503) throw new DiscoveryError('The search service is busy. Try again in a moment.')
    throw new DiscoveryError(String(started.error || 'That website could not be searched.').slice(0, 200))
  }

  let body: any = started.immediate
  if (!body) {
    const cancel = () => { if (started.jobId) void Promise.resolve(client.cancel(started.jobId)).catch(() => undefined) }
    signal?.addEventListener('abort', cancel, { once: true })
    let done: any
    try {
      done = await client.follow(started.jobId, { signal, onUpdate: (u: { pagesCrawled: number }) => onStatus?.(u.pagesCrawled ? `Searching… ${u.pagesCrawled} pages` : 'Searching…') })
    } finally { signal?.removeEventListener('abort', cancel) }
    if (done.state === 'cancelled' || signal?.aborted) throw new DiscoveryError('Search cancelled.')
    if (done.state === 'resumable') throw new DiscoveryError('The search took too long. The site may be slow: try again.')
    // A failed job can still hold pictures the first pass found (one page not loading, for example): keep what it found.
    const salvaged = picturesFromAssets(done.body?.result?.discoveredAssets ?? done.body?.discoveredAssets)
    if (done.state === 'failed') {
      if (salvaged.length) return salvaged
      throw new DiscoveryError(done.error ? `Nothing could be found: ${String(done.error).slice(0, 140)}` : 'Nothing could be found on that website.')
    }
    body = done.body
  }
  return picturesFromAssets(body?.result?.discoveredAssets ?? body?.discoveredAssets)
}
