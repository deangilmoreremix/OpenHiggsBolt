'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download, Play, RotateCcw, Square, Users } from 'lucide-react'
import { addContacts } from '@/src/lib/landingPages/api.js'
import { toContactFields } from '@/src/lib/landingPages/customerProfile.js'
import {
  MAX_ATTEMPTS, MAX_BATCH, assignVideos, businessKey, batchKey, campaignCsv, cancelBatch, counts, createBatch, loadBatch,
  markDone, markFailed, markRunning, nextChunk, prepareVariants, readinessReport, resumeBatch, retryFailed, saveBatch,
} from '@/src/lib/landingPages/enhance/campaign.js'
import { useCustomers } from './useCustomers'
import { ui } from './ui'

type Contact = { id: string; fields: Record<string, string>; created_at?: string }
type Video = { id: string; url: string; businessKey: string; label?: string }
type Batch = { id: string; pageId: string; ownerId: string; state: string; items: { id: string; status: string; attempts: number; error: string }[] }

/** Contacts are added a few at a time so a closed tab or a failure loses at most one small chunk. */
export const CHUNK_SIZE = 5

const storageOrNull = (): Storage | null => { try { return typeof window !== 'undefined' ? window.localStorage : null } catch { return null } }

/**
 * The one business profile a customer has, in the shape prepareVariants reads. Built only from that customer's own saved
 * record (name, logo, picture, offer); nothing is looked up or borrowed from another business.
 */
function profileOf(c: any) {
  const assets: any[] = []
  if (c.brand?.logoUrl) assets.push({ id: 'logo', url: c.brand.logoUrl, approved: true, rights: 'owned', type: 'image', isSiteLogo: true })
  if (c.image) assets.push({ id: 'picture', url: c.image, approved: true, rights: 'owned', type: 'image' })
  const offer = c.business?.offer
  return {
    revision: 1,
    business: { name: { value: c.business?.name || c.tokens?.company || '' } },
    brand: { logoId: c.brand?.logoUrl ? 'logo' : '' },
    assets,
    services: offer ? [{ name: offer, description: c.business?.description || '', approved: true }] : [],
    products: [],
  }
}

/**
 * Bulk campaign preparation inside the Personal links tab: add the owner's customers as contacts in small durable
 * chunks, check how complete each contact's page is, attach videos by business, and export approved links.
 */
