import { describe, it, expect, vi } from 'vitest'
import { applyLayoutPreset, createDefaultPreviewSettings } from '../preview/presets'
import type { PreviewInputProps } from '../preview/types'
import { createMemoryBatchStore, outputKey, type BatchStore } from '../bulkBatchStore'
import { createPersistentHostBridge, type PersistenceEvent, type RenderEvent } from '../postmillBatchBridge'
import { buildUsageReport } from '../bulkZipExport'
import { createBulkGenerate, type ApprovedGeneration, type ModelCatalogLike } from '../bulkGeneration'
import { signBridgeToken } from '../../../../services/postmill/bridge/src/token'
import { buildEnvelope, type BridgeMessage } from '../../../../services/postmill/bridge/src/protocol'
import { claims, envelope, POSTMILL } from '../../../../services/postmill/bridge/test/helpers'

const secret = 'q'.repeat(40)
const MASTER: PreviewInputProps = {
  videoUrl: 'https://cdn.example.com/master.mp4', posterUrl: null, isImageSource: false, audioUrl: null,
  settings: applyLayoutPreset(createDefaultPreviewSettings({ aspectRatio: '16:9', durationInFrames: 150 }), 'product-showcase'),
  brand: { businessName: '', headline: '', offer: '', cta: '', phone: '', website: '', logoUrl: null, productUrl: null, serviceUrl: null },
}
const FIELD_MAP = { Name: 'businessName', Offer: 'offer', Logo: 'logoUrl' } as const
const rows = (names: string[]) => names.map((n) => ({ Name: n, Offer: `Offer for ${n}`, Logo: `https://cdn.example.com/${n.replace(/\W/g, '')}.png` }))
const TOKEN_OPTS = { origin: POSTMILL, scope: ['render' as const], iss: 'go' as const }

interface Rig {
  bridge: ReturnType<typeof createPersistentHostBridge>
  posted: BridgeMessage[]
  uploads: Array<{ name: string; bytes: number }>
  renders: string[]
  hits: string[]
  persistence: PersistenceEvent[]
  start(names: string[], o?: { batchId?: string; aspects?: Array<'16:9' | '9:16'>; mode?: 'free' | 'hybrid' | 'full'; renderFirst?: number }): Promise<void>
  send(type: 'cancel' | 'retry-row' | 'status', payload: Record<string, unknown>, batchId: string): Promise<void>
  done(): BridgeMessage[]
}

