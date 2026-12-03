'use client'
/**
 * Video Outreach: send a video to a list of people, each with their own message.
 * A campaign = one video + one email template with merge tags + recipients (CSV). Nothing is sent from here:
 * each message opens in the user's own mail app (or goes out as a mail-merge CSV), so it comes from their address.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Download, Mail, Plus, Trash2, Upload, Check } from 'lucide-react'
import MediaChooser from '../video-pages/MediaChooser'
import { ui } from '../video-pages/ui'
import VideoOutreachPreview from './VideoOutreachPreview'
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider'
import { outreachApi, type Campaign } from '@/src/lib/outreach/api'
import {
  DEFAULT_BODY, DEFAULT_SUBJECT, MAX_RECIPIENTS_PER_IMPORT, MERGE_TAGS, RECIPIENT_STATUSES, exportMergeCsv, mailtoUrl, problemsFor,
  recipientsFromCsv, renderMessage, type Recipient, type RecipientStatus,
} from '@/src/lib/outreach/merge'

type Note = { kind: 'ok' | 'error'; text: string } | null
const errText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong')

/** Shows an error note; a 403 "payment required" from the server (a lapsed purchase) also opens the upgrade prompt. */
function useFail(setNote: (n: Note) => void) {
  const { openUpgradeModal } = useSmartVideoAccess()
  return useCallback((e: unknown, suffix = '') => {
    if ((e as { paymentRequired?: boolean } | null)?.paymentRequired) openUpgradeModal('video-outreach')
    setNote({ kind: 'error', text: `${errText(e)}${suffix}` })
  }, [openUpgradeModal, setNote])
}

/**
 * Video Outreach is sold separately. Everyone can open the studio and look around (a read-only sample); only
 * buyers get the working editor. The API routes enforce the same rule, so this screen is not the security boundary.
 */
export default function VideoOutreachStudio() {
  const { hasVideoOutreach, isSuperUser, isLoading, openUpgradeModal } = useSmartVideoAccess()
  if (isLoading) return <div className={ui.root} aria-busy="true" data-testid="video-outreach-loading" />
  if (!hasVideoOutreach && !isSuperUser) return <VideoOutreachPreview onUnlock={() => openUpgradeModal('video-outreach')} />
  return <VideoOutreachWorkspace />
}

function VideoOutreachWorkspace() {
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [note, setNote] = useState<Note>(null)
  const fail = useFail(setNote)
  const failRef = useRef(fail) // kept in a ref so loading never re-runs just because the upgrade opener changed identity
  failRef.current = fail

  const refresh = useCallback(async () => {
    try { setCampaigns(await outreachApi.list()) } catch (e) { setCampaigns([]); failRef.current(e) }
  }, [])
  useEffect(() => { void refresh() }, [refresh])

  const create = async () => {
    try {
      const c = await outreachApi.create({ name: 'New campaign', subject: DEFAULT_SUBJECT, body: DEFAULT_BODY })
      await refresh(); setOpenId(c.id)
    } catch (e) { fail(e) }
  }

  return (
    <div className={ui.root} data-testid="video-outreach-studio">
      <div className={ui.body}>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-black text-white">Video Outreach</h1>
            <p className="text-sm text-white/50">Send a video to a list of people, each with a message that uses their name and company.</p>
          </div>
          {openId
            ? <button className={ui.ghost} onClick={() => { setOpenId(null); void refresh() }}>All campaigns</button>
            : <button className={ui.primary} onClick={create}><Plus size={14} />New campaign</button>}
        </div>
        {note && <div className={`${note.kind === 'ok' ? ui.ok : ui.error} mb-4`} role="status">{note.text}</div>}
        {openId
          ? <CampaignEditor id={openId} onGone={() => { setOpenId(null); void refresh() }} />
          : <CampaignList campaigns={campaigns} onOpen={setOpenId} onCreate={create} />}
      </div>
    </div>
  )
}

function CampaignList({ campaigns, onOpen, onCreate }: { campaigns: Campaign[] | null; onOpen: (id: string) => void; onCreate: () => void }) {
  if (!campaigns) return <div aria-busy="true" className="text-white/40 text-sm">Loading…</div>
  if (!campaigns.length) {
    return (
      <div className={`${ui.panel} text-center py-12`}>
        <p className="text-white/70 mb-1 font-semibold">No campaigns yet</p>
        <p className="text-white/40 text-sm mb-4">Pick a video, write one message with merge tags, and import your list from a CSV.</p>
        <button className={ui.primary} onClick={onCreate}><Plus size={14} />Create your first campaign</button>
      </div>
    )
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {campaigns.map((c) => (
        <li key={c.id}>
          <button className={`${ui.card} w-full text-left hover:border-white/20 transition-colors`} onClick={() => onOpen(c.id)}>
            <div className="font-bold text-white truncate">{c.name}</div>
            <div className="text-xs text-white/40 mt-1">{c.recipient_count ?? 0} recipient{c.recipient_count === 1 ? '' : 's'} · {c.video_url ? 'video attached' : 'no video yet'}</div>
          </button>
        </li>
      ))}
    </ul>
  )
}

