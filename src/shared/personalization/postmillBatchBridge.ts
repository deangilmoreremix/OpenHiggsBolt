/**
 * SUPERSEDED IN THE APP (2026-12-30): `SocialBridge` now mounts `PostmillBulkBridgeHost` with `durable`, which uses the shared durable engine
 * (`postmillHostEngine.ts` through `postmillDurableBridge.ts`, the same design remix-new-editor runs: the batch is keyed by the bridge's own batch id, a
 * reload resumes the unfinished approved rows by itself and the history panel gets live Retry / Render / Cancel). Batches this file wrote (ids
 * `pm-<hash>`) are still read and resumed by that engine, nothing is migrated or deleted. This file stays only because the PM-17 / PM-18 /
 * dialog-gaps / paid-host / scale QA harnesses under tools/postmill-render-harness/ and its own spec still drive it; nothing in the app imports it.
 *
 * The host side of the Postmill Bulk Create "Personalized video" output WITH the durable batch store connected.
 *
 * `services/postmill/bridge/src/hostAdapters.ts` binds the bridge runner to the real engine (queue, factory, renderer, upload) but
 * keeps everything in memory: a reload loses the batch. This module builds the same `HostRuntime`, and puts the existing
 * `bulkBatchStore` (IndexedDB) underneath it WITHOUT touching the runner or the patch:
 *
 *   - each batch the runner starts gets a durable record, keyed by a hash of (master id, aspect ratios, every project's
 *     complete input props). The same rows + master + shapes therefore resolve to the same record after a reload, a closed
 *     dialog or a second click on Start, and a different master or a changed cell resolves to a new one;
 *   - every finished MP4 is saved in the store (`createBatchPersistence`) before the item counts as done, so a reload keeps the
 *     finished videos;
 *   - when the batch is started again, `loadAndRecoverBatch` checks every saved file, puts items that were mid-render back in
 *     the queue, and the runner's `exportVideo` step serves a verified saved file instead of rendering it again. The runner still
 *     delivers it (upload) and reports it like any other row, so the dialog shows all rows without re-rendering the finished ones;
 *   - failed and cancelled rows are rendered again on a new start (a person who clicks Start again wants the remainder), and
 *     only unfinished work costs render time.
 *
 * It renders with `exportPersonalizedVideo` (one render at a time, `claimRenderSlot`), uses `buildFactoryProjects` and
 * `createBulkRenderQueue`, and calls a paid service only through the optional `generate` hook (bulkGeneration.ts), which the runner reaches
 * only for a batch whose verified token carries a spend authorization (the record keeps the mode and the generation usage).
 * If the store cannot be opened the batch still renders, without durability, and the reason is reported through
 * `onPersistenceEvent`.
 */
import { createBulkRenderQueue, type BulkItemState, type BulkRenderFn, type BulkRenderQueue } from './bulkRenderQueue'
import { buildFactoryProjects, type FactoryMode, type FactoryProject, type FieldMap, type MediaUrlOptions } from './bulkVideoFactory'
import type { GenerationUsage } from './bulkGeneration'
import {
  createBatchPersistence, createBatchRecord, createDefaultBatchStore, loadAndRecoverBatch, mergeProjects, sha256Hex,
  type BatchPersistence, type BatchRecord, type BatchStore, type RecoverReport,
} from './bulkBatchStore'
import { describeMp4 } from './bulkZipExport'
import { settingsForAspect } from './exportAllAspects'
import { withTextColumns } from './preview/textColumn'
import { uploadPersonalizationAsset } from './assetUploadService'
import { exportPersonalizedVideo } from './webExport'
import type { PreviewInputProps } from './preview/types'
import type { HostBridgeOptions } from '../../../services/postmill/bridge/src/hostAdapters'
import {
  createRenderBridgeHost, type ExportOptionsLike, type ExportResultLike, type HostRuntime, type QueueFactoryOptions, type QueueLike, type RenderBridgeHost,
  type SavedProjectResult,
} from '../../../services/postmill/bridge/src/runner'
import type { VideoAspect, VideoFieldTarget } from '../../../services/postmill/bridge/src/protocol'
import { createHostVerifier } from '../../../services/postmill/bridge/src/verifier'