function rig(store: BatchStore | undefined, o: { exporter?: (label: string, signal: AbortSignal) => Promise<'ok' | 'cancel' | string>; uploadFails?: Set<string>; saveProjects?: NonNullable<Parameters<typeof createPersistentHostBridge>[0]['saveProjects']>; pruneAfterMs?: number; generate?: Parameters<typeof createPersistentHostBridge>[0]['generate']; spend?: { approved: true; maxJobs: number; maxSpendUsd: number } } = {}): Rig {
  const posted: BridgeMessage[] = []
  const uploads: Rig['uploads'] = []
  const renders: string[] = []
  const hits: string[] = []
  const persistence: PersistenceEvent[] = []
  let n = 0
  let batchSeq = 0
  const bridge = createPersistentHostBridge({
    verifier: { apps: { go: { origins: [POSTMILL], key: { alg: 'HS256', secret } } } },
    issueToken: async (req) => ({ token: await signBridgeToken({ alg: 'HS256', secret }, claims({ ...TOKEN_OPTS, ...(o.spend ? { scope: ['render' as const, 'generate' as const], spend: o.spend } : {}), batchId: req.batchId })), expiresAt: Date.now() + 300_000 }),
    masters: [{ id: 'm1', label: 'Master' }],
    resolveMaster: async (id) => (id === 'm1' ? MASTER : null),
    generate: o.generate,
    saveProjects: o.saveProjects,
  }, {
    store, heartbeatMs: 0, ownerId: 'tab-test', pruneAfterMs: o.pruneAfterMs ?? 0,
    exportVideo: async ({ inputProps, signal, onProgress }) => {
      const label = inputProps.brand.businessName
      renders.push(`${label}|${inputProps.settings.aspectRatio}`)
      onProgress(0.5)
      const verdict = await (o.exporter ? o.exporter(label, signal) : Promise.resolve('ok'))
      if (verdict === 'cancel' || signal.aborted) return { ok: false, reason: 'cancelled', error: 'Cancelled' }
      if (verdict !== 'ok') return { ok: false, reason: 'render-failed', error: verdict }
      return { ok: true, blob: new Blob([`mp4:${label}:${inputProps.settings.aspectRatio}`], { type: 'video/mp4' }), mimeType: 'video/mp4', extension: 'mp4', warning: null }
    },
    upload: async (blob, meta) => {
      if (o.uploadFails?.delete(meta.label)) throw new Error('sink down')
      uploads.push({ name: `${meta.label}|${meta.aspect}`, bytes: blob.size }); return { url: `https://sink.example.com/${++n}.mp4` }
    },
    onRenderEvent: (e: RenderEvent) => { if (e.kind === 'cache-hit') hits.push(`${e.label}|${e.aspect}`) },
    onPersistenceEvent: (e) => persistence.push(e),
  })
  // The bridge replies with `source.postMessage(message, origin)`; record what Postmill would receive.
  const win = { name: 'postmill', postMessage: (m: BridgeMessage) => { posted.push(m) } }
  const handle = (data: unknown) => bridge.handleEvent({ origin: POSTMILL, data, source: win })
  const tokens = new Map<string, string>()
  const token = async (batchId: string) => {
    if (!tokens.has(batchId)) {
      const before = posted.length
      await handle(envelope('hello', { client: 'postmill-bulk-create', protocol: 1 }, { appId: 'go', batchId }))
      const caps = posted.slice(before).find((m) => m.type === 'capabilities')
      tokens.set(batchId, (caps!.payload as { token: string }).token)
    }
    return tokens.get(batchId)!
  }
  const rigObj: Rig = {
    bridge, posted, uploads, renders, hits, persistence,
    async start(names, opts = {}) {
      const batchId = opts.batchId ?? `batch_${String(++batchSeq).padStart(10, '0')}`
      await handle(envelope('start-batch', { masterId: 'm1', mode: opts.mode ?? 'free', aspectRatios: opts.aspects ?? ['16:9'], fieldMap: FIELD_MAP as never, rows: rows(names), ...(opts.renderFirst !== undefined ? { renderFirst: opts.renderFirst } : {}) }, { token: await token(batchId), appId: 'go', batchId }))
      await bridge.whenIdle()
    },
    async send(type, payload, batchId) { await handle(envelope(type, payload as never, { token: await token(batchId), appId: 'go', batchId })); await bridge.whenIdle() },
    done: () => posted.filter((m) => m.type === 'row-done'),
  }
  return rigObj
}
const ids = (r: Rig, status: string) => r.done().filter((m) => (m.payload as { status: string }).status === status).map((m) => (m.payload as { label: string }).label)
// Poll until the store has seen a condition (the persistence writes are queued behind the render).
async function until(fn: () => Promise<boolean>) { for (let i = 0; i < 200; i++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 5)) } throw new Error('condition not reached') }

