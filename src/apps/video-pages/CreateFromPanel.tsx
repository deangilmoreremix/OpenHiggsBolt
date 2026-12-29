'use client'
/**
 * "Create from" choices inside Create from website: Brand kit, Product, Service, Published offer, Prospect.
 * Each turns one of the owner's saved businesses (or an Outreach prospect) into a profile to REVIEW, then the existing
 * review and approval screen takes over (createFrom.js). Nothing here approves, publishes or sends anything.
 */
import { useMemo, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import { savedProfilesFor, importForVideoPages, claimDeviceLocalProfile, DEVICE_LOCAL_LABEL, CLAIM_LABEL } from '@/src/shared/profileBridge/savedProfileStore'
import { SOURCES, listSourceItems, restrictProfile, prospectsFromDraftText, profileForProspect, suggestedObjective } from '@/src/lib/landingPages/enhance/createFrom.js'
import { ui } from './ui'

const DRAFT_KEY = 'outreach-draft-v1'

export default function CreateFromPanel({ source, onReady, ownerId }: { source: string; onReady: (profile: any, note: string, objective: string) => void; ownerId?: string | null }) {
  const { user } = useUser()
  const owner = ownerId !== undefined ? ownerId : user?.id   // the picker passes the owner it already resolved (same as the saved-profile offer)
  const [clientId, setClientId] = useState('')
  const [itemId, setItemId] = useState('')
  const [prospectId, setProspectId] = useState('')
  const [msg, setMsg] = useState('')
  const [claimed, setClaimed] = useState(0)   // bumped after a claim so the list is read again, now without the device label
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const entries = useMemo(() => (owner ? savedProfilesFor(owner, { includeDeviceLocal: true }) : []), [owner, claimed])
  const prospects = useMemo(() => { try { return prospectsFromDraftText(window.localStorage.getItem(DRAFT_KEY)) } catch { return [] } }, [])
  const entry = entries.find((e) => e.clientId === clientId) || null
  const reviewProfile = useMemo(() => (entry ? importForVideoPages(entry)?.profile ?? null : null), [entry])
  const items = useMemo(() => (reviewProfile ? (listSourceItems(source, reviewProfile) as { id: string; label: string; detail: string }[]) : []), [source, reviewProfile])
  const hint = (SOURCES as readonly { id: string; hint: string }[]).find((s) => s.id === source)?.hint || ''

  const go = () => {
    setMsg('')
    if (source === 'prospect') {
      const p = prospects.find((x: any) => x.id === prospectId)
      if (!p) { setMsg('Choose a prospect.'); return }
      const r = profileForProspect(p, entries) as { profile: any; note: string }
      if (!r.profile) { setMsg(r.note); return }
      onReady(r.profile, r.note, suggestedObjective('prospect')); return
    }
    if (!reviewProfile) { setMsg('Choose a saved business first.'); return }
    if (source === 'saved') { onReady(reviewProfile, `Using the profile saved for ${entry?.clientName}. We will not read the website again. Check it and approve what you want to use.`, suggestedObjective('saved')); return }
    const chosen = source === 'brand-kit' ? 'brand' : itemId
    const cut = restrictProfile(source, reviewProfile, chosen)
    if (!cut) { setMsg('That item is not available (it may have ended).'); return }
    onReady(cut, `Using only the ${source === 'brand-kit' ? 'brand kit' : source} you chose from ${entry?.clientName}. Check it and approve what you want to use.`, suggestedObjective(source))
  }

  return (
    <div data-create-from={source} className="grid gap-3 max-w-xl">
      <p className="text-xs text-white/50">{hint}</p>
      {source === 'prospect' ? (
        prospects.length ? (
          <label className="grid gap-1"><span className={ui.label}>Prospect</span>
            <select className={ui.input} value={prospectId} onChange={(e) => setProspectId(e.target.value)}>
              <option value="">Choose a prospect</option>
              {prospects.slice(0, 500).map((p: any) => <option key={p.id} value={p.id}>{p.company || p.name}{p.website ? ` (${p.website.replace(/^https:\/\//, '')})` : ''}</option>)}
            </select>
          </label>
        ) : <p className="text-xs text-amber-300">No prospects found on this device. Add prospects in Video Outreach first.</p>
      ) : entries.length ? (
        <>
          <label className="grid gap-1"><span className={ui.label}>Saved business</span>
            <select className={ui.input} value={clientId} onChange={(e) => { setClientId(e.target.value); setItemId('') }}>
              <option value="">Choose a business</option>
              {entries.map((e) => <option key={e.clientId} value={e.clientId}>{e.clientName}{e.deviceLocal ? ` (${DEVICE_LOCAL_LABEL.toLowerCase()})` : ''}</option>)}
            </select>
          </label>
          {entry?.deviceLocal ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-white/70">
              <span>{DEVICE_LOCAL_LABEL}.</span>
              <button type="button" data-claim-saved-profile className={ui.ghost} onClick={() => { const r = claimDeviceLocalProfile(owner, entry.clientId); if (r.ok) setClaimed((n) => n + 1); else setMsg(r.reason === 'other-owner' ? 'That profile belongs to another account.' : 'We could not claim this profile.') }}>{CLAIM_LABEL}</button>
            </div>
          ) : null}
          {source !== 'brand-kit' && source !== 'saved' && entry ? (
            items.length ? (
              <label className="grid gap-1"><span className={ui.label}>{source === 'offer' ? 'Offer' : source === 'product' ? 'Product' : 'Service'}</span>
                <select className={ui.input} value={itemId} onChange={(e) => setItemId(e.target.value)}>
                  <option value="">Choose one</option>
                  {items.map((i) => <option key={i.id} value={i.id}>{i.label}{i.detail ? ` (${i.detail})` : ''}</option>)}
                </select>
              </label>
            ) : <p className="text-xs text-amber-300">This business has no {source === 'offer' ? 'current offers' : `${source}s`} saved.</p>
          ) : null}
        </>
      ) : <p className="text-xs text-amber-300">{owner ? 'No saved businesses yet. Read a website first and choose Save to my clients.' : 'Sign in to use your saved businesses.'}</p>}
      {msg ? <p role="alert" className="text-xs text-red-300">{msg}</p> : null}
      <div><button type="button" className={ui.primary} onClick={go} disabled={source === 'prospect' ? !prospectId : !entry || (source !== 'brand-kit' && source !== 'saved' && !itemId)}>Review what to use</button></div>
    </div>
  )
}
