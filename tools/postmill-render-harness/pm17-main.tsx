/**
 * QA host page for PM-17: the page a Postmill Bulk Create dialog talks to, built from THIS repo's real host pieces.
 *
 * REAL:  PostmillBulkBridgeHost (the production React component), the persistent bridge (postmillBatchBridge.ts), the bridge
 *        runner/verifier/token code, buildFactoryProjects, createBulkRenderQueue, exportPersonalizedVideo (+ claimRenderSlot),
 *        bulkBatchStore on IndexedDB, and the token route logic (src/lib/postmill/bridgeToken.ts, run by the dev server).
 * QA-ONLY (named in the evidence README, never part of a production path):
 *   - the upload adapter is replaced by a local same-origin sink (`PUT /__sink/<name>`), because the production uploader needs a
 *     MuAPI key and live storage;
 *   - `extraAllowedOrigins` (the existing QA-only option of the media URL policy) allows this page's own origin for row images;
 *   - the signing key is a throwaway in-memory Ed25519 key held by the dev server, and the "signed-in customer" is a fixed fake
 *     session injected into the real token route (no Clerk);
 *   - the master videos are local files served by this origin.
 */
import { logToServer, paid, external, realFetch } from './pm17-instrument'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { PostmillBulkBridgeHost } from '../../src/shared/personalization/PostmillBulkBridgeHost'
import { buildBridgeVerifierConfig } from '../../src/shared/personalization/postmillBridgeConfig'
import { startPersistentHostBridge, type PersistenceEvent, type RenderEvent } from '../../src/shared/personalization/postmillBatchBridge'
import { createIndexedDbBatchStore, sha256Hex } from '../../src/shared/personalization/bulkBatchStore'
import { buildFactoryProjects } from '../../src/shared/personalization/bulkVideoFactory'
import { settingsForAspect } from '../../src/shared/personalization/exportAllAspects'
import { applyLayoutPreset, createDefaultPreviewSettings } from '../../src/shared/personalization/preview/presets'
import { exportPersonalizedVideo } from '../../src/shared/personalization/webExport'
import type { PreviewAspectRatio, PreviewInputProps } from '../../src/shared/personalization/preview/types'
import type { PostmillMasterCatalog } from '../../src/shared/personalization/postmillMasters'

interface QaConfig { publicKeyPem: string; postmillOrigin: string; assetBase: string }