describe('persistent Postmill host bridge', () => {
  it('renders every row, saves each finished MP4 in the batch store, and delivers it uploaded', async () => {
    const store = createMemoryBatchStore()
    const r = rig(store)
    await r.start(['Acme', 'Bolt', 'Cask'])
    expect(r.renders).toEqual(['Acme|16:9', 'Bolt|16:9', 'Cask|16:9'])
    expect(ids(r, 'done')).toEqual(['Acme', 'Bolt', 'Cask'])
    expect(r.uploads).toHaveLength(3)
    const open = r.persistence.find((e) => e.kind === 'batch-open')!
    expect(open).toMatchObject({ resumed: false, items: 3, preserved: 0 })
    const [summary] = await store.listBatches()
    await until(async () => (await store.listBatches())[0].done === 3)
    const batch = (await store.loadBatch(summary.batchId))!
    expect(batch.items.map((i) => [i.label, i.status, !!i.output])).toEqual([['Acme', 'done', true], ['Bolt', 'done', true], ['Cask', 'done', true]])
    expect(batch.rows).toHaveLength(3)
    expect(batch.aspect).toBe('16:9')
    for (const it of batch.items) expect(await store.hasOutput(outputKey(batch.batchId, it.id))).toBe(true)
  })

  it('a second start of the same rows (new dialog, same batch content) renders nothing again but reports every row done', async () => {
    const store = createMemoryBatchStore()
    const first = rig(store)
    await first.start(['Acme', 'Bolt'])
    await until(async () => (await store.listBatches())[0]?.done === 2)
    const second = rig(store)
    await second.start(['Acme', 'Bolt'])
    expect(second.renders).toEqual([])
    expect(second.hits).toEqual(['Acme|16:9', 'Bolt|16:9'])
    expect(ids(second, 'done')).toEqual(['Acme', 'Bolt'])
    expect(second.uploads).toHaveLength(2) // the saved file is delivered again
    expect(await store.listBatches()).toHaveLength(1) // same record, no duplicate project
    expect(second.persistence.find((e) => e.kind === 'batch-open')).toMatchObject({ resumed: true, preserved: 2, added: 0, skippedDuplicates: 2 })
  })

  it('recovers after a page reload mid-render: finished rows are kept, the interrupted row and the rest render', async () => {
    const store = createMemoryBatchStore()
    // The "old page": row 3 never finishes (its page is gone), so its record stays `rendering`.
    const gone = rig(store, { exporter: (label) => (label === 'Cask' ? new Promise(() => {}) : Promise.resolve('ok')) })
    void gone.start(['Acme', 'Bolt', 'Cask', 'Dune']) // never resolves; the reload abandons it
    await until(async () => { const b = (await store.listBatches())[0]; return !!b && b.done === 2 && gone.renders.includes('Cask|16:9') })
    await until(async () => { const b = await store.loadBatch((await store.listBatches())[0].batchId); return b?.items.find((i) => i.label === 'Cask')?.status === 'rendering' })
    const fresh = rig(store)
    await fresh.start(['Acme', 'Bolt', 'Cask', 'Dune'])
    expect(fresh.persistence.find((e) => e.kind === 'batch-open')).toMatchObject({ resumed: true, preserved: 2, requeuedFromRendering: 1 })
    expect(fresh.renders).toEqual(['Cask|16:9', 'Dune|16:9'])
    expect(fresh.hits).toEqual(['Acme|16:9', 'Bolt|16:9'])
    expect(ids(fresh, 'done').sort()).toEqual(['Acme', 'Bolt', 'Cask', 'Dune'])
    await until(async () => (await store.listBatches())[0].done === 4)
    const batch = (await store.loadBatch((await store.listBatches())[0].batchId))!
    expect(batch.items.find((i) => i.label === 'Cask')!.interruptions).toBe(1)
  })

  it('a changed cell or another shape is a different batch; a different master never reuses saved files', async () => {
    const store = createMemoryBatchStore()
    const a = rig(store)
    await a.start(['Acme', 'Bolt'])
    await until(async () => (await store.listBatches())[0]?.done === 2)
    const b = rig(store)
    await b.start(['Acme', 'Bolt'], { aspects: ['9:16'] })
    expect(b.renders).toEqual(['Acme|9:16', 'Bolt|9:16'])
    const c = rig(store)
    await c.start(['Acme', 'Bolt2'])
    expect(c.renders).toEqual(['Acme|16:9', 'Bolt2|16:9'])
    await until(async () => (await store.listBatches()).length === 3)
    expect((await store.listBatches()).map((x) => x.batchId).every((k) => k.startsWith('pm-'))).toBe(true)
  })

  it('cancel stops the batch with the finished rows kept; a later start renders only the cancelled remainder', async () => {
    const store = createMemoryBatchStore()
    let gate: (v: 'ok') => void = () => {}
    const r = rig(store, { exporter: (label, signal) => (label === 'Bolt' ? new Promise((resolve) => { gate = resolve; signal.addEventListener('abort', () => resolve('cancel')) }) : Promise.resolve('ok')) })
    const run = r.start(['Acme', 'Bolt', 'Cask'], { batchId: 'batch_cancel_0001' })
    await until(async () => r.renders.includes('Bolt|16:9'))
    await r.send('cancel', {}, 'batch_cancel_0001')
    await run
    void gate
    expect(ids(r, 'done')).toEqual(['Acme'])
    expect(ids(r, 'cancelled')).toEqual(['Bolt', 'Cask'])
    await until(async () => (await store.listBatches())[0].done === 1)
    const again = rig(store)
    await again.start(['Acme', 'Bolt', 'Cask'])
    expect(again.hits).toEqual(['Acme|16:9'])
    expect(again.renders).toEqual(['Bolt|16:9', 'Cask|16:9'])
  })

  it('a row whose delivery failed can be retried on its own and renders again', async () => {
    const store = createMemoryBatchStore()
    const r = rig(store, { uploadFails: new Set(['Bolt']) })
    await r.start(['Acme', 'Bolt', 'Cask'], { batchId: 'batch_retry_0001' })
    expect(ids(r, 'failed')).toEqual(['Bolt'])
    expect(ids(r, 'done')).toEqual(['Acme', 'Cask'])
    const before = r.renders.length
    await r.send('retry-row', { rowIndex: 1 }, 'batch_retry_0001')
    expect(r.renders.slice(before)).toEqual(['Bolt|16:9'])
    expect(ids(r, 'done')).toEqual(['Acme', 'Cask', 'Bolt'])
    await until(async () => (await store.listBatches())[0].done === 3)
  })

  it('still renders when the store cannot be opened, and says why', async () => {
    const broken: BatchStore = { ...createMemoryBatchStore(), loadBatch: async () => { throw new Error('IndexedDB blocked') } }
    const r = rig(broken)
    await r.start(['Acme', 'Bolt'])
    expect(ids(r, 'done')).toEqual(['Acme', 'Bolt'])
    expect(r.persistence).toEqual([{ kind: 'store-unavailable', reason: 'IndexedDB blocked' }])
  })

  it('deletes batches left untouched past the prune horizon (and only those)', async () => {
    const store = createMemoryBatchStore()
    const old = rig(store)
    await old.start(['Acme'])
    await until(async () => (await store.listBatches())[0]?.done === 1)
    const stale = (await store.listBatches())[0].batchId
    await store.saveBatch({ ...(await store.loadBatch(stale))!, updatedAt: Date.now() - 40 * 86_400_000 })
    const keep = { ...(await store.loadBatch(stale))!, batchId: 'someone-elses-batch', updatedAt: Date.now() - 40 * 86_400_000 }
    await store.saveBatch(keep)
    const r = rig(store, { pruneAfterMs: 14 * 86_400_000 })
    await r.start(['Zed'])
    expect(r.persistence.find((e) => e.kind === 'pruned')).toEqual({ kind: 'pruned', batches: 1 })
    const left = (await store.listBatches()).map((b) => b.batchId)
    expect(left).toContain('someone-elses-batch')
    expect(left).not.toContain(stale)
  })
})

