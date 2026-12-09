'use client'

import { useState } from 'react'
import { Check, X, ShieldCheck } from 'lucide-react'
import { approveProfile, editBusinessField, publishable, RIGHTS } from '@/src/lib/landingPages/enhance/businessProfile.js'
import { ui } from './ui'

const FIELDS: { key: string; label: string }[] = [
  { key: 'name', label: 'Business name' }, { key: 'tagline', label: 'Tagline' }, { key: 'description', label: 'Description' },
  { key: 'industry', label: 'Industry' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' },
  { key: 'address', label: 'Address' }, { key: 'hours', label: 'Opening hours' },
]
const RIGHTS_LABEL: Record<string, string> = { unreviewed: 'Not checked yet', owned: 'I own it', licensed: 'I have a licence', third_party: 'Belongs to someone else', rejected: 'Do not use' }
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }

/** Only what the owner approved (text, items, rights-cleared pictures) may reach a page. */
export function approvedView(profile: any) {
  if (!profile) return null
  const pub = publishable(profile)
  const ok = new Set<string>(profile.approvedFields || [])
  const business: Record<string, any> = {}
  Object.keys(profile.business || {}).forEach((k) => { business[k] = ok.has(`business.${k}`) ? profile.business[k] : null })
  return { ...profile, business, ...pub }
}

const withItem = (p: any, coll: string, id: string, patch: any) => ({ ...p, [coll]: (p[coll] || []).map((i: any) => (i.id === id ? { ...i, ...patch } : i)) })
const unapprove = (p: any, id: string) => ({ ...p, approvedFields: (p.approvedFields || []).filter((f: string) => f !== id) })

function Source({ f }: { f: any }) {
  if (!f) return null
  const label = f.method === 'manual' ? 'typed by you' : f.kind === 'suggested' ? 'our suggestion' : f.kind === 'inferred' ? 'worked out' : host(f.sourceUrl) ? `from ${host(f.sourceUrl)}` : 'from your website'
  const pct = typeof f.confidence === 'number' ? ` · ${Math.round(f.confidence * 100)}% sure` : ''
  return <span className="text-[10px] text-white/40">{label}{pct}</span>
}

