// apps/video-outreach/src/lib/outreach/bulkDriver.js
//
// The buttons behind the Readiness card: Start / Continue, Cancel, Retry failed, "next stage" and recovery after a reload. It owns ONE run per
// campaign and drives bulkCampaign.runChunks with a worker the studio supplies. The worker may only do local, deterministic steps (see
// bulkSteps.js); this file never fetches, sends, publishes or generates anything itself.
//
//   const d = createBulkDriver({ storage, ownerId, campaignId: () => id, listIds: () => ids, worker, onChange })
//   d.snapshot()   { run, running, interrupted, counts, canStart, canContinue, canRetry, canCancel, canRaise }
//   d.start(stage) d.continueRun() d.cancel() d.retry() d.raise()      each returns a promise that settles when the work stops
import { STAGES, createRun, runChunks, cancelRun, resumeRun, recoverRun, retryFailed, raiseStage, planStage, saveRun, loadRun, isInterrupted, runCounts, runKey, BOUNDS } from './bulkCampaign.js';

export function createBulkDriver({ storage = globalThis.localStorage, ownerId = () => null, campaignId = () => '', listIds = () => [], worker, onChange = () => {}, options = {}, newId = () => `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}` } = {}) {
  let run = null; let loadedKey = ''; let running = false; let abort = null; let current = null;
  const key = () => runKey(ownerId(), campaignId());
  const notify = () => { try { onChange(); } catch { /* a screen error must not stop the run */ } };
  /** Read the saved run once per owner and campaign (this is what makes "resume after reload" work). */
  function ensureLoaded() {
    const k = key();
    if (loadedKey === k) return;
    if (running) return; // never swap the run under a live driver
    loadedKey = k; run = loadRun(storage, ownerId(), campaignId());
  }
  async function execute(r) {
    if (running) return run;
    running = true; abort = new AbortController(); run = r; notify();
    const sig = abort.signal;
    current = (async () => {
      try {
        run = await runChunks(r, worker, { ...options, signal: sig, save: (x) => { run = x; saveRun(storage, ownerId(), x); }, onProgress: (x) => { run = x; notify(); } });
      } catch { /* runChunks reports each prospect's failure itself; anything else leaves the saved run for Continue */ }
      finally { running = false; abort = null; saveRun(storage, ownerId(), run); notify(); }
      return run;
    })();
    return current;
  }
  const idle = () => Promise.resolve(run);

  return {
    snapshot() {
      ensureLoaded();
      const counts = run ? runCounts(run) : null;
      const interrupted = !running && isInterrupted(run);
      const has = (s) => !!counts && counts[s] > 0;
      return {
        run, running, interrupted, counts,
        canStart: !running, // with a saved run this is "Start over"; Continue keeps the finished work
        canContinue: !running && !!run && (run.state === 'cancelled' || interrupted),
        canRetry: !running && has('failed') && run.items.some((i) => i.status === 'failed' && i.attempts < (options.maxAttempts || BOUNDS.maxAttempts.def)),
        canCancel: running,
        canRaise: !running && !!run && run.state === 'complete' && run.deferred.length > 0,
        nextStage: run ? STAGES.find((s) => s > run.stage) ?? null : null,
      };
    },
    /** A new run over the first `stage` prospects of the campaign. Finished work of an earlier run is not kept (start a new run only when asked). */
    start(stage = STAGES[0]) {
      ensureLoaded();
      if (running) return current;
      const ids = listIds().map(String);
      if (!ids.length) return idle();
      const plan = planStage(ids.map((id) => ({ id })), stage);
      return execute(createRun({ id: newId(), campaignId: campaignId(), stage: plan.stage, prospectIds: ids }));
    },
    /** After Cancel or a closed tab: queued prospects go on; finished ones are never redone. */
    continueRun() {
      ensureLoaded();
      if (running || !run) return running ? current : idle();
      return execute(run.state === 'cancelled' ? resumeRun(run) : recoverRun(run));
    },
    /** Stop starting new prospects; the ones in progress finish. */
    cancel() {
      if (running) { abort?.abort(); return current; }
      if (run && run.state === 'running') { run = cancelRun(run); saveRun(storage, ownerId(), run); notify(); }
      return idle();
    },
    retry() {
      ensureLoaded();
      if (running || !run) return running ? current : idle();
      return execute(retryFailed(run, options.maxAttempts || BOUNDS.maxAttempts.def));
    },
    /** Add the next stage (30 -> 100 -> 250 -> 500) after a run finished; earlier results stay. */
    raise() {
      ensureLoaded();
      if (running || !run) return running ? current : idle();
      const next = STAGES.find((s) => s > run.stage);
      if (!next) return idle();
      return execute(raiseStage(run, next));
    },
    /** Tests and cleanup: stop the work and forget this driver's memory (the saved run stays on disk). */
    destroy() { abort?.abort(); loadedKey = ''; },
  };
}