describe('persistent Postmill host bridge: cancelled rows, retry-all, status, host reload (dialog gaps)', () => {
  const heldUntilAbort = (label: string, which: string, signal: AbortSignal) => (label === which ? new Promise<'cancel'>((resolve) => signal.addEventListener('abort', () => resolve('cancel'))) : Promise.resolve('ok' as const))
  const rowStates = (r: Rig) => r.done().map((m) => `${(m.payload as { rowIndex: number }).rowIndex}:${(m.payload as { status: string }).status}`)

  it('retries a cancelled row (in flight and never started): store and queue go back to done, attempts counted, finished rows untouched', async () => {
    const store = createMemoryBatchStore()
    let hold = true
    const r = rig(store, { exporter: (label, signal) => (hold ? heldUntilAbort(label, 'Bolt', signal) : Promise.resolve('ok')) })
    const run = r.start(['Acme', 'Bolt', 'Cask'], { batchId: 'batch_cxl_retry_01' })
    await until(async () => r.renders.includes('Bolt|16:9'))
    await r.send('cancel', {}, 'batch_cxl_retry_01')
    await run
    expect(rowStates(r)).toEqual(['0:done', '1:cancelled', '2:cancelled'])
    await until(async () => (await store.listBatches())[0].done === 1)
    const key = (await store.listBatches())[0].batchId
    const before = (await store.loadBatch(key))!
    expect(before.items.map((i) => [i.status, i.attempts])).toEqual([['done', 1], ['cancelled', 1], ['cancelled', 0]])

    hold = false
    const rendered = r.renders.length
    await r.send('retry-row', { rowIndex: 2 }, 'batch_cxl_retry_01') // Cask never started
    expect(r.renders.slice(rendered)).toEqual(['Cask|16:9'])
    await r.send('retry-row', { rowIndex: 1 }, 'batch_cxl_retry_01') // Bolt was aborted mid-render
    expect(r.renders.slice(rendered)).toEqual(['Cask|16:9', 'Bolt|16:9'])
    expect(rowStates(r)).toEqual(['0:done', '1:cancelled', '2:cancelled', '2:done', '1:done'])
    await until(async () => (await store.listBatches())[0].done === 3)
    const after = (await store.loadBatch(key))!
    expect(after.items.map((i) => [i.status, i.attempts])).toEqual([['done', 1], ['done', 2], ['done', 1]])
    expect(after.items[0].output).toEqual(before.items[0].output) // Acme was neither rendered nor saved again
    expect(r.posted.filter((m) => m.type === 'progress').at(-1)!.payload).toMatchObject({ state: 'finished', counts: { rendered: 3, cancelled: 0, failed: 0 } })
  })

  it('retry-all re-renders every failed and cancelled row and no finished one', async () => {
    const store = createMemoryBatchStore()
    let hold = true
    const failures = new Set(['Dune'])
    const r = rig(store, { exporter: (label, signal) => (hold ? heldUntilAbort(label, 'Bolt', signal) : Promise.resolve(failures.delete(label) ? 'encoder crashed' : 'ok')) })
    const run = r.start(['Acme', 'Bolt', 'Cask', 'Dune'], { batchId: 'batch_retry_all_01' })
    await until(async () => r.renders.includes('Bolt|16:9'))
    await r.send('cancel', {}, 'batch_retry_all_01')
    await run
    hold = false
    const before = r.renders.length
    await r.send('retry-row', { all: true }, 'batch_retry_all_01')
    expect(r.renders.slice(before)).toEqual(['Bolt|16:9', 'Cask|16:9', 'Dune|16:9'])
    expect(ids(r, 'failed')).toEqual(['Dune'])
    const again = r.renders.length
    await r.send('retry-row', { all: true }, 'batch_retry_all_01')
    expect(r.renders.slice(again)).toEqual(['Dune|16:9'])
    await until(async () => (await store.listBatches())[0].done === 4)
    const batch = (await store.loadBatch((await store.listBatches())[0].batchId))!
    expect(batch.items.map((i) => [i.label, i.status, i.attempts])).toEqual([['Acme', 'done', 1], ['Bolt', 'done', 2], ['Cask', 'done', 1], ['Dune', 'done', 2]])
  })

  it('status answers for the running batch; a reloaded host (new bridge) says unknown-batch, and starting the same rows again reuses the saved files', async () => {
    const store = createMemoryBatchStore()
    let release: () => void = () => {}
    const gate = new Promise<void>((res) => { release = res })
    const r = rig(store, { exporter: (label) => (label === 'Bolt' ? gate.then(() => 'ok' as const) : Promise.resolve('ok' as const)) })
    const run = r.start(['Acme', 'Bolt'], { batchId: 'batch_status_0001' })
    await until(async () => r.renders.includes('Bolt|16:9'))
    const asked = r.posted.length
    void r.send('status', {}, 'batch_status_0001') // send() would wait for the held render to end
    await until(async () => r.posted.length > asked)
    expect(r.posted.at(-1)!.payload).toMatchObject({ state: 'running', current: { rowIndex: 1 } })
    release()
    await run
    await until(async () => (await store.listBatches())[0].done === 2)
    await r.send('status', {}, 'batch_status_0001')
    expect(r.posted.filter((m) => m.type === 'progress').at(-1)!.payload).toMatchObject({ state: 'finished', counts: { rendered: 2 } })

    // the host window reloads: a new bridge over the same store has never heard of that batch id
    const reloaded = rig(store)
    await reloaded.send('status', {}, 'batch_status_0001')
    expect(reloaded.posted.filter((m) => m.type === 'error').map((m) => (m.payload as { code: string }).code)).toEqual(['unknown-batch'])
    await reloaded.send('retry-row', { all: true }, 'batch_status_0001')
    expect(reloaded.posted.filter((m) => m.type === 'error').map((m) => (m.payload as { code: string }).code)).toEqual(['unknown-batch', 'unknown-batch'])
    // "Start a new batch" with the same rows: nothing is rendered again
    await reloaded.start(['Acme', 'Bolt'])
    expect(reloaded.renders).toEqual([])
    expect(reloaded.hits).toEqual(['Acme|16:9', 'Bolt|16:9'])
    expect(ids(reloaded, 'done')).toEqual(['Acme', 'Bolt'])
  })
})

