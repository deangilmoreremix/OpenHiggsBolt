// apps/video-outreach/src/lib/outreach/bulkCampaign.js
//
// Bulk campaigns (Phase 22), pure logic. Runs prospects through a caller-supplied worker in small chunks with bounded concurrency
// and a pause between chunks, keeps a tiny serialisable run record (ids and statuses only) so a run can be cancelled, retried and
// recovered after a closed tab, and reports per prospect what is ready. It never sends, publishes or generates anything itself:
// the worker is whatever step the studio already has (research, thumbnail, page link...).
//
//   STAGES / stageLimit                30 -> 100 -> 250 -> 500; a larger stage is used only when asked for
//   planStage(prospects, stage)        who runs now and who waits for the next stage
//   readinessFor(prospect, inputs)     profile, brand, summary, assets, script, video, thumbnail, message, page, link
//   readinessInputsFromDraft(draft, contact)  the same inputs, read from the studio's draft (tolerant of missing parts)
//   createRun / cancelRun / recoverRun / retryFailed / nextChunk / markDone / markFailed   the run state machine
//   runChunks(run, worker, opts)       async driver: chunked, concurrency-bounded, throttled, cancellable, saves after each chunk
//   saveRun / loadRun                  browser storage, per owner and campaign
//   readinessCsv(rows)                 links + readiness as CSV (formula-injection safe, no email unless asked)

export const STAGES = Object.freeze([30, 100, 250, 500]);
export const HARD_MAX = 500;                    // the same cap as MAX_CONTACTS in draft.js
export const BOUNDS = Object.freeze({ chunkSize: { min: 1, max: 25, def: 10 }, concurrency: { min: 1, max: 6, def: 3 }, throttleMs: { min: 0, max: 5000, def: 250 }, maxAttempts: { min: 1, max: 5, def: 3 } });

const clip = (v, n = 160) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const bound = (v, b) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(b.max, Math.max(b.min, n)) : b.def; };
export const clampOptions = (o = {}) => ({ chunkSize: bound(o.chunkSize, BOUNDS.chunkSize), concurrency: bound(o.concurrency, BOUNDS.concurrency), throttleMs: bound(o.throttleMs ?? BOUNDS.throttleMs.def, BOUNDS.throttleMs), maxAttempts: bound(o.maxAttempts, BOUNDS.maxAttempts) });

/** The smallest stage that holds `count`, or the hard maximum. */
export const stageLimit = (count) => STAGES.find((s) => count <= s) || HARD_MAX;
/** @param {number} stage must be one of STAGES (anything else becomes the first stage) */
export const normalizeStage = (stage) => (STAGES.includes(Number(stage)) ? Number(stage) : STAGES[0]);

/**
 * Staged limits: only the first `stage` prospects run now; the rest wait, in order, for a bigger stage. Nobody is dropped.
 * @returns {{stage:number, run:object[], deferred:object[], nextStage:number|null, overHardMax:number}}
 */
export function planStage(prospects, stage = STAGES[0]) {
  const st = normalizeStage(stage);
  const all = (Array.isArray(prospects) ? prospects : []).filter(Boolean);
  const capped = all.slice(0, HARD_MAX);
  return { stage: st, run: capped.slice(0, st), deferred: capped.slice(st), nextStage: STAGES.find((s) => s > st) ?? null, overHardMax: Math.max(0, all.length - HARD_MAX) };
}

// ---------------------------------------------------------------------------------------------------------------
// readiness

export const READINESS_FIELDS = Object.freeze(['profile', 'brand', 'summary', 'assets', 'script', 'video', 'thumbnail', 'message', 'page', 'link']);
const LABEL = Object.freeze({ profile: 'business profile', brand: 'brand', summary: 'summary', assets: 'pictures', script: 'script', video: 'video', thumbnail: 'thumbnail', message: 'message', page: 'personal page', link: 'link' });
// Without these a prospect cannot be sent anything; the others make it better.
const REQUIRED = Object.freeze(['video', 'link', 'message']);

