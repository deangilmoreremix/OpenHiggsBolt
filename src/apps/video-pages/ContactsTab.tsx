'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Download, ExternalLink, RefreshCw, Trash2, Upload } from 'lucide-react'
import { addContacts, fetchContactStats, fetchPageInteractionsResult, listContacts, removeContact, regenerateContactLink, restoreContactLink, revokeContactLink } from '@/src/lib/landingPages/api.js'
import { contactEngagement, engagementWords } from '@/src/lib/landingPages/enhance/analyticsModel.js'
import { buildContacts, CONTACT_FIELDS, contactLabel, guessMapping, MAX_CONTACTS_PER_IMPORT, parseCsv } from '@/src/lib/landingPages/csv.js'
import { personalUrl } from '@/src/lib/landingPages/ids.js'
import SyncPanel from './SyncPanel'
import CampaignPanel from './CampaignPanel'
import { contactVariantState, linksStatusCsv, linksText } from '@/src/lib/landingPages/enhance/campaign.js'
import { useLibraryVideos } from './useLibraryVideos'
import { ui } from './ui'
import VpTip from './VpTip'

type Contact = { id: string; fields: Record<string, any>; created_at: string }
type Activity = { contactId: string; views: number; plays: number; maxProgress: number; ctaClicks: number; leads: number; lastSeen: string | null }

const FIELD_LABELS: Record<string, string> = { firstname: 'First name', lastname: 'Last name', company: 'Company', companylogo: 'Company logo (https)', role: 'Role', city: 'City', custom1: 'Custom 1', custom2: 'Custom 2', custom3: 'Custom 3 (or a personal picture link)', email: 'Email' }

