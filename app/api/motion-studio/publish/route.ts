import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { sanitizeName } from '@/src/server/motionCapture'
import { buildForm, checkAccount, parsePlatforms, submitUpload, UploadPostError, validatePublish, YOUTUBE_PRIVACY, type PublishRequest } from '@/src/server/uploadPost'
import { rateLimit, rateLimit429 } from '../../../../lib/rateLimit'
import { requireMotionStudioUser } from '../lib/auth'
import { loadPublishAccount } from '../lib/publishAccount'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** A film larger than this is not sent from here (the function moves the bytes). */
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024

/** Only a film this account stored in its own media folder may be posted (never an address someone else chose). */
export function ownVideoUrl(url: string, userId: string, supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''): boolean {
  if (!supabaseUrl) return false
  const prefix = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/uploads/smartvideo/${sanitizeName(userId)}/motion-media/`
  return url.startsWith(prefix) && !url.slice(prefix.length).includes('..') && /\.mp4$/i.test(url)
}

/**
 * POST /api/motion-studio/publish  { videoUrl, title, description?, platforms[], scheduledDate?, timezone?, youtubePrivacy?, aiGenerated?, confirmed: true | dryRun: true }
 *   → { state: 'accepted' | 'unknown', requestId }  (a dry run → { dryRun, ok, authOk, missingPlatforms, form }, nothing uploaded)
 *
 * Publishes a finished film with the account's own Upload-Post key (upstream publish/upload_post.py). Nothing is sent
 * unless the person confirmed the caption and platforms in the app (`confirmed: true`); an unclear outcome is reported
 * as `unknown` with its request id and is never sent again.
 */
export async function POST(req: NextRequest) {
  const user = await requireMotionStudioUser(req)
  if (!user.ok) return user.response
  let body: Record<string, unknown> = {}
  try {
    body = (await req.json()) ?? {}
  } catch {
    // validated below
  }
  const dryRun = body.dryRun === true
  if (!dryRun && body.confirmed !== true) return NextResponse.json({ error: 'Confirm the caption and platforms first', code: 'NOT_CONFIRMED' }, { status: 400 })
  const videoUrl = typeof body.videoUrl === 'string' ? body.videoUrl : ''
  if (!ownVideoUrl(videoUrl, user.userId)) return NextResponse.json({ error: 'Render and save the film first', code: 'BAD_VIDEO' }, { status: 400 })

  const limit = rateLimit(`motion-studio-publish:${user.userId}`, { windowMs: 60 * 60_000, max: 10 })
  if (!limit.allowed) return rateLimit429(limit.retryAfterMs)

  const acc = await loadPublishAccount(user.userId).catch(() => null)
  if (!acc) return NextResponse.json({ error: 'Add your Upload-Post key first', code: 'NO_ACCOUNT' }, { status: 400 })

  const request: PublishRequest = {
    user: acc.user,
    title: typeof body.title === 'string' ? body.title.trim().slice(0, 2200) : '',
    description: typeof body.description === 'string' ? body.description.trim().slice(0, 5000) : undefined,
    platforms: parsePlatforms(body.platforms),
    scheduledDate: typeof body.scheduledDate === 'string' && body.scheduledDate ? body.scheduledDate : undefined,
    timezone: typeof body.timezone === 'string' && /^[\w/+-]{1,64}$/.test(body.timezone) ? body.timezone : undefined,
    youtubePrivacy: (YOUTUBE_PRIVACY as readonly string[]).includes(String(body.youtubePrivacy)) ? (body.youtubePrivacy as PublishRequest['youtubePrivacy']) : 'private',
    aiGenerated: body.aiGenerated !== false,
    requestId: randomUUID(),
  }
  const issues = validatePublish(request)
  if (issues.length) return NextResponse.json({ error: issues.join(' '), code: 'BAD_POST' }, { status: 400 })

  // Dry run (upstream --dry-run): check the key, the profile and which chosen platforms are connected, and show the
  // fields that would be sent. Nothing is uploaded.
  if (dryRun) {
    let authOk = false
    let authError: string | null = null
    let connected: string[] = []
    try {
      connected = (await checkAccount(fetch, acc.key, acc.user)).connected
      authOk = true
    } catch (err) {
      authError = err instanceof Error ? err.message : String(err)
    }
    const missing = request.platforms.filter((p) => !connected.includes(p))
    return NextResponse.json({
      dryRun: true,
      ok: authOk && missing.length === 0,
      authOk,
      authError,
      user: acc.user,
      platforms: request.platforms,
      connectedPlatforms: connected,
      missingPlatforms: missing,
      form: buildForm(request).filter(([k]) => k !== 'request_id'),
    })
  }

  let video: Blob
  try {
    const res = await fetch(videoUrl, { signal: AbortSignal.timeout(20_000) })
    if (!res.ok) throw new Error(`film answered ${res.status}`)
    const bytes = await res.arrayBuffer()
    if (!bytes.byteLength || bytes.byteLength > MAX_VIDEO_BYTES) return NextResponse.json({ error: 'The film is too large to post from here', code: 'VIDEO_TOO_LARGE' }, { status: 400 })
    video = new Blob([bytes], { type: 'video/mp4' })
  } catch {
    return NextResponse.json({ error: 'The saved film could not be read', code: 'VIDEO_UNREADABLE' }, { status: 502 })
  }

  try {
    return NextResponse.json(await submitUpload(fetch, acc.key, request, video))
  } catch (err) {
    if (err instanceof UploadPostError) return NextResponse.json({ error: err.message, code: err.kind === 'auth' ? 'UPLOAD_POST_AUTH' : 'UPLOAD_POST_REFUSED' }, { status: 400 })
    return NextResponse.json({ state: 'unknown', requestId: request.requestId, reason: 'the upload did not finish cleanly' })
  }
}