describe('AG-01: channels.request through the persistent host bridge (stub MuAPI read)', () => {
  it('answers Postmill with the host-supplied snapshot and never touches the render engine', async () => {
    const posted: BridgeMessage[] = []
    const discover = vi.fn(async () => ({ status: 'ok' as const, ignored: 0, fetchedAt: '2026-12-17T10:00:00.000Z', accounts: [{ id: '11', platform: 'youtube' as const, name: 'Main', usable: true }] }))
    const bridge = createPersistentHostBridge({
      verifier: { apps: { go: { origins: [POSTMILL], key: { alg: 'HS256', secret } } } },
      issueToken: async () => { throw new Error('channels.request is tokenless; no token must be issued') },
      masters: [], resolveMaster: async () => null,
      discoverChannels: discover,
    }, { store: createMemoryBatchStore(), heartbeatMs: 0, ownerId: 'tab-ag01' })
    const win = { name: 'postmill', postMessage: (m: BridgeMessage) => { posted.push(m) } }
    const req = buildEnvelope('channels.request', 'go', 'c0123456789abcdef', { reason: 'load' })
    await bridge.handleEvent({ origin: POSTMILL, data: req, source: win })
    expect(discover).toHaveBeenCalledTimes(1)
    expect(posted.map((m) => m.type)).toEqual(['channels.snapshot'])
    expect(posted[0].payload).toMatchObject({ status: 'ok', accounts: [{ id: '11', platform: 'youtube', usable: true }] })
    // an origin that is not allowed is never answered and never triggers a MuAPI read
    await bridge.handleEvent({ origin: 'https://evil.example', data: buildEnvelope('channels.request', 'go', 'c0123456789abcdee', { reason: 'load' }), source: win })
    expect(discover).toHaveBeenCalledTimes(1)
    expect(posted).toHaveLength(1)
  })
})