export type PersistenceEvent =
  | { kind: 'batch-open'; batchKey: string; resumed: boolean; items: number; preserved: number; requeuedFromRendering: number; requeuedMissingOutput: number; added: number; skippedDuplicates: number }
  | { kind: 'store-unavailable'; reason: string }
  | { kind: 'store-error'; message: string }
  | { kind: 'pruned'; batches: number }
export type RenderEvent =
  | { kind: 'render-start' | 'cache-hit'; id: string; label: string; aspect: string }
  | { kind: 'render-end'; id: string; label: string; aspect: string; ok: boolean; ms: number; bytes: number | null; error?: string }

export interface PersistentBridgeDeps {
  /** Default: the IndexedDB store (memory when IndexedDB is unavailable). */
  store?: BatchStore
  /**
   * Where a finished MP4 goes. Default: the app's storage upload with the customer's own key (as hostAdapters does).
   * A QA harness can replace it with a local sink; production never passes it.
   */
  upload?: HostRuntime<PreviewInputProps>['upload']
  /** Test seam; default is the real `exportPersonalizedVideo`. */
  exportVideo?: HostRuntime<PreviewInputProps>['exportVideo']
  /** QA only: `extraAllowedOrigins` for the row media URL policy. The production caller never passes it. */
  mediaUrlOptions?: MediaUrlOptions
  /** This tab's lease owner id in the batch record. */
  ownerId?: string
  /** Batches untouched for this long are deleted (with their saved files) when a batch opens. 0 = never. Default 14 days. */
  pruneAfterMs?: number
  heartbeatMs?: number
  now?: () => number
  onRenderEvent?: (event: RenderEvent) => void
  onPersistenceEvent?: (event: PersistenceEvent) => void
}

const DAY = 86_400_000
const SEP = '@'

interface BuildCall { masterId: string; rows: Array<Record<string, unknown>>; map: FieldMap; master: PreviewInputProps; mode: FactoryMode; generation?: GenerationUsage }
interface Origin { project: FactoryProject; build: BuildCall; aspect: VideoAspect | null }

const textBytes = (s: string): Uint8Array => new TextEncoder().encode(s)
const hostFields = (map: Record<string, VideoFieldTarget | null>): FieldMap => map as unknown as FieldMap

