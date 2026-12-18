/**
 * Publishing a finished film to social platforms through Upload-Post (upload-post.com), ported from upstream
 * video-shotcraft `publish/upload_post.py` (references/publish-upload-post.md). Each account uses its own Upload-Post
 * key and profile (the app is bring-your-own-key). Posting is public and hard to undo: the caller always shows the
 * caption and platforms and waits for the person to confirm, and an upload whose outcome is unclear is never sent
 * again, only looked up by its request id.
 */
export const UPLOAD_POST_API = 'https://api.upload-post.com'

export const VIDEO_PLATFORMS = ['tiktok', 'instagram', 'youtube', 'linkedin', 'facebook', 'x', 'threads', 'pinterest', 'bluesky'] as const
export type Platform = (typeof VIDEO_PLATFORMS)[number]
const ALIASES: Record<string, Platform> = { twitter: 'x', reels: 'instagram', shorts: 'youtube' }
export const YOUTUBE_PRIVACY = ['private', 'unlisted', 'public'] as const
const TITLE_MAX: Partial<Record<Platform, number>> = { youtube: 100, tiktok: 2200 }
/** Refused before the upload was accepted: safe to call a failure. Anything else after sending is "unknown". */
const DEFINITIVE_REJECTIONS = new Set([400, 401, 403, 422])

export class UploadPostError extends Error {
  constructor(message: string, readonly kind: 'auth' | 'validation' | 'quota' | 'forbidden' | 'http', readonly status?: number) {
    super(message)
  }
}

const kindOf = (status: number): UploadPostError['kind'] =>
  status === 401 ? 'auth' : status === 400 || status === 422 ? 'validation' : status === 429 ? 'quota' : status === 403 ? 'forbidden' : 'http'

/** Platform names → the API's, de-duplicated, unknown ones dropped. */
export function parsePlatforms(raw: unknown): Platform[] {
  const out: Platform[] = []
  for (const p of Array.isArray(raw) ? raw : []) {
    const k = String(p).trim().toLowerCase()
    const name = (ALIASES[k] ?? k) as Platform
    if ((VIDEO_PLATFORMS as readonly string[]).includes(name) && !out.includes(name)) out.push(name)
  }
  return out
}

export interface PublishRequest {
  user: string
  title: string
  description?: string
  platforms: Platform[]
  /** ISO date-time in the future, with its time zone, for a scheduled post. */
  scheduledDate?: string
  timezone?: string
  youtubePrivacy?: (typeof YOUTUBE_PRIVACY)[number]
  aiGenerated?: boolean
  requestId: string
}

/** Problems that stop a post before anything is sent. */
export function validatePublish(r: PublishRequest, now = Date.now()): string[] {
  const issues: string[] = []
  if (!r.platforms.length) issues.push('Choose at least one platform.')
  if (!r.title.trim()) issues.push('Give the post a title.')
  for (const p of r.platforms) {
    const max = TITLE_MAX[p]
    if (max && r.title.length > max) issues.push(`The title is longer than ${p} allows (${max} characters).`)
  }
  if (r.platforms.includes('pinterest')) issues.push('Pinterest needs a board; publish there from Upload-Post directly.')
  if (r.scheduledDate) {
    const t = Date.parse(r.scheduledDate)
    if (!Number.isFinite(t)) issues.push('The schedule date is not a date.')
    else if (t <= now + 60_000) issues.push('The schedule date must be in the future.')
  }
  return issues
}

/** The form fields of an upload (upstream build_form), the video file excepted. */
export function buildForm(r: PublishRequest): Array<[string, string]> {
  const form: Array<[string, string]> = [['user', r.user], ['title', r.title], ['request_id', r.requestId], ['async_upload', 'true']]
  for (const p of r.platforms) form.push(['platform[]', p])
  if (r.description) form.push(['description', r.description])
  if (r.scheduledDate) {
    form.push(['scheduled_date', r.scheduledDate])
    if (r.timezone) form.push(['timezone', r.timezone])
  }
  if (r.aiGenerated) form.push(['is_ai_generated', 'true'])
  if (r.platforms.includes('youtube')) form.push(['privacyStatus', r.youtubePrivacy ?? 'private'])
  return form
}

type Fetch = typeof fetch