describe('Hybrid / Full through the persistent host bridge (ledger-backed hook, fake provider)', () => {
  const SPEND = { approved: true as const, maxJobs: 5, maxSpendUsd: 2 }
  const catalog: ModelCatalogLike = { find: (id, kind) => (kind === 'image' && id === 'img-model' ? { id, inputs: { prompt: {} } } : null) }
  const approved: ApprovedGeneration = { kind: 'image', model: 'img-model', prompt: 'Product photo for {businessName}', target: 'productUrl', unitCostUsd: 0.25 }
  const gen = (calls: string[]) => createBulkGenerate({ getApproved: () => approved, catalog, provider: async (r) => { calls.push(r.prompt); return { url: `https://cdn.example.com/gen/${calls.length}.png` } } })

  it('Full: one call per row, the mode and the usage are stored, and the usage report counts the paid requests', async () => {
    const store = createMemoryBatchStore()
    const calls: string[] = []
    const r = rig(store, { generate: gen(calls), spend: SPEND })
    await r.start(['Acme', 'Bolt'], { mode: 'full' })
    expect(calls).toEqual(['Product photo for Acme', 'Product photo for Bolt'])
    expect(ids(r, 'done')).toEqual(['Acme', 'Bolt'])
    await until(async () => (await store.listBatches())[0]?.done === 2)
    const batch = (await store.loadBatch((await store.listBatches())[0].batchId))!
    expect(batch.mode).toBe('full')
    expect(batch.generation).toMatchObject({ mode: 'full', providerCalls: 2, estimatedSpendUsd: 0.5 })
    expect(buildUsageReport(batch, { generatedAt: 'x' })).toMatchObject({ mode: 'full', paidGenerationRequests: 2, freeModeViolation: false })
  })

  it('Free with the hook present never reaches the provider and is stored as free', async () => {
    const store = createMemoryBatchStore()
    const calls: string[] = []
    const r = rig(store, { generate: gen(calls), spend: SPEND })
    await r.start(['Acme', 'Bolt'])
    expect(calls).toEqual([])
    await until(async () => (await store.listBatches())[0]?.done === 2)
    const batch = (await store.loadBatch((await store.listBatches())[0].batchId))!
    expect(batch.mode).toBe('free')
    expect(batch.generation).toBeUndefined()
  })

  it('a paid start beyond the approved jobs is refused: nothing generated, rendered or stored', async () => {
    const store = createMemoryBatchStore()
    const calls: string[] = []
    const r = rig(store, { generate: gen(calls), spend: { approved: true, maxJobs: 1, maxSpendUsd: 2 } })
    await r.start(['Acme', 'Bolt'], { mode: 'full' })
    expect(calls).toEqual([])
    expect(r.renders).toEqual([])
    expect(await store.listBatches()).toEqual([])
    expect(r.posted.filter((m) => m.type === 'error').map((m) => (m.payload as { code: string }).code)).toEqual(['generation-failed'])
  })

  it('without a spend claim in the token, a Hybrid start is refused before the hook', async () => {
    const calls: string[] = []
    const r = rig(createMemoryBatchStore(), { generate: gen(calls) })
    await r.start(['Acme'], { mode: 'hybrid' })
    expect(calls).toEqual([])
    expect(r.renders).toEqual([])
    expect(r.posted.filter((m) => m.type === 'error').map((m) => (m.payload as { code: string }).code)).toEqual(['spend-not-authorized'])
  })
})