export function createPersistentHostBridge(o: HostBridgeOptions, deps: PersistentBridgeDeps = {}): RenderBridgeHost {
  const now = deps.now ?? Date.now
  const ownerId = deps.ownerId ?? `tab-${Math.random().toString(36).slice(2, 10)}`
  const emitP = (e: PersistenceEvent) => { try { deps.onPersistenceEvent?.(e) } catch { /* diagnostics only */ } }
  const emitR = (e: RenderEvent) => { try { deps.onRenderEvent?.(e) } catch { /* diagnostics only */ } }
  let store: BatchStore | null = deps.store ?? null
  const openStore = (): BatchStore | null => {
    if (store) return store
    try { store = createDefaultBatchStore(); return store } catch (e) { emitP({ kind: 'store-unavailable', reason: String(e instanceof Error ? e.message : e) }); return null }
  }

  // Provenance of every object handed to the runner, so the queue wrapper can tell which project, row and shape an item is.
  const projectOrigin = new WeakMap<object, { project: FactoryProject; build: BuildCall }>()
  const itemOrigin = new WeakMap<object, Origin>()
  const itemQueue = new WeakMap<object, { queue: PersistentQueue; id: string }>()

  interface PersistentQueue {
    cachedOutput(id: string): Promise<{ blob: Blob; mimeType: string; extension: string } | null>
    /** Resolves once the durable batch record is open (or could not be). */
    opened(): Promise<void>
    /** The batch record's writer, or null while there is no durable store. */
    persist(): BatchPersistence | null
  }
  // Which queue holds a factory project (item ids are `${projectId}@${aspect}`) and which holds a bridge batch: the saved-project and
  // upload steps of the runner only know those ids, and they record their results in that queue's durable batch record.
  const queueOfProject = new Map<string, PersistentQueue>()
  const queueOfBatch = new Map<string, PersistentQueue>()

  const createQueue = (options: QueueFactoryOptions<PreviewInputProps>): QueueLike<PreviewInputProps> => {
    let persistence: BatchPersistence | null = null
    let batch: { key: string; store: BatchStore } | null = null
    const preserved = new Set<string>()
    let ready: Promise<void> = Promise.resolve()
    let opening = 0
    let cancelWhileOpening = false
    const self: PersistentQueue = {
      opened: () => ready,
      persist: () => persistence,
      async cachedOutput(id) {
        if (!preserved.has(id) || !persistence || !batch) return null
        const item = persistence.current().items.find((i) => i.id === id)
        if (!item?.output) return null
        const blob = await batch.store.getOutput(item.output.key).catch(() => null)
        if (!blob || blob.size !== item.output.bytes) return null
        return { blob, mimeType: item.output.mimeType, extension: item.output.extension }
      },
    }

    const real: BulkRenderQueue = createBulkRenderQueue({
      render: options.render as BulkRenderFn,
      maxBusyRetries: options.maxBusyRetries, busyDelayMs: options.busyDelayMs, sleep: options.sleep,
      onChange: (items: BulkItemState[], counts) => {
        options.onChange(items, counts)
        // A file served from the store is already saved and must not be re-stored or have its saved reference reset.
        persistence?.onChange(items.filter((i) => !preserved.has(i.id)))
      },
    })

    const open = async (items: Array<{ id: string; label: string; inputProps: PreviewInputProps }>): Promise<void> => {
      const origins = items.map((i) => ({ item: i, origin: itemOrigin.get(i.inputProps) }))
      if (origins.some((x) => !x.origin)) return emitP({ kind: 'store-unavailable', reason: 'a queued item was not created by this bridge' })
      const s = openStore()
      if (!s) return
      try {
        const build = origins[0].origin!.build
        const aspects = [...new Set(origins.map((x) => x.origin!.aspect).filter((a): a is VideoAspect => !!a))].sort()
        const key = `pm-${(await sha256Hex(textBytes(JSON.stringify([build.masterId, aspects, items.map((i) => [i.id, i.inputProps])])))).slice(0, 32)}`
        // One factory-shaped project per (row, shape): id `${projectId}@${aspect}` is exactly the queue item id.
        const projects: FactoryProject[] = origins.map(({ item, origin }) => ({
          ...origin!.project, id: item.id, idempotencyKey: `${origin!.project.idempotencyKey}${SEP}${origin!.aspect ?? ''}`, label: item.label, inputProps: item.inputProps,
        }))
        const settings = build.master.settings
        const durationSec = settings.fps > 0 ? settings.durationInFrames / settings.fps : null
        let record: BatchRecord
        let report: RecoverReport | null = null
        let added = projects.length, skippedDuplicates = 0
        const existing = await s.loadBatch(key)
        if (existing) {
          // A refresh/crash recovery: no other tab is rendering (the renderer allows one render per page), so every old lease is dead.
          const recovered = (await loadAndRecoverBatch(s, key, { ownerId, staleAfterMs: 0 }))!
          report = recovered.report
          const merged = mergeProjects(recovered.batch, projects, now())
          record = merged.batch; added = merged.added; skippedDuplicates = merged.skippedDuplicates
        } else {
          record = createBatchRecord({ batchId: key, masterId: build.masterId, mode: build.mode, aspect: aspects.join('+'), durationSec, fieldMap: build.map, rows: build.rows, projects, ...(build.generation ? { generation: build.generation } : {}), now: now() }).batch
        }
        await s.saveBatch(record)
        batch = { key, store: s }
        for (const it of record.items) if (it.status === 'done' && it.output) preserved.add(it.id)
        persistence = createBatchPersistence({
          store: s, batch: record, ownerId, now, heartbeatMs: deps.heartbeatMs,
          getBlob: (id) => real.getBlob(id),
          getMeta: (id) => { const q = real.items().find((i) => i.id === id); return { mimeType: q?.mimeType ?? null, extension: q?.extension ?? null } },
          describeOutput: describeMp4,
          onError: (message) => emitP({ kind: 'store-error', message }),
        })
        persistence.onChange(real.items().filter((i) => !preserved.has(i.id)))
        emitP({
          kind: 'batch-open', batchKey: key, resumed: !!existing, items: record.items.length, preserved: preserved.size,
          requeuedFromRendering: report?.requeuedFromRendering.length ?? 0, requeuedMissingOutput: report?.requeuedMissingOutput.length ?? 0, added, skippedDuplicates,
        })
        const horizon = deps.pruneAfterMs ?? 14 * DAY
        if (horizon > 0) {
          const old = (await s.listBatches()).filter((b) => b.batchId !== key && b.batchId.startsWith('pm-') && now() - b.updatedAt > horizon)
          for (const b of old) await s.deleteBatch(b.batchId)
          if (old.length) emitP({ kind: 'pruned', batches: old.length })
        }
      } catch (e) {
        persistence = null; batch = null; preserved.clear()
        emitP({ kind: 'store-unavailable', reason: String(e instanceof Error ? e.message : e) })
      }
    }

    return {
      add(items) {
        for (const it of items) { itemQueue.set(it.inputProps, { queue: self, id: it.id }); queueOfProject.set(it.id.slice(0, it.id.lastIndexOf(SEP)), self) }
        real.add(items)
        opening++
        ready = ready.then(() => open(items)).finally(() => { opening-- })
      },
      async start(opts) {
        await ready
        // Rendering an item is the person's approval of it: remember which rows were approved (a batch can hold projects that wait).
        const ids = opts?.ids ? new Set(opts.ids) : null
        persistence?.update((b) => ({ ...b, items: b.items.map((i) => (i.status === 'queued' && (!ids || ids.has(i.id)) ? { ...i, approved: true } : i)) }))
        const run = real.start(opts)
        if (cancelWhileOpening) { cancelWhileOpening = false; real.cancel() }
        return run
      },
      // A cancel that arrives while the batch record is still being opened would be lost (start() clears it); remember it.
      cancel() { if (opening > 0) cancelWhileOpening = true; real.cancel() },
      retry(ids) { real.retry(ids) },
      isRunning: () => real.isRunning(),
      items: () => real.items(),
      counts: () => real.counts(),
    }
  }

  const baseUpload: HostRuntime<PreviewInputProps>['upload'] = deps.upload ?? (o.getApiKey
    ? async (blob, meta) => {
      const apiKey = o.getApiKey?.() ?? ''
      const file = new File([blob], `${meta.batchId}-row${meta.rowIndex + 1}-${meta.aspect.replace(':', 'x')}.${meta.extension}`, { type: meta.mimeType })
      const { url } = await uploadPersonalizationAsset(apiKey, { file, workspaceId: o.workspaceId })
      return { url }
    }
    : undefined)

  /** Keeps the https link of each uploaded video in the batch record (a reloaded page can still offer "Open video"). */
  const upload: HostRuntime<PreviewInputProps>['upload'] = baseUpload ? async (blob, meta) => {
    const out = await baseUpload(blob, meta)
    const suffix = `${SEP}${meta.aspect}`
    queueOfBatch.get(meta.batchId)?.persist()?.update((b) => ({
      ...b,
      items: b.items.map((i) => (i.rowIndex === meta.rowIndex && i.id.endsWith(suffix) ? { ...i, delivery: { url: out.url, ...(out.downloadUrl ? { downloadUrl: out.downloadUrl } : {}) } } : i)),
    }))
    return out
  } : undefined

  /** One editable project per row (bulkProjects.ts), remembered in the batch record so a re-start does not save (or look them up) again. */
  const saveProjects: HostRuntime<PreviewInputProps>['saveProjects'] = o.saveProjects ? async (ctx) => {
    const q = ctx.projects[0] ? queueOfProject.get(ctx.projects[0].id) : undefined
    if (q) { queueOfBatch.set(ctx.batchId, q); await q.opened() }
    const persistence = q?.persist() ?? null
    const known = new Map((persistence?.current().projects ?? []).filter((p) => p.savedId).map((p) => [p.rowIndex, p]))
    const results: SavedProjectResult[] = []
    const remember = (r: SavedProjectResult) => {
      if (!r.projectId) return
      persistence?.update((b) => ({ ...b, projects: b.projects.map((p) => (p.rowIndex === r.rowIndex ? { ...p, savedId: r.projectId!, projectUrl: r.projectUrl } : p)) }))
    }
    const todo = ctx.projects.filter((p) => {
      const have = known.get(p.rowIndex)
      if (!have) return true
      const r = { rowIndex: p.rowIndex, projectId: have.savedId!, projectUrl: have.projectUrl ?? null }
      results.push(r); ctx.onSaved(r)
      return false
    })
    if (todo.length > 0) {
      const saved = await o.saveProjects!({ ...ctx, projects: todo, onSaved: (r) => { remember(r); ctx.onSaved(r) } })
      for (const r of saved) { remember(r); if (!results.some((x) => x.rowIndex === r.rowIndex)) results.push(r) }
    }
    return results
  } : undefined

  const exportVideo = async (opts: ExportOptionsLike<PreviewInputProps>): Promise<ExportResultLike> => {
    const link = itemQueue.get(opts.inputProps)
    const origin = itemOrigin.get(opts.inputProps)
    const id = link?.id ?? ''
    const label = opts.inputProps.brand.businessName
    const aspect = origin?.aspect ?? opts.inputProps.settings.aspectRatio
    const cached = link ? await link.queue.cachedOutput(link.id) : null
    if (cached) {
      emitR({ kind: 'cache-hit', id, label, aspect })
      opts.onProgress(1)
      return { ok: true, blob: cached.blob, mimeType: cached.mimeType, extension: cached.extension, warning: null }
    }
    emitR({ kind: 'render-start', id, label, aspect })
    const t0 = Date.now()
    const result = await (deps.exportVideo ?? ((x) => exportPersonalizedVideo(x) as Promise<ExportResultLike>))(opts)
    emitR({ kind: 'render-end', id, label, aspect, ok: result.ok, ms: Date.now() - t0, bytes: result.ok ? result.blob.size : null, ...(result.ok ? {} : { error: result.error }) })
    return result
  }

  const runtime: HostRuntime<PreviewInputProps> = {
    verifier: createHostVerifier(o.verifier),
    issueToken: o.issueToken,
    masters: o.masters,
    resolveMaster: o.resolveMaster,
    buildProjects: (masterId, master, rows, map, meta) => {
      const built = buildFactoryProjects(masterId, master, rows, hostFields(map), deps.mediaUrlOptions)
      const build: BuildCall = { masterId, rows, map: hostFields(map), master, mode: meta?.mode ?? 'free', ...(meta?.generation ? { generation: meta.generation as GenerationUsage } : {}) }
      for (const project of built.projects) projectOrigin.set(project.inputProps, { project, build })
      return built
    },
    reshapeAspect: (inputProps, aspect) => {
      const out = { ...inputProps, settings: withTextColumns(settingsForAspect(inputProps.settings, aspect)) }
      const from = projectOrigin.get(inputProps)
      if (from) itemOrigin.set(out, { ...from, aspect })
      return out
    },
    createQueue,
    exportVideo,
    upload,
    saveProjects,
    createObjectUrl: (blob) => URL.createObjectURL(blob),
    revokeObjectUrl: (url) => URL.revokeObjectURL(url),
    postTo: (source, message, origin) => (source as Window).postMessage(message, origin),
    onEvent: o.onEvent,
    discoverChannels: o.discoverChannels, // AG-01: answers `channels.request`
    requestNativePublish: o.requestNativePublish, // PUB-02: answers `publish.request`
    requestNativeAction: o.requestNativeAction, // PORT-FIX-02 phase 2c: answers `action.request` (approved remote delete)
    generate: o.generate, // Hybrid / Full: the ledger-backed hook (bulkGeneration.ts); without it the paid modes are not offered
  }
  return createRenderBridgeHost(runtime)
}

/** Start listening on the host window. Returns a function that detaches and releases blob URLs. */
export function startPersistentHostBridge(o: HostBridgeOptions, deps: PersistentBridgeDeps = {}, win: Window = window): () => void {
  const host = createPersistentHostBridge(o, deps)
  const detach = host.attach(win)
  return () => { detach(); host.dispose() }
}
