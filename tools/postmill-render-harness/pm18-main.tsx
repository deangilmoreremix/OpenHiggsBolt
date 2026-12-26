/**
 * QA host page for PM-18 (OpenHiggsBolt): the page the ORIGINAL Postmill Bulk Create dialog talks to for a 100-business run. Built from THIS
 * repo's real host pieces exactly like pm17-main.tsx / gaps-main.tsx (see their headers):
 *
 * REAL:  PostmillBulkBridgeHost, the persistent bridge (postmillBatchBridge.ts) with the real bulkBatchStore on IndexedDB, buildFactoryProjects,
 *        createBulkRenderQueue, exportPersonalizedVideo (+ claimRenderSlot), bulkZipExport.exportBatch, the token route logic.
 * QA-ONLY (named in the evidence README):
 *   - the upload adapter is a local same-origin sink (`PUT /__sink/<name>`) that answers like a Supabase public object URL;
 *   - `extraAllowedOrigins` allows this page's own origin for row images;
 *   - throwaway in-memory Ed25519 signing key, fake signed-in session (no Clerk);
 *   - ONE fault injector: `__pm18.injectRenderFailure(label)` makes the real exporter's FIRST call for that business return an error
 *     (labelled INJECTED in the dialog error and in the event log). Every other call goes to exportPersonalizedVideo unchanged;
 *   - read-only instrumentation: heap / storage samples, store listing, ZIP export + chunked upload to the sink, an editability check.
 */
import { logToServer, paid, external, realFetch } from './pm17-instrument'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { PostmillBulkBridgeHost } from '../../src/shared/personalization/PostmillBulkBridgeHost'
import { buildBridgeVerifierConfig } from '../../src/shared/personalization/postmillBridgeConfig'
import { startPersistentHostBridge, type PersistenceEvent, type RenderEvent } from '../../src/shared/personalization/postmillBatchBridge'
import { createIndexedDbBatchStore, countBatch, sha256Hex } from '../../src/shared/personalization/bulkBatchStore'
import { buildFactoryProjects } from '../../src/shared/personalization/bulkVideoFactory'
import { exportBatch, type BatchExport } from '../../src/shared/personalization/bulkZipExport'
import { settingsForAspect } from '../../src/shared/personalization/exportAllAspects'
import { applyLayoutPreset, createDefaultPreviewSettings } from '../../src/shared/personalization/preview/presets'
import { exportPersonalizedVideo } from '../../src/shared/personalization/webExport'
import type { PreviewAspectRatio, PreviewInputProps } from '../../src/shared/personalization/preview/types'
import type { PostmillMasterCatalog } from '../../src/shared/personalization/postmillMasters'
import type { ExportOptionsLike, ExportResultLike } from '../../services/postmill/bridge/src/runner'

interface QaConfig { publicKeyPem: string; postmillOrigin: string; assetBase: string }

let bridgeStatus = 'starting'
const OWNER = `tab-${Math.random().toString(36).slice(2, 8)}`
const events: Array<{ t: number; kind: string; data: unknown }> = []
const note = (kind: string, data: unknown) => { events.push({ t: Date.now(), kind, data }); logToServer(kind, data); const el = document.getElementById('log'); if (el) el.textContent = `${kind} ${JSON.stringify(data).slice(0, 160)}` }
const injected = new Map<string, number>() // business name -> remaining injected render failures

function masterFor(aspect: PreviewAspectRatio, base: string): PreviewInputProps {
  const settings = applyLayoutPreset(createDefaultPreviewSettings({ aspectRatio: aspect, durationInFrames: 150 }), 'product-showcase')
  return {
    videoUrl: `${base}/${aspect === '9:16' ? 'master-9x16.mp4' : 'master-16x9.mp4'}`, posterUrl: null, isImageSource: false, settings,
    brand: { businessName: '', headline: '', offer: '', cta: '', phone: '', website: '', logoUrl: null, productUrl: null, serviceUrl: null }, audioUrl: null,
  }
}

