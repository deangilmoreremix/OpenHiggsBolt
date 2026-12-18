import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { rateLimit, rateLimit429 } from '../../../../lib/rateLimit'
import { getOpenAiKeyForUser } from '@/src/lib/openaiKeyServer'
import { CAPTURE_BUCKET, type CaptureStorage } from '@/src/server/motionCapture'
import { startDirectorJob } from '@/src/server/motionDirectorJobs'
import { SLOW_DIRECTOR_MODES, directorModelAllowed, directorModelUsed, runDirectorMode } from '../lib/directorModes'
import type { DirectorReply } from '../lib/directorReply'
import { requireMotionStudioUser } from '../lib/auth'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

/**
 * POST /api/motion-studio/director — every director mode (see `runDirectorMode` in `../lib/directorModes.ts`).
 *
 * On the host a web request is cut off after about 30 s, and the slow modes (the storyboard, shot adaptation, the reviews)
 * take 25–46 s. There they run as a background job: this answers `202 { jobId }` and the client polls
 * `/api/motion-studio/director/status`. Everywhere else, and for the quick modes, the answer comes in this request.
 */
const INTERNAL_FUNCTION_SECRET = process.env.INTERNAL_FUNCTION_SECRET || ''
const backgroundEnabled = () => (process.env.NETLIFY === 'true' || process.env.NODE_ENV === 'production') && Boolean(INTERNAL_FUNCTION_SECRET)

async function jobStorage(): Promise<CaptureStorage> {
  const { createServerClient } = await import('@/lib/supabase')
  return createServerClient().storage.from(CAPTURE_BUCKET) as unknown as CaptureStorage
}

function toResponse(r: DirectorReply): NextResponse {
  const retryAfterMs = (r.body as { retryAfterMs?: number } | null)?.retryAfterMs
  const res = NextResponse.json(r.body, { status: r.status, ...(retryAfterMs ? { headers: { 'Retry-After': String(Math.ceil(retryAfterMs / 1000)) } } : {}) })
  const model = directorModelUsed()
  if (model) res.headers.set('x-director-model', model)
  return res
}

export async function POST(req: NextRequest) {
  const user = await requireMotionStudioUser(req)
  if (!user.ok) return user.response

  const limit = rateLimit(`motion-studio-director:${user.userId}`, { windowMs: 60_000, max: 12 })
  if (!limit.allowed) return rateLimit429(limit.retryAfterMs)

  if (!directorModelAllowed()) {
    return NextResponse.json({ error: 'Director model is not allowed', code: 'MODEL_NOT_ALLOWED' }, { status: 500 })
  }
  // BYOK only: the dev-only bypass has no stored key and so gets OPENAI_KEY_REQUIRED.
  // Live verification (development only): the e2e bypass user has no stored key, so a developer's own key may be supplied through the
  // server's environment (MS_LIVE_OPENAI_KEY). It is never read in production, never logged and never sent to the browser.
  const devLiveKey = process.env.NODE_ENV !== 'production' && user.bypass ? process.env.MS_LIVE_OPENAI_KEY || null : null
  const key = user.bypass ? devLiveKey : await getOpenAiKeyForUser()
  if (!key) {
    return NextResponse.json(
      { error: 'OPENAI_KEY_REQUIRED', message: 'Add your OpenAI API key in SmartVideo GO Settings to use the Motion Studio director.' },
      { status: 401 },
    )
  }

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body', code: 'BAD_REQUEST' }, { status: 400 })
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'Invalid JSON body', code: 'BAD_REQUEST' }, { status: 400 })

  if (backgroundEnabled() && SLOW_DIRECTOR_MODES.has(String(body.mode ?? 'plan'))) {
    const base = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/+$/, '') || req.nextUrl?.origin || ''
    const jobId = base
      ? await startDirectorJob(await jobStorage().catch(() => null), {
          userId: user.userId,
          key,
          body,
          jobId: randomUUID(),
          dispatchUrl: `${base}/.netlify/functions/motion-studio-director-background`,
          secret: INTERNAL_FUNCTION_SECRET,
        })
      : null
    if (jobId) return NextResponse.json({ jobId, state: 'running' }, { status: 202 })
    // The background job could not be started: answer inside this request (may be cut off on a slow step, but it is something).
  }

  return toResponse(await runDirectorMode(key, body))
}