/** Personal links: one link per contact (/p/<id>?c=<contact>), CSV import, export and who watched. */
export default function ContactsTab({ pageId, published, ownerId, videos: videosProp, profileRevision = 0, senderName = '', cta = null, pageWords = null }: {
  pageId: string; published: boolean
  senderName?: string; cta?: { label: string; url: string } | null; pageWords?: { headline: string; subhead: string } | null
  /** Signed-in owner id, used to keep campaign batches private per owner (the parent clears them on sign-out). */
  ownerId?: string
  /** Optional approved videos for campaign matching: { id, url (https), businessKey, label }. Left out, the owner's library videos are offered as manual-only choices. */
  videos?: { id: string; url: string; businessKey: string; label?: string }[]
  /** Saved business-profile revision of the page; a personal page approved against an older one is shown as out of date. */
  profileRevision?: number
}) {
  const libraryVideos = useLibraryVideos(videosProp === undefined)
  const videos = videosProp ?? libraryVideos
  const [contacts, setContacts] = useState<Contact[] | null>(null)
  const [activity, setActivity] = useState<Record<string, Activity>>({})
  // Per-link activity from the stored visit events (null = the detailed events are not available: the older totals are shown instead).
  const [engagement, setEngagement] = useState<Record<string, any> | null>(null)
  const [csv, setCsv] = useState<{ headers: string[]; rows: string[][] } | null>(null)
  const [mapping, setMapping] = useState<string[]>([])
  const [note, setNote] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [one, setOne] = useState({ firstname: '', company: '', email: '' })
  const fileRef = useRef<HTMLInputElement>(null)
  const origin = typeof window !== 'undefined' ? window.location.origin : ''

  const refresh = useCallback(async () => {
    try {
      const [rows, stats, ix] = await Promise.all([listContacts(pageId), fetchContactStats(pageId).catch(() => []), fetchPageInteractionsResult(pageId, { days: 90 }).catch(() => ({ available: false, rows: [] }))])
      setContacts(rows)
      setEngagement(ix.available ? contactEngagement(ix.rows) : null)
      setActivity(Object.fromEntries((stats as Activity[]).map((s) => [s.contactId, s])))
    } catch (err) {
      setContacts([])
      setNote({ kind: 'error', text: err instanceof Error ? err.message : 'Could not load contacts' })
    }
  }, [pageId])
  useEffect(() => { void refresh() }, [refresh])

  const existing = useMemo(() => new Set((contacts || []).map((c) => (c.fields.email || '').toLowerCase()).filter(Boolean)), [contacts])
  const preview = useMemo(() => (csv ? buildContacts(csv.rows, mapping, { existing }) : null), [csv, mapping, existing])

  const readFile = async (file?: File | null) => {
    if (!file) return
    const parsed = parseCsv(await file.text())
    if (!parsed.headers.length || !parsed.rows.length) { setNote({ kind: 'error', text: 'That file has no rows. Use a CSV with a header row.' }); return }
    setCsv(parsed); setMapping(guessMapping(parsed.headers)); setNote(null)
  }

  const importAll = async () => {
    if (!preview?.contacts.length) return
    setBusy(true); setNote(null)
    try {
      const added = await addContacts(pageId, preview.contacts)
      setNote({ kind: 'ok', text: `Added ${added.length} contact${added.length === 1 ? '' : 's'}, each with a personal link.` })
      setCsv(null)
      await refresh()
    } catch (err) {
      setNote({ kind: 'error', text: err instanceof Error ? err.message : 'Import failed' })
    } finally { setBusy(false) }
  }

  const addOne = async () => {
    setBusy(true); setNote(null)
    try {
      await addContacts(pageId, [{ fields: one }])
      setOne({ firstname: '', company: '', email: '' })
      await refresh()
    } catch (err) {
      setNote({ kind: 'error', text: err instanceof Error ? err.message : 'Could not add the contact' })
    } finally { setBusy(false) }
  }

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setNote({ kind: 'ok', text: 'Link copied' }) } catch { setNote({ kind: 'error', text: 'Copy failed' }) }
  }

  const exportCsv = () => {
    const blob = new Blob([linksStatusCsv(contacts || [], pageId, origin, profileRevision)], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = 'personal-links.csv'; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const copyAll = () => copy(linksText(contacts || [], pageId, origin))

  const regenerate = async (id: string) => {
    if (!window.confirm('Make a new link for this contact? The old link will stop working and show your standard page.')) return
    try { await regenerateContactLink(pageId, id); setNote({ kind: 'ok', text: 'New link made. The old link no longer works.' }); await refresh() } catch (err) { setNote({ kind: 'error', text: err instanceof Error ? err.message : 'Could not make a new link' }) }
  }

  const toggleLink = async (id: string, revoked: boolean) => {
    try { await (revoked ? restoreContactLink(pageId, id) : revokeContactLink(pageId, id)); await refresh() } catch (err) { setNote({ kind: 'error', text: err instanceof Error ? err.message : 'Could not change the link' }) }
  }

  const remove = async (id: string) => {
    if (!window.confirm('Remove this contact? Their personal link will stop showing their name.')) return
    try { await removeContact(pageId, id); await refresh() } catch (err) { setNote({ kind: 'error', text: err instanceof Error ? err.message : 'Could not remove' }) }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-white/40">Each contact gets their own link. Their name and company fill the page's {'{{tokens}}'}, and you see what happened on each link (activity on the link, not proof of who opened it). <VpTip id="personalLinks" /> {published ? '' : 'Publish the page first so the links work.'}</p>
      {note ? <div className={note.kind === 'ok' ? ui.ok : ui.error}>{note.text}</div> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={ui.panel}>
          <div className={`${ui.label} mb-2`}>Import a CSV <VpTip id="csvImport" /></div>
          <input ref={fileRef} type="file" accept=".csv,text/csv,text/plain" className="hidden" onChange={(e) => void readFile(e.target.files?.[0])} />
          <button type="button" className={ui.ghost} onClick={() => fileRef.current?.click()}><Upload size={14} /> Choose a CSV file</button>
          <p className="text-[11px] text-white/40 mt-2">Up to {MAX_CONTACTS_PER_IMPORT} rows. Columns like first name, company and email are matched for you.</p>
          {csv ? (
            <div className="mt-3 flex flex-col gap-2">
              {csv.headers.map((h, i) => (
                <label key={i} className="flex items-center gap-2 text-xs text-white/70">
                  <span className="w-1/3 truncate" title={h}>{h || `Column ${i + 1}`}</span>
                  <select className={ui.input} value={mapping[i] || ''} onChange={(e) => setMapping((m) => m.map((v, j) => (j === i ? e.target.value : v)))}>
                    <option value="">Ignore</option>
                    {CONTACT_FIELDS.map((f: string) => <option key={f} value={f}>{FIELD_LABELS[f] || f}</option>)}
                  </select>
                </label>
              ))}
              {preview ? (
                <div className="text-xs text-white/60">
                  {preview.contacts.length} ready to import{preview.skipped.length ? `, ${preview.skipped.length} skipped (${[...new Set(preview.skipped.map((s: { reason: string }) => s.reason))].join(', ')})` : ''}.
                </div>
              ) : null}
              <div className="flex gap-2">
                <button type="button" className={ui.primary} disabled={busy || !preview?.contacts.length} onClick={() => void importAll()}>{busy ? 'Importing…' : `Import ${preview?.contacts.length || 0}`}</button>
                <button type="button" className={ui.ghost} onClick={() => setCsv(null)}>Cancel</button>
              </div>
            </div>
          ) : null}
        </div>
        <div className={ui.panel}>
          <div className={`${ui.label} mb-2`}>Add one contact</div>
          <div className="grid grid-cols-3 gap-2">
            <input className={ui.input} placeholder="First name" value={one.firstname} onChange={(e) => setOne({ ...one, firstname: e.target.value })} />
            <input className={ui.input} placeholder="Company" value={one.company} onChange={(e) => setOne({ ...one, company: e.target.value })} />
            <input className={ui.input} placeholder="Email" value={one.email} onChange={(e) => setOne({ ...one, email: e.target.value })} />
          </div>
          <button type="button" className={`${ui.ghost} mt-2`} disabled={busy || !(one.firstname || one.company || one.email)} onClick={() => void addOne()}>Add contact</button>
        </div>
      </div>

      <CampaignPanel pageId={pageId} ownerId={ownerId} contacts={contacts || []} origin={origin} videos={videos} profileRevision={profileRevision} senderName={senderName} cta={cta} pageWords={pageWords} onContactsChanged={refresh} />

      <SyncPanel pageId={pageId} contactsWithEmail={(contacts || []).filter((c) => c.fields.email).length} />

      <div className={ui.panel}>
        <div className="flex items-center justify-between mb-3">
          <div className={ui.label}>{contacts ? `${contacts.length} contact${contacts.length === 1 ? '' : 's'}` : 'Contacts'}</div>
          <div className="flex gap-2">
            <button type="button" className={ui.ghost} disabled={!contacts?.length} onClick={() => void copyAll()} data-copy-all><Copy size={14} /> Copy all links</button>
            <button type="button" className={ui.ghost} disabled={!contacts?.length} onClick={exportCsv}><Download size={14} /> Export links (CSV)</button>
          </div>
        </div>
        {contacts === null ? <div className="text-xs text-white/40">Loading…</div> : null}
        {contacts && !contacts.length ? <div className="text-xs text-white/40">No contacts yet. Import a CSV or add one above.</div> : null}
        <div className="flex flex-col divide-y divide-white/5">
          {(contacts || []).map((c) => {
            const a = activity[c.id]
            return (
              <div key={c.id} className="flex flex-wrap items-center gap-3 py-2 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-white truncate">{contactLabel(c)}</div>
                  <div className="text-white/40 truncate">{[c.fields.company, c.fields.email].filter(Boolean).join(' · ')}</div>
                  {contactVariantState(c.fields, profileRevision) === 'stale' ? <div className="text-amber-300">Personal page out of date</div> : null}
                  {c.fields.linkRevoked === true ? <div className="text-red-300">Link turned off (shows the standard page)</div> : null}
                  {contactVariantState(c.fields, profileRevision) === 'approved' ? <div className="text-emerald-300">Personal page approved</div> : null}
                </div>
                <div className="text-white/50 w-72">
                  {engagement ? <span data-link-activity={c.id}>{engagementWords(engagement[c.id])}</span> : a ? `${a.views} view${a.views === 1 ? '' : 's'} · video reached ${a.maxProgress}%${a.ctaClicks ? ` · ${a.ctaClicks} click${a.ctaClicks === 1 ? '' : 's'}` : ''}${a.leads ? ' · form sent' : ''}` : 'Link not opened yet'}
                </div>
                <button type="button" className={ui.ghost} onClick={() => void copy(personalUrl(pageId, c.id, origin))}><Copy size={12} /> Copy link</button>
                <a className={ui.ghost} href={personalUrl(pageId, c.id, '')} target="_blank" rel="noopener noreferrer"><ExternalLink size={12} /> Preview</a>
                <button type="button" className={ui.ghost} onClick={() => void toggleLink(c.id, c.fields.linkRevoked === true)}>{c.fields.linkRevoked === true ? 'Turn link on' : 'Turn link off'}</button>
                <button type="button" className={ui.ghost} aria-label={`Make a new link for ${contactLabel(c)}`} onClick={() => void regenerate(c.id)}><RefreshCw size={12} /> New link</button>
                <button type="button" aria-label="Remove contact" className="text-red-400 hover:text-red-300" onClick={() => void remove(c.id)}><Trash2 size={14} /></button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
