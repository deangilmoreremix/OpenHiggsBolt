'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download, ExternalLink, Play, RotateCcw, Square, Trash2, Users } from 'lucide-react'
import { addContacts, clearContactVariant, setContactVariant } from '@/src/lib/landingPages/api.js'
import { personalUrl } from '@/src/lib/landingPages/ids.js'
import { toContactFields } from '@/src/lib/landingPages/customerProfile.js'
import {
  MAX_ATTEMPTS, MAX_BATCH, assignVideos, businessKey, batchKey, campaignCsv, bulkCounts, cancelBatch, contactVariantState, counts, createBatch, loadBatch,
  markDone, markFailed, markRunning, nextChunk, prepareVariants, profilesByBusinessKey, readinessReport, resumeBatch, retryFailed, saveBatch, screenProspects,
} from '@/src/lib/landingPages/enhance/campaign.js'
import { PERSONAL_DEFAULTS, PERSONAL_TOKENS, checkCtaLink, fallbackWords } from '@/src/lib/landingPages/enhance/personalize.js'
import { useCustomers } from './useCustomers'
import { ui } from './ui'
import VpTip from './VpTip'
import PersonalThumbnails from './PersonalThumbnails'
import { normalizeVideo } from '@/src/lib/landingPages/handoff.js'

type Contact = { id: string; fields: Record<string, any>; created_at?: string }
type Video = { id: string; url: string; businessKey: string; label?: string; poster?: string }
type Batch = { id: string; pageId: string; ownerId: string; state: string; items: { id: string; status: string; attempts: number; error: string }[] }

/** Contacts are added a few at a time so a closed tab or a failure loses at most one small chunk. */
export const CHUNK_SIZE = 5

const storageOrNull = (): Storage | null => { try { return typeof window !== 'undefined' ? window.localStorage : null } catch { return null } }

/**
 * Bulk campaign preparation inside the Personal links tab: add the owner's customers as contacts in small durable
 * chunks, check how complete each contact's page is, attach videos by business, and export approved links.
 */
