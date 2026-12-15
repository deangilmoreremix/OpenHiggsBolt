import { NextRequest, NextResponse } from '../../../../../shims/next-server'
import { auth } from '../../../../../shims/clerk-server'
import {
  getDiscoveryJobForUser,
  updateDiscoveryJob,
} from '../../../../../src/server/discoveryJobs'
import { withDbTimeout, DiscoveryDbTimeoutError, DISCOVERY_BUSY_MESSAGE } from '../../../../../src/server/dbTimeout'
import { buildDiscoveryJobResponse } from '../../../../../src/server/discoveryJobResponse'
import { getBeamJobStatus, isBeamConfigured, isBeamJobNotFound, isBeamTransportError, startBeamDiscovery } from '../../../../../src/server/discoveryBeamClient'
import { normalizeBeamResult } from '../../../../../src/server/discoveryBeamPoll'
import { classifyDiscoveryFailure, discoveryFailure } from '../../../../../src/server/discoveryErrors'
import { beamRequestFromTelemetry, resubmitLostBeamJob } from '../../../../../src/server/discoveryBeamResume'

export const dynamic = "force-dynamic";

export const runtime = 'nodejs'

// A job that stays `running` longer than this was never picked up by the
// background worker (dispatch failed, worker crashed, site never responded).
// Mark it terminal so the caller stops polling instead of waiting forever.
const STALE_JOB_MS = 75_000

