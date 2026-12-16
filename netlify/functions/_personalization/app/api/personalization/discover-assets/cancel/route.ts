import { NextRequest, NextResponse } from '../../../../../shims/next-server'
import { auth } from '../../../../../shims/clerk-server'
import { getDiscoveryJobForUser, updateDiscoveryJob } from '../../../../../src/server/discoveryJobs'
import { withDbTimeout, DiscoveryDbTimeoutError, DISCOVERY_BUSY_MESSAGE } from '../../../../../src/server/dbTimeout'
import { buildDiscoveryJobResponse } from '../../../../../src/server/discoveryJobResponse'
import { cancelBeamJob, getBeamJobStatus, isBeamTransportError } from '../../../../../src/server/discoveryBeamClient'
import { normalizeBeamResult } from '../../../../../src/server/discoveryBeamPoll'

export const dynamic = "force-dynamic";

export const runtime = 'nodejs'

/**
 * Stop a discovery job. Owner-scoped exactly like /status (another user's job is "not found"), free like the
 * rest of the Business Asset Finder, and the only way a Deep run's paid worker time is actually stopped:
 * the modal's Cancel button calls this so the Beam crawl does not keep running after the user walked away.
 * Idempotent: a job that already finished is returned unchanged.
 */
export async function POST(req: NextRequest) {
  let jobId = ''
  try {
    const body = await req.json()
    jobId = typeof body?.jobId === 'string' ? body.jobId : ''
  } catch {
    // fall through to the 400 below
  }
  if (!jobId) return NextResponse.json({ error: 'jobId is required' }, { status: 400 })

  const { userId } = await auth()
  const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || req.headers.get('x-real-ip') || undefined
  const jobOwnerId = userId || (clientIp ? `anon-${clientIp}` : 'anon')

  let job: Awaited<ReturnType<typeof getDiscoveryJobForUser>>
  try {
    job = await withDbTimeout(getDiscoveryJobForUser(jobId, jobOwnerId))
  } catch (err) {
    if (err instanceof DiscoveryDbTimeoutError) {
      return NextResponse.json({ error: DISCOVERY_BUSY_MESSAGE }, { status: 503, headers: { 'Retry-After': '60' } })
    }
    throw err
  }
  if (!job) return NextResponse.json({ error: 'Job not found' }, { status: 404 })

  if (job.status !== 'queued' && job.status !== 'running') {
    return NextResponse.json(buildDiscoveryJobResponse(job))
  }

  const telemetry = job.telemetry_json && typeof job.telemetry_json === 'object'
    ? (job.telemetry_json as Record<string, unknown>)
    : null
  const beamJobId = typeof telemetry?.['beamJobId'] === 'string' ? (telemetry['beamJobId'] as string) : null
  // Read what the worker has so far BEFORE stopping it, so the owner is shown the real result of the stop: the pages read and the pictures
  // found are kept on the job (and a job that finished a moment earlier is returned as finished, not as cancelled). Best effort: an
  // unreachable worker only means the stop answers without a count.
  let snapshot: { finalResult?: Record<string, unknown>; telemetry: Record<string, unknown> } | null = null
  if (beamJobId) {
    try {
      const beam = await getBeamJobStatus(beamJobId, job.id)
      if (!isBeamTransportError(beam)) {
        const progress = { ...(telemetry || {}), beamStatus: beam.status, pagesDiscovered: beam.pages_discovered, pagesCompleted: beam.pages_completed, pagesCrawled: beam.pages_completed, partialResults: beam.partial_results === true }
        const result = normalizeBeamResult(beam.result) ?? undefined
        if (beam.status === 'complete') {
          const done = await updateDiscoveryJob(job.id, { status: 'complete', completedAt: new Date().toISOString(), finalResult: result, telemetry: progress, expectedStatus: job.status as 'queued' | 'running' })
          const now = done ?? (await getDiscoveryJobForUser(job.id, jobOwnerId))
          if (now) return NextResponse.json(buildDiscoveryJobResponse(now))
        }
        snapshot = { finalResult: result, telemetry: progress }
      }
    } catch { /* fall through: stop it without a count */ }
    // Tell the worker so it stops spending compute; the job row is closed either way.
    await cancelBeamJob(beamJobId)
  }

  const updated = await updateDiscoveryJob(job.id, {
    status: 'error',
    completedAt: new Date().toISOString(),
    errorCode: 'CANCELLED',
    errorMessage: 'Cancelled by the user',
    expectedStatus: job.status as 'queued' | 'running',
    ...(snapshot?.finalResult ? { finalResult: snapshot.finalResult } : {}),
    ...(snapshot ? { telemetry: snapshot.telemetry } : {}),
  })
  const current = updated ?? (await getDiscoveryJobForUser(job.id, jobOwnerId))
  return NextResponse.json(current ? buildDiscoveryJobResponse(current) : { status: 'error', errorCode: 'CANCELLED' })
}