export default function CampaignPanel({ pageId, ownerId = 'local', contacts, origin = '', videos: libraryVideos = [], profileRevision = 0, senderName = '', cta = null, pageWords = null, onContactsChanged }: {
  pageId: string; ownerId?: string; contacts: Contact[]; origin?: string; videos?: Video[]
  /** The sender's own business name (this page's business profile), used for {{sender}}. */
  senderName?: string
  /** The page's own button as the sender set it: only its words are personalised, its link never is. */
  cta?: { label: string; url: string } | null
  /** The page's own hero words (as written or generated): offered as the starting point for each prospect's words. */
  pageWords?: { headline: string; subhead: string } | null
  /** The saved business-profile revision of this page (config.profileRevision): a personal page approved against an older one is out of date. */
  profileRevision?: number
  onContactsChanged?: () => void | Promise<void>
}) {
  const { customers } = useCustomers()
  const [batch, setBatch] = useState<Batch | null>(null)
  const batchRef = useRef<Batch | null>(null)
  const runningRef = useRef(false)
  const [running, setRunning] = useState(false)
  const [includeEmail, setIncludeEmail] = useState(false)
  const [overrides, setOverrides] = useState<Record<string, string>>({})
  const [note, setNote] = useState('')
  // Personal pages (variants): the owner's approvals, the durable save batch (same Cancel / Resume / Retry as adding contacts) and any error.
  const vKey = `${pageId}:pages`
  const [approved, setApproved] = useState<Set<string>>(new Set())
  const [vBatch, setVBatch] = useState<Batch | null>(null)
  const vRef = useRef<Batch | null>(null)
  const vRunningRef = useRef(false)
  const [vRunning, setVRunning] = useState(false)
  const [vNote, setVNote] = useState('')

  const commit = useCallback((next: Batch | null) => {
    batchRef.current = next; setBatch(next)
    const st = storageOrNull()
    if (next && st) saveBatch(st, next)
  }, [])
  const update = useCallback((fn: (b: Batch) => Batch) => { if (batchRef.current) commit(fn(batchRef.current)) }, [commit])
  const commitV = useCallback((next: Batch | null) => {
    vRef.current = next; setVBatch(next)
    const st = storageOrNull()
    if (next && st) saveBatch(st, next)
  }, [])
  const updateV = useCallback((fn: (b: Batch) => Batch) => { if (vRef.current) commitV(fn(vRef.current)) }, [commitV])

  // A batch left behind by a reload or a closed tab is offered for Resume (never started on its own).
  useEffect(() => {
    const st = storageOrNull()
    const saved = st ? (loadBatch(st, ownerId, pageId) as Batch | null) : null
    batchRef.current = saved; setBatch(saved)
  }, [ownerId, pageId])
  useEffect(() => {
    const st = storageOrNull()
    const saved = st ? (loadBatch(st, ownerId, vKey) as Batch | null) : null
    vRef.current = saved; setVBatch(saved); setApproved(new Set())
  }, [ownerId, vKey])

  // Every customer with usable contact fields, flagged when it is already a contact (matched by email or name + company).
  const resolvedAll = useMemo(() => {
    const have = new Set(contacts.flatMap((c) => [c.fields.email ? `e:${c.fields.email.toLowerCase()}` : '', `n:${(c.fields.firstname || '').toLowerCase()}|${businessKey(c)}`]).filter(Boolean))
    return (customers || []).map((c: any) => {
      const fields = toContactFields(c) as Record<string, string> | null
      if (!fields) return { id: String(c.id), label: c.label || 'Customer', fields: null, dupe: false, customer: c }
      const dupe = !!((c.email && have.has(`e:${String(c.email).toLowerCase()}`)) || have.has(`n:${(fields.firstname || '').toLowerCase()}|${businessKey({ fields })}`))
      return { id: String(c.id), label: c.label || fields.company || fields.firstname || 'Customer', fields, dupe, customer: c }
    }) as { id: string; label: string; fields: Record<string, string> | null; dupe: boolean; customer: any }[]
  }, [customers, contacts])
  // Each saved business is screened before anything is added: duplicates and unusable records are taken out, the rest are Ready or Need information.
  const screened = useMemo(() => screenProspects(resolvedAll) as { id: string; label: string; state: string; missing: string[]; blocking?: string[]; reason: string }[], [resolvedAll])
  const screenOf = useMemo(() => new Map(screened.map((x) => [x.id, x])), [screened])
  const resolved = useMemo(() => resolvedAll.filter((r) => r.fields) as { id: string; label: string; fields: Record<string, string>; dupe: boolean }[], [resolvedAll])
  const candidates = useMemo(() => resolved.filter((r) => ['ready', 'needs-info'].includes(screenOf.get(r.id)?.state || '')), [resolved, screenOf])
  const removedRows = useMemo(() => screened.filter((x) => x.state === 'invalid' || (x.state === 'duplicate' && x.reason !== 'Already a contact on this page')), [screened])
  const resolvedRef = useRef(resolved)
  resolvedRef.current = resolved

  const profilesByKey = useMemo(() => profilesByBusinessKey(customers || []) as Record<string, any>, [customers])
  // Saved businesses that share a name cannot be told apart: neither fills a page. Named here so the owner can rename one.
  const sharedNames = useMemo(() => Object.values(profilesByKey).filter((p: any) => p?.ambiguous).map((p: any) => String(p.names?.[0] || '')).filter(Boolean), [profilesByKey])
  // Which of the saved businesses go into this batch (all of them until the owner unticks some).
  const [skipped, setSkipped] = useState<Set<string>>(new Set())
  const [useBusinessLinks, setUseBusinessLinks] = useState(false)

  // Videos the owner adds here: a pasted https video link, a YouTube / Vimeo / Wistia address (played by the existing player, never downloaded), or an uploaded file.
  const [ownVideos, setOwnVideos] = useState<Video[]>([])
  const [videoLink, setVideoLink] = useState('')
  const [videoNote, setVideoNote] = useState('')
  const videos = useMemo(() => [...libraryVideos, ...ownVideos], [libraryVideos, ownVideos])
  const addOwnVideo = (v: { url: string; title?: string; posterUrl?: string | null } | null) => {
    if (!v) { setVideoNote('Paste a permanent https link to a video file (.mp4, .webm, .mov) or a YouTube, Vimeo or Wistia video address.'); return false }
    setOwnVideos((cur) => (cur.some((x) => x.url === v.url) ? cur : [...cur, { id: `own-${cur.length}-${Math.random().toString(36).slice(2, 8)}`, url: v.url, businessKey: '', label: v.title || 'My video', ...(v.posterUrl ? { poster: v.posterUrl } : {}) }]))
    setVideoNote(''); return true
  }
  // Pictures shown before each prospect's video: the thumbnails made or uploaded below, else the chosen video's own picture (when it has one).
  const [madePosters, setMadePosters] = useState<Record<string, string>>({})
  // A video is required only when the owner is using videos for this campaign: one made for a company, or one picked by hand.
  const needsVideo = useMemo(() => videos.some((v) => v.businessKey) || Object.values(overrides).some(Boolean), [videos, overrides])
  const assignment = useMemo(() => (assignVideos as any)(contacts, videos, overrides), [contacts, videos, overrides])
  // The owner's words for each prospect's headline, description and button (Task 04). Filled per contact from that contact's own details.
  const [words, setWords] = useState<{ headline: string; subhead: string; ctaLabel: string }>({ ...PERSONAL_DEFAULTS })
  const [wordsOn, setWordsOn] = useState(false)   // off keeps the headline and description each personal page already had
  const [previewId, setPreviewId] = useState('')
  const posters = useMemo(() => { const o: Record<string, string> = {}; for (const ct of contacts) { const url = assignment.assigned[ct.id]; const own = videos.find((v) => v.url === url)?.poster; if (own) o[ct.id] = own; if (madePosters[ct.id]) o[ct.id] = madePosters[ct.id] } return o }, [contacts, assignment, videos, madePosters])
  const items = useMemo(() => prepareVariants(contacts, profilesByKey, { videos: assignment.assigned, posters, needsVideo: needsVideo, useBusinessLinks, templates: wordsOn ? words : null, sender: senderName }), [contacts, profilesByKey, assignment, posters, needsVideo, useBusinessLinks, wordsOn, words, senderName])
  const report = useMemo(() => readinessReport(items), [items])
  const previewItem: any = useMemo(() => items.find((i: any) => i.contactId === previewId) || items[0] || null, [items, previewId])
  const ctaCheck = useMemo(() => (cta?.url ? checkCtaLink(cta.url) : null), [cta])
  const previewFallbacks: string[] = previewItem?.personalFallbacks || []
  const itemsRef = useRef(items)
  itemsRef.current = items
  const contactById = useMemo(() => new Map(contacts.map((ct) => [ct.id, ct])), [contacts])
  const stateOf = useCallback((id: string) => contactVariantState(contactById.get(id)?.fields || {}, profileRevision) as 'none' | 'approved' | 'stale', [contactById, profileRevision])
  // A page can be approved when it is complete and has no current saved page yet (or its saved one is out of date).
  const approvable = useMemo(() => items.filter((i: any) => i.status === 'ready' && stateOf(i.contactId) !== 'approved').map((i: any) => i.contactId as string), [items, stateOf])
  const selected = useMemo(() => approvable.filter((id) => approved.has(id)), [approvable, approved])
  const toggleApproved = (id: string, on: boolean) => setApproved((cur) => { const n = new Set(cur); if (on) n.add(id); else n.delete(id); return n })
  const missingRows = Object.entries(report.missing as Record<string, number>).sort((a, b) => b[1] - a[1])

  const run = useCallback(async () => {
    if (runningRef.current) return
    runningRef.current = true; setRunning(true)
    try {
      for (;;) {
        const b = batchRef.current
        if (!b || b.state !== 'running') break
        const ids: string[] = nextChunk(b, CHUNK_SIZE)
        if (!ids.length) break
        update((cur) => markRunning(cur, ids))
        // Reconcile against the stored batch plan, not the shrinking candidate list: a customer that is already a contact
        // (accepted before a reload) counts as added and is not sent again; only a customer that is gone counts as failed.
        const rows = ids.map((id) => resolvedRef.current.find((c) => c.id === id))
        try {
          // The owner's own address is not sent unless they add it themselves in the contact form.
          const payload = rows.filter((r) => r && !r.dupe).map((r) => { const fields = { ...(r as any).fields }; delete fields.email; return { fields } })
          if (payload.length) await addContacts(pageId, payload)
          ids.forEach((id, i) => update((cur) => (rows[i] ? markDone(cur, id) : markFailed(cur, id, 'That customer is no longer available'))))
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Could not add'
          ids.forEach((id) => update((cur) => markFailed(cur, id, msg)))
        }
      }
    } finally {
      runningRef.current = false; setRunning(false)
      void onContactsChanged?.()
    }
  }, [pageId, update, onContactsChanged])

  const runV = useCallback(async () => {
    if (vRunningRef.current) return
    vRunningRef.current = true; setVRunning(true)
    try {
      for (;;) {
        const b = vRef.current
        if (!b || b.state !== 'running') break
        const ids: string[] = nextChunk(b, CHUNK_SIZE)
        if (!ids.length) break
        updateV((cur) => markRunning(cur, ids))
        // Each contact is saved on its own, so one failure never loses the others. The server checks and sanitizes every variant again.
        const results = await Promise.allSettled(ids.map(async (id) => {
          const it = itemsRef.current.find((i: any) => i.contactId === id) as any
          if (!it || it.status !== 'ready') throw new Error('This page is no longer complete')
          await setContactVariant(pageId, id, it.variant)
        }))
        results.forEach((r, i) => updateV((cur) => (r.status === 'fulfilled' ? markDone(cur, ids[i]) : markFailed(cur, ids[i], r.reason instanceof Error ? r.reason.message : 'Could not save')) as Batch))
      }
    } finally {
      vRunningRef.current = false; setVRunning(false)
      void onContactsChanged?.()
    }
  }, [pageId, updateV, onContactsChanged])
  const saveApproved = () => {
    if (!selected.length || vRunningRef.current) return
    commitV(createBatch({ id: `v${Date.now()}`, pageId: vKey, ownerId, itemIds: selected }) as Batch)
    setApproved(new Set()); setVNote('')
    void runV()
  }
  const cancelV = () => updateV((b) => cancelBatch(b) as Batch)
  const resumeV = () => { updateV((b) => resumeBatch(b) as Batch); void runV() }
  const retryV = () => { updateV((b) => retryFailed(b) as Batch); void runV() }
  const dismissV = () => {
    const st = storageOrNull(); if (st) { try { st.removeItem(batchKey(ownerId, vKey)) } catch { /* ignore */ } }
    vRef.current = null; setVBatch(null)
  }
  const removeVariant = async (id: string) => {
    setVNote('')
    try { await clearContactVariant(pageId, id); setVNote('Removed. That personal link now shows your standard page.') } catch (err) { setVNote(err instanceof Error ? err.message : 'Could not remove') }
    void onContactsChanged?.()
  }

  const chosen = useMemo(() => candidates.filter((c) => !skipped.has(c.id)), [candidates, skipped])
  const toggleChosen = (id: string, on: boolean) => setSkipped((cur) => { const n = new Set(cur); if (on) n.delete(id); else n.add(id); return n })
  const start = () => {
    const ids = chosen.map((c) => c.id)
    if (!ids.length) return
    commit(createBatch({ id: `b${Date.now()}`, pageId, ownerId, itemIds: ids }) as Batch)
    setNote(ids.length > MAX_BATCH ? `Only the first ${MAX_BATCH} are in this batch. Run another batch for the rest.` : '')
    void run()
  }
  const cancel = () => update((b) => cancelBatch(b) as Batch)
  // After a reload or closed tab the contacts list on screen can be older than the server (a chunk accepted while the tab
  // was closed or loading). Refresh it first and let it render, so those contacts count as added instead of being re-sent.
  // A request cut off by the reload is saved as "failed" even when the server accepted it. Any unfinished item whose
  // customer is already a contact is therefore counted as added (never failed, never sent again).
  const reconcile = () => {
    const present = new Set(resolvedRef.current.filter((r) => r.dupe).map((r) => r.id))
    update((cur) => (cur.items.filter((i) => i.status !== 'done' && present.has(i.id)).reduce((b, i) => markDone(b, i.id) as Batch, cur)))
  }
  const resume = async () => {
    update((b) => resumeBatch(b) as Batch)
    setRunning(true)
    try { await onContactsChanged?.(); await new Promise((r) => setTimeout(r, 50)) } catch { /* keep going with what is shown */ }
    reconcile()
    void run()
  }
  const retry = () => { reconcile(); update((b) => retryFailed(b) as Batch); void run() }
  const dismiss = () => {
    const st = storageOrNull(); if (st) { try { st.removeItem(batchKey(ownerId, pageId)) } catch { /* ignore */ } }
    batchRef.current = null; setBatch(null)
  }

  const vc = vBatch ? (counts(vBatch) as Record<string, number>) : null
  const vInterrupted = !!vBatch && !vRunning && (vBatch.state === 'cancelled' || (vBatch.state === 'running' && (vc?.queued || vc?.running)))
  const vRetryable = vBatch ? vBatch.items.filter((i) => i.status === 'failed' && i.attempts < MAX_ATTEMPTS).length : 0
  const labelOfContact = (id: string) => (items as any[]).find((i) => i.contactId === id)?.label || id
  const c = batch ? (counts(batch) as Record<string, number>) : null
  const finished = c ? c.done + c.failed : 0
  const retryable = batch ? batch.items.filter((i) => i.status === 'failed' && i.attempts < MAX_ATTEMPTS).length : 0
  const exhausted = batch ? batch.items.filter((i) => i.status === 'failed' && i.attempts >= MAX_ATTEMPTS).length : 0
  const interrupted = !!batch && !running && (batch.state === 'cancelled' || (batch.state === 'running' && (c?.queued || c?.running)))
  const labelOf = (id: string) => resolved.find((x) => x.id === id)?.label || (customers || []).find((x: any) => String(x.id) === id)?.label || id
  const approvedCount = useMemo(() => contacts.filter((ct) => stateOf(ct.id) === 'approved').length, [contacts, stateOf])
  const bulk = bulkCounts({ selected: batch ? batch.items.length : vBatch && !vBatch.items.every((i) => i.status === 'done') ? vBatch.items.length : chosen.length, items, saved: vc, added: c, approvedCount })

  const exportApproved = () => {
    const ready = items.filter((i: { status: string }) => i.status === 'ready')
    const blob = new Blob([campaignCsv(ready, contacts, pageId, origin, { includeEmail })], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = 'approved-links.csv'; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  /** One contact's personal page: review what it would show, approve it, or (once saved) preview and remove it. */
  const renderPersonalPage = (i: any) => {
    const st = stateOf(i.contactId)
    const v = i.variant || {}
    return (
      <div className="flex flex-col gap-1">
        {st === 'approved' ? <span className="text-emerald-300">Approved and saved</span> : null}
        {st === 'stale' ? <span className="text-amber-300">Out of date: your business details changed after this page was approved. The link shows your standard page until you approve it again.</span> : null}
        {st !== 'none' ? (
          <span className="flex flex-wrap items-center gap-2">
            <a className="inline-flex items-center gap-1 underline text-white/80" href={personalUrl(pageId, i.contactId, '')} target="_blank" rel="noopener noreferrer" aria-label={`Preview personal page for ${i.label}`}><ExternalLink size={11} /> Preview personal page</a>
            <button type="button" className="inline-flex items-center gap-1 text-red-400 hover:text-red-200" aria-label={`Remove personal page for ${i.label}`} onClick={() => void removeVariant(i.contactId)}><Trash2 size={11} /> Remove</button>
          </span>
        ) : null}
        {i.status === 'ready' && st !== 'approved' ? (
          <>
            <label className="flex items-center gap-2 text-white/80">
              <input type="checkbox" checked={approved.has(i.contactId)} onChange={(e) => toggleApproved(i.contactId, e.target.checked)} aria-label={`Approve personal page for ${i.label}`} />
              {st === 'stale' ? 'Approve again' : 'Approve'}
            </label>
            <details className="text-white/60">
              <summary className="cursor-pointer text-white/70">Review</summary>
              <div className="mt-1 flex flex-col gap-0.5">
                <span>Headline: {v.headline || '–'}</span>
                {v.ctaLabel ? <span>Button text: {v.ctaLabel}</span> : null}
                {v.heroImage ? <span className="flex items-center gap-2">Picture: <img src={v.heroImage} alt="" referrerPolicy="no-referrer" className="h-8 w-auto rounded" /></span> : null}
                {v.logo ? <span>Logo: included</span> : null}
                {v.accent ? <span className="flex items-center gap-2">Colour: <span className="inline-block h-3 w-6 rounded border border-white/30" style={{ background: v.accent }} aria-hidden="true" />{v.accent}</span> : null}
                {v.subhead ? <span>Subheading: {v.subhead}</span> : null}
                {v.offer ? <span>Offer: {v.offer.name}{v.offer.endsAt ? ` (until ${String(v.offer.endsAt).slice(0, 10)})` : ''}</span> : null}
                {v.bookingUrl ? <span>Booking link: {v.bookingUrl}</span> : null}
                {v.purchaseUrl ? <span>Checkout link: {v.purchaseUrl}</span> : null}
                {v.video ? <span>Video: included</span> : null}
                {v.services?.length ? <span>Services: {v.services.map((x: any) => x.name).join(', ')}</span> : null}
                {v.products?.length ? <span>Products: {v.products.map((x: any) => x.name).join(', ')}</span> : null}
                <span className="text-white/40">Replaces the matching text and pictures on this person's link only. Button destinations stay as you set them.</span>
              </div>
            </details>
          </>
        ) : null}
      </div>
    )
  }

  return (
    <section className={`${ui.panel} flex flex-col gap-4`} aria-label="Campaign preparation">
      <div>
        <h3 className="text-sm font-extrabold uppercase tracking-wide text-white">Prepare a campaign <VpTip id="bulkConcurrency" /></h3>
        <p className="text-xs text-white/40 mt-1">Add your customers as contacts, see what each personal page is missing, and export the links that are ready. Nothing is sent or published from here. Batches hold up to {MAX_BATCH} contacts.</p>
      </div>
      {note ? <p className="text-xs text-white/60" role="status">{note}</p> : null}
      <p className="text-xs text-white/80" role="status" data-bulk-counts aria-label="Bulk progress">
        {bulk.selected} selected · {bulk.ready} ready · {bulk.completed} completed · {bulk.needsAttention} need attention · {bulk.failed} failed
      </p>

      <div className="flex flex-col gap-2" data-personal-words>
        <div className={ui.label}>Personalise the words</div>
        <label className="flex items-center gap-2 text-xs text-white/80">
          <input type="checkbox" checked={wordsOn} onChange={(e) => setWordsOn(e.target.checked)} data-personal-on />
          Write each prospect's headline, description and button text from their details
        </label>
        {wordsOn ? (<>
        <p className="text-xs text-white/40">Use {PERSONAL_TOKENS.map((t) => `{{${t}}}`).join(', ')}. A detail you do not have is replaced with plain words. Your button link never changes, and your own words on the standard page are not touched.</p>
        {([['headline', 'Headline'], ['subhead', 'Description'], ['ctaLabel', 'Button text']] as const).map(([k, label]) => (
          <label key={k} className="flex flex-col gap-1 text-xs text-white/70">{label}
            <input className={ui.input} value={words[k]} maxLength={k === 'ctaLabel' ? 60 : k === 'headline' ? 160 : 300} onChange={(e) => setWords((w) => ({ ...w, [k]: e.target.value }))} data-personal-field={k} />
          </label>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={ui.ghost} onClick={() => setWords({ ...PERSONAL_DEFAULTS })}>Use the suggested words</button>
          {pageWords?.headline ? <button type="button" className={ui.ghost} data-personal-from-page onClick={() => setWords((w) => ({ ...w, headline: pageWords.headline, subhead: pageWords.subhead || w.subhead }))}>Start from my page's headline and description</button> : null}
        </div>
        </>) : null}
        {wordsOn && previewItem ? (
          <div className="rounded-lg border border-white/10 p-3 text-xs text-white/80 flex flex-col gap-1" data-personal-preview aria-live="polite">
            <label className="flex items-center gap-2">Preview as
              <select className={ui.input} value={previewItem.contactId} onChange={(e) => setPreviewId(e.target.value)} aria-label="Preview as prospect" data-personal-preview-as>
                {items.map((i: any) => <option key={i.contactId} value={i.contactId}>{i.label}{i.company && i.company !== i.label ? ` (${i.company})` : ''}</option>)}
              </select>
            </label>
            <div className="text-sm font-bold text-white" data-pp-headline>{previewItem.variant.headline}</div>
            <div data-pp-subhead>{previewItem.variant.subhead}</div>
            <div className="flex flex-wrap items-center gap-2"><span className="inline-block rounded bg-white/90 px-3 py-1 font-bold text-black" data-pp-cta>{previewItem.variant.ctaLabel}</span>
              {previewItem.variant.bookingUrl && ctaCheck?.ok && /^https:/i.test(ctaCheck.href) ? <span className="text-amber-300" data-pp-link-swapped>goes to this business's own booking link, because “Use each business's own booking and checkout link” is on</span>
                : ctaCheck ? (ctaCheck.ok ? <span className="text-white/60" data-pp-link>goes to {ctaCheck.host} (your link, unchanged)</span> : <span className="text-amber-300" data-pp-link-error>{ctaCheck.reason}</span>) : null}
            </div>
            {previewFallbacks.length ? <div className="text-amber-300" data-pp-fallbacks>Not known for this prospect, so plain words are used: {previewFallbacks.map((t) => `${t} (“${fallbackWords(t)}”)`).join(', ')}</div> : null}
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <div className={ui.label}>1. Add customers</div>
        {!batch ? (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3 text-xs text-white/60">
              <span>{candidates.length ? `${candidates.length} customer${candidates.length === 1 ? '' : 's'} not yet contacts${candidates.length > MAX_BATCH ? ` (the first ${MAX_BATCH} per batch)` : ''}.` : 'Every customer is already a contact, or none has a name or company yet.'}</span>
              <button type="button" className={ui.primary} disabled={!chosen.length || running} onClick={start}><Users size={14} /> Add {Math.min(chosen.length, MAX_BATCH)} as contacts</button>
            </div>
            {candidates.length > 1 ? (
              <details className="text-xs text-white/70">
                <summary className="cursor-pointer min-h-[44px] flex items-center gap-2">Choose which businesses ({chosen.length} of {candidates.length} selected) <VpTip id="bulkSelect" /></summary>
                <div className="mt-1 flex flex-wrap gap-2">
                  <button type="button" className={ui.ghost} onClick={() => setSkipped(new Set())}>Select all</button>
                  <button type="button" className={ui.ghost} onClick={() => setSkipped(new Set(candidates.map((x) => x.id)))}>Select none</button>
                </div>
                <ul className="mt-1 grid gap-1 sm:grid-cols-2">
                  {candidates.map((x) => (
                    <li key={x.id}><label className="flex items-center gap-2"><input type="checkbox" checked={!skipped.has(x.id)} onChange={(e) => toggleChosen(x.id, e.target.checked)} aria-label={`Include ${x.label}`} />{x.label}{(() => { const sc = screenOf.get(x.id); return sc ? (sc.state === 'ready' ? <span className="text-emerald-300" data-prospect-state="ready">Ready{sc.missing.length ? <span className="text-white/40"> (also missing: {sc.missing.join(', ')})</span> : null}</span> : <span className="text-amber-300" data-prospect-state="needs-info">Needs: {sc.missing.join(', ')}</span>) : null })()}</label></li>
                  ))}
                </ul>
              </details>
            ) : null}
            {removedRows.length ? (
              <details className="text-[11px] text-white/60" data-removed-prospects>
                <summary className="cursor-pointer min-h-[44px] flex items-center">{removedRows.length} left out (duplicates or no usable name)</summary>
                <ul className="list-disc pl-4">{removedRows.map((x) => <li key={x.id}>{x.label}: {x.reason}</li>)}</ul>
              </details>
            ) : null}
            {sharedNames.length ? <p className="text-[11px] text-amber-300" role="note">More than one saved business is called {sharedNames.map((n) => `\u201c${n}\u201d`).join(', ')}. Their pages are not filled from either until they have different names. <VpTip id="bulkSameName" /></p> : null}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div role="progressbar" aria-label="Batch progress" aria-valuemin={0} aria-valuemax={c!.total} aria-valuenow={finished} className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-primary" style={{ width: `${c!.total ? Math.round((finished / c!.total) * 100) : 0}%` }} />
            </div>
            <p className="text-xs text-white/70" role="status">
              {c!.done} of {c!.total} added · {c!.failed} failed · {c!.queued + c!.running} waiting{c!.cancelled ? ` · ${c!.cancelled} stopped` : ''}
              {batch.state === 'complete' ? ' · finished' : batch.state === 'cancelled' ? ' · cancelled (finished work is kept)' : interrupted ? ' · interrupted' : ''}
            </p>
            <div className="flex flex-wrap gap-2">
              <VpTip id="bulkRetryCancel" />
              {running && batch.state === 'running' ? <button type="button" className={ui.ghost} onClick={cancel}><Square size={12} /> Cancel</button> : null}
              {interrupted ? <button type="button" className={ui.ghost} onClick={resume}><Play size={12} /> Resume</button> : null}
              {retryable ? <button type="button" className={ui.ghost} disabled={running} onClick={retry}><RotateCcw size={12} /> Retry failed ({retryable})</button> : null}
              {!running ? <button type="button" className={ui.ghost} onClick={dismiss}>Dismiss</button> : null}
            </div>
            {exhausted ? <p className="text-[11px] text-white/50">{exhausted} item{exhausted === 1 ? '' : 's'} failed {MAX_ATTEMPTS} times and will not be retried automatically.</p> : null}
            {batch.items.some((i) => i.status === 'failed') ? (
              <ul className="text-[11px] text-red-400 list-disc pl-4">
                {batch.items.filter((i) => i.status === 'failed').map((i) => <li key={i.id}>{labelOf(i.id)}: {i.error || 'failed'} (attempt {i.attempts} of {MAX_ATTEMPTS})</li>)}
              </ul>
            ) : null}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className={ui.label}>2. Check each page</div>
        <label className="flex items-center gap-2 text-[11px] text-white/60">
          <input type="checkbox" checked={useBusinessLinks} onChange={(e) => setUseBusinessLinks(e.target.checked)} />
          Use each business's own booking and checkout link (only calendar and hosted-checkout buttons already on this page are changed; off by default) <VpTip id="bulkBusinessLinks" />
        </label>
        {!report.total ? <p className="text-xs text-white/40">No contacts yet. Add customers above first.</p> : (
          <>
            <p className="text-xs text-white/70" role="status">{report.ready} of {report.total} personal pages are complete ({report.completeness}% average completeness). {report.note}</p>
            {contacts.length > MAX_BATCH ? <p className="text-[11px] text-white/40">Showing the first {MAX_BATCH} contacts.</p> : null}
            {missingRows.length ? (
              <table className="text-xs text-left text-white/80 w-full max-w-md">
                <caption className="sr-only">Missing items across contacts</caption>
                <thead><tr className="text-[11px] uppercase tracking-wide text-white/40"><th className="py-1 pr-2">Missing</th><th className="py-1">Contacts</th></tr></thead>
                <tbody>{missingRows.map(([k, n]) => <tr key={k}><td className="py-0.5 pr-2">{k}</td><td>{n}</td></tr>)}</tbody>
              </table>
            ) : null}
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left text-white/80">
                <caption className="sr-only">Completeness for each contact</caption>
                <thead><tr className="text-[11px] uppercase tracking-wide text-white/40"><th className="px-2 py-1">Contact</th><th className="px-2 py-1">Status</th><th className="px-2 py-1">Complete</th><th className="px-2 py-1">Missing or to check</th><th className="px-2 py-1">Personal page</th></tr></thead>
                <tbody>{items.map((i: any) => (
                  <tr key={i.contactId} className="border-t border-white/5">
                    <td className="px-2 py-1">{i.label}{i.company ? <span className="text-white/40"> · {i.company}</span> : null}</td>
                    <td className="px-2 py-1">{i.status === 'ready' ? 'Complete' : 'Needs attention'}</td>
                    <td className="px-2 py-1">{i.readiness.score}%</td>
                    <td className="px-2 py-1 text-white/60">{[...i.readiness.missing, ...i.warnings].join(', ') || '–'}</td>
                    <td className="px-2 py-1 align-top">{renderPersonalPage(i)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="flex flex-col gap-2" aria-label="Approve personal pages">
              <p className="text-[11px] text-white/40">Review each complete page, then approve it. <VpTip id="personalPageApproval" /> Only approved pages are saved, and each shows only on that contact's own link. Anyone else, and the plain link, still see your standard page.</p>
              {!vRunning && !vInterrupted ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className={ui.ghost} disabled={!approvable.length} onClick={() => setApproved(new Set(approvable))}>Approve all ready ({approvable.length})</button>
                  <button type="button" className={ui.primary} disabled={!selected.length} onClick={saveApproved}>Save {selected.length} approved page{selected.length === 1 ? '' : 's'}</button>
                </div>
              ) : null}
              {vBatch ? (
                <div className="flex flex-col gap-2">
                  <div role="progressbar" aria-label="Saving personal pages" aria-valuemin={0} aria-valuemax={vc!.total} aria-valuenow={vc!.done + vc!.failed} className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full bg-primary" style={{ width: `${vc!.total ? Math.round(((vc!.done + vc!.failed) / vc!.total) * 100) : 0}%` }} />
                  </div>
                  <p className="text-xs text-white/70" role="status">
                    {vc!.done} of {vc!.total} personal pages saved · {vc!.failed} failed · {vc!.queued + vc!.running} waiting{vc!.cancelled ? ` · ${vc!.cancelled} stopped` : ''}
                    {vBatch.state === 'complete' ? ' · finished' : vBatch.state === 'cancelled' ? ' · cancelled (saved pages are kept)' : vInterrupted ? ' · interrupted' : ''}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {vRunning && vBatch.state === 'running' ? <button type="button" className={ui.ghost} onClick={cancelV}><Square size={12} /> Cancel saving</button> : null}
                    {vInterrupted ? <button type="button" className={ui.ghost} onClick={resumeV}><Play size={12} /> Resume saving</button> : null}
                    {vRetryable ? <button type="button" className={ui.ghost} disabled={vRunning} onClick={retryV}><RotateCcw size={12} /> Retry failed pages ({vRetryable})</button> : null}
                    {!vRunning ? <button type="button" className={ui.ghost} onClick={dismissV}>Dismiss</button> : null}
                  </div>
                  {vBatch.items.some((i) => i.status === 'failed') ? (
                    <ul className="text-[11px] text-red-400 list-disc pl-4">
                      {vBatch.items.filter((i) => i.status === 'failed').map((i) => <li key={i.id}>{labelOfContact(i.id)}: {i.error || 'failed'} (attempt {i.attempts} of {MAX_ATTEMPTS})</li>)}
                    </ul>
                  ) : null}
                </div>
              ) : null}
              {vNote ? <p className="text-xs text-white/60" role="status">{vNote}</p> : null}
            </div>
          </>
        )}
      </div>

      {contacts.length ? (
        <div className="flex flex-col gap-2" data-campaign-videos>
          <div className={ui.label}>3. Videos <VpTip id="bulkVideos" /></div>
          <p className="text-[11px] text-white/40">A video made for a company is matched to the contact with that company; videos from your library are never matched on their own, so pick one for each contact; a video that cannot be used is listed below.</p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-white/70">
            <input className={ui.input} style={{ width: '18rem', maxWidth: '100%' }} type="url" placeholder="https://… video file, YouTube, Vimeo or Wistia" aria-label="Add a video link" value={videoLink} onChange={(e) => setVideoLink(e.target.value)} data-campaign-video-link />
            <button type="button" className={ui.ghost} data-campaign-video-add onClick={() => { if (addOwnVideo(normalizeVideo({ url: videoLink.trim(), kind: 'video' }))) setVideoLink('') }}>Add video</button>
            <label className={ui.ghost}>Upload video
              <input type="file" accept="video/mp4,video/webm,video/quicktime" className="sr-only" aria-label="Upload a video" data-campaign-video-upload onChange={async (e) => {
                const file = e.target.files?.[0]; e.currentTarget.value = ''; if (!file) return
                setVideoNote('Uploading…')
                try { const { saveUploadedFile } = await import('studio/src/lib/assetStore.js'); const asset = await saveUploadedFile(file); addOwnVideo(asset ? normalizeVideo(asset) : null); if (!asset) setVideoNote('Could not upload that file. Videos up to 100MB (mp4, webm, mov) work best.') } catch { setVideoNote('Could not upload that file.') }
              }} />
            </label>
          </div>
          {videoNote ? <p className="text-xs text-amber-300" role="status" data-campaign-video-note>{videoNote}</p> : null}
          <div className="flex flex-col gap-1">
            {contacts.slice(0, MAX_BATCH).map((ct) => (
              <label key={ct.id} className="flex items-center gap-2 text-xs text-white/70">
                <span className="w-1/3 truncate">{ct.fields.company || ct.fields.firstname || 'Contact'}</span>
                <select className={ui.input} aria-label={`Video for ${ct.fields.company || ct.fields.firstname || 'contact'}`} value={overrides[ct.id] || ''} onChange={(e) => setOverrides((o) => ({ ...o, [ct.id]: e.target.value }))}>
                  <option value="">{assignment.assigned[ct.id] ? 'Matched by company' : 'No video'}</option>
                  {videos.map((v) => <option key={v.id} value={v.id}>{v.label || v.id}</option>)}
                </select>
              </label>
            ))}
          </div>
          {assignment.rejected.length ? (
            <ul className="text-[11px] text-amber-300 list-disc pl-4" aria-label="Videos not assigned">
              {assignment.rejected.map((r: any, k: number) => <li key={k}>{r.contactId ? `${contacts.find((x) => x.id === r.contactId)?.fields.company || 'A contact'}: ` : `${videos.find((v) => v.id === r.videoId)?.label || 'A video'}: `}{r.reason}</li>)}
            </ul>
          ) : null}
        </div>
      ) : null}

      {contacts.length ? <PersonalThumbnails contacts={contacts} items={items as any} videoFor={(id) => assignment.assigned[id] || ''} posters={madePosters} onPosters={setMadePosters} /> : null}

      <div className="flex flex-col gap-2">
        <div className={ui.label}>5. Export approved links</div>
        <label className="flex items-center gap-2 text-xs text-white/70">
          <input type="checkbox" checked={includeEmail} onChange={(e) => setIncludeEmail(e.target.checked)} />
          Include email addresses in the file (off by default)
        </label>
        <div>
          <button type="button" className={ui.ghost} disabled={!report.ready} onClick={exportApproved}><Download size={14} /> Export {report.ready} approved link{report.ready === 1 ? '' : 's'} (CSV)</button>
        </div>
      </div>
    </section>
  )
}