let bridgeStatus = 'starting'
const OWNER = `tab-${Math.random().toString(36).slice(2, 8)}`
const events: Array<{ t: number; kind: string; data: unknown }> = []
const note = (kind: string, data: unknown) => { events.push({ t: Date.now(), kind, data }); logToServer(kind, data); const el = document.getElementById('log'); if (el) el.textContent = `${kind} ${JSON.stringify(data).slice(0, 160)}\n${el.textContent}`.slice(0, 4000) }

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
  // The real config builder; loopback http is allowed here exactly as in a non-production build.
  const config = buildBridgeVerifierConfig('go', cfg.publicKeyPem, cfg.postmillOrigin, { allowLoopbackHttp: true })
  if (!config) throw new Error('bridge verifier config could not be built')
  const store = createIndexedDbBatchStore()

  // QA sink: stores the MP4 bytes on the dev server and returns an https URL on this origin.
  const upload = async (blob: Blob, meta: { batchId: string; rowIndex: number; aspect: string; extension: string }) => {
    const name = `${meta.batchId}-row${meta.rowIndex + 1}-${meta.aspect.replace(':', 'x')}.${meta.extension}`
    const r = await realFetch(`/__sink/${name}`, { method: 'PUT', body: blob })
    if (!r.ok) throw new Error(`QA sink answered ${r.status}`)
    return { url: `${location.origin}/__sink/${name}` }
  }

  const startBridge = (o: Parameters<typeof startPersistentHostBridge>[0], win?: Window) => startPersistentHostBridge(o, {
    store, upload, ownerId: OWNER, mediaUrlOptions: { extraAllowedOrigins: [location.origin] },
    onRenderEvent: (e: RenderEvent) => note('render-event', e),
    onPersistenceEvent: (e: PersistenceEvent) => note('persistence-event', e),
  }, win)

  const root = createRoot(document.getElementById('root')!)
  root.render(
    <PostmillBulkBridgeHost
      config={config}
      tokenEndpoint="/__pm17/token"
      loadCatalog={async () => catalog}
      getApiKey={() => ''}
      startBridge={startBridge}
      onStatus={(s) => { bridgeStatus = s; note('bridge-status', s) }}
    />,
  )

  document.getElementById('open-postmill')!.addEventListener('click', () => { window.open(`${cfg.postmillOrigin}/media/designer`, 'postmill-designer') })

  const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
  const api = {
    get status() { return bridgeStatus }, owner: OWNER, config: { postmillOrigin: cfg.postmillOrigin, assetBase: cfg.assetBase },
    events: () => events.slice(), paid: () => ({ count: paid.count, urls: paid.urls.slice() }), external: () => external.slice(),
    async listBatches() { return store.listBatches() },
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
    /**
     * Editability: rebuild every project from the PERSISTED batch record (its rows + field map) and the master, prove they equal
     * the inputProps that were rendered (the batch key is a hash of them), prove each survives a JSON round trip with its own row's
     * values, then change the text of one project and render it again with the real exporter.
     */
    async editability(o: { batchId: string; masterId: string; rerenderRow: number; newHeadline: string; newName: string }) {
      const batch = await store.loadBatch(o.batchId)
      if (!batch) throw new Error('no such batch')
      const master = masters[o.masterId]
      const aspects = batch.aspect.split('+') as PreviewAspectRatio[]
      const built = buildFactoryProjects(o.masterId, structuredClone(master), batch.rows, batch.fieldMap, { extraAllowedOrigins: [location.origin] })
      const items = built.projects.filter((p) => p.ready).flatMap((p) => aspects.map((a) => ({ id: `${p.id}@${a}`, project: p, inputProps: { ...p.inputProps, settings: settingsForAspect(p.inputProps.settings, a) } })))
      const key = `pm-${(await sha256Hex(new TextEncoder().encode(JSON.stringify([o.masterId, [...aspects].sort(), items.map((i) => [i.id, i.inputProps])])))).slice(0, 32)}`
      const problems: string[] = []; const ids = new Set<string>(); let roundTrips = 0
      for (const it of items) {
        const row = batch.rows[it.project.rowIndex]
        const rt = JSON.parse(JSON.stringify(it.inputProps)) as PreviewInputProps
        const same = JSON.stringify(rt) === JSON.stringify(it.inputProps)
        // The persisted rows are what Postmill sent: keyed by VIDEO FIELD (businessName, offer, logoUrl, ...), not by CSV column.
        const own = rt.brand.businessName === row.businessName && rt.brand.offer === row.offer && rt.brand.cta === row.cta && rt.settings.brandColors.primary === row.primaryColor
          && rt.brand.logoUrl === row.logoUrl && rt.brand.productUrl === row.productUrl && rt.videoUrl === master.videoUrl && Array.isArray(rt.settings.layers)
        if (same && own) { roundTrips++; ids.add(it.id) } else problems.push(`row ${it.project.rowIndex + 1}: same=${same} own=${own}`)
      }
      // One re-render with changed text, from the JSON round-tripped copy of a different row.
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
        batchId: batch.batchId, keyRecomputedFromPersistedRows: key, keyMatchesRenderedBatch: key === batch.batchId, projects: items.length, distinctIds: ids.size, jsonRoundTrips: roundTrips, problems,
        reRender: { row: o.rerenderRow + 1, originalName: target.inputProps.brand.businessName, originalHeadline: target.inputProps.brand.headline, newName: o.newName, newHeadline: o.newHeadline, sinkName: name, sinkOk: put.ok, bytes: res.blob.size, ms: Math.round(performance.now() - t0) },
      }
    },
  }
  ;(window as unknown as { __pm17: typeof api }).__pm17 = api
  note('host-ready', { owner: OWNER, origin: location.origin })
}

main().catch((e) => { note('host-error', String(e)); throw e })
