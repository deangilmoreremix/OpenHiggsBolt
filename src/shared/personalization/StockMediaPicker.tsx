/**
 * Free stock (Pexels, Openverse, Wikimedia Commons) picker for the personalization upload zones. A pick becomes a normal URL or file add.
 * Search words go to our own routes (/api/stock/pexels holds the key; /api/openverse and /api/wikimedia need none); nothing
 * from the project is sent. Openverse and Wikimedia results are already limited to licences that allow commercial use and
 * changes, and every pick records its credit line and licence (see recordAttribution).
 */
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { C } from './guided/tokens'

export type StockSource = 'pexels' | 'openverse' | 'wikimedia'
type Item = { id: string; name: string; thumb: string; src: string; kind: 'images' | 'videos'; credit: string; link: string; source?: StockSource; license?: string; licenseUrl?: string; attributionRequired?: boolean; attribution?: string }
export type StockPick = { source: StockSource; id: string; name: string; src: string; link: string; credit: string; license: string; licenseUrl: string; attributionRequired: boolean; attribution: string; pickedAt: string }
const PHOTO_TIMEOUT_MS = 30_000
const SOURCE_LABEL: Record<StockSource, string> = { pexels: 'Pexels', openverse: 'Openverse', wikimedia: 'Wikimedia Commons' }
const ATTRIBUTION_KEY = 'pz-stock-attributions'

type OpenHit = { id: string; name: string; src: string; thumbnail: string; user: string; pageURL: string; license: { label: string; url: string; attributionRequired: boolean }; attribution: string }

/** Openverse / Wikimedia answer { results } in one shape; make them picker items. */
export function openResultsToItems(source: 'openverse' | 'wikimedia', results: OpenHit[]): Item[] {
  return (results || []).filter((r) => r && r.src).map((r) => ({
    id: r.id, name: r.id, thumb: r.thumbnail || r.src, src: r.src, kind: 'images' as const, credit: r.user || 'Unknown', link: r.pageURL || '',
    source, license: r.license?.label || '', licenseUrl: r.license?.url || '', attributionRequired: !!r.license?.attributionRequired, attribution: r.attribution || '',
  }))
}

/** Keep the licence and credit of what was picked, so it can be shown where the licence needs it. Best effort: private mode may refuse. */
export function recordAttribution(pick: StockPick, storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = typeof sessionStorage !== 'undefined' ? sessionStorage : undefined) {
  try {
    const list: StockPick[] = JSON.parse(storage?.getItem(ATTRIBUTION_KEY) || '[]')
    const next = [pick, ...list.filter((x) => !(x.source === pick.source && x.id === pick.id))].slice(0, 200)
    storage?.setItem(ATTRIBUTION_KEY, JSON.stringify(next))
  } catch { /* best effort */ }
}