export async function GET(req: NextRequest) {
  const jobId = req.nextUrl.searchParams.get('jobId')

  if (!jobId) {
    return NextResponse.json({ error: 'jobId is required' }, { status: 400 })
  }

  const { userId } = await auth()

  // Discovery is FREE, so an anonymous caller may poll its own job — but the
  // scope is the caller's identity, exactly as the POST handler scopes it:
  // the signed-in user's id, else `anon-<client ip>`, else plain `anon`.
  // There is deliberately NO unscoped fallback: a job that belongs to another
  // user, or to another anonymous caller, is not found (404).
  const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || req.headers.get('x-real-ip') || undefined
  const jobOwnerId = userId || (clientIp ? `anon-${clientIp}` : 'anon')

  // Owner-scoped lookup: a job that belongs to another user is not found.
  let job: Awaited<ReturnType<typeof getDiscoveryJobForUser>>
  try {
    job = await withDbTimeout(getDiscoveryJobForUser(jobId, jobOwnerId))
  } catch (err) {
    if (err instanceof DiscoveryDbTimeoutError) {
      return NextResponse.json({ error: DISCOVERY_BUSY_MESSAGE }, { status: 503, headers: { 'Retry-After': '60' } })
    }
    throw err
  }

  if (!job) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 })
  }

  // Deep / complete-profile jobs run on the Scrapling Beam worker. The client
  // polls this route, so sync the job row from Beam here (owner already checked).
  const telemetry = job.telemetry_json && typeof job.telemetry_json === 'object'
    ? (job.telemetry_json as Record<string, unknown>)
    : null
  const beamJobId = typeof telemetry?.['beamJobId'] === 'string' ? (telemetry['beamJobId'] as string) : null
  if (beamJobId && isBeamConfigured() && (job.status === 'queued' || job.status === 'running')) {
    const beam = await getBeamJobStatus(beamJobId, jobId)
    if (!isBeamTransportError(beam)) {
      const progress = {
        ...telemetry,
        beamStatus: beam.status,
        pagesDiscovered: beam.pages_discovered,
        pagesCompleted: beam.pages_completed,
        pagesCrawled: beam.pages_completed,
        partialResults: beam.partial_results === true,
        checkpointAvailable: beam.checkpoint_available === true,
        sharedCrawl: beam.shared_crawl === true,
        restarting: false,
      }
      if (beam.status === 'complete' || beam.status === 'error') {
        // The worker's own error text (a robots.txt refusal, a CAPTCHA wall, a time limit) becomes a code and a customer message here.
        const failure = beam.status === 'error' ? classifyDiscoveryFailure({ error: beam.error, blockedReason: beam.result?.blocked_reason }) : null
        const updated = await updateDiscoveryJob(job.id, {
          status: beam.status === 'complete' ? 'complete' : 'error',
          completedAt: new Date().toISOString(),
          finalResult: normalizeBeamResult(beam.result) ?? undefined,
          telemetry: progress,
          errorCode: failure?.code,
          errorMessage: failure?.message,
          expectedStatus: job.status as 'queued' | 'running',
        })
        const current = updated ?? (await getDiscoveryJobForUser(job.id, jobOwnerId))
        if (current) return NextResponse.json(buildDiscoveryJobResponse(current))
      } else {
        // The worker lost the job (it restarted) but kept a checkpoint: post the same job id again so it resumes
        // from the pages already visited. Tried at most twice, so a worker that keeps dying cannot loop forever.
        const resumes = typeof telemetry?.['beamResumes'] === 'number' ? (telemetry['beamResumes'] as number) : 0
        // The worker lost it again after the allowed restarts: nothing can finish this job any more (the stale-job watchdog skips jobs that
        // have a worker id), so end it here with what was found and an error the caller can show, instead of reporting "running" forever.
        if (beam.status === 'interrupted' && resumes >= 2) {
          const updated = await updateDiscoveryJob(job.id, {
            status: 'error',
            completedAt: new Date().toISOString(),
            finalResult: normalizeBeamResult(beam.result) ?? undefined,
            telemetry: progress,
            errorCode: 'DISCOVERY_INTERRUPTED',
            errorMessage: discoveryFailure('DISCOVERY_INTERRUPTED').message,
            expectedStatus: job.status as 'queued' | 'running',
          })
          const current = updated ?? (await getDiscoveryJobForUser(job.id, jobOwnerId))
          if (current) return NextResponse.json(buildDiscoveryJobResponse(current))
        }
        let resumed = progress as Record<string, unknown>
        if (beam.status === 'interrupted' && resumes < 2) {
          const restart = await startBeamDiscovery(beamRequestFromTelemetry(job.website_url, telemetry, beamJobId), jobId)
          if (!restart.error) resumed = { ...progress, beamResumes: resumes + 1, restarting: true }
        }
        await updateDiscoveryJob(job.id, { status: 'running', telemetry: resumed }).catch(() => undefined)
        // Assets found so far, shown while the crawl is still going.
        const partialAssets = normalizeBeamResult(beam.result)?.['discoveredAssets']
        return NextResponse.json({
          ...buildDiscoveryJobResponse({ ...job, status: 'running', telemetry_json: resumed } as typeof job),
          status: 'running',
          restarting: resumed['restarting'] === true,
          partialAssets: Array.isArray(partialAssets) ? partialAssets : [],
        })
      }
    } else if (isBeamJobNotFound(beam)) {
      // The worker no longer knows this job (it scaled to zero or restarted and kept no checkpoint). Start the same request again, a bounded
      // number of times, and tell the caller it is restarting. The count lives in the job's telemetry, so a second tab cannot exceed it.
      const outcome = await resubmitLostBeamJob({ websiteUrl: job.website_url, telemetry, beamJobId, correlationId: jobId, startBeam: startBeamDiscovery })
      if (outcome.kind === 'gave_up') {
        const failure = discoveryFailure('DISCOVERY_JOB_LOST')
        const updated = await updateDiscoveryJob(job.id, {
          status: 'error',
          completedAt: new Date().toISOString(),
          telemetry: outcome.telemetry,
          errorCode: failure.code,
          errorMessage: failure.message,
          expectedStatus: job.status as 'queued' | 'running',
        })
        const current = updated ?? (await getDiscoveryJobForUser(job.id, jobOwnerId))
        if (current) return NextResponse.json(buildDiscoveryJobResponse(current))
        return NextResponse.json({ error: failure.message, errorCode: failure.code }, { status: 502 })
      }
      await updateDiscoveryJob(job.id, { status: 'running', telemetry: outcome.telemetry }).catch(() => undefined)
      return NextResponse.json({
        ...buildDiscoveryJobResponse({ ...job, status: 'running', telemetry_json: outcome.telemetry } as typeof job),
        status: 'running',
        restarting: outcome.kind === 'restarted',
        partialAssets: [],
      })
    }
    // Beam unreachable: fall through to the stored row.
  }

  // Stale-job watchdog: recover jobs stuck in `running` that the background
  // worker will never finish.
  if (!beamJobId && job.status === 'running' && job.started_at) {
    const started = new Date(job.started_at).getTime()
    if (Date.now() - started > STALE_JOB_MS) {
      const updated = await updateDiscoveryJob(job.id, {
        status: 'error',
        completedAt: new Date().toISOString(),
        errorCode: 'BACKGROUND_DISPATCH_FAILED',
        errorMessage: 'Background discovery did not complete in time',
        expectedStatus: 'running',
      })

      if (updated === null) {
        const current = await getDiscoveryJobForUser(job.id, jobOwnerId)
        if (current) {
          return NextResponse.json(buildDiscoveryJobResponse(current))
        }
        return NextResponse.json({ error: 'Job not found' }, { status: 404 })
      }

      return NextResponse.json(buildDiscoveryJobResponse(updated))
    }
  }

  return NextResponse.json(buildDiscoveryJobResponse(job))
}