/** @param {{profile?:boolean,brand?:boolean,summary?:boolean,assets?:boolean|number,script?:boolean,video?:boolean,thumbnail?:boolean,message?:boolean,page?:boolean,link?:boolean}} inputs */
export function readinessFor(prospect, inputs = {}) {
  const fields = Object.fromEntries(READINESS_FIELDS.map((f) => [f, !!inputs[f]]));
  const missing = READINESS_FIELDS.filter((f) => !fields[f]);
  const blockers = REQUIRED.filter((f) => !fields[f]);
  return {
    id: String(prospect?.id ?? ''), name: clip([prospect?.firstName, prospect?.lastName].filter(Boolean).join(' ') || prospect?.company || 'Prospect', 80), company: clip(prospect?.company, 80),
    fields, missing: missing.map((f) => LABEL[f]), blockers: blockers.map((f) => LABEL[f]),
    score: Math.round(((READINESS_FIELDS.length - missing.length) / READINESS_FIELDS.length) * 100),
    state: blockers.length ? 'blocked' : missing.length ? 'partial' : 'ready',
  };
}

/** Read the inputs from the studio's draft. Every part is optional; anything absent counts as not ready. Reads only, never mutates. */
export function readinessInputsFromDraft(draft, contact) {
  const id = String(contact?.id ?? '');
  const rec = draft?.research?.[id] || null;
  const snap = rec?.snapshot || null;
  const done = rec && ['complete', 'partial'].includes(rec.status);
  const link = (draft?.campaign?.links || []).find((l) => String(l.contactId) === id) || null;
  const assets = Array.isArray(snap?.assets) ? snap.assets.filter((a) => a && !a.rejected).length : Array.isArray(rec?.rejectedAssets) ? 0 : 0;
  return {
    profile: !!(done && snap),
    brand: !!(done && (snap?.brand?.colors?.length || snap?.brand?.logoUrl || snap?.logoUrl || snap?.business?.name)),
    summary: !!(done && (snap?.summary || snap?.business?.description || rec?.approved?.summary)),
    assets: assets > 0,
    script: !!String(draft?.greeting || '').trim(),
    video: !!draft?.video?.url,
    thumbnail: !!link?.thumbnailUrl,
    message: !!String(draft?.email?.body || '').trim() && !!String(draft?.email?.subject || '').trim(),
    page: !!(contact?.page?.url || draft?.campaign?.page?.url),
    link: !!link?.link,
  };
}

export function summarizeReadiness(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const byField = Object.fromEntries(READINESS_FIELDS.map((f) => [f, list.filter((r) => r.fields?.[f]).length]));
  return { total: list.length, ready: list.filter((r) => r.state === 'ready').length, partial: list.filter((r) => r.state === 'partial').length, blocked: list.filter((r) => r.state === 'blocked').length, byField, averageScore: list.length ? Math.round(list.reduce((a, r) => a + r.score, 0) / list.length) : 0, note: 'Readiness counts what is filled in. It does not predict replies.' };
}

// ---------------------------------------------------------------------------------------------------------------
// the run (JSON-serialisable; ids, statuses and short messages only, so 500 prospects stay a few tens of KB)

const STATUSES = ['queued', 'running', 'done', 'failed', 'cancelled'];