async function main() {
  const cfg = await (await realFetch('/__pm17/config')).json() as QaConfig
  const masters: Record<string, PreviewInputProps> = { 'qa-master-16x9': masterFor('16:9', cfg.assetBase), 'qa-master-9x16': masterFor('9:16', cfg.assetBase) }
  const catalog: PostmillMasterCatalog = {
    masters: [
      { id: 'qa-master-16x9', label: 'QA master 16:9 (product showcase)' },
      { id: 'qa-master-9x16', label: 'QA master 9:16 (product showcase)' },
    ],
    resolve: async (id) => (masters[id] ? structuredClone(masters[id]) : null),
  }
  const config = buildBridgeVerifierConfig('go', cfg.publicKeyPem, cfg.postmillOrigin, { allowLoopbackHttp: true })
  if (!config) throw new Error('bridge verifier config could not be built')
  const store = createIndexedDbBatchStore()
  let lastExport: BatchExport | null = null

  // QA sink; the returned URL is shaped like a Supabase public object URL (gaps-vite.config.mjs serves it, with `?download=` as an attachment).
  const upload = async (blob: Blob, meta: { batchId: string; rowIndex: number; aspect: string; extension: string }) => {
    const name = `${meta.batchId}-row${meta.rowIndex + 1}-${meta.aspect.replace(':', 'x')}.${meta.extension}`
    const r = await realFetch(`/__sink/${name}`, { method: 'PUT', body: blob })
    if (!r.ok) throw new Error(`QA sink answered ${r.status}`)
    return { url: `${location.origin}/storage/v1/object/public/personalization-assets/${name}` }
  }
  // The real exporter, wrapped ONLY to let QA inject one failure per armed business (first call).
  const exportVideo = async (opts: ExportOptionsLike<PreviewInputProps>): Promise<ExportResultLike> => {
    const label = opts.inputProps.brand.businessName
    const left = injected.get(label) ?? 0
    if (left > 0) {
      injected.set(label, left - 1)
      await new Promise((r) => setTimeout(r, 400))
      note('INJECTED-render-failure', { label })
      return { ok: false, reason: 'error', error: 'INJECTED FAULT (QA): this row was told to fail its first render attempt.' } as ExportResultLike
    }
    return exportPersonalizedVideo(opts) as Promise<ExportResultLike>
  }

  const startBridge = (o: Parameters<typeof startPersistentHostBridge>[0], win?: Window) => startPersistentHostBridge(o, {
    store, upload, exportVideo, ownerId: OWNER, mediaUrlOptions: { extraAllowedOrigins: [location.origin] },
    onRenderEvent: (e: RenderEvent) => note('render-event', e),
    onPersistenceEvent: (e: PersistenceEvent) => note('persistence-event', e),
  }, win)

  createRoot(document.getElementById('root')!).render(
    <PostmillBulkBridgeHost config={config} tokenEndpoint="/__pm17/token" loadCatalog={async () => catalog} getApiKey={() => ''}
      startBridge={startBridge} onStatus={(s) => { bridgeStatus = s; note('bridge-status', s) }} />,
  )
  document.getElementById('open-postmill')!.addEventListener('click', () => { window.open(`${cfg.postmillOrigin}/media/designer`, 'postmill-designer') })

  const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
  const mem = () => (performance as unknown as { memory?: { usedJSHeapSize: number; totalJSHeapSize: number } }).memory
  const api = {
    get status() { return bridgeStatus }, owner: OWNER, config: { postmillOrigin: cfg.postmillOrigin, assetBase: cfg.assetBase },
    events: () => events.slice(), paid: () => ({ count: paid.count, urls: paid.urls.slice() }), external: () => external.slice(),
    injectRenderFailure(label: string, count = 1) { injected.set(label, count); note('inject-render-failure-armed', { label, count }); return true },
    /** One memory / storage sample (JS heap needs --enable-precise-memory-info; storage.estimate covers IndexedDB). */
    async sample() {
      const m = mem()
      const est = await navigator.storage.estimate().catch(() => null) as (StorageEstimate & { usageDetails?: Record<string, number> }) | null
      return { heapUsed: m?.usedJSHeapSize ?? null, heapTotal: m?.totalJSHeapSize ?? null, storageUsage: est?.usage ?? null, storageQuota: est?.quota ?? null, idbUsage: est?.usageDetails?.indexedDB ?? null }
    },
    async persisted() { return navigator.storage.persisted?.().catch(() => null) },
    async batches() {
      const out: unknown[] = []
      for (const s of await store.listBatches()) {
        const b = (await store.loadBatch(s.batchId))!
        out.push({
          batchId: b.batchId, aspect: b.aspect, mode: b.mode, masterId: b.masterId, rows: b.rows.length, counts: countBatch(b),
          items: b.items.map((i) => ({ row: i.rowIndex + 1, id: i.id, label: i.label, status: i.status, attempts: i.attempts, interruptions: i.interruptions, error: i.error, renderMs: i.renderMs, bytes: i.output?.bytes ?? null, sha256: i.output?.sha256 ?? null, durationSec: i.output?.durationSec ?? null, width: i.output?.width ?? null, height: i.output?.height ?? null })),
        })
      }
      return out
    },
    async loadBatch(id: string) { return store.loadBatch(id) },
    /** Reads every saved output of every batch back from IndexedDB and re-hashes it against the hash recorded when it was saved. */
    async verifyStore() {
      const out: Array<{ batchId: string; row: number; label: string; status: string; ok: boolean; sha256: string | null; bytes: number | null; error?: string }> = []
      for (const s of await store.listBatches()) {
        const b = (await store.loadBatch(s.batchId))!
        for (const it of b.items) {
          if (!it.output) { out.push({ batchId: b.batchId, row: it.rowIndex + 1, label: it.label, status: it.status, ok: false, sha256: null, bytes: null }); continue }
          try {
            const blob = await store.getOutput(it.output.key)
            if (!blob) { out.push({ batchId: b.batchId, row: it.rowIndex + 1, label: it.label, status: it.status, ok: false, sha256: null, bytes: null, error: 'missing' }); continue }
            const sha = hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))
            out.push({ batchId: b.batchId, row: it.rowIndex + 1, label: it.label, status: it.status, ok: sha === it.output.sha256 && blob.size === it.output.bytes, sha256: sha, bytes: blob.size })
          } catch (e) { out.push({ batchId: b.batchId, row: it.rowIndex + 1, label: it.label, status: it.status, ok: false, sha256: null, bytes: null, error: String(e) }) }
        }
      }
      return out
    },
    /** The host's own ZIP export (bulkZipExport.exportBatch) of one batch from the store. Archives are uploaded to the sink in 8 MB chunks `zip-<name>.<n>`. */
    async exportZip(o: { batchId: string; capBytes: number; namePrefix: string }) {
      const batch = await store.loadBatch(o.batchId)
      if (!batch) throw new Error('no such batch')
      lastExport = await exportBatch(store, batch, { capBytes: o.capBytes, paidGenerationRequests: paid.count, generatedAt: new Date(), namePrefix: o.namePrefix })
      const chunkSize = 8 * 1024 * 1024
      const uploaded: Array<{ name: string; chunks: number }> = []
      for (const a of lastExport.archives) {
        let n = 0
        for (let off = 0; off < a.blob.size; off += chunkSize, n++) {
          const r = await realFetch(`/__sink/zip-${a.name}.${n}`, { method: 'PUT', body: await a.blob.slice(off, off + chunkSize).arrayBuffer() })
          if (!r.ok) throw new Error('zip chunk upload failed')
        }
        uploaded.push({ name: a.name, chunks: n })
      }
      return { archives: lastExport.archives.map((a) => ({ name: a.name, bytes: a.bytes, sha256: a.sha256, files: a.files.length })), uploaded, manifest: lastExport.manifest, usage: lastExport.usage, errorReport: lastExport.errorReport, unreadable: lastExport.unreadable, oversize: lastExport.oversize }
    },
    /**
     * Editability: rebuild every project from the PERSISTED batch record (its rows + field map) and the master, prove the batch key
     * (a hash of every project's input props) is reproduced, each project survives a JSON round trip with its own row's values and a
     * distinct id, then change the headline of one project and render it with the real exporter (editor UI NOT opened).
     */
    async editability(o: { batchId: string; masterId: string; rerenderRow: number; newHeadline: string; newName: string }) {
      const batch = await store.loadBatch(o.batchId)
      if (!batch) throw new Error('no such batch')
      const master = masters[o.masterId]
      const aspects = batch.aspect.split('+') as PreviewAspectRatio[]
      const built = buildFactoryProjects(o.masterId, structuredClone(master), batch.rows, batch.fieldMap, { extraAllowedOrigins: [location.origin] })
      const items = built.projects.filter((p) => p.ready).flatMap((p) => aspects.map((a) => ({ id: `${p.id}@${a}`, project: p, inputProps: { ...p.inputProps, settings: settingsForAspect(p.inputProps.settings, a) } })))
      const key = `pm-${(await sha256Hex(new TextEncoder().encode(JSON.stringify([o.masterId, [...aspects].sort(), items.map((i) => [i.id, i.inputProps])])))).slice(0, 32)}`
      const problems: string[] = []; const ids = new Set<string>(); const names = new Set<string>(); let roundTrips = 0
      for (const it of items) {
        const row = batch.rows[it.project.rowIndex] as Record<string, string>
        const rt = JSON.parse(JSON.stringify(it.inputProps)) as PreviewInputProps
        const same = JSON.stringify(rt) === JSON.stringify(it.inputProps)
        const own = rt.brand.businessName === row.businessName && rt.brand.offer === row.offer && rt.brand.cta === row.cta && rt.brand.headline === row.headline && rt.brand.phone === row.phone && rt.brand.website === row.website
          && rt.settings.brandColors.primary === row.primaryColor && rt.brand.logoUrl === row.logoUrl && rt.brand.productUrl === row.productUrl && rt.videoUrl === master.videoUrl && Array.isArray(rt.settings.layers)
        if (same && own) { roundTrips++; ids.add(it.id); names.add(rt.brand.businessName) } else problems.push(`row ${it.project.rowIndex + 1}: same=${same} own=${own}`)
      }
      const target = items.find((i) => i.project.rowIndex === o.rerenderRow)!
      const edited = JSON.parse(JSON.stringify(target.inputProps)) as PreviewInputProps
      edited.brand.headline = o.newHeadline
      edited.brand.businessName = o.newName
      edited.settings.layers = edited.settings.layers.map((l) => (l.kind === 'headline' && l.text ? { ...l, text: o.newHeadline } : l.kind === 'businessName' && l.text ? { ...l, text: o.newName } : l))
      const t0 = performance.now()
      const res = await exportPersonalizedVideo({ inputProps: edited, signal: new AbortController().signal, onProgress: () => {} })
      if (!res.ok) throw new Error(`re-render failed: ${res.error}`)
      const name = `reedit-row${o.rerenderRow + 1}-${Date.now()}.mp4`
      const put = await realFetch(`/__sink/${name}`, { method: 'PUT', body: res.blob })
      return {
        batchId: batch.batchId, keyRecomputedFromPersistedRows: key, keyMatchesRenderedBatch: key === batch.batchId, projects: items.length, distinctIds: ids.size, distinctBusinessNames: names.size, jsonRoundTrips: roundTrips, problems,
        reRender: { row: o.rerenderRow + 1, originalName: target.inputProps.brand.businessName, originalHeadline: target.inputProps.brand.headline, newName: o.newName, newHeadline: o.newHeadline, sinkName: name, sinkOk: put.ok, bytes: res.blob.size, ms: Math.round(performance.now() - t0) },
      }
    },
  }
  ;(window as unknown as { __pm17: typeof api; __pm18: typeof api }).__pm17 = api
  ;(window as unknown as { __pm18: typeof api }).__pm18 = api
  note('host-ready', { owner: OWNER, origin: location.origin })
}

main().catch((e) => { note('host-error', String(e)); throw e })