describe('persistent Postmill host bridge: editable projects and approval', () => {
  const saver = () => {
    const calls: number[] = []
    const saveProjects = async (ctx: { projects: Array<{ rowIndex: number }>; onSaved: (r: { rowIndex: number; projectId: string | null; projectUrl: string | null }) => void }) => {
      const out = ctx.projects.map((p) => { calls.push(p.rowIndex); return { rowIndex: p.rowIndex, projectId: `00000000-0000-4000-8000-${String(p.rowIndex).padStart(12, '0')}`, projectUrl: `https://app.example.com/social?openBulkProject=${p.rowIndex}` } })
      for (const r of out) ctx.onSaved(r)
      return out
    }
    return { calls, saveProjects }
  }

  it('saves one project per row before rendering, renders only the approved rows, and keeps both in the batch record', async () => {
    const store = createMemoryBatchStore()
    const { calls, saveProjects } = saver()
    const r = rig(store, { saveProjects })
    await r.start(['Acme', 'Bolt', 'Cask', 'Dune'], { renderFirst: 2 })
    expect(calls.sort()).toEqual([0, 1, 2, 3])
    expect(r.renders).toEqual(['Acme|16:9', 'Bolt|16:9'])
    expect(r.uploads).toHaveLength(2)
    const projects = r.posted.filter((m) => m.type === 'projects').flatMap((m) => (m.payload as { items: Array<{ rowIndex: number; approved: boolean }> }).items)
    expect(projects.map((p) => [p.rowIndex, p.approved])).toEqual([[0, true], [1, true], [2, false], [3, false]])
    await until(async () => (await store.listBatches())[0]?.done === 2)
    const batch = (await store.loadBatch((await store.listBatches())[0].batchId))!
    expect(batch.projects.map((p) => !!p.savedId)).toEqual([true, true, true, true])
    expect(batch.items.map((i) => [i.label, i.status, i.approved === true])).toEqual([['Acme', 'done', true], ['Bolt', 'done', true], ['Cask', 'queued', false], ['Dune', 'queued', false]])
    // The link of each delivered video is kept so a reloaded page can still offer "Open video".
    expect(batch.items.filter((i) => i.status === 'done').every((i) => i.delivery?.url?.startsWith('https://sink.example.com/'))).toBe(true)
  })

  it('a second start of the same rows does not save the projects again', async () => {
    const store = createMemoryBatchStore()
    const first = saver()
    await rig(store, { saveProjects: first.saveProjects }).start(['Acme', 'Bolt'], { renderFirst: 0 })
    await until(async () => ((await store.listBatches())[0]?.projects ?? 0) === 2)
    await until(async () => (await store.loadBatch((await store.listBatches())[0].batchId))!.projects.every((p) => !!p.savedId))
    const second = saver()
    const r = rig(store, { saveProjects: second.saveProjects })
    await r.start(['Acme', 'Bolt'], { renderFirst: 0 })
    expect(first.calls.length).toBe(2)
    expect(second.calls).toEqual([])
    expect(r.renders).toEqual([])
    const created = r.posted.filter((m) => m.type === 'projects').flatMap((m) => (m.payload as { items: unknown[] }).items)
    expect(created).toHaveLength(2)
  })

  it('without a project saver the batch is videos only, as before', async () => {
    const r = rig(createMemoryBatchStore())
    await r.start(['Acme'])
    expect(r.posted.some((m) => m.type === 'projects')).toBe(false)
    expect(r.renders).toEqual(['Acme|16:9'])
  })
})