/** @returns {object} a new run; duplicate ids are removed, and nothing past the hard maximum is accepted */
export function createRun({ id, campaignId = '', stage = STAGES[0], prospectIds = [], now = Date.now() }) {
  const ids = [...new Set((prospectIds || []).map(String))].slice(0, HARD_MAX);
  const st = normalizeStage(stage);
  return { v: 1, id: String(id), campaignId: String(campaignId), stage: st, state: 'running', createdAt: now, updatedAt: now, recovered: 0, items: ids.slice(0, st).map((p) => ({ id: p, status: 'queued', attempts: 0, error: '', ref: '' })), deferred: ids.slice(st) };
}
export const runCounts = (r) => ({ total: r.items.length, ...Object.fromEntries(STATUSES.map((s) => [s, r.items.filter((i) => i.status === s).length])), deferred: r.deferred.length });
const settle = (r) => { const c = runCounts(r); return { ...r, state: r.state === 'cancelled' ? 'cancelled' : c.queued + c.running === 0 ? 'complete' : 'running' }; };
const touch = (r, items, extra = {}) => settle({ ...r, ...extra, updatedAt: Date.now(), items });
export const nextChunk = (r, size = BOUNDS.chunkSize.def) => (r.state === 'cancelled' ? [] : r.items.filter((i) => i.status === 'queued').slice(0, bound(size, BOUNDS.chunkSize)).map((i) => i.id));
export const markRunning = (r, ids) => touch(r, r.items.map((i) => (ids.includes(i.id) && i.status === 'queued' ? { ...i, status: 'running', attempts: i.attempts + 1 } : i)));
export const markDone = (r, id, ref = '') => touch(r, r.items.map((i) => (i.id === id ? { ...i, status: 'done', error: '', ref: clip(ref, 200) } : i)));
export const markFailed = (r, id, error) => touch(r, r.items.map((i) => (i.id === id ? { ...i, status: 'failed', error: clip(error, 160) } : i)));
/** Cooperative: running items finish, queued ones stop. Finished work is kept. */
export const cancelRun = (r) => ({ ...r, state: 'cancelled', updatedAt: Date.now(), items: r.items.map((i) => (i.status === 'queued' ? { ...i, status: 'cancelled' } : i)) });
/** Continue after a cancel: cancelled items go back to the queue. */
export const resumeRun = (r) => touch(r, r.items.map((i) => (i.status === 'cancelled' ? { ...i, status: 'queued' } : i)), { state: 'running' });
/** After a closed tab or a crash: anything left `running` was interrupted and goes back to the queue (attempts are kept, so a poison item cannot loop forever). */
export const recoverRun = (r) => {
  const interrupted = r.items.filter((i) => i.status === 'running').length;
  return touch(r, r.items.map((i) => (i.status === 'running' ? { ...i, status: 'queued' } : i)), { recovered: (r.recovered || 0) + (interrupted ? 1 : 0), interrupted });
};
/** Only failed items under the attempt limit are retried; finished ones are never touched. */
export const retryFailed = (r, maxAttempts = BOUNDS.maxAttempts.def) => touch(r, r.items.map((i) => (i.status === 'failed' && i.attempts < maxAttempts ? { ...i, status: 'queued', error: '' } : i)), { state: r.state === 'cancelled' ? 'cancelled' : 'running' });
/** Start the deferred prospects at a larger stage; existing items and their results are kept. */
export function raiseStage(r, stage) {
  const st = normalizeStage(stage);
  if (st <= r.stage) return r;
  const room = st - r.items.length;
  const add = r.deferred.slice(0, Math.max(0, room));
  return touch(r, [...r.items, ...add.map((p) => ({ id: p, status: 'queued', attempts: 0, error: '', ref: '' }))], { stage: st, deferred: r.deferred.slice(add.length), state: 'running' });
}

// ---------------------------------------------------------------------------------------------------------------
// the driver

const sleepDefault = (ms) => new Promise((res) => setTimeout(res, ms));

/**
 * Process the queued items chunk by chunk. Only ids and short statuses are held, never prospect objects or results, so memory stays
 * flat from 30 to 500. A worker error fails that prospect only. A cancel (the signal or cancelRun in `getRun`) stops starting new work.
 * @param {object} run
 * @param {(id:string, ctx:{attempt:number, signal?:AbortSignal})=>Promise<string|void>} worker returns an optional short reference (a link)
 * @param {{chunkSize?:number, concurrency?:number, throttleMs?:number, maxAttempts?:number, signal?:AbortSignal, sleep?:Function, onProgress?:(run:object)=>void, save?:(run:object)=>void}} [opts]
 * @returns {Promise<object>} the final run
 */
