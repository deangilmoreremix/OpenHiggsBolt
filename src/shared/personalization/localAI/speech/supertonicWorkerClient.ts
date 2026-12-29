/** Main-thread client for supertonic.worker.js: one lazily created Worker, replies matched by id, Cancel stops the worker. */
export interface SupertonicProgress { stage?: string; model?: string; progress?: number }
export interface SupertonicRunOptions { signal?: AbortSignal; onProgress?: (p: SupertonicProgress) => void }
export type SupertonicRunner = (task: 'speak' | 'preload', input: unknown, opts?: SupertonicRunOptions) => Promise<{ wav?: Blob; duration?: number } | unknown>

const abortError = () => Object.assign(new Error('Cancelled'), { name: 'AbortError' })

let worker: Worker | null = null
let seq = 0
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void; onProgress?: (p: SupertonicProgress) => void }>()

function stop(err?: Error): void {
  worker?.terminate(); worker = null
  for (const job of pending.values()) job.reject(err ?? abortError())
  pending.clear()
}

function getWorker(): Worker {
  if (worker) return worker
  const w = new Worker(new URL('./supertonic.worker.js', import.meta.url), { type: 'module' })
  w.addEventListener('message', ({ data }: MessageEvent) => {
    const job = pending.get(data?.id)
    if (!job) return
    if (data.type === 'progress') { job.onProgress?.(data); return }
    pending.delete(data.id)
    if (data.type === 'error') { job.reject(new Error(data.message || 'Supertonic failed')); if (!pending.size) { worker?.terminate(); worker = null } } else job.resolve(data.result)
  })
  w.addEventListener('error', (e) => stop(new Error(e.message || 'The Supertonic worker failed to start.')))
  worker = w
  return w
}

export const runSupertonicTask: SupertonicRunner = (task, input, opts = {}) => new Promise((resolve, reject) => {
  if (opts.signal?.aborted) { reject(abortError()); return }
  const id = ++seq
  const onAbort = () => stop()
  opts.signal?.addEventListener('abort', onAbort, { once: true })
  pending.set(id, {
    resolve: (v) => { opts.signal?.removeEventListener('abort', onAbort); resolve(v) },
    reject: (e) => { opts.signal?.removeEventListener('abort', onAbort); reject(e) },
    onProgress: opts.onProgress,
  })
  getWorker().postMessage({ id, task, input })
})

export function terminateSupertonicWorker(): void { stop() }