function Draft({ id, label, value, onCommit, area }: { id: string; label: string; value: string; onCommit: (v: string) => void; area?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? value
  const common = { id, value: shown, className: ui.input, onChange: (e: any) => setDraft(e.target.value), onBlur: () => { if (draft !== null && draft !== value) onCommit(draft); setDraft(null) } }
  return <label htmlFor={id} className="grid gap-1"><span className={ui.label}>{label}</span>{area ? <textarea rows={2} {...common} /> : <input {...common} />}</label>
}

export default function BusinessProfileReview({ profile, onChange, onApprove, approveLabel = 'Use this profile', busy }: {
  profile: any
  onChange: (next: any) => void
  onApprove?: (profile: any) => void
  approveLabel?: string
  busy?: boolean
}) {
  if (!profile) return null
  const usable = new Set(publishable(profile).assets.map((a: any) => a.id))
  const approvedText = new Set<string>(profile.approvedFields || [])
  const toggleField = (path: string, on: boolean) => onChange(on ? approveProfile(profile, [path]) : unapprove(profile, path))
  const toggleItem = (coll: string, id: string, on: boolean) => onChange(on ? approveProfile(profile, [id]) : withItem(profile, coll, id, { approved: false }))
  const setRights = (id: string, rights: string) => onChange(withItem(profile, 'assets', id, { rights, rejected: rights === 'rejected', ...(rights === 'rejected' ? { approved: false } : {}) }))
  const reject = (a: any) => onChange(withItem(profile, 'assets', a.id, a.rejected ? { rejected: false, rights: 'unreviewed' } : { rejected: true, approved: false, rights: 'rejected' }))
  const approveAll = () => {
    const ids = [...FIELDS.filter((f) => profile.business?.[f.key]).map((f) => `business.${f.key}`), ...['products', 'services'].flatMap((c) => (profile[c] || []).map((i: any) => i.id))]
    onChange(approveProfile(profile, ids))
  }
  const renameItem = (coll: string, id: string, name: string) => onChange({ ...withItem(profile, coll, id, { name: name.trim().slice(0, 120) }), manual: { ...(profile.manual || {}), [`${coll}.${id}`]: true } })

  const list = (coll: 'services' | 'products', title: string) => (profile[coll] || []).length ? (
    <fieldset className={ui.panel}>
      <legend className={`${ui.label} px-1`}>{title}</legend>
      <ul className="grid gap-2">
        {profile[coll].map((it: any) => (
          <li key={it.id} className="flex items-start gap-3">
            <input type="checkbox" aria-label={`Use ${it.name}`} checked={!!it.approved} onChange={(e) => toggleItem(coll, it.id, e.target.checked)} className="mt-2" />
            <div className="flex-1 min-w-0 grid gap-1">
              <Draft id={`bp-${it.id}`} label={`${title.slice(0, -1)} name`} value={it.name} onCommit={(v) => renameItem(coll, it.id, v)} />
              <Source f={it.provenance} />
            </div>
          </li>
        ))}
      </ul>
    </fieldset>
  ) : null

  return (
    <section data-business-profile-review aria-label="Business profile review" className="grid gap-4">
      <div role="note" className={`${ui.panel} flex gap-2 text-xs text-white/70`}>
        <ShieldCheck size={14} className="mt-0.5 shrink-0 text-primary" />
        <span>Nothing is added to your page until you approve it. Check each item, fix what is wrong, and confirm you may use each picture.</span>
      </div>
      {profile.warnings?.length ? <ul className="text-xs text-amber-300 grid gap-1">{profile.warnings.map((w: string) => <li key={w}>{w}</li>)}</ul> : null}

      <fieldset className={`${ui.panel} grid gap-3`}>
        <legend className={`${ui.label} px-1`}>About the business</legend>
        {FIELDS.map((f) => {
          const fact = profile.business?.[f.key]
          const path = `business.${f.key}`
          return (
            <div key={f.key} className="flex items-start gap-3">
              <input type="checkbox" aria-label={`Use ${f.label.toLowerCase()}`} disabled={!fact} checked={approvedText.has(path) && !!fact} onChange={(e) => toggleField(path, e.target.checked)} className="mt-7" />
              <div className="flex-1 min-w-0 grid gap-1">
                <Draft id={`bp-field-${f.key}`} label={f.label} value={fact?.value ?? ''} area={f.key === 'description'} onCommit={(v) => onChange(editBusinessField(profile, f.key, v))} />
                <Source f={fact} />
              </div>
            </div>
          )
        })}
      </fieldset>
      {list('services', 'Services')}
      {list('products', 'Products')}

      <fieldset className={ui.panel}>
        <legend className={`${ui.label} px-1`}>Pictures ({(profile.assets || []).length})</legend>
        {!(profile.assets || []).length ? <p className="text-xs text-white/40">No pictures were found.</p> : null}
        <p className="text-[11px] text-white/40 mb-3">A picture can be used only when you approve it and say you own it or have a licence.</p>
        <ul className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
          {(profile.assets || []).map((a: any) => (
            <li key={a.id} data-asset={a.id} data-usable={usable.has(a.id) ? 'true' : 'false'} className={`rounded-lg border p-2 grid gap-2 ${a.rejected ? 'border-red-500/30 opacity-60' : 'border-white/10'}`}>
              {a.type === 'image' ? <img src={a.previewUrl || a.url} alt={a.alt || ''} loading="lazy" className="h-24 w-full rounded bg-black object-cover" /> : <div className="h-24 w-full rounded bg-black text-[10px] text-white/40 flex items-center justify-center">Video</div>}
              <div className="text-[10px] text-white/50 truncate">{a.category.replace(/_/g, ' ')}{host(a.provenance?.sourceUrl) ? ` · ${host(a.provenance.sourceUrl)}` : ''}{typeof a.provenance?.confidence === 'number' ? ` · ${Math.round(a.provenance.confidence * 100)}%` : ''}</div>
              <label className="grid gap-1"><span className="sr-only">Rights for this picture</span>
                <select className={ui.input} value={a.rights} onChange={(e) => setRights(a.id, e.target.value)}>
                  {RIGHTS.map((r: string) => <option key={r} value={r}>{RIGHTS_LABEL[r] || r}</option>)}
                </select>
              </label>
              <div className="flex gap-1">
                <button type="button" aria-pressed={!!a.approved} disabled={!!a.rejected} className={ui.ghost} onClick={() => toggleItem('assets', a.id, !a.approved)}><Check size={12} /> {a.approved ? 'Approved' : 'Approve'}</button>
                <button type="button" aria-pressed={!!a.rejected} className={ui.ghost} onClick={() => reject(a)}><X size={12} /> {a.rejected ? 'Undo' : 'Reject'}</button>
              </div>
              <div className={`text-[10px] ${usable.has(a.id) ? 'text-emerald-300' : 'text-white/40'}`}>{usable.has(a.id) ? 'Ready to use' : a.approved ? 'Confirm your rights to use it' : 'Not approved'}</div>
            </li>
          ))}
        </ul>
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={ui.ghost} onClick={approveAll}>Approve all text</button>
        {onApprove ? <button type="button" className={ui.primary} disabled={busy} onClick={() => onApprove(profile)}>{approveLabel}</button> : null}
      </div>
    </section>
  )
}