export async function runChunks(run, worker, opts = {}) {
  const o = clampOptions(opts);
  const sleep = opts.sleep || sleepDefault;
  let r = run;
  const emit = () => { try { opts.save?.(r); } catch { /* storage full or blocked: the run continues in memory */ } try { opts.onProgress?.(r); } catch { /* a UI error must not stop the run */ } };
  const stopped = () => r.state === 'cancelled' || !!opts.signal?.aborted;
  while (!stopped()) {
    const ids = nextChunk(r, o.chunkSize);
    if (!ids.length) break;
    r = markRunning(r, ids);
    emit();
    let cursor = 0;
    const lane = async () => {
      while (cursor < ids.length) {
        const id = ids[cursor]; cursor += 1;
        if (stopped()) { r = { ...r, items: r.items.map((i) => (i.id === id && i.status === 'running' ? { ...i, status: 'queued', attempts: Math.max(0, i.attempts - 1) } : i)) }; continue; }
        const attempt = r.items.find((i) => i.id === id)?.attempts || 1;
        try { const ref = await worker(id, { attempt, signal: opts.signal }); r = markDone(r, id, typeof ref === 'string' ? ref : ''); }
        catch (err) { r = markFailed(r, id, err?.name === 'AbortError' ? 'Stopped' : err?.message || 'Failed'); }
      }
    };
    await Promise.all(Array.from({ length: Math.min(o.concurrency, ids.length) }, lane));
    emit();
    if (opts.signal?.aborted && r.state !== 'cancelled') r = cancelRun(r);
    if (!stopped() && o.throttleMs && r.items.some((i) => i.status === 'queued')) await sleep(o.throttleMs);
  }
  if (opts.signal?.aborted && r.state !== 'cancelled') r = cancelRun(r);
  emit();
  return r;
}

// ---------------------------------------------------------------------------------------------------------------
// storage (the signed-in owner's own key only)

export const runKey = (ownerId, campaignId) => `outreach-bulk-run:${String(ownerId || 'local').slice(0, 80)}:${String(campaignId || 'draft').slice(0, 60)}`;
export const saveRun = (storage, ownerId, r) => { try { storage?.setItem(runKey(ownerId, r.campaignId), JSON.stringify(r)); return true; } catch { return false; } };
export function loadRun(storage, ownerId, campaignId) {
  try {
    const r = JSON.parse(storage?.getItem(runKey(ownerId, campaignId)) || 'null');
    if (!r || r.v !== 1 || !Array.isArray(r.items) || !Array.isArray(r.deferred) || r.items.length > HARD_MAX) return null;
    return r;
  } catch { return null; }
}
/** A saved run that was still running when the tab closed. The studio offers "Continue" (recoverRun) instead of starting over. */
export const isInterrupted = (r) => !!r && r.state === 'running' && r.items.some((i) => i.status === 'running' || i.status === 'queued');

// ---------------------------------------------------------------------------------------------------------------
// export

const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

/**
 * Links and readiness as CSV. `rows` are readinessFor results; `links` maps prospect id -> {link, pageUrl}. Email is added only on request.
 */
export function readinessCsv(rows, { links = {}, contacts = [], includeEmail = false } = {}) {
  const byId = new Map((contacts || []).map((c) => [String(c.id), c]));
  const header = ['name', 'company', ...(includeEmail ? ['email'] : []), 'state', 'score', ...READINESS_FIELDS, 'missing', 'video_link', 'page_link'];
  const lines = [header.join(',')];
  (rows || []).forEach((r) => {
    const l = links[r.id] || {};
    lines.push([r.name, r.company, ...(includeEmail ? [byId.get(r.id)?.email || ''] : []), r.state, r.score, ...READINESS_FIELDS.map((f) => (r.fields[f] ? 'yes' : 'no')), r.missing.join('; '), l.link || '', l.pageUrl || ''].map(cell).join(','));
  });
  return lines.join('\r\n');
}