export default function CampaignPanel({ pageId, ownerId = 'local', contacts, origin = '', videos = [], onContactsChanged }: {
  pageId: string; ownerId?: string; contacts: Contact[]; origin?: string; videos?: Video[]; onContactsChanged?: () => void | Promise<void>
}) {
  const { customers } = useCustomers()
  const [batch, setBatch] = useState<Batch | null>(null)
  const batchRef = useRef<Batch | null>(null)
  const runningRef = useRef(false)
  const [running, setRunning] = useState(false)
  const [includeEmail, setIncludeEmail] = useState(false)
  const [overrides, setOverrides] = useState<Record<string, string>>({})
  const [note, setNote] = useState('')

  const commit = useCallback((next: Batch | null) => {
    batchRef.current = next; setBatch(next)
    const st = storageOrNull()
    if (next && st) saveBatch(st, next)
  }, [])
  const update = useCallback((fn: (b: Batch) => Batch) => { if (batchRef.current) commit(fn(batchRef.current)) }, [commit])

  // A batch left behind by a reload or a closed tab is offered for Resume (never started on its own).
  useEffect(() => {
    const st = storageOrNull()
    const saved = st ? (loadBatch(st, ownerId, pageId) as Batch | null) : null
    batchRef.current = saved; setBatch(saved)
  }, [ownerId, pageId])

  // Every customer with usable contact fields, flagged when it is already a contact (matched by email or name + company).
  const resolved = useMemo(() => {
    const have = new Set(contacts.flatMap((c) => [c.fields.email ? `e:${c.fields.email.toLowerCase()}` : '', `n:${(c.fields.firstname || '').toLowerCase()}|${businessKey(c)}`]).filter(Boolean))
    return (customers || []).map((c: any) => {
      const fields = toContactFields(c) as Record<string, string> | null
      if (!fields) return null
      const dupe = !!((c.email && have.has(`e:${String(c.email).toLowerCase()}`)) || have.has(`n:${(fields.firstname || '').toLowerCase()}|${businessKey({ fields })}`))
      return { id: String(c.id), label: c.label || fields.company || fields.firstname || 'Customer', fields, dupe }
    }).filter(Boolean) as { id: string; label: string; fields: Record<string, string>; dupe: boolean }[]
  }, [customers, contacts])
  const candidates = useMemo(() => resolved.filter((r) => !r.dupe), [resolved])
  const resolvedRef = useRef(resolved)
  resolvedRef.current = resolved

  const profilesByKey = useMemo(() => {
    const m: Record<string, object> = {}
    ;(customers || []).forEach((c: any) => { const k = businessKey({ fields: { company: c.business?.name || c.tokens?.company || '' } }); if (k && !m[k]) m[k] = profileOf(c) })
    return m
  }, [customers])

  const assignment = useMemo(() => (assignVideos as any)(contacts, videos, overrides), [contacts, videos, overrides])
  const items = useMemo(() => prepareVariants(contacts, profilesByKey, { videos: assignment.assigned, needsVideo: videos.length > 0 }), [contacts, profilesByKey, assignment, videos.length])
  const report = useMemo(() => readinessReport(items), [items])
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

  const start = () => {
    const ids = candidates.map((c) => c.id)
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

  const c = batch ? (counts(batch) as Record<string, number>) : null
  const finished = c ? c.done + c.failed : 0
  const retryable = batch ? batch.items.filter((i) => i.status === 'failed' && i.attempts < MAX_ATTEMPTS).length : 0
  const exhausted = batch ? batch.items.filter((i) => i.status === 'failed' && i.attempts >= MAX_ATTEMPTS).length : 0
  const interrupted = !!batch && !running && (batch.state === 'cancelled' || (batch.state === 'running' && (c?.queued || c?.running)))
  const labelOf = (id: string) => resolved.find((x) => x.id === id)?.label || (customers || []).find((x: any) => String(x.id) === id)?.label || id

  const exportApproved = () => {
    const ready = items.filter((i: { status: string }) => i.status === 'ready')
    const blob = new Blob([campaignCsv(ready, contacts, pageId, origin, { includeEmail })], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = 'approved-links.csv'; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <section className={`${ui.panel} flex flex-col gap-4`} aria-label="Campaign preparation">
      <div>
        <h3 className="text-sm font-extrabold uppercase tracking-wide text-white">Prepare a campaign</h3>
        <p className="text-xs text-white/40 mt-1">Add your customers as contacts, see what each personal page is missing, and export the links that are ready. Nothing is sent or published from here. Batches hold up to {MAX_BATCH} contacts.</p>
      </div>
      {note ? <p className="text-xs text-white/60" role="status">{note}</p> : null}

      <div className="flex flex-col gap-2">
        <div className={ui.label}>1. Add customers</div>
        {!batch ? (
          <div className="flex flex-wrap items-center gap-3 text-xs text-white/60">
            <span>{candidates.length ? `${candidates.length} customer${candidates.length === 1 ? '' : 's'} not yet contacts${candidates.length > MAX_BATCH ? ` (the first ${MAX_BATCH} per batch)` : ''}.` : 'Every customer is already a contact, or none has a name or company yet.'}</span>
            <button type="button" className={ui.primary} disabled={!candidates.length || running} onClick={start}><Users size={14} /> Add {Math.min(candidates.length, MAX_BATCH)} as contacts</button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div role="progressbar" aria-label="Batch progress" aria-valuemin={0} aria-valuemax={c!.total} aria-valuenow={finished} className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-[#22d3ee]" style={{ width: `${c!.total ? Math.round((finished / c!.total) * 100) : 0}%` }} />
            </div>
            <p className="text-xs text-white/70" role="status">
              {c!.done} of {c!.total} added · {c!.failed} failed · {c!.queued + c!.running} waiting{c!.cancelled ? ` · ${c!.cancelled} stopped` : ''}
              {batch.state === 'complete' ? ' · finished' : batch.state === 'cancelled' ? ' · cancelled (finished work is kept)' : interrupted ? ' · interrupted' : ''}
            </p>
            <div className="flex flex-wrap gap-2">
              {running && batch.state === 'running' ? <button type="button" className={ui.ghost} onClick={cancel}><Square size={12} /> Cancel</button> : null}
              {interrupted ? <button type="button" className={ui.ghost} onClick={resume}><Play size={12} /> Resume</button> : null}
              {retryable ? <button type="button" className={ui.ghost} disabled={running} onClick={retry}><RotateCcw size={12} /> Retry failed ({retryable})</button> : null}
              {!running ? <button type="button" className={ui.ghost} onClick={dismiss}>Dismiss</button> : null}
            </div>
            {exhausted ? <p className="text-[11px] text-white/50">{exhausted} item{exhausted === 1 ? '' : 's'} failed {MAX_ATTEMPTS} times and will not be retried automatically.</p> : null}
            {batch.items.some((i) => i.status === 'failed') ? (
              <ul className="text-[11px] text-red-300 list-disc pl-4">
                {batch.items.filter((i) => i.status === 'failed').map((i) => <li key={i.id}>{labelOf(i.id)}: {i.error || 'failed'} (attempt {i.attempts} of {MAX_ATTEMPTS})</li>)}
              </ul>
            ) : null}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className={ui.label}>2. Check each page</div>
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
                <thead><tr className="text-[11px] uppercase tracking-wide text-white/40"><th className="px-2 py-1">Contact</th><th className="px-2 py-1">Status</th><th className="px-2 py-1">Complete</th><th className="px-2 py-1">Missing or to check</th></tr></thead>
                <tbody>{items.map((i: any) => (
                  <tr key={i.contactId} className="border-t border-white/5">
                    <td className="px-2 py-1">{i.label}{i.company ? <span className="text-white/40"> · {i.company}</span> : null}</td>
                    <td className="px-2 py-1">{i.status === 'ready' ? 'Complete' : 'Needs attention'}</td>
                    <td className="px-2 py-1">{i.readiness.score}%</td>
                    <td className="px-2 py-1 text-white/60">{[...i.readiness.missing, ...i.warnings].join(', ') || '–'}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {videos.length ? (
        <div className="flex flex-col gap-2">
          <div className={ui.label}>3. Videos</div>
          <p className="text-[11px] text-white/40">Each video is matched to the contact with the same company. Pick another video to override; a video that cannot be used is listed below.</p>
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

      <div className="flex flex-col gap-2">
        <div className={ui.label}>{videos.length ? '4' : '3'}. Export approved links</div>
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
