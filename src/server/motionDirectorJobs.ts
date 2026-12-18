/**
 * Background director jobs (see `POST /api/motion-studio/director`). On the host a web request is cut off after about
 * 30 s and the slow director steps take longer, so they run in the `motion-studio-director-background` function and
 * the client polls a job record, the same way the site capture does (`motionCapture.ts`).
 *
 * The request body (frames, the storyboard) is stored next to the record and deleted as soon as the worker has read it:
 * a background function only accepts a small request. The user's OpenAI key is never stored: it travels once, in the
 * internal dispatch to the worker, and is used only for that job.
 */
import { CAPTURE_JOB_ID, CaptureStorageError, sanitizeName, type CaptureStorage } from './motionCapture'

/** The slice of Supabase Storage used here: the capture bucket's, plus `remove`. */
export type DirectorJobStorage = CaptureStorage & { remove?(paths: string[]): Promise<{ error: { message: string } | null }> }

export type DirectorJob =
  | { state: 'running'; startedAt: string }
  | { state: 'done'; finishedAt: string; status: number; body: unknown; model?: string }

/** The worker gives up on a job after this long and records a timeout (far inside the host's 15 minutes). */
export const DIRECTOR_WATCHDOG_MS = 300_000
/** A record still `running` this long after it started belongs to a worker that died. */
export const DIRECTOR_JOB_STALE_MS = DIRECTOR_WATCHDOG_MS + 60_000

const base = (userId: string, jobId: string) => `${sanitizeName(userId)}/motion-director-jobs/${jobId}`
export const directorJobPath = (userId: string, jobId: string) => `${base(userId, jobId)}.json`
export const directorRequestPath = (userId: string, jobId: string) => `${base(userId, jobId)}.request.json`

const isMissing = (message: string) => /not.?found|does not exist|no such|404/i.test(message)

export async function writeDirectorJob(storage: CaptureStorage, userId: string, jobId: string, job: DirectorJob): Promise<void> {
  const { error } = await storage.upload(directorJobPath(userId, jobId), JSON.stringify(job), { contentType: 'application/json', upsert: true })
  if (error) throw new Error(`could not save the director job: ${error.message}`)
}

/** The job's record, or null when this user has no such job. Throws CaptureStorageError when storage itself is down. */
export async function readDirectorJob(storage: CaptureStorage, userId: string, jobId: string): Promise<DirectorJob | null> {
  if (!CAPTURE_JOB_ID.test(jobId)) return null
  const { data, error } = await storage.download(directorJobPath(userId, jobId))
  if (error && !isMissing(error.message)) throw new CaptureStorageError(`could not read the director job: ${error.message}`)
  if (error || !data) return null
  try {
    const job = JSON.parse(await data.text()) as DirectorJob
    if (!job || typeof job !== 'object' || !('state' in job)) return null
    if (job.state === 'running' && Date.now() - Date.parse(job.startedAt) > DIRECTOR_JOB_STALE_MS) {
      return { state: 'done', finishedAt: new Date().toISOString(), status: 504, body: { error: 'The director stopped before it finished (the server ran out of time or memory)', code: 'DIRECTOR_STOPPED' } }
    }
    return job
  } catch {
    return null
  }
}

/** The stored request body for a job, or null. */
export async function readDirectorRequest(storage: CaptureStorage, userId: string, jobId: string): Promise<Record<string, unknown> | null> {
  const { data, error } = await storage.download(directorRequestPath(userId, jobId))
  if (error || !data) return null
  try {
    const body = JSON.parse(await data.text())
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export async function removeDirectorRequest(storage: DirectorJobStorage, userId: string, jobId: string): Promise<void> {
  await storage.remove?.([directorRequestPath(userId, jobId)]).catch(() => undefined)
}

/**
 * Stores the request and a `running` record, then starts the background worker. Returns the job id, or null when the job
 * could not be started (the caller then answers inside the request).
 */
export async function startDirectorJob(
  storage: DirectorJobStorage | null,
  opts: { userId: string; key: string; body: Record<string, unknown>; jobId: string; dispatchUrl: string; secret: string; fetchImpl?: typeof fetch },
): Promise<string | null> {
  if (!storage) return null
  const { userId, key, body, jobId, dispatchUrl, secret } = opts
  try {
    const { error } = await storage.upload(directorRequestPath(userId, jobId), JSON.stringify(body), { contentType: 'application/json', upsert: true })
    if (error) throw new Error(error.message)
    await writeDirectorJob(storage, userId, jobId, { state: 'running', startedAt: new Date().toISOString() })
    const response = await (opts.fetchImpl ?? fetch)(dispatchUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-internal-service-token': secret },
      body: JSON.stringify({ jobId, userId, key }),
      signal: AbortSignal.timeout(10_000),
    })
    if (response.ok) return jobId
    throw new Error(`dispatch answered ${response.status}`)
  } catch (err) {
    console.warn('[motion-studio/director] background start failed', err instanceof Error ? err.message : String(err))
    await removeDirectorRequest(storage, userId, jobId)
    return null
  }
}
