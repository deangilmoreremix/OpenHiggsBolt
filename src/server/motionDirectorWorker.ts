/**
 * The background director job the `motion-studio-director-background` Netlify function runs (compiled to
 * `netlify/lib/motion-director.cjs` by `scripts/build-motion-capture.mjs`). It runs exactly the code the route runs
 * inside a request (`runDirectorMode`) and leaves a `done` record behind, which the client polls.
 */
import { runDirectorMode, directorModelUsed } from '../../app/api/motion-studio/lib/directorModes'
import type { DirectorReply } from '../../app/api/motion-studio/lib/directorReply'
import { CAPTURE_JOB_ID } from './motionCapture'
import {
  DIRECTOR_WATCHDOG_MS,
  readDirectorJob,
  readDirectorRequest,
  removeDirectorRequest,
  writeDirectorJob,
  type DirectorJobStorage,
} from './motionDirectorJobs'

export interface DirectorJobRequest {
  jobId: string
  userId: string
  key: string
}

type Runner = (key: string, body: Record<string, unknown>) => Promise<DirectorReply>

/** Runs one director job and always leaves a `done` record (an answer or an error reply) behind. */
export async function runDirectorJob(job: DirectorJobRequest, storage: DirectorJobStorage, opts: { run?: Runner; watchdogMs?: number } = {}): Promise<void> {
  const { jobId, userId, key } = job
  const run = opts.run ?? runDirectorMode
  let saved = false
  const finish = async (reply: DirectorReply, model?: string) => {
    if (saved) return
    saved = true
    await writeDirectorJob(storage, userId, jobId, { state: 'done', finishedAt: new Date().toISOString(), status: reply.status, body: reply.body, ...(model ? { model } : {}) })
  }

  // The host retries a background function that died: a job that is no longer running is never run a second time.
  const current = await readDirectorJob(storage, userId, jobId).catch(() => null)
  if (current && current.state !== 'running') return
  const body = await readDirectorRequest(storage, userId, jobId)
  await removeDirectorRequest(storage, userId, jobId)
  if (!body) return finish({ status: 400, body: { error: 'The director request was not found', code: 'BAD_REQUEST' } })

  let watchdog: ReturnType<typeof setTimeout> | undefined
  const ms = opts.watchdogMs ?? DIRECTOR_WATCHDOG_MS
  try {
    const reply = await Promise.race([
      run(key, body).catch((err): DirectorReply => ({ status: 502, body: { error: err instanceof Error ? err.message : 'The director failed', code: 'DIRECTOR_FAILED' } })),
      new Promise<DirectorReply>((resolve) => {
        watchdog = setTimeout(() => resolve({ status: 504, body: { error: `The director did not answer within ${Math.round(ms / 60_000)} minutes.`, code: 'DIRECTOR_TIMEOUT' } }), ms)
      }),
    ])
    await finish(reply, reply.status < 400 ? directorModelUsed() || undefined : undefined)
  } finally {
    clearTimeout(watchdog)
  }
}

/** Parses a dispatch body; null when it is not a well-formed job. */
export function parseDirectorJobRequest(body: unknown): DirectorJobRequest | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  if (typeof b.jobId !== 'string' || !CAPTURE_JOB_ID.test(b.jobId)) return null
  if (typeof b.userId !== 'string' || !b.userId || b.userId.length > 128) return null
  if (typeof b.key !== 'string' || !b.key || b.key.length > 512) return null
  return { jobId: b.jobId, userId: b.userId, key: b.key }
}