export function StockMediaPicker({ videos, disabled, onUrl, onFiles, onPicked, style }: {
  /** Also offer stock videos (when the zone accepts video). */
  videos: boolean
  disabled?: boolean
  onUrl: (url: string) => void
  onFiles: (files: FileList | null) => void
  /** Called with the licence and credit of a picked Openverse / Wikimedia file (also kept in this tab's storage). */
  onPicked?: (pick: StockPick) => void
  style?: CSSProperties
}) {
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState<StockSource>('pexels')
  const [kind, setKind] = useState<'images' | 'videos'>('images')
  const [query, setQuery] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'unavailable' | 'limited'>('idle')

  useEffect(() => {
    if (!open) return
    const ac = new AbortController()
    // Openverse and Wikimedia have no "popular" list: they wait for a search word.
    if (source !== 'pexels' && !submitted) { setItems([]); setStatus('idle'); return }
    setStatus('loading')
    const url = source === 'pexels' ? `/api/stock/pexels?kind=${kind}&q=${encodeURIComponent(submitted)}` : `/api/${source}/images/search?query=${encodeURIComponent(submitted)}`
    fetch(url, { signal: ac.signal })
      .then(async (r) => {
        if (r.status === 503) { setStatus('unavailable'); return }
        if (r.status === 429) { setItems([]); setStatus('limited'); return }
        if (!r.ok) throw new Error(String(r.status))
        const data = (await r.json()) as { items?: Item[]; results?: OpenHit[] }
        setItems(source === 'pexels' ? (data.items || []) : openResultsToItems(source, data.results || [])); setStatus('idle')
      })
      .catch((e) => { if ((e as Error).name !== 'AbortError') setStatus('error') })
    return () => ac.abort()
  }, [open, kind, source, submitted])

  const add = useCallback(async (item: Item) => {
    if (item.source && item.source !== 'pexels') {
      const pick: StockPick = { source: item.source, id: item.id, name: item.name, src: item.src, link: item.link, credit: item.credit, license: item.license || '', licenseUrl: item.licenseUrl || '', attributionRequired: !!item.attributionRequired, attribution: item.attribution || '', pickedAt: new Date().toISOString() }
      recordAttribution(pick)
      onPicked?.(pick)
    }
    if (item.kind === 'images') {
      // A real file gets the right type and survives the link changing; fall back to the link.
      try {
        const res = await fetch(item.src, { signal: AbortSignal.timeout(PHOTO_TIMEOUT_MS) })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const blob = await res.blob()
        if (!blob.type.startsWith('image/')) throw new Error('Not an image')
        const dt = new DataTransfer()
        dt.items.add(new File([blob], `${item.name}.${blob.type.split('/')[1].replace(/\+.*/, '')}`, { type: blob.type }))
        onFiles(dt.files)
      } catch { onUrl(item.src) }
    } else {
      onUrl(item.src) // Pexels videos are linked (large files; Pexels allows it)
    }
    setOpen(false)
  }, [onFiles, onUrl, onPicked])

  const tab = (k: 'images' | 'videos', label: string) => (
    <button type="button" data-testid={`pz-stock-tab-${k}`} aria-pressed={kind === k} onClick={() => setKind(k)}
      style={{ minHeight: 30, padding: '0 12px', borderRadius: 8, fontSize: 11, fontWeight: 800, border: `1px solid ${kind === k ? C.cyanBorder : C.border}`, background: kind === k ? C.cyanSoft : 'transparent', color: kind === k ? C.cyan : C.text }}>{label}</button>
  )

  return (
    <>
      <button type="button" data-testid="pz-stock-open" disabled={disabled} onClick={() => setOpen(true)}
        className="w-full rounded-[10px] border text-[10px] font-extrabold uppercase tracking-wide disabled:opacity-50"
        style={{ minHeight: 34, marginTop: 8, borderColor: 'rgba(255,255,255,.22)', background: 'transparent', color: 'rgba(255,255,255,.8)', cursor: disabled ? 'not-allowed' : 'pointer', ...style }}>
        ▦ Free stock · Pexels
      </button>
      {open && (
        <div role="dialog" aria-label="Free stock" data-testid="pz-stock-dialog" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false) }}
          style={{ position: 'fixed', inset: 0, zIndex: 240, background: 'rgba(0,0,0,.7)', display: 'grid', placeItems: 'center', padding: 16 }}>
          <div style={{ width: 'min(760px, 100%)', maxHeight: '86vh', overflow: 'auto', background: C.panel, border: `1px solid ${C.border}`, borderRadius: 16, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <strong style={{ color: C.text, fontSize: 13, flex: 1 }}>Free stock from {SOURCE_LABEL[source]}</strong>
              <button type="button" data-testid="pz-stock-close" aria-label="Close" onClick={() => setOpen(false)} style={{ color: C.text, fontSize: 18, background: 'transparent', border: 0 }}>×</button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); setSubmitted(query.trim()) }} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(['pexels', 'openverse', 'wikimedia'] as StockSource[]).map((sId) => (
                <button key={sId} type="button" data-testid={`pz-stock-source-${sId}`} aria-pressed={source === sId} onClick={() => { setSource(sId); if (sId !== 'pexels') setKind('images') }}
                  style={{ minHeight: 30, padding: '0 10px', borderRadius: 8, fontSize: 11, fontWeight: 800, border: `1px solid ${source === sId ? C.cyanBorder : C.border}`, background: source === sId ? C.cyanSoft : 'transparent', color: source === sId ? C.cyan : C.muted2 }}>{SOURCE_LABEL[sId]}</button>
              ))}
              {tab('images', 'Photos')}{videos && source === 'pexels' && tab('videos', 'Videos')}
              <input data-testid="pz-stock-search" aria-label="Search free stock" placeholder="Search, e.g. plumber, bakery" value={query} onChange={(e) => setQuery(e.target.value)}
                style={{ flex: 1, minWidth: 160, minHeight: 30, padding: '0 10px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.field, color: C.text, fontSize: 12 }} />
              <button type="submit" style={{ minHeight: 30, padding: '0 12px', borderRadius: 8, fontSize: 11, fontWeight: 800, border: `1px solid ${C.cyanBorder}`, background: C.cyanSoft, color: C.cyan }}>Search</button>
            </form>
            {status === 'loading' && <div role="status" style={{ color: C.muted2, fontSize: 12 }}>Loading…</div>}
            {status === 'unavailable' && <div role="alert" data-testid="pz-stock-unavailable" style={{ color: '#fcd34d', fontSize: 12 }}>Free stock is not available right now. You can still upload your own files or paste a link.</div>}
            {status === 'limited' && <div role="alert" data-testid="pz-stock-limited" style={{ color: '#fcd34d', fontSize: 12 }}>{SOURCE_LABEL[source]} is limiting free searches right now. Try again in a minute, or use another source.</div>}
            {status === 'idle' && source !== 'pexels' && !submitted && <div style={{ color: C.muted2, fontSize: 12 }}>Type what you are looking for and press Search.</div>}
            {status === 'error' && <div role="alert" style={{ color: '#fca5a5', fontSize: 12 }}>Could not load stock. Try again.</div>}
            {status === 'idle' && items.length === 0 && (source === 'pexels' || !!submitted) && <div style={{ color: C.muted2, fontSize: 12 }}>No results.</div>}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
              {items.map((it) => (
                <button key={`${it.kind}-${it.id}`} type="button" data-testid="pz-stock-item" onClick={() => void add(it)} title={`Add (photo by ${it.credit} on ${SOURCE_LABEL[it.source || 'pexels']}${it.license ? `, ${it.license}` : ''})`}
                  style={{ padding: 0, border: `1px solid ${C.border}`, borderRadius: 10, overflow: 'hidden', background: 'transparent', textAlign: 'left' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={it.thumb} alt={`${it.kind === 'videos' ? 'Video' : 'Photo'} by ${it.credit}`} loading="lazy" style={{ width: '100%', height: 100, objectFit: 'cover', display: 'block' }} />
                  <div style={{ fontSize: 10, color: C.muted2, padding: '4px 6px' }}>{it.credit} · {SOURCE_LABEL[it.source || 'pexels']}{it.license ? ` · ${it.license}` : ''}{it.attributionRequired ? ' · credit needed' : ''}</div>
                </button>
              ))}
            </div>
            <div style={{ fontSize: 10, color: C.muted2 }}>{source === 'pexels' ? 'Photos and videos by Pexels contributors, free to use under the Pexels licence.' : `${SOURCE_LABEL[source]} files shown here allow commercial use and changes. Some need a credit line (marked "credit needed"); it is saved with the file you pick. Files that forbid commercial use or changes are left out.`}</div>
          </div>
        </div>
      )}
    </>
  )
}
