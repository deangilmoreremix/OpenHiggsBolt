/**
 * QA host page for the dialog-gaps run (OpenHiggsBolt): the page a Postmill Bulk Create dialog talks to, built from THIS repo's real
 * host pieces, exactly like pm17-main.tsx (see its header for what is real and what is QA-only), plus ONE QA switch:
 * `__gaps.setSinkMode('supa' | 'cors' | 'plain')` chooses what the local upload sink answers, so one run can show the storage
 * behaviours the dialog's Download button has to cope with:
 *   'supa'  -> https://<host>/storage/v1/object/public/personalization-assets/<file>  (shaped like a Supabase public object URL; with
 *              `?download=<name>` the QA server answers Content-Disposition: attachment, as Supabase storage does; NO CORS headers)
 *   'cors'  -> https://<host>/__sink/<file>   with `Access-Control-Allow-Origin: *`
 *   'plain' -> https://<host>/__sink/<file>   no CORS headers, no attachment option
 * The OpenHiggsBolt host has no reload-resume (batches are keyed by content), so there is no `resume` here.
 */
import { logToServer, paid, external, realFetch } from './pm17-instrument'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { PostmillBulkBridgeHost } from '../../src/shared/personalization/PostmillBulkBridgeHost'
import { buildBridgeVerifierConfig } from '../../src/shared/personalization/postmillBridgeConfig'
import { startPersistentHostBridge, type PersistenceEvent, type RenderEvent } from '../../src/shared/personalization/postmillBatchBridge'
import { createIndexedDbBatchStore, countBatch } from '../../src/shared/personalization/bulkBatchStore'
import { applyLayoutPreset, createDefaultPreviewSettings } from '../../src/shared/personalization/preview/presets'
import type { PreviewAspectRatio, PreviewInputProps } from '../../src/shared/personalization/preview/types'
import type { PostmillMasterCatalog } from '../../src/shared/personalization/postmillMasters'

interface QaConfig { publicKeyPem: string; postmillOrigin: string; assetBase: string }
let bridgeStatus = 'starting'
let sinkMode: 'supa' | 'cors' | 'plain' = 'supa'
const OWNER = `tab-${Math.random().toString(36).slice(2, 8)}`
const events: Array<{ t: number; kind: string; data: unknown }> = []
const note = (kind: string, data: unknown) => { events.push({ t: Date.now(), kind, data }); logToServer(kind, data); const el = document.getElementById('log'); if (el) el.textContent = `${kind} ${JSON.stringify(data).slice(0, 160)}` }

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

  const upload = async (blob: Blob, meta: { batchId: string; rowIndex: number; aspect: string; extension: string }) => {
    const name = `${meta.batchId}-row${meta.rowIndex + 1}-${meta.aspect.replace(':', 'x')}.${meta.extension}`
    const r = await realFetch(`/__sink/${name}`, { method: 'PUT', body: blob })
    if (!r.ok) throw new Error(`QA sink answered ${r.status}`)
    return { url: sinkMode === 'supa' ? `${location.origin}/storage/v1/object/public/personalization-assets/${name}` : `${location.origin}/__sink/${name}` }
  }
  const startBridge = (o: Parameters<typeof startPersistentHostBridge>[0], win?: Window) => startPersistentHostBridge(o, {
    store, upload, ownerId: OWNER, mediaUrlOptions: { extraAllowedOrigins: [location.origin] },
    onRenderEvent: (e: RenderEvent) => note('render-event', e),
    onPersistenceEvent: (e: PersistenceEvent) => note('persistence-event', e),
  }, win)

  createRoot(document.getElementById('root')!).render(
    <PostmillBulkBridgeHost config={config} tokenEndpoint="/__pm17/token" loadCatalog={async () => catalog} getApiKey={() => ''}
      startBridge={startBridge} onStatus={(s) => { bridgeStatus = s; note('bridge-status', s) }} />,
  )
  document.getElementById('open-postmill')!.addEventListener('click', () => { window.open(`${cfg.postmillOrigin}/media/designer`, 'postmill-designer') })

  const w = window as unknown as Record<string, unknown>
  w.__pm17 = { get status() { return bridgeStatus }, owner: OWNER, events: () => events.slice() }
  w.__gaps = {
    async setSinkMode(mode: 'supa' | 'cors' | 'plain') { sinkMode = mode; await realFetch(`/__gaps/cors?on=${mode === 'cors' ? 1 : 0}`) },
    async flush() { await new Promise((r) => setTimeout(r, 300)) },
    async batches() {
      const out: unknown[] = []
      for (const s of await store.listBatches()) {
        const b = (await store.loadBatch(s.batchId))!
        out.push({ batchId: b.batchId, counts: countBatch(b), items: b.items.map((i) => ({ row: i.rowIndex + 1, label: i.label, status: i.status, attempts: i.attempts, interruptions: i.interruptions, hasOutput: !!i.output, sha256: i.output?.sha256 ?? null })) })
      }
      return out
    },
    paidCalls: () => paid.count,
    external: () => external.slice(),
  }
  note('host-ready', { owner: OWNER, origin: location.origin })
}
main().catch((e) => { note('host-error', String(e)); throw e })
