import { NextRequest, NextResponse } from 'next/server'
import { sanitizeName } from '@/src/server/motionCapture'
import { rateLimit, rateLimit429 } from '../../../../lib/rateLimit'
import { requireMotionStudioUser } from '../lib/auth'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** The app's public media bucket (it takes video); attached films already live there. */
const MEDIA_BUCKET = 'uploads'
const PEXELS_SEARCH = 'https://api.pexels.com/videos/search'
/** Clips this long make a 2–3 s cutaway with room to start past a fade-in. */
const MIN_SEC = 4
const MAX_SEC = 20
/** A clip larger than this is skipped (a function can only move so much in its time). */
export const MAX_CLIP_BYTES = 25 * 1024 * 1024
const ORIENTATIONS = ['landscape', 'portrait', 'square'] as const
type Orientation = (typeof ORIENTATIONS)[number]

export interface PexelsVideoFile { id?: number; quality?: string | null; file_type?: string; width?: number; height?: number; link?: string }
export interface PexelsVideo { id: number; url?: string; image?: string; duration?: number; user?: { name?: string; url?: string }; video_files?: PexelsVideoFile[] }

/** The mp4 file of a video closest to `targetW` wide (never under 640), or none. */
export function bestFile(v: PexelsVideo, targetW: number): PexelsVideoFile | undefined {
  return (v.video_files ?? [])
    .filter((f) => f.file_type === 'video/mp4' && typeof f.link === 'string' && /^https:\/\//.test(f.link) && (f.width ?? 0) >= 640)
    .sort((a, b) => Math.abs((a.width ?? 0) - targetW) - Math.abs((b.width ?? 0) - targetW))[0]
}

/** Search results that make a usable cutaway: 4–20 s long with an mp4 of a usable size. */
export const suitable = (videos: PexelsVideo[], targetW: number): Array<{ v: PexelsVideo; f: PexelsVideoFile }> =>
  videos
    .filter((v) => typeof v.id === 'number' && (v.duration ?? 0) >= MIN_SEC && (v.duration ?? 0) <= MAX_SEC)
    .map((v) => ({ v, f: bestFile(v, targetW) }))
    .filter((x): x is { v: PexelsVideo; f: PexelsVideoFile } => Boolean(x.f))

const timeout = (ms: number) => AbortSignal.timeout(ms)

/**
 * POST /api/motion-studio/broll  { query, pick?, orientation? }
 *   → { clip: { query, pick, url, poster, durationSec, pexelsId, credit } | null }
 *
 * A stock B-roll clip for Motion Director: the `pick`-th suitable Pexels result for the search words,
 * found with the app's own key (PEXELS_API_KEY) and copied into the caller's folder of the media bucket,
 * so the player, the in-browser MP4 export and the downloaded Remotion project all read one CORS-safe
 * address. A copy made earlier is reused. `clip: null` means the search found nothing suitable.
 */
export async function POST(req: NextRequest) {
  const user = await requireMotionStudioUser(req)
  if (!user.ok) return user.response

  let query = ''
  let pick = 0
  let orientation: Orientation = 'landscape'
  try {
    const body = await req.json()
    query = typeof body?.query === 'string' ? body.query.trim().replace(/\s+/g, ' ') : ''
    pick = Number.isInteger(body?.pick) ? Math.min(9, Math.max(0, body.pick)) : 0
    if (ORIENTATIONS.includes(body?.orientation)) orientation = body.orientation
  } catch {
    // fall through to validation
  }
  if (!/^[\p{L}\p{N}][\p{L}\p{N} &'-]{1,59}$/u.test(query)) return NextResponse.json({ error: 'Give two to sixty letters of search words', code: 'BAD_QUERY' }, { status: 400 })

  const limit = rateLimit(`motion-studio-broll:${user.userId}`, { windowMs: 10 * 60_000, max: 60 })
  if (!limit.allowed) return rateLimit429(limit.retryAfterMs)

  const key = process.env.PEXELS_API_KEY
  if (!key) return NextResponse.json({ error: 'Stock footage is not set up on this site', code: 'BROLL_UNAVAILABLE' }, { status: 503 })

  const targetW = orientation === 'landscape' ? 1280 : 720
  let found: Array<{ v: PexelsVideo; f: PexelsVideoFile }>
  try {
    const url = `${PEXELS_SEARCH}?${new URLSearchParams({ query, orientation, per_page: '15', size: 'medium' })}`
    const res = await fetch(url, { headers: { Authorization: key }, signal: timeout(6_000), cache: 'no-store' })
    if (!res.ok) throw new Error(`Pexels answered ${res.status}`)
    const data = (await res.json()) as { videos?: PexelsVideo[] }
    found = suitable(Array.isArray(data?.videos) ? data.videos : [], targetW)
  } catch (err) {
    console.warn('[motion-studio/broll] search failed', err instanceof Error ? err.message : String(err))
    return NextResponse.json({ error: 'The stock footage search did not answer', code: 'BROLL_SEARCH_FAILED' }, { status: 502 })
  }
  const chosen = found[pick]
  if (!chosen) return NextResponse.json({ clip: null })

  const dir = `smartvideo/${sanitizeName(user.userId)}/motion-broll`
  const name = `pexels-${chosen.v.id}-${chosen.f.width ?? 0}.mp4`
  try {
    const { createServerClient } = await import('@/lib/supabase')
    const bucket = createServerClient().storage.from(MEDIA_BUCKET)
    const { data: listed } = await bucket.list(dir, { search: name, limit: 1 })
    if (!listed?.some((o: { name: string }) => o.name === name)) {
      const file = await fetch(chosen.f.link as string, { signal: timeout(15_000) })
      if (!file.ok) throw new Error(`clip download answered ${file.status}`)
      const declared = Number(file.headers.get('content-length'))
      if (Number.isFinite(declared) && declared > MAX_CLIP_BYTES) return NextResponse.json({ clip: null })
      const bytes = Buffer.from(await file.arrayBuffer())
      if (bytes.length > MAX_CLIP_BYTES) return NextResponse.json({ clip: null })
      const { error } = await bucket.upload(`${dir}/${name}`, bytes, { contentType: 'video/mp4', upsert: true })
      if (error) throw new Error(error.message)
    }
    return NextResponse.json({
      clip: {
        query,
        pick,
        url: bucket.getPublicUrl(`${dir}/${name}`).data.publicUrl,
        poster: typeof chosen.v.image === 'string' && /^https:\/\//.test(chosen.v.image) ? chosen.v.image : '',
        durationSec: chosen.v.duration ?? MIN_SEC,
        pexelsId: chosen.v.id,
        credit: { author: chosen.v.user?.name ?? '', pexelsUrl: typeof chosen.v.url === 'string' ? chosen.v.url : 'https://www.pexels.com' },
      },
    })
  } catch (err) {
    console.warn('[motion-studio/broll] copy failed', err instanceof Error ? err.message : String(err))
    return NextResponse.json({ error: 'The stock clip could not be saved', code: 'BROLL_STORAGE_FAILED' }, { status: 503 })
  }
}