function CampaignEditor({ id, onGone }: { id: string; onGone: () => void }) {
  const [campaign, setCampaign] = useState<Campaign | null>(null)
  const [recipients, setRecipients] = useState<Recipient[]>([])
  const [note, setNote] = useState<Note>(null)
  const fail = useFail(setNote)
  const failRef = useRef(fail)
  failRef.current = fail
  const [choosing, setChoosing] = useState(false)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pending = useRef<Partial<Pick<Campaign, 'name' | 'subject' | 'body'>>>({})
  const saving = useRef<Promise<unknown>>(Promise.resolve())
  const mounted = useRef(true)

  // Sends every edit made since the last save in one request (so editing two fields quickly loses neither).
  const flush = useCallback(() => {
    clearTimeout(saveTimer.current)
    const patch = pending.current
    if (!Object.keys(patch).length) return
    pending.current = {}
    // One save at a time, in order: a slow earlier save can never land after (and overwrite) a newer one.
    saving.current = saving.current
      .then(() => outreachApi.update(id, patch))
      .catch((e) => {
        // Keep the unsaved edits (newer typing wins) so the next save retries them instead of losing them.
        pending.current = { ...patch, ...pending.current }
        if (mounted.current) failRef.current(e, '. Your latest edits are not saved yet; keep this page open and try again.')
      })
  }, [id])

  useEffect(() => {
    let live = true
    mounted.current = true
    outreachApi.get(id).then((d) => { if (live) { setCampaign(d.campaign); setRecipients(d.recipients) } })
      .catch((e) => { if (live) { failRef.current(e) } })
    // Leaving the editor (All campaigns, another studio tab) saves what is still waiting.
    return () => { live = false; mounted.current = false; flush() }
  }, [id, flush])

  // Text edits save shortly after typing stops; the draft stays on screen if a save fails.
  const edit = (patch: Partial<Pick<Campaign, 'name' | 'subject' | 'body'>>) => {
    setCampaign((c) => (c ? { ...c, ...patch } : c))
    pending.current = { ...pending.current, ...patch }
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(flush, 600)
  }

  const setVideo = async (url: string | null) => {
    try { const c = await outreachApi.update(id, { video_url: url }); setCampaign((p) => (p ? { ...p, video_url: c.video_url } : c)); setChoosing(false) } catch (e) { fail(e) }
  }

  const importCsv = async (file?: File | null) => {
    if (!file) return
    const { recipients: rows, skipped } = recipientsFromCsv(await file.text(), recipients.map((r) => r.fields.email || ''))
    if (!rows.length) { setNote({ kind: 'error', text: `Nothing to import (${skipped[0]?.reason || 'no rows'}). Use a CSV with a header row and an email column.` }); return }
    try {
      const added = await outreachApi.addRecipients(id, rows)
      setRecipients((r) => [...r, ...added])
      const capped = skipped.some((x) => x.reason === 'over limit')
      const others = skipped.filter((x) => x.reason !== 'over limit').length
      setNote({ kind: 'ok', text: `Added ${added.length} recipient${added.length === 1 ? '' : 's'}${others ? `, skipped ${others} (duplicates or invalid rows)` : ''}.${capped ? ` Only ${MAX_RECIPIENTS_PER_IMPORT} can be imported at a time: import the rest in another file.` : ''}` })
    } catch (e) { fail(e) }
    if (fileRef.current) fileRef.current.value = ''
  }

  const setStatus = async (r: Recipient, status: RecipientStatus) => {
    try { const u = await outreachApi.updateRecipient(id, r.id, { status }); setRecipients((list) => list.map((x) => (x.id === r.id ? u : x))) } catch (e) { fail(e) }
  }
  const removeRecipient = async (r: Recipient) => {
    try { await outreachApi.removeRecipient(id, r.id); setRecipients((list) => list.filter((x) => x.id !== r.id)) } catch (e) { fail(e) }
  }
  const removeCampaign = async () => {
    if (!window.confirm('Delete this campaign and its recipients?')) return
    try { await outreachApi.remove(id); onGone() } catch (e) { fail(e) }
  }

  const exportCsv = () => {
    if (!campaign) return
    const url = URL.createObjectURL(new Blob([exportMergeCsv(campaign, recipients)], { type: 'text/csv' }))
    const a = document.createElement('a'); a.href = url; a.download = `${campaign.name.replace(/[^\w-]+/g, '-') || 'outreach'}.csv`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const copyMessage = async (r: Recipient) => {
    if (!campaign) return
    const m = renderMessage(campaign, r)
    try { await navigator.clipboard.writeText(`Subject: ${m.subject}\n\n${m.body}`); setCopied(r.id); setTimeout(() => setCopied(null), 1500) } catch { setNote({ kind: 'error', text: 'Could not copy. Use the preview to select the text.' }) }
  }

  const preview = useMemo(() => (campaign ? recipients.find((r) => r.id === previewId) || recipients[0] : undefined), [campaign, recipients, previewId])
  if (!campaign) return note ? <div className={ui.error}>{note.text}</div> : <div aria-busy="true" className="text-white/40 text-sm">Loading…</div>

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {note && <div className={`${note.kind === 'ok' ? ui.ok : ui.error} lg:col-span-2`} role="status">{note.text}</div>}
      <section className="space-y-4" aria-label="Campaign">
        <label className="block"><span className={ui.label}>Campaign name</span>
          <input className={ui.input} value={campaign.name} onChange={(e) => edit({ name: e.target.value })} maxLength={200} /></label>
        <div className={ui.panel}>
          <span className={ui.label}>Video</span>
          {campaign.video_url && !choosing
            ? <div className="mt-2 space-y-2"><video src={campaign.video_url} controls className="w-full rounded-lg max-h-56 bg-black" />
                <button className={ui.ghost} onClick={() => setChoosing(true)}>Change video</button></div>
            : <div className="mt-2"><MediaChooser onPick={(v) => void setVideo(v.url)} />{choosing && <button className={`${ui.ghost} mt-2`} onClick={() => setChoosing(false)}>Cancel</button>}</div>}
        </div>
        <label className="block"><span className={ui.label}>Subject</span>
          <input className={ui.input} value={campaign.subject} onChange={(e) => edit({ subject: e.target.value })} maxLength={300} /></label>
        <label className="block"><span className={ui.label}>Message</span>
          <textarea className={`${ui.input} min-h-[180px]`} value={campaign.body} onChange={(e) => edit({ body: e.target.value })} maxLength={8000} /></label>
        <p className="text-xs text-white/40">Merge tags: {MERGE_TAGS.map((t) => `{{${t}}}`).join('  ')}. A recipient's own video replaces {'{{video_link}}'}.</p>
        <button className={ui.danger} onClick={removeCampaign}>Delete campaign</button>
      </section>

      <section className="space-y-4" aria-label="Recipients">
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => void importCsv(e.target.files?.[0])} />
          <button className={ui.primary} onClick={() => fileRef.current?.click()}><Upload size={14} />Import CSV</button>
          <button className={ui.ghost} onClick={exportCsv} disabled={!recipients.length}><Download size={14} />Export mail-merge CSV</button>
          <span className="text-xs text-white/40">{recipients.length} recipient{recipients.length === 1 ? '' : 's'} · needs an email column; firstname, company, role, city are used in the message</span>
        </div>

        {preview && (
          <div className={ui.panel} data-testid="outreach-preview">
            <span className={ui.label}>Preview for {preview.fields.firstname || preview.fields.email}</span>
            <p className="text-sm font-semibold text-white mt-2">{renderMessage(campaign, preview).subject}</p>
            <pre className="text-sm text-white/70 whitespace-pre-wrap font-sans mt-1">{renderMessage(campaign, preview).body}</pre>
          </div>
        )}

        <ul className="space-y-2">
          {recipients.map((r) => {
            const problems = problemsFor(campaign, r)
            const msg = renderMessage(campaign, r)
            return (
              <li key={r.id} className={`${ui.card} flex flex-wrap items-center gap-2`}>
                <button className="flex-1 min-w-0 text-left" onClick={() => setPreviewId(r.id)}>
                  <div className="text-sm font-semibold text-white truncate">{[r.fields.firstname, r.fields.lastname].filter(Boolean).join(' ') || r.fields.email}</div>
                  <div className="text-xs text-white/40 truncate">{r.fields.email}{r.fields.company ? ` · ${r.fields.company}` : ''}</div>
                  {problems.length > 0 && <div className="text-xs text-amber-400">{problems.join(', ')}</div>}
                </button>
                <select aria-label="Status" className="bg-white/5 border border-white/10 rounded-md text-xs text-white px-2 py-1" value={r.status} onChange={(e) => void setStatus(r, e.target.value as RecipientStatus)}>
                  {RECIPIENT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <a className={ui.ghost} href={problems.length ? undefined : mailtoUrl(msg)} aria-disabled={problems.length > 0} title="Opens your mail app with this message filled in"><Mail size={14} />Email</a>
                <button className={ui.ghost} onClick={() => void copyMessage(r)} aria-label="Copy message">{copied === r.id ? <Check size={14} /> : <Copy size={14} />}</button>
                <button className={ui.danger} onClick={() => void removeRecipient(r)} aria-label="Remove recipient"><Trash2 size={14} /></button>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
