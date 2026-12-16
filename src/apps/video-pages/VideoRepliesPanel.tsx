'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { deleteVideoReply, listVideoReplies, setVideoReplyStatus, signVideoReply } from '@/src/lib/landingPages/api.js'
import { ui } from './ui'

export type VideoReply = { id: string; page_id: string; contact_id: string | null; mime: string; duration_s: number; size_bytes: number; consent_at: string; name: string | null; email: string | null; status: 'new' | 'seen' | 'archived'; created_at: string }

const STATUS_LABEL: Record<string, string> = { new: 'New', seen: 'Seen', archived: 'Archived' }
export const REPLY_FILTERS: [string, string][] = [['open', 'New and seen'], ['new', 'New only'], ['archived', 'Archived'], ['all', 'All']]

export const fmtDuration = (s: unknown) => { const n = Math.round(Number(s) || 0); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` }
export const fmtSize = (b: unknown) => { const n = Number(b) || 0; return n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB` }

/** Rows to show for a status filter ('open' = new + seen, i.e. everything not archived). Never mutates. */
export function filterReplies(replies: VideoReply[], filter: string): VideoReply[] {
  if (filter === 'all') return replies.slice()
  if (filter === 'open') return replies.filter((r) => r.status !== 'archived')
  return replies.filter((r) => r.status === filter)
}

/**
 * "Video replies" card in the Leads tab: the recordings visitors sent through a page's Video response request. Owner only. A video
 * is opened or downloaded through a signed link made at the moment of the click (it expires after 2 minutes). Delete removes the file too.
 */
export default function VideoRepliesPanel({ pageId, contactName, onLoaded, confirmFn = (m: string) => globalThis.confirm?.(m) ?? false }: {
  pageId: string
  contactName?: (id: string | null) => string
  onLoaded?: (replies: VideoReply[]) => void
  confirmFn?: (message: string) => boolean
}) {
  const [replies, setReplies] = useState<VideoReply[] | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [filter, setFilter] = useState('open')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState('')
  const [urls, setUrls] = useState<Record<string, string>>({}) // an open video survives the list being redrawn
  const loaded = useRef(onLoaded); loaded.current = onLoaded

  useEffect(() => {
    let live = true
    listVideoReplies(pageId)
      .then((rows: VideoReply[]) => { if (live) { setReplies(rows); loaded.current?.(rows) } })
      .catch((e: Error) => { if (live) { setUnavailable(true); setStatus(e.message || '') } })
    return () => { live = false }
  }, [pageId])

  const shown = useMemo(() => filterReplies(replies || [], filter), [replies, filter])
  const update = useCallback((next: VideoReply[]) => { setReplies(next); loaded.current?.(next) }, [])

  const run = async (id: string, fn: () => Promise<void>) => {
    setBusy(id); setStatus('')
    try { await fn() } catch (e) { setStatus((e as Error)?.message || 'That did not work.') } finally { setBusy('') }
  }
  const mark = async (r: VideoReply, next: VideoReply['status']) => {
    await setVideoReplyStatus(pageId, r.id, next)
    update((replies || []).map((x) => (x.id === r.id ? { ...x, status: next } : x)))
  }
  const play = (r: VideoReply) => run(r.id, async () => {
    const url = await signVideoReply(pageId, r.id)
    setUrls((u) => ({ ...u, [r.id]: url }))
    if (r.status === 'new') await mark(r, 'seen')
  })
  const download = (r: VideoReply) => run(r.id, async () => {
    const url = await signVideoReply(pageId, r.id)
    const a = document.createElement('a'); a.href = url; a.download = `video-reply-${r.id.slice(0, 8)}.${r.mime === 'video/mp4' ? 'mp4' : 'webm'}`; a.rel = 'noopener'
    document.body.appendChild(a); a.click(); a.remove()
  })
  const remove = (r: VideoReply) => run(r.id, async () => {
    if (!confirmFn('Delete this video reply and its video file? This cannot be undone.')) return
    await deleteVideoReply(pageId, r.id)
    setUrls((u) => { const { [r.id]: _gone, ...rest } = u; void _gone; return rest })
    update((replies || []).filter((x) => x.id !== r.id)); setStatus('Deleted.')
  })

  if (unavailable) return <section className={ui.panel} data-video-replies="1"><h3 className={ui.heading}>Video replies</h3><p className="text-sm text-white/40 mt-2">Video replies are not available yet.</p>{status ? <p className="text-xs text-white/40" role="status">{status}</p> : null}</section>
  if (!replies) return <div className="text-xs text-white/40">Loading video replies…</div>
  return (
    <section className={`${ui.panel} flex flex-col gap-3`} data-video-replies="1" aria-label="Video replies">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className={`${ui.heading} flex-1`}>Video replies</h3>
        <select className={`${ui.input} max-w-[10rem]`} aria-label="Show video replies" value={filter} onChange={(e) => setFilter(e.target.value)}>
          {REPLY_FILTERS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      </div>
      <p className="text-xs text-white/40">Videos visitors sent from a Video response request on this page. Only you can open them. A link to watch or download a video works for 2 minutes. Deleting a reply also deletes its video file.</p>
      {!shown.length ? <p className="text-sm text-white/40">{replies.length ? 'Nothing to show for this filter.' : 'No video replies yet. They appear here when a visitor sends one.'}</p> : (
        <div className="flex flex-col gap-2">
          {shown.map((r) => (
            <div key={r.id} className="rounded-xl border border-white/10 p-3 flex flex-col gap-2" data-reply={r.id}>
              <div className="flex flex-wrap items-center gap-2 text-sm text-white">
                <span className="font-bold flex-1">{[r.name, r.email, contactName?.(r.contact_id)].filter(Boolean).join(' · ') || 'Anonymous visitor'}</span>
                <span className="text-xs text-white/40">{fmtDuration(r.duration_s)} · {fmtSize(r.size_bytes)} · {r.created_at ? new Date(r.created_at).toLocaleString() : ''}</span>
                <span className={r.status === 'new' ? ui.chip : ui.chipMuted} data-status={r.status}>{STATUS_LABEL[r.status] || r.status}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={ui.ghost} disabled={busy === r.id} onClick={() => void play(r)}>Play</button>
                <button type="button" className={ui.ghost} disabled={busy === r.id} onClick={() => void download(r)}>Download</button>
                <button type="button" className={ui.ghost} disabled={busy === r.id} onClick={() => void run(r.id, () => mark(r, r.status === 'new' ? 'seen' : 'new'))}>{r.status === 'new' ? 'Mark seen' : 'Mark new'}</button>
                <button type="button" className={ui.ghost} disabled={busy === r.id} onClick={() => void run(r.id, () => mark(r, r.status === 'archived' ? 'seen' : 'archived'))}>{r.status === 'archived' ? 'Unarchive' : 'Archive'}</button>
                <button type="button" className={ui.ghost} disabled={busy === r.id} onClick={() => void remove(r)}>Delete</button>
              </div>
              {urls[r.id] ? <video className="w-full max-w-md rounded-lg bg-black" controls preload="metadata" playsInline src={urls[r.id]} aria-label="Video reply" /> : null}
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-white/40" role="status">{status}</p>
    </section>
  )
}
