// src/lib/outreach/thumb/bulk.js
//
// Bulk thumbnail generation: render many prospects' thumbnails without freezing the page.
//  1. In a Web Worker with OffscreenCanvas when the browser has them (createImageBitmap + OffscreenCanvas + Worker).
//  2. Otherwise (or if the worker fails) on the main thread, one prospect at a time, yielding between prospects so the page stays responsive.
// Only the PICTURES are made here; uploading them is left to the caller (the studio's existing uploadWithRetry).
import { createWorkerClient } from '../../editor/ml/mlClient.js';
import { renderComposedStill, pageEnv } from './render.js';

/** Can this browser render thumbnails in a worker? */
export function workerRenderingSupported(g = globalThis) {
  return typeof g.Worker === 'function' && typeof g.OffscreenCanvas === 'function' && typeof g.createImageBitmap === 'function'
    && typeof g.OffscreenCanvas.prototype?.convertToBlob === 'function';
}

const abortError = () => Object.assign(new Error('Stopped'), { name: 'AbortError' });
const nextTick = () => new Promise((r) => setTimeout(r, 0));

/**
 * @param {object[]} jobs      render jobs (render.js), each with an `id` of the caller's choosing
 * @param {object}   opts
 *   frame        the presenter picture (canvas) shared by every job
 *   signal       AbortSignal
 *   onProgress   (done, total, result) after each job
 *   workerFactory  () => Worker, or null to force the main thread. Default: bulk.worker.js when supported.
 *   env          main-thread environment override (tests)
 *   inFlight     jobs sent to the worker at once (default 3)
 * @returns {Promise<{ id, blob, quality, layout, error? }[]>}  in job order; a job that fails has `error` and no blob (the others still finish)
 */
export async function renderBulk(jobs, { frame = null, signal, onProgress = () => {}, workerFactory, env, inFlight = 3 } = {}) {
  const results = new Array(jobs.length);
  let done = 0;
  const finish = (i, r) => { results[i] = r; done += 1; onProgress(done, jobs.length, r); };
  const failed = (i, err) => finish(i, { id: jobs[i].id, error: err?.message || String(err) });

  const factory = workerFactory === undefined
    ? (workerRenderingSupported() ? () => new Worker(new URL('./bulk.worker.js', import.meta.url), { type: 'module' }) : null)
    : workerFactory;
  let remaining = jobs.map((_, i) => i);

  if (factory) {
    const client = createWorkerClient(factory);
    try {
      const bitmap = frame ? await createImageBitmap(frame) : null;
      await client.run('init', { frame: bitmap }, { transfer: bitmap ? [bitmap] : [], signal });
      const queue = [...remaining];
      const lane = async () => {
        while (queue.length) {
          if (signal?.aborted) throw abortError();
          const i = queue.shift();
          try {
            const { frame: _f, ...job } = jobs[i];
            const r = await client.run('render', job, { signal });
            finish(i, { id: jobs[i].id, ...r });
          } catch (err) {
            if (err?.name === 'AbortError' || signal?.aborted) throw err;
            if (/worker|offscreen|bitmap|not defined|not a function/i.test(String(err?.message))) { queue.unshift(i); throw Object.assign(err, { workerBroken: true }); }
            failed(i, err);
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(inFlight, jobs.length) }, lane));
      client.terminate();
      return results;
    } catch (err) {
      client.terminate();
      if (err?.name === 'AbortError' || signal?.aborted) throw abortError();
      // The worker could not do it here (older browser, strict content policy...): the rest is done on the main thread below.
      remaining = jobs.map((_, i) => i).filter((i) => !results[i]);
    }
  }

  const e = env || await pageEnv();
  for (const i of remaining) {
    if (signal?.aborted) throw abortError();
    try { const r = await renderComposedStill(e, { ...jobs[i], frame }); finish(i, { id: jobs[i].id, ...r }); } catch (err) { failed(i, err); }
    await nextTick(); // let the page breathe between prospects
  }
  return results;
}
