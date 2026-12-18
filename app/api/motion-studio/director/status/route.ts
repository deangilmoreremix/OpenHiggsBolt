import { NextRequest, NextResponse } from 'next/server'
import { CAPTURE_BUCKET, CaptureStorageError, type CaptureStorage } from '@/src/server/motionCapture'
import { readDirectorJob } from '@/src/server/motionDirectorJobs'
import { requireMotionStudioUser } from '../../lib/auth'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * GET /api/motion-studio/director/status?jobId=…
 *   → { state: 'running' } | { state: 'done', status, body, model? }
 *
 * The record of a background director job (see `POST /api/motion-studio/director`). A job is only visible to the user
 * it was started for: the record lives under that user's storage prefix.
 */
export async function GET(req: NextRequest) {
  const user = await requireMotionStudioUser(req)
  if (!user.ok) return user.response
  const jobId = req.nextUrl.searchParams.get('jobId') ?? ''
  let job
  try {
    const { createServerClient } = await import('@/lib/supabase')
    const storage = createServerClient().storage.from(CAPTURE_BUCKET) as unknown as CaptureStorage
    job = await readDirectorJob(storage, user.userId, jobId)
  } catch (error) {
    const message = error instanceof CaptureStorageError ? error.message : 'Director job storage is unavailable'
    return NextResponse.json({ error: message, code: 'STORAGE_UNAVAILABLE' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
  if (!job) return NextResponse.json({ error: 'No such director job', code: 'NOT_FOUND' }, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  return NextResponse.json(job.state === 'running' ? { state: 'running' } : job, { headers: { 'Cache-Control': 'no-store' } })
}
