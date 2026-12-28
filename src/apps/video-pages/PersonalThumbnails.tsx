'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ui } from './ui'
import VpTip from './VpTip'

/**
 * Personal thumbnails for the Personal links tab. Reuses, without changing, the 30 personalized thumbnail styles and their drawing code
 * (the Video Outreach / Thumbnail designer bridge) and the library's own upload. Nothing is drawn from a business that is not this
 * prospect: their approved logo and the business name from their contact row, the video's own frame or a picture the owner uploaded.
 * The finished picture is the prospect's thumbnail (the picture shown before their video plays); the page's sharing card stays generic.
 */
type Item = { contactId: string; label: string; company: string; variant: { logo?: string; accent?: string } }
type Contact = { id: string; fields: Record<string, any> }

const W = 1280
const H = 720

const loadImage = (src: string, cors = true) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image()
  if (cors) img.crossOrigin = 'anonymous'
  img.onload = () => resolve(img)
  img.onerror = () => reject(new Error('That picture could not be read.'))
  img.src = src
})
const isFileVideo = (u: string) => /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(u)

export default function PersonalThumbnails({ contacts, items, videoFor, posters, onPosters }: {
  contacts: Contact[]
  items: Item[]
  /** The https video chosen for a contact, or ''. */
  videoFor: (contactId: string) => string
  posters: Record<string, string>
  onPosters: (next: Record<string, string>) => void
}) {
  const [styles, setStyles] = useState<{ id: string; name: string; category: string }[]>([])
  const [style, setStyle] = useState('')
  const [source, setSource] = useState<'frame' | 'picture'>('frame')
  const [picture, setPicture] = useState('')          // an https picture the owner uploaded, used behind the style
  const [previewId, setPreviewId] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const seq = useRef(0)

  useEffect(() => {
    let live = true
    import('@/components/social-publishing/thumbnail/designer/personalized/outreachBridge')
      .then((b) => { if (live) setStyles(b.outreachTemplates().map((t: any) => ({ id: t.id, name: `${t.number}. ${t.name}`, category: t.category }))) })
      .catch(() => { if (live) setNote('The thumbnail styles could not be loaded.') })
    return () => { live = false }
  }, [])

  const previewItem = useMemo(() => items.find((i) => i.contactId === previewId) || items[0] || null, [items, previewId])
  const contactOf = (id: string) => contacts.find((c) => c.id === id)

  /** Draws one prospect's thumbnail onto `canvas`. Returns what could not be used (said to the owner, never faked). */
  const draw = async (canvas: HTMLCanvasElement, item: Item): Promise<string[]> => {
    const b = await import('@/components/social-publishing/thumbnail/designer/personalized/outreachBridge')
    const { ensureTemplateFonts } = await import('@/components/social-publishing/thumbnail/designer/personalized/templateFonts')
    await ensureTemplateFonts()
    const issues: string[] = []
    const f = contactOf(item.contactId)?.fields || {}
    let logo: HTMLImageElement | null = null
    if (item.variant.logo) { try { logo = await loadImage(item.variant.logo) } catch { issues.push('their logo could not be read here, so it is left out') } }
    let frame: HTMLImageElement | null = null
    const video = videoFor(item.contactId)
    if (source === 'picture') {
      if (picture) { try { frame = await loadImage(picture) } catch { issues.push('your picture could not be read') } } else issues.push('no picture uploaded yet')
    } else if (video && isFileVideo(video)) {
      try {
        const { openFrameSource } = await import('@/components/social-publishing/thumbnail/designer/personalized/videoFrames')
        const src = await openFrameSource(video)
        try { frame = await loadImage(await src.capture(Math.min(1, src.duration / 2), W), false) } finally { src.dispose() }
      } catch (e) { issues.push(e instanceof Error ? e.message : 'a frame of their video could not be read') }
    } else if (video) issues.push('a frame can only be taken from a video file (YouTube, Vimeo and Wistia show their own picture); upload a picture instead')
    else issues.push('this prospect has no video yet')
    canvas.width = W; canvas.height = H
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Drawing is not supported in this browser.')
    b.drawOutreachTemplate(ctx, { templateId: style, contact: { firstName: f.firstname || '', lastName: f.lastname || '', company: f.company || item.company || '', website: '' }, frame, logo, width: W, height: H, showPlay: true, brandColor: item.variant.accent || '' })
    return issues
  }

  // The preview follows the chosen style, source and prospect.
  useEffect(() => {
    const c = canvasRef.current
    if (!c || !style || !previewItem) return
    const mine = ++seq.current
    setNote('')
    draw(c, previewItem).then((issues) => { if (mine === seq.current && issues.length) setNote(`Preview: ${issues.join('; ')}.`) }).catch((e) => { if (mine === seq.current) setNote(e instanceof Error ? e.message : 'The preview could not be drawn.') })
  }, [style, source, picture, previewItem?.contactId, videoFor(previewItem?.contactId || '')])   // eslint-disable-line react-hooks/exhaustive-deps

  const upload = async (file: File | null | undefined) => {
    const { saveUploadedFile } = await import('studio/src/lib/assetStore.js')
    const asset = file ? await saveUploadedFile(file) : null
    return asset && typeof asset.url === 'string' && /^https:\/\//i.test(asset.url) ? asset.url : ''
  }

  const makeAll = async () => {
    if (!style) { setNote('Choose a thumbnail style first.'); return }
    setBusy(true); setNote('')
    const next = { ...posters }; const problems: string[] = []
    try {
      for (const it of items) {
        const canvas = document.createElement('canvas')
        try {
          const issues = await draw(canvas, it)
          const blob: Blob | null = await new Promise((r) => { try { canvas.toBlob((x) => r(x), 'image/png') } catch { r(null) } })
          if (!blob) { problems.push(`${it.label}: the picture could not be saved from the browser (a picture on another site blocked it)`); continue }
          const url = await upload(new File([blob], `thumbnail-${it.contactId}.png`, { type: 'image/png' }))
          if (!url) { problems.push(`${it.label}: the upload did not finish`); continue }
          next[it.contactId] = url
          if (issues.length) problems.push(`${it.label}: made without ${issues.join(', ')}`)
        } catch (e) { problems.push(`${it.label}: ${e instanceof Error ? e.message : 'failed'}`) }
      }
      onPosters(next)
      setNote(problems.length ? `Done with notes: ${problems.join(' | ')}` : `Made ${items.length} thumbnail${items.length === 1 ? '' : 's'}.`)
    } finally { setBusy(false) }
  }

  const ownThumb = async (contactId: string, file: File | null | undefined) => {
    if (!file) return
    setBusy(true); setNote('')
    try {
      const url = await upload(file)
      if (!url) { setNote('That picture could not be uploaded. Use a png, jpg or webp.'); return }
      onPosters({ ...posters, [contactId]: url })
    } finally { setBusy(false) }
  }

  const clearOne = (id: string) => { const n = { ...posters }; delete n[id]; onPosters(n) }

  return (
    <div className="flex flex-col gap-2" data-personal-thumbnails>
      <div className={ui.label}>4. Thumbnails (optional) <VpTip id="bulkThumbnails" /></div>
      <p className="text-[11px] text-white/40">The picture each prospect sees before their video plays. Use one of the 30 thumbnail styles with their business name, their approved logo and a frame of their video, or upload a picture for a prospect. Without one, the video&apos;s own picture is used.</p>
      <div className="flex flex-wrap items-center gap-2 text-xs text-white/70">
        <label className="flex items-center gap-1">Style
          <select className={ui.input} style={{ width: 'auto' }} value={style} onChange={(e) => setStyle(e.target.value)} aria-label="Thumbnail style" data-thumb-style>
            <option value="">No style (video&apos;s own picture)</option>
            {styles.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.category})</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1">Behind it
          <select className={ui.input} style={{ width: 'auto' }} value={source} onChange={(e) => setSource(e.target.value as 'frame' | 'picture')} aria-label="Thumbnail background" data-thumb-source>
            <option value="frame">A frame of their video</option>
            <option value="picture">A picture I upload</option>
          </select>
        </label>
        {source === 'picture' ? (
          <label className={ui.ghost}>Upload picture
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Upload a background picture" data-thumb-picture onChange={async (e) => { const u = await upload(e.target.files?.[0]); if (u) setPicture(u); else setNote('That picture could not be uploaded.'); e.currentTarget.value = '' }} />
          </label>
        ) : null}
        {items.length ? (
          <label className="flex items-center gap-1">Preview as
            <select className={ui.input} style={{ width: 'auto' }} value={previewItem?.contactId || ''} onChange={(e) => setPreviewId(e.target.value)} aria-label="Thumbnail preview prospect" data-thumb-preview-as>
              {items.map((i) => <option key={i.contactId} value={i.contactId}>{i.company || i.label}</option>)}
            </select>
          </label>
        ) : null}
        <button type="button" className={ui.ghost} disabled={busy || !style || !items.length} onClick={() => void makeAll()} data-thumb-make>{busy ? 'Working…' : `Make ${items.length} thumbnail${items.length === 1 ? '' : 's'}`}</button>
      </div>
      {style ? <canvas ref={canvasRef} data-thumb-canvas aria-label="Thumbnail preview" className="w-full max-w-md rounded border border-white/10" style={{ aspectRatio: '16 / 9' }} /> : null}
      {note ? <p className="text-xs text-white/60" role="status" data-thumb-note>{note}</p> : null}
      <ul className="flex flex-col gap-1">
        {contacts.slice(0, 200).map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-2 text-xs text-white/70" data-thumb-row={c.id}>
            <span className="w-1/3 truncate">{c.fields.company || c.fields.firstname || 'Contact'}</span>
            {posters[c.id] ? <><img src={posters[c.id]} alt="" className="h-8 w-14 rounded object-cover" data-thumb-img={c.id} /><button type="button" className={ui.ghost} onClick={() => clearOne(c.id)}>Remove</button></> : <span className="text-white/40">video&apos;s own picture</span>}
            <label className={ui.ghost}>Upload own
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label={`Upload a thumbnail for ${c.fields.company || c.fields.firstname || 'contact'}`} data-thumb-own={c.id} onChange={(e) => { void ownThumb(c.id, e.target.files?.[0]); e.currentTarget.value = '' }} />
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}
