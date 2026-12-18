/**
 * Free stock (Pexels) picker for the personalization upload zones. A pick becomes a normal URL or file add.
 * Search words go to our own /api/stock/pexels route, which holds the key; nothing from the project is sent.
 */
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { C } from './guided/tokens'
import { searchOpenverse, searchWikimedia, creditLine, type OpenverseItem } from './openverseMedia'
import { OpenverseAudioPicker, type AudioImport } from './OpenverseAudioPicker'
import { provenanceFromOpenverse, type AssetProvenance } from './assetProvenance'

type Item = { id: string; name: string; thumb: string; src: string; kind: 'images' | 'videos'; credit: string; link: string; openverse?: OpenverseItem }
type Source = 'pexels' | 'openverse' | 'wikimedia'
const SOURCE_LABEL: Record<Source, string> = { pexels: 'Pexels', openverse: 'Openverse', wikimedia: 'Wikimedia Commons' }
const PHOTO_TIMEOUT_MS = 30_000

export function StockMediaPicker({ videos, disabled, onUrl, onFiles, style, onCredit, audio, onAudio }: {
  /** Also offer stock videos (when the zone accepts video). */
  videos: boolean
  disabled?: boolean
  onUrl: (url: string) => void
  onFiles: (files: FileList | null) => void
  style?: CSSProperties
  /** Openverse picks: the credit line to show with the media (null for CC0/public domain) and the full provenance. */
  onCredit?: (line: string | null, item: OpenverseItem, provenance: AssetProvenance) => void
  /** Offer Openverse audio (music, sound effects, ambient). The host stores the file and the provenance. */
  audio?: boolean
  onAudio?: (r: AudioImport) => void | Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [audioOpen, setAudioOpen] = useState(false)
  const [source, setSource] = useState<Source>('pexels')
  const [kind, setKind] = useState<'images' | 'videos'>('images')
  const [note, setNote] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'unavailable'>('idle')

  useEffect(() => {
    if (!open) return
    const ac = new AbortController()
    setStatus('loading')
    if (source === 'openverse' || source === 'wikimedia') {
      // Both are images only here, searched through our own proxies (commercial-use licences only).
      const run = source === 'wikimedia' ? searchWikimedia(submitted, { signal: ac.signal }) : searchOpenverse('images', submitted, { signal: ac.signal })
      run.then((r) => {
        if (!r.ok) { setItems([]); setNote(r.error); setStatus('error'); return }
        setItems(r.items.map((o) => ({ id: o.id, name: o.name, thumb: o.thumb, src: o.src, kind: 'images' as const, credit: o.credit, link: o.landingUrl ?? '', openverse: o })))
        setStatus('idle')
      }).catch((e) => { if ((e as Error).name !== 'AbortError') setStatus('error') })
      return () => ac.abort()
    }
    fetch(`/api/stock/pexels?kind=${kind}&q=${encodeURIComponent(submitted)}`, { signal: ac.signal })
      .then(async (r) => {
        if (r.status === 503) { setStatus('unavailable'); return }
        if (!r.ok) throw new Error(String(r.status))
        setItems(((await r.json()) as { items: Item[] }).items); setStatus('idle')
      })
      .catch((e) => { if ((e as Error).name !== 'AbortError') setStatus('error') })
    return () => ac.abort()
  }, [open, kind, submitted, source])

  const add = useCallback(async (item: Item) => {
    if (item.openverse) {
      if (!item.openverse.commercialOk) { setNote('This image is licensed for non-commercial use only, so it cannot be used in business videos. Pick another.'); return }
      // The host may refuse the pick (a licence that does not allow edits): say why and add nothing.
      try { onCredit?.(creditLine(item.openverse), item.openverse, provenanceFromOpenverse(item.openverse)) }
      catch (e) { setNote(e instanceof Error ? e.message : 'This image cannot be used here. Pick another.'); return }
    }
    setNote(null)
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
  }, [onFiles, onUrl, onCredit])

  const tab = (k: 'images' | 'videos', label: string) => (
    <button type="button" data-testid={`pz-stock-tab-${k}`} aria-pressed={kind === k} onClick={() => setKind(k)}
      style={{ minHeight: 30, padding: '0 12px', borderRadius: 8, fontSize: 11, fontWeight: 800, border: `1px solid ${kind === k ? C.cyanBorder : C.border}`, background: kind === k ? C.cyanSoft : 'transparent', color: kind === k ? C.cyan : C.text }}>{label}</button>
  )

  return (
    <>
      <button type="button" data-testid="pz-stock-open" disabled={disabled} onClick={() => setOpen(true)}
        className="w-full rounded-[10px] border text-[10px] font-extrabold uppercase tracking-wide disabled:opacity-50"
        style={{ minHeight: 34, marginTop: 8, borderColor: 'rgba(255,255,255,.22)', background: 'transparent', color: 'rgba(255,255,255,.8)', cursor: disabled ? 'not-allowed' : 'pointer', ...style }}>
        ▦ Free stock · Pexels, Openverse &amp; Wikimedia
      </button>
      {audio && onAudio && (
        <>
          <button type="button" data-testid="pz-audio-open" disabled={disabled} onClick={() => setAudioOpen(true)}
            className="w-full rounded-[10px] border text-[10px] font-extrabold uppercase tracking-wide disabled:opacity-50"
            style={{ minHeight: 34, marginTop: 8, borderColor: 'rgba(255,255,255,.22)', background: 'transparent', color: 'rgba(255,255,255,.8)', cursor: disabled ? 'not-allowed' : 'pointer', ...style }}>
            ♪ Free audio · Openverse
          </button>
          {audioOpen && (
            <div data-testid="pz-audio-dialog" onClick={(e) => { if (e.target === e.currentTarget) setAudioOpen(false) }} style={{ position: 'fixed', inset: 0, zIndex: 245, background: 'rgba(0,0,0,.7)', display: 'grid', placeItems: 'center', padding: 16 }}>
              <OpenverseAudioPicker onClose={() => setAudioOpen(false)} onImport={onAudio} />
            </div>
          )}
        </>
      )}
      {open && (
        <div role="dialog" aria-label="Free stock" data-testid="pz-stock-dialog" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false) }}
          style={{ position: 'fixed', inset: 0, zIndex: 240, background: 'rgba(0,0,0,.7)', display: 'grid', placeItems: 'center', padding: 16 }}>
          <div style={{ width: 'min(760px, 100%)', maxHeight: '86vh', overflow: 'auto', background: C.panel, border: `1px solid ${C.border}`, borderRadius: 16, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <strong style={{ color: C.text, fontSize: 13, flex: 1 }}>{source === 'pexels' ? 'Free stock from Pexels' : `Openly licensed images from ${SOURCE_LABEL[source]}`}</strong>
              <button type="button" data-testid="pz-stock-close" aria-label="Close" onClick={() => setOpen(false)} style={{ color: C.text, fontSize: 18, background: 'transparent', border: 0 }}>×</button>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['pexels', 'openverse', 'wikimedia'] as Source[]).map((src) => (
                <button key={src} type="button" data-testid={`pz-stock-source-${src}`} aria-pressed={source === src} onClick={() => { setSource(src); if (src !== 'pexels') setKind('images'); setItems([]) }}
                  style={{ minHeight: 28, padding: '0 10px', borderRadius: 8, fontSize: 11, fontWeight: 800, border: `1px solid ${source === src ? C.cyanBorder : C.border}`, background: source === src ? C.cyanSoft : 'transparent', color: source === src ? C.cyan : C.text }}>{SOURCE_LABEL[src]}</button>
              ))}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); setSubmitted(query.trim()) }} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {tab('images', 'Photos')}{videos && source === 'pexels' && tab('videos', 'Videos')}
              <input data-testid="pz-stock-search" aria-label="Search free stock" placeholder="Search, e.g. plumber, bakery" value={query} onChange={(e) => setQuery(e.target.value)}
                style={{ flex: 1, minWidth: 160, minHeight: 30, padding: '0 10px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.field, color: C.text, fontSize: 12 }} />
              <button type="submit" style={{ minHeight: 30, padding: '0 12px', borderRadius: 8, fontSize: 11, fontWeight: 800, border: `1px solid ${C.cyanBorder}`, background: C.cyanSoft, color: C.cyan }}>Search</button>
            </form>
            {status === 'loading' && <div role="status" style={{ color: C.muted2, fontSize: 12 }}>Loading…</div>}
            {status === 'unavailable' && <div role="alert" data-testid="pz-stock-unavailable" style={{ color: '#fcd34d', fontSize: 12 }}>Free stock is not available right now. You can still upload your own files or paste a link.</div>}
            {status === 'error' && <div role="alert" style={{ color: '#fca5a5', fontSize: 12 }}>Could not load stock. Try again.</div>}
            {status === 'idle' && items.length === 0 && <div style={{ color: C.muted2, fontSize: 12 }}>No results.</div>}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
              {items.map((it) => (
                <button key={`${it.kind}-${it.id}`} type="button" data-testid="pz-stock-item" onClick={() => void add(it)} title={`Add (${it.openverse ? `${it.openverse.attribution}` : `photo by ${it.credit} on Pexels`})`}
                  style={{ padding: 0, border: `1px solid ${C.border}`, borderRadius: 10, overflow: 'hidden', background: 'transparent', textAlign: 'left' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={it.thumb} alt={`${it.kind === 'videos' ? 'Video' : 'Photo'} by ${it.credit}`} loading="lazy" style={{ width: '100%', height: 100, objectFit: 'cover', display: 'block' }} />
                  <div style={{ fontSize: 10, color: C.muted2, padding: '4px 6px' }}>{it.credit} · {it.openverse ? `${it.openverse.license.toUpperCase()} · ${SOURCE_LABEL[it.openverse.source]}` : 'Pexels'}</div>
                </button>
              ))}
            </div>
            {note && <div role="alert" data-testid="pz-stock-note" style={{ color: '#fcd34d', fontSize: 12 }}>{note}</div>}
            <div style={{ fontSize: 10, color: C.muted2 }}>{source !== 'pexels' ? 'Only licences that allow commercial use are shown. Credit is saved with the image when the licence requires it.' : 'Photos and videos by Pexels contributors, free to use under the Pexels licence.'}</div>
          </div>
        </div>
      )}
    </>
  )
}
