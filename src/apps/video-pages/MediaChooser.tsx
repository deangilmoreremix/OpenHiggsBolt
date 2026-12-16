'use client'

import { useEffect, useRef, useState } from 'react'
import { normalizeVideo } from '@/src/lib/landingPages/handoff.js'
import { ui } from './ui'

export type Video = { url: string; posterUrl: string | null; title: string; source: Record<string, unknown> }

/** Pick the video or picture that goes on the page: from your library, a file you upload, or a pasted link. */
export default function MediaChooser({ onPick, profileImages = [], profileVideos = [] }: { onPick: (v: Video) => void; profileImages?: { id: string; url: string; name: string }[]; profileVideos?: { id: string; url: string; name: string; thumbnail?: string; playable: boolean; kind?: string; provider?: string; sourcePage?: string; useUrl?: string }[] }) {
  const [library, setLibrary] = useState<any[] | null>(null)
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const choice = useRef(0)   // advances on every pick, so an upload that finishes after a newer pick does not replace it

  useEffect(() => {
    let live = true
    // Everything a studio saved that can become a page: videos and pictures, newest first.
    import('studio/src/lib/assetStore.js')
      .then(async (m) => {
        const list = m.listAssets as (o: { kind?: string; limit?: number }) => Promise<any[]>
        const [videos, images] = await Promise.all([list({ kind: 'video', limit: 60 }).catch(() => []), list({ kind: 'image', limit: 60 }).catch(() => [])])
        const when = (a: any) => String(a?.created_at || a?.createdAt || '')
        return [...(videos || []).map((a) => ({ ...a, kind: 'video' })), ...(images || []).map((a) => ({ ...a, kind: 'image' }))].sort((a, b) => when(b).localeCompare(when(a)))
      })
      .then((rows) => { if (live) setLibrary(rows || []) })
      .catch(() => { if (live) setLibrary([]) })
    return () => { live = false }
  }, [])

  const useLink = () => {
    const v = normalizeVideo({ url: link.trim(), kind: 'video' }, { allowImage: true })
    if (!v) { setError('Paste a permanent https link to a video file (.mp4, .webm, .mov), a YouTube, Vimeo or Wistia video address, or a picture (.png, .jpg, .webp).'); return }
    setError(''); choice.current += 1; onPick(v)
  }

  const upload = async (file?: File | null) => {
    if (!file) return
    const ticket = choice.current
    setBusy('Uploading…'); setError('')
    try {
      const { saveUploadedFile } = await import('studio/src/lib/assetStore.js')
      const asset = await saveUploadedFile(file)
      const v = asset ? normalizeVideo(asset, { allowImage: true }) : null
      if (!v) throw new Error('Could not upload that file. Videos up to 100MB (mp4, webm, mov) or pictures (png, jpg, webp) work best.')
      if (ticket === choice.current) onPick(v)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally { setBusy('') }
  }

  return (
    <div data-media-chooser className="grid gap-4 lg:grid-cols-[1fr_20rem] mb-6">
      <div className={ui.panel}>
        <div className="text-xs font-bold text-white/70 mb-2">Choose a video or picture from your library</div>
        {library === null ? <div className="text-xs text-white/40">Loading…</div> : null}
        {library && !library.length ? <div className="text-xs text-white/40">Nothing yet. Make a video or picture in any studio, or upload or paste a link.</div> : null}
        {profileVideos.some((v) => v.playable) ? (
          <div data-profile-videos className="mb-3">
            <div className="text-[11px] font-bold text-white/60 mb-1">Videos from your business profile (approved, rights confirmed)</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto custom-scrollbar">
              {profileVideos.filter((v) => v.playable).map((v) => (
                <button key={v.id} type="button" data-profile-video={v.id} onClick={() => { const n = normalizeVideo({ url: v.useUrl || v.url, kind: 'video', name: v.name, thumbnail_url: v.thumbnail, sourcePage: v.sourcePage }, { allowImage: true }); if (n) { choice.current += 1; onPick(n) } }} className="rounded-lg overflow-hidden border border-white/10 hover:border-primary/50 bg-black">
                  {v.thumbnail ? <img src={v.thumbnail} alt="" className="h-20 w-full object-cover" loading="lazy" /> : v.kind === 'embed' ? <div aria-hidden className="h-20 w-full grid place-items-center text-[10px] text-white/60 bg-slate-900">{v.provider ? v.provider.charAt(0).toUpperCase() + v.provider.slice(1) : 'Embedded'} video</div> : <video src={v.url} className="h-20 w-full object-cover" muted preload="metadata" />}
                  <div className="px-2 py-1 text-[10px] text-white/60 truncate text-left">{v.name}</div>
                  {v.kind === 'embed' ? <div data-profile-video-source className="px-2 pb-1 text-[10px] text-white/40 truncate text-left">{v.provider ? v.provider.charAt(0).toUpperCase() + v.provider.slice(1) : 'Embedded'}{v.sourcePage ? ` · ${(() => { try { return new URL(v.sourcePage).hostname.replace(/^www\./, '') } catch { return 'source page' } })()}` : ''}</div> : null}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {profileImages.length ? (
          <div data-profile-images className="mb-3">
            <div className="text-[11px] font-bold text-white/60 mb-1">From your business profile (approved)</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto custom-scrollbar">
              {profileImages.map((a) => (
                <button key={a.id} type="button" data-profile-image={a.id} onClick={() => { const v = normalizeVideo({ url: a.url, kind: 'image', name: a.name }, { allowImage: true }); if (v) { choice.current += 1; onPick(v) } }} className="rounded-lg overflow-hidden border border-white/10 hover:border-primary/50 bg-black">
                  <img src={a.url} alt={a.name || ''} className="h-20 w-full object-cover" loading="lazy" />
                  <div className="px-2 py-1 text-[10px] text-white/60 truncate text-left">{a.name || 'Picture'}</div>
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto custom-scrollbar">
          {(library || []).map((a) => (
            <button key={a.id} type="button" onClick={() => { const v = normalizeVideo(a, { allowImage: true }); if (v) { choice.current += 1; onPick(v) } }} className="rounded-lg overflow-hidden border border-white/10 hover:border-primary/50 bg-black">
              {a.kind === 'image'
                ? <img src={a.url} alt={a.name || ''} className="h-20 w-full object-cover" loading="lazy" />
                : <video src={a.url} className="h-20 w-full object-cover" muted preload="metadata" />}
              <div className="px-2 py-1 text-[10px] text-white/60 truncate text-left">{a.name || (a.kind === 'image' ? 'Picture' : 'Video')}</div>
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-3">
        {error ? <div className={ui.error}>{error}</div> : null}
        <div className={ui.panel}>
          <div className="text-xs font-bold text-white/70 mb-2">Upload a file</div>
          <input ref={fileRef} type="file" accept="video/mp4,video/webm,video/quicktime,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void upload(e.target.files?.[0])} />
          <button type="button" className={ui.ghost} disabled={!!busy} onClick={() => fileRef.current?.click()}>{busy || 'Choose a video or picture file'}</button>
        </div>
        <div className={ui.panel}>
          <div className="text-xs font-bold text-white/70 mb-2">Paste a video or picture link</div>
          <input className={ui.input} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…/video.mp4" />
          <button type="button" className={`${ui.ghost} mt-2`} onClick={useLink}>Use link</button>
        </div>
      </div>
    </div>
  )
}
