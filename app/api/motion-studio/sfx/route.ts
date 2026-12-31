import { NextRequest, NextResponse } from 'next/server'
import { sanitizeName } from '@/src/server/motionCapture'
import { FREESOUND_DISABLED_MESSAGE, FREESOUND_UA, isFreesoundCommercialEnabled, keepResults, licenseAllowed, parseDetail, parseSearch, searchUrl, type LicensePolicy } from '@/src/server/freesound'
import { rateLimit, rateLimit429 } from '../../../../lib/rateLimit'
import { requireMotionStudioUser } from '../lib/auth'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** The app's public media bucket (it takes audio/mpeg). */
const MEDIA_BUCKET = 'uploads'
/** A preview larger than this is skipped. */
export const MAX_SOUND_BYTES = 5 * 1024 * 1024

const timeout = (ms: number) => AbortSignal.timeout(ms)

/** Fetch a freesound.org page; anything that lands elsewhere or is not HTML is refused. */
async function freesoundPage(url: string): Promise<{ html: string; finalUrl: string }> {
  const res = await fetch(url, { headers: { 'User-Agent': FREESOUND_UA }, signal: timeout(8_000), cache: 'no-store', redirect: 'follow' })
  if (!res.ok) throw new Error(`Freesound answered ${res.status}`)
  if (new URL(res.url || url).hostname !== 'freesound.org' || !(res.headers.get('content-type') ?? '').startsWith('text/html')) throw new Error('Expected a Freesound page')
  return { html: await res.text(), finalUrl: res.url || url }
}

/**
 * POST /api/motion-studio/sfx  { query, maxDuration?, license?: 'cc0'|'by', pick? }
 *   → { sound: { id, title, author, pageUrl, license, licenseUrl, url, durationSec, query, pick } | null }
 *
 * One sound effect from Freesound for a film cue (upstream sfx-sourcing): the `pick`-th result of a search of
 * freesound.org's own pages for the words, kept to CC0 (or CC BY with `license: 'by'`), its licence confirmed on
 * the sound's page, and its HQ preview copied into the caller's folder of the media bucket (a copy made earlier
 * is reused). `sound: null` means the search found nothing usable.
 */
export async function POST(req: NextRequest) {
  const user = await requireMotionStudioUser(req)
  if (!user.ok) return user.response
  // No request to Freesound unless the commercial switch is on; say so plainly instead of returning nothing.
  if (!isFreesoundCommercialEnabled()) return NextResponse.json({ error: FREESOUND_DISABLED_MESSAGE, code: 'FREESOUND_DISABLED' }, { status: 403 })

  let query = ''
  let pick = 0
  let maxDuration = 3
  let policy: LicensePolicy = 'cc0'
  try {
    const body = await req.json()
    query = typeof body?.query === 'string' ? body.query.trim().replace(/\s+/g, ' ') : ''
    pick = Number.isInteger(body?.pick) ? Math.min(9, Math.max(0, body.pick)) : 0
    if (typeof body?.maxDuration === 'number' && Number.isFinite(body.maxDuration)) maxDuration = Math.min(10, Math.max(0.2, body.maxDuration))
    if (body?.license === 'by') policy = 'by'
  } catch {
    // fall through to validation
  }
  if (!/^[\p{L}\p{N}][\p{L}\p{N} &'-]{1,59}$/u.test(query)) return NextResponse.json({ error: 'Give two to sixty letters of search words', code: 'BAD_QUERY' }, { status: 400 })

  const limit = rateLimit(`motion-studio-sfx:${user.userId}`, { windowMs: 10 * 60_000, max: 60 })
  if (!limit.allowed) return rateLimit429(limit.retryAfterMs)

  let chosen
  try {
    const { html } = await freesoundPage(searchUrl(query, policy, maxDuration))
    chosen = keepResults(parseSearch(html), policy, maxDuration)[pick]
    if (!chosen) return NextResponse.json({ sound: null })
  } catch (err) {
    console.warn('[motion-studio/sfx] search failed', err instanceof Error ? err.message : String(err))
    return NextResponse.json({ error: 'The Freesound search did not answer', code: 'SFX_SEARCH_FAILED' }, { status: 502 })
  }

  let detail
  try {
    const page = await freesoundPage(`https://freesound.org/s/${chosen.id}/`)
    detail = parseDetail(page.html, chosen.id, page.finalUrl)
  } catch (err) {
    console.warn('[motion-studio/sfx] sound page failed', err instanceof Error ? err.message : String(err))
    return NextResponse.json({ error: 'The Freesound sound page did not answer', code: 'SFX_SEARCH_FAILED' }, { status: 502 })
  }
  // The licence on the sound's own page decides, not the search label.
  if (!licenseAllowed(detail.license, policy)) return NextResponse.json({ sound: null })

  const dir = `smartvideo/${sanitizeName(user.userId)}/motion-sfx`
  const name = `fs-${detail.id}.mp3`
  try {
    const { createServerClient } = await import('@/lib/supabase')
    const bucket = createServerClient().storage.from(MEDIA_BUCKET)
    const { data: listed } = await bucket.list(dir, { search: name, limit: 1 })
    if (!listed?.some((o: { name: string }) => o.name === name)) {
      const file = await fetch(detail.previewUrl, { headers: { 'User-Agent': FREESOUND_UA }, signal: timeout(10_000) })
      if (!file.ok) throw new Error(`preview download answered ${file.status}`)
      if (new URL(file.url || detail.previewUrl).hostname !== 'cdn.freesound.org') throw new Error('preview left cdn.freesound.org')
      const bytes = Buffer.from(await file.arrayBuffer())
      if (bytes.length === 0 || bytes.length > MAX_SOUND_BYTES) return NextResponse.json({ sound: null })
      const { error } = await bucket.upload(`${dir}/${name}`, bytes, { contentType: 'audio/mpeg', upsert: true })
      if (error) throw new Error(error.message)
    }
    return NextResponse.json({
      sound: {
        id: `fs:${detail.id}`,
        title: detail.title,
        author: detail.author,
        pageUrl: detail.pageUrl,
        license: detail.license,
        licenseUrl: detail.licenseUrl,
        url: bucket.getPublicUrl(`${dir}/${name}`).data.publicUrl,
        durationSec: detail.durationSec,
        query,
        pick,
      },
    })
  } catch (err) {
    console.warn('[motion-studio/sfx] copy failed', err instanceof Error ? err.message : String(err))
    return NextResponse.json({ error: 'The sound could not be saved', code: 'SFX_STORAGE_FAILED' }, { status: 503 })
  }
}
