'use client'
/**
 * "Prepare many businesses": pick businesses from the Business Finder results, run Deep / Complete discovery for each,
 * and save every one as a reusable client profile. It stops there. No video is made and no AI credit is used; the user
 * opens each saved business afterwards, reviews it, and personalizes it through the normal flow.
 */
import { useMemo, useRef, useState } from 'react'
import { BULK_MAX_BATCH, bulkSummary, planBulk, retryFailed, runBulk, type BulkApi, type BulkItem, type BulkTarget } from './bulkDiscovery'
import { createClient } from './clientProfile'
import { hostOf, snapshotProfile } from './savedProfile'
import type { BeamBusinessProfile } from './beamProfileContent'
import type { BusinessDiscoveryRecord, ClientProfile, DiscoveryDepth } from './types'

interface Props {
  results: BusinessDiscoveryRecord[]
  clients: ClientProfile[]
  /** Saves/updates a client and refreshes the saved-business list (the provider's own updateClient). */
  saveClient: (client: ClientProfile) => void
  colors: { cyan: string; muted: string; border: string; danger?: string }
  /** Test seam. */
  api?: BulkApi
}

const json = async (res: Response): Promise<Record<string, any>> => { try { return await res.json() } catch { return {} } }

/** The real calls, through the same routes the single-business flow uses. */
export const browserBulkApi: BulkApi = {
  async start(websiteUrl, depth) {
    const res = await fetch('/api/personalization/discover-assets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ websiteUrl, depth }), credentials: 'same-origin' })
    const data = await json(res)
    if (!res.ok) throw new Error(res.status === 401 ? 'Sign in to prepare businesses' : typeof data.error === 'string' ? data.error : `Discovery failed (HTTP ${res.status})`)
    return typeof data.jobId === 'string' && (data.status === 'processing' || data.status === 'pending' || data.browserQueued)
      ? { jobId: data.jobId }
      : { profile: (data.businessProfile ?? null) as BeamBusinessProfile | null, assetCount: Array.isArray(data.discoveredAssets) ? data.discoveredAssets.length : 0 }
  },
  async poll(jobId) {
    const res = await fetch(`/api/personalization/discover-assets/status?jobId=${encodeURIComponent(jobId)}`, { credentials: 'same-origin' })
    const data = await json(res)
    if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : `Status lookup failed (HTTP ${res.status})`)
    const pages = typeof data.pagesCrawled === 'number' ? data.pagesCrawled : undefined
    if (data.status === 'complete') return { status: 'complete', pages, profile: (data.result?.businessProfile ?? null) as BeamBusinessProfile | null, assetCount: Array.isArray(data.result?.discoveredAssets) ? data.result.discoveredAssets.length : 0 }
    if (data.status === 'error') return { status: 'error', error: typeof data.errorMessage === 'string' ? data.errorMessage : 'Discovery failed', pages }
    return { status: 'running', pages }
  },
  async cancel(jobId) {
    await fetch('/api/personalization/discover-assets/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobId }), credentials: 'same-origin' })
  },
}

const LABEL: Record<BulkItem['status'], string> = { queued: 'Waiting', running: 'Reading website…', done: 'Saved', cached: 'Already saved', failed: 'Failed', cancelled: 'Cancelled', skipped: 'Skipped' }

export function BulkDiscoveryPanel({ results, clients, saveClient, colors, api = browserBulkApi }: Props) {
  const withSite = useMemo(() => results.filter((r) => hostOf(r.website)).slice(0, 60), [results])
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [depth, setDepth] = useState<Exclude<DiscoveryDepth, 'quick'>>('deep')
  const [items, setItems] = useState<BulkItem[]>([])
  const [running, setRunning] = useState(false)
  const signal = useRef({ cancelled: false })
  if (withSite.length < 2) return null

  const targets = (): BulkTarget[] => withSite.filter((r) => picked.has(r.id)).map((r) => ({ id: r.id, name: r.name, website: r.website || '', category: r.category, location: [r.address, r.city].filter(Boolean).join(', '), phone: r.phone }))

  const persist = (item: BulkItem) => {
    const snap = snapshotProfile(item.profile, depth, item.target.website)
    if (!snap) throw new Error('Nothing was found on the website')
    const existing = clients.find((c) => hostOf(c.website) === item.host)
    if (existing) { saveClient({ ...existing, savedProfile: snap }); return }
    const created = createClient({ audience: 'customer', businessName: item.target.name, name: '', industry: item.target.category || '', location: item.target.location || '', phone: item.target.phone || '', website: item.target.website, savedProfile: snap })
    saveClient(created)
  }

  const run = async (start: BulkItem[]) => {
    signal.current = { cancelled: false }
    setRunning(true)
    try {
      const out = await runBulk({ items: start, depth, api, signal: signal.current, onUpdate: setItems, onFinish: persist })
      setItems(out)
    } finally { setRunning(false) }
  }

  const begin = (refresh: boolean) => {
    const { items: planned } = planBulk(targets(), clients, { refresh })
    setItems(planned)
    void run(planned)
  }

  const sum = bulkSummary(items)
  const btn = (extra: object = {}) => ({ border: `1px solid ${colors.border}`, borderRadius: 8, padding: '4px 12px', fontSize: 11, background: 'transparent', color: colors.cyan, ...extra })

  return (
    <details data-testid="bulk-panel" style={{ marginTop: 12, border: `1px solid ${colors.border}`, borderRadius: 10, padding: 10 }}>
      <summary style={{ fontSize: 12, fontWeight: 800, cursor: 'pointer' }}>Prepare many businesses</summary>
      <p style={{ margin: '6px 0', fontSize: 10, color: colors.muted }}>
        Reads each website and saves it as a business you can open later. Up to {BULK_MAX_BATCH} at a time. This only gathers information: no videos are made and no AI credits are used.
      </p>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
        <label style={{ fontSize: 11 }}>Depth{' '}
          <select aria-label="Bulk depth" value={depth} disabled={running} onChange={(e) => setDepth(e.target.value as 'deep' | 'complete_profile')} style={{ fontSize: 11 }}>
            <option value="deep">Deep</option><option value="complete_profile">Complete profile</option>
          </select>
        </label>
        <button type="button" data-testid="bulk-select-all" disabled={running} onClick={() => setPicked(new Set(withSite.slice(0, BULK_MAX_BATCH).map((r) => r.id)))} style={btn({ color: colors.muted })}>Select first {Math.min(BULK_MAX_BATCH, withSite.length)}</button>
        <button type="button" disabled={running || picked.size === 0} onClick={() => setPicked(new Set())} style={btn({ color: colors.muted })}>Clear</button>
      </div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: 160, overflowY: 'auto' }}>
        {withSite.map((r) => {
          const it = items.find((i) => i.target.id === r.id)
          return (
            <li key={r.id} style={{ display: 'flex', gap: 8, fontSize: 12, padding: '2px 0', alignItems: 'baseline' }}>
              <label style={{ display: 'flex', gap: 6, flex: 1, minWidth: 0 }}>
                <input type="checkbox" aria-label={`Select ${r.name}`} checked={picked.has(r.id)} disabled={running} onChange={() => setPicked((p) => { const n = new Set(p); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n })} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
              </label>
              {it && <span data-status={it.status} style={{ fontSize: 10, color: it.status === 'failed' ? colors.danger || '#f87171' : colors.muted }} title={it.error}>{LABEL[it.status]}{it.pages ? ` · ${it.pages} pages` : ''}{it.error && it.status !== 'done' ? ` — ${it.error}` : ''}</span>}
            </li>
          )
        })}
      </ul>
      <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button type="button" data-testid="bulk-start" disabled={running || picked.size === 0} onClick={() => begin(false)} style={btn()}>Prepare {picked.size || ''} selected</button>
        {running && <button type="button" data-testid="bulk-cancel" onClick={() => { signal.current.cancelled = true }} style={btn({ color: colors.muted })}>Cancel</button>}
        {!running && sum.failed + items.filter((i) => i.status === 'cancelled').length > 0 && (
          <button type="button" data-testid="bulk-retry" onClick={() => { const next = retryFailed(items); setItems(next); void run(next) }} style={btn()}>Retry failed</button>
        )}
        {!running && items.some((i) => i.status === 'cached') && <button type="button" data-testid="bulk-refresh" onClick={() => begin(true)} style={btn({ color: colors.muted })}>Refresh saved ones</button>}
        {items.length > 0 && <span role="status" style={{ fontSize: 10, color: colors.muted }}>{sum.done} saved · {sum.cached} already saved · {sum.failed} failed · {sum.skipped} skipped{sum.running ? ` · ${sum.running} in progress` : ''}</span>}
      </div>
    </details>
  )
}