async function call(f: Fetch, key: string, path: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<{ status: number; data: Record<string, unknown> }> {
  const res = await f(`${UPLOAD_POST_API}${path}`, { ...init, headers: { Authorization: `Apikey ${key}`, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(init.timeoutMs ?? 20_000) })
  let data: Record<string, unknown>
  try {
    const parsed = await res.json()
    data = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : { data: parsed }
  } catch {
    data = { _invalid: true }
  }
  return { status: res.status, data }
}

const message = (data: Record<string, unknown>) => String(data.message ?? data.error ?? 'Upload-Post refused the request')

/** Check a key and profile, and list the platforms connected to that profile (upstream check_account). */
export async function checkAccount(f: Fetch, key: string, user: string): Promise<{ plan: string | null; connected: Platform[] }> {
  const me = await call(f, key, '/api/uploadposts/me')
  if (me.status >= 400) throw new UploadPostError(message(me.data), kindOf(me.status), me.status)
  const prof = await call(f, key, `/api/uploadposts/users/${encodeURIComponent(user)}`)
  if (prof.status >= 400) throw new UploadPostError(prof.status === 404 ? `No Upload-Post profile named "${user}"` : message(prof.data), prof.status === 404 ? 'validation' : kindOf(prof.status), prof.status)
  const profile = (prof.data.profile as Record<string, unknown> | undefined) ?? prof.data
  const accounts = (profile.social_accounts as Record<string, unknown> | undefined) ?? {}
  const connected = parsePlatforms(Object.entries(accounts).filter(([, v]) => Boolean(v)).map(([k]) => k)).sort()
  return { plan: typeof me.data.plan === 'string' ? me.data.plan : null, connected }
}

export type SubmitOutcome = { state: 'accepted'; requestId: string } | { state: 'unknown'; requestId: string; reason: string }

/**
 * Send the upload (upstream submit_upload). A definitive refusal (400/401/403/422) throws; anything else unclear after
 * sending (a network error, a 5xx, an empty body) comes back as `unknown`: the post may already be publishing, so it is
 * never sent again, only looked up by `requestId`.
 */
export async function submitUpload(f: Fetch, key: string, r: PublishRequest, video: Blob, filename = 'film.mp4'): Promise<SubmitOutcome> {
  const form = new FormData()
  for (const [k, v] of buildForm(r)) form.append(k, v)
  form.append('video', video, filename)
  let res: { status: number; data: Record<string, unknown> }
  try {
    res = await call(f, key, '/api/upload', { method: 'POST', body: form, headers: { 'Idempotency-Key': r.requestId }, timeoutMs: 60_000 })
  } catch (err) {
    return { state: 'unknown', requestId: r.requestId, reason: `network error: ${err instanceof Error ? err.message : String(err)}` }
  }
  if (DEFINITIVE_REJECTIONS.has(res.status)) throw new UploadPostError(message(res.data), kindOf(res.status), res.status)
  if (res.status >= 400 || res.data._invalid) return { state: 'unknown', requestId: r.requestId, reason: `HTTP ${res.status}` }
  return { state: 'accepted', requestId: r.requestId }
}

export interface PlatformResult { platform: string; status: string; url: string | null; error: string | null; note: string | null }

/** Per-platform results in one shape (upstream summarize_results). */
export function summarizeResults(status: Record<string, unknown>): PlatformResult[] {
  let raw = status.results as unknown
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) raw = Object.entries(raw as Record<string, Record<string, unknown>>).map(([platform, r]) => ({ platform, ...r }))
  return (Array.isArray(raw) ? raw : []).map((r: Record<string, unknown>) => {
    const state = r.skipped ? 'skipped' : typeof r.status === 'string' ? r.status : r.success ? 'completed' : 'failed'
    const platform = String(r.platform ?? '')
    const postId = (r.platform_post_id ?? r.video_id) as string | undefined
    const rawUrl = (r.post_url ?? r.url) as string | undefined
    let url = rawUrl && /^https?:\/\//.test(String(rawUrl)) ? String(rawUrl) : null
    if (!url && platform === 'youtube' && postId) url = `https://www.youtube.com/watch?v=${postId}`
    return { platform, status: state, url, note: rawUrl && !url ? String(rawUrl) : null, error: state !== 'completed' ? String(r.error_message ?? r.error ?? '') || null : null }
  })
}

/** Where an upload stands: pending / in_progress / completed / failed / not_found, with per-platform results. */
export async function uploadStatus(f: Fetch, key: string, requestId: string): Promise<{ status: string; completed: number; total: number | null; results: PlatformResult[] }> {
  const res = await call(f, key, `/api/uploadposts/status?${new URLSearchParams({ request_id: requestId })}`)
  if (res.status === 404) return { status: 'not_found', completed: 0, total: null, results: [] }
  if (res.status >= 400) throw new UploadPostError(message(res.data), kindOf(res.status), res.status)
  return { status: String(res.data.status ?? 'unknown'), completed: Number(res.data.completed ?? 0), total: typeof res.data.total === 'number' ? res.data.total : null, results: summarizeResults(res.data) }
}
