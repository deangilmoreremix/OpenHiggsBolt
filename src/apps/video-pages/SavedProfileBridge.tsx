'use client'
/**
 * Reuse a business that was already read, without reading it again:
 *  - SavedProfileOffer: "Use saved profile" for the website being entered, when THIS signed-in user has a saved profile
 *    for that website in this browser (saved from Personalization, Video Outreach or another Video Pages page). It uses
 *    the saved copy (no new website read) and hands it over as a profile to REVIEW: nothing is approved yet.
 *  - SaveToClients: "Save to my clients" hands the owner's reviewed profile to Personalization and Video Outreach.
 * Both act only when the owner presses the button. Nothing reaches a public page. For a signed-in owner the saved clients are also mirrored to the
 * owner's own account (profileServerSync.ts, owner-only), so a profile saved on one device is offered on another; without the account the copy stays on this device.
 */
import { useEffect, useMemo, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import type { SaveChange } from '@/src/shared/profileBridge/sharedProfile'
import { findSavedProfile, importForVideoPages, savedProfilesFor, saveProfileToClients, claimDeviceLocalProfile, describeAge, DEVICE_LOCAL_LABEL, CLAIM_LABEL } from '@/src/shared/profileBridge/savedProfileStore'
import { planSavedImport } from '@/src/shared/profileBridge/profileSync'
import { mirrorToAccount, pullSavedClients, type PullState } from '@/src/shared/profileBridge/profileServerSync'
import { ui } from './ui'

/** One pass with the account's saved businesses when the owner is known (so a profile saved on another device is offered here). `tick` goes up when this device's list changed. */
function useAccountClients(owner: string | null | undefined): { tick: number; state: PullState | 'idle' } {
  const [tick, setTick] = useState(0)
  const [state, setState] = useState<PullState | 'idle'>('idle')
  useEffect(() => {
    if (!owner) { setState('idle'); return }
    let live = true
    void pullSavedClients(owner).then((r) => { if (!live) return; setState(r.state); if (r.changed) setTick((n) => n + 1) })
    return () => { live = false }
  }, [owner])
  return { tick, state }
}

export function SavedProfileOffer({ website, previousRevision, ownerId, onUse }: { website: string; previousRevision?: number; ownerId?: string | null; onUse: (profile: any, brandKit: any, note: string) => void }) {
  const { user } = useUser()
  const owner = ownerId !== undefined ? ownerId : user?.id   // the picker passes the owner it already resolved
  const [claimed, setClaimed] = useState(0)   // bumped after a claim so the offer is read again, now without the device label
  const [claimNote, setClaimNote] = useState('')
  const account = useAccountClients(owner)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const entry = useMemo(() => (owner && website.trim() ? findSavedProfile(owner, website, { includeDeviceLocal: true }) : null), [owner, website, claimed, account.tick])
  if (!entry) return null
  const claim = () => {
    const r = claimDeviceLocalProfile(owner, entry.clientId)
    if (r.ok) { setClaimed((n) => n + 1); setClaimNote('Claimed. This saved profile now belongs to your account.'); void mirrorToAccount(entry.clientId) }
    else setClaimNote(r.reason === 'other-owner' ? 'That profile belongs to another account.' : 'We could not claim this profile.')
  }
  const use = () => {
    const r = importForVideoPages(entry, { previousRevision })
    if (r) onUse(r.profile, r.brandKit, `Using the profile saved for ${entry.clientName}. ${describeAge(entry)} Check it and approve what you want to use.`)
  }
  return (
    <div data-use-saved-profile data-account-sync={account.state} role="group" aria-label="Saved profile" className={`${ui.card} grid gap-2 max-w-xl`}>
      <p className="text-xs text-white/70"><span className="font-bold text-white">{entry.clientName}</span> is already saved in your clients. {describeAge(entry)}{entry.deviceLocal ? ` ${DEVICE_LOCAL_LABEL}.` : ''}</p>
      <p className="text-[11px] text-white/40">We will not read the website again. You still check and approve every fact and picture.</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={ui.ghost} onClick={use}>Use saved profile</button>
        {entry.deviceLocal ? <button type="button" data-claim-saved-profile className={ui.ghost} onClick={claim}>{CLAIM_LABEL}</button> : null}
        {claimNote ? <span role="status" className="text-xs text-primary font-bold">{claimNote}</span> : null}
      </div>
    </div>
  )
}

export function SaveToClients({ profile, ownerId }: { profile: any; ownerId?: string | null }) {
  const { user } = useUser()
  const owner = ownerId !== undefined ? ownerId : user?.id
  const [message, setMessage] = useState('')
  const [conflict, setConflict] = useState<SaveChange[] | null>(null)
  const [account, setAccount] = useState<'' | 'saved' | 'device'>('')   // whether the account copy has it too
  const done = (r: ReturnType<typeof saveProfileToClients>) => {
    if (r.ok) {
      setConflict(null)
      const n = r.changes.length
      setMessage(r.created ? 'Saved to your clients. Personalization and Video Outreach can start from it.'
        : n ? `Updated in your clients (${n} change${n === 1 ? '' : 's'} reconciled).` : 'Updated in your clients.')
      // Keep the account copy in step so it follows the owner to another device. A failure only means "this device for now".
      setAccount('')
      void mirrorToAccount(r.clientId).then((ok) => setAccount(ok ? 'saved' : 'device'))
      return
    }
    if (r.reason === 'conflict') { setConflict(r.changes); setMessage('Both this profile and the saved copy were edited. Choose which version to keep.'); return }
    setMessage(r.reason === 'no-user' ? 'Sign in to save this to your clients.' : r.reason === 'too-big' ? 'This profile is too large to save to your clients.' : 'We could not save this to your clients.')
  }
  const save = () => done(saveProfileToClients(owner, profile))
  const resolve = (how: 'mine' | 'theirs') => done(saveProfileToClients(owner, profile, { resolve: how }))
  return (
    <div data-save-to-clients className="flex flex-wrap items-center gap-2">
      <button type="button" className={ui.ghost} disabled={!owner || !profile?.website} onClick={save}>Save to my clients</button>
      <span className="text-[11px] text-white/40">Shares only what you approved, only with your own account.</span>
      {account ? <span data-account-copy={account} className="text-[11px] text-white/50">{account === 'saved' ? 'Also saved to your account, so you can use it on another device.' : 'Kept on this device for now. It is saved to your account once that is available.'}</span> : null}
      {message ? <span role="status" data-save-message className="text-xs text-primary font-bold">{message}</span> : null}
      {conflict ? (
        <div data-save-conflict className="w-full rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 space-y-2">
          <ul className="space-y-1 text-xs text-white/70">
            {conflict.map((c) => (
              <li key={c.path} data-conflict-path={c.path}>
                <span className="font-bold text-white">{c.path}</span>: this profile says {JSON.stringify(c.mine)}, the saved copy says {JSON.stringify(c.theirs)}. {c.why}
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <button type="button" data-resolve="mine" className={ui.ghost} onClick={() => resolve('mine')}>Use my version</button>
            <button type="button" data-resolve="theirs" className={ui.ghost} onClick={() => resolve('theirs')}>Keep the saved version</button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

/**
 * A page that already has a business profile: compare it with the profile saved for the same website (from the Personalization Modal, Video Outreach or another page).
 * Differences open in the same review as "Refresh from website"; a saved copy older than the page's profile is reported and never applied; nothing is read from the website.
 */
export function SavedProfileUpdate({ profile, ownerId, onIncoming }: { profile: any; ownerId?: string | null; onIncoming: (next: any) => void }) {
  const { user } = useUser()
  const owner = ownerId !== undefined ? ownerId : user?.id
  const [note, setNote] = useState('')
  const account = useAccountClients(owner)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const entry = useMemo(() => (owner && profile?.website ? findSavedProfile(owner, profile.website) : null), [owner, profile?.website, account.tick])
  if (!entry) return null
  const compare = () => {
    const plan = planSavedImport(profile, entry)
    setNote(plan.note || 'We could not read the saved profile.')
    if (plan.status === 'changes' && plan.next) onIncoming(plan.next)
  }
  return (
    <div data-compare-saved-profile className="flex flex-wrap items-center gap-2">
      <button type="button" className={ui.ghost} onClick={compare}>Compare with saved profile</button>
      <span className="text-[11px] text-white/40">{entry.clientName}. {describeAge(entry)}</span>
      {note ? <span role="status" data-compare-note className="text-xs text-primary font-bold">{note}</span> : null}
    </div>
  )
}

/**
 * Switch this page to another business the owner already saved, from inside the editor. Search the owner's saved businesses, see what each holds, then
 * "Review this business": the saved copy (no website is read) becomes a profile to REVIEW and approve. Choosing it changes nothing on the page: the
 * usual "Apply to the page" step then keeps text the owner typed by hand unless they ask to replace it.
 */
export function SwitchBusiness({ ownerId, currentWebsite, onUse }: { ownerId?: string | null; currentWebsite?: string; onUse: (profile: any, note: string) => void }) {
  const { user } = useUser()
  const owner = ownerId !== undefined ? ownerId : user?.id
  const [q, setQ] = useState('')
  const [pick, setPick] = useState('')
  const entries = useMemo(() => (owner ? savedProfilesFor(owner, { includeDeviceLocal: true }) : []), [owner])
  const host = (u?: string) => { try { return new URL(/^https?:/i.test(String(u)) ? String(u) : `https://${u}`).hostname.replace(/^www\./, '').toLowerCase() } catch { return '' } }
  const others = entries.filter((e) => host(e.website) !== host(currentWebsite))
  const shown = others.filter((e) => !q.trim() || `${e.clientName} ${e.host}`.toLowerCase().includes(q.trim().toLowerCase()))
  const entry = shown.find((e) => e.clientId === pick) || null
  if (!owner || !others.length) return null
  const kinds = (e: any) => { const p: any = e.profile || {}; return [['products', 'products'], ['services', 'services'], ['assets', 'pictures']].map(([k, w]) => (Array.isArray(p[k]) && p[k].length ? `${p[k].length} ${w}` : '')).filter(Boolean).join(', ') }
  return (
    <div data-switch-business className="grid gap-2">
      <div className={ui.label}>Use a different saved business</div>
      <input aria-label="Search saved businesses" className={`${ui.input} max-w-sm`} placeholder="Search your saved businesses" value={q} onChange={(e) => { setQ(e.target.value); setPick('') }} />
      {shown.length ? (
        <ul className="grid gap-1 max-w-xl">
          {shown.slice(0, 20).map((e) => (
            <li key={e.clientId}>
              <button type="button" data-switch-option={e.clientId} aria-pressed={pick === e.clientId} className={`${ui.ghost} w-full text-left`} onClick={() => setPick(e.clientId)}>
                <span className="font-bold">{e.clientName}</span><span className="text-white/50"> {e.host}</span>{e.deviceLocal ? <span className="text-amber-300"> ({DEVICE_LOCAL_LABEL.toLowerCase()})</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="text-xs text-white/50">No saved business matches.</p>}
      {entry ? (
        <div data-switch-preview className="text-xs text-white/70 grid gap-1">
          <div>{describeAge(entry)} {kinds(entry) ? `Holds ${kinds(entry)}.` : ''}</div>
          <div><button type="button" data-switch-use className={ui.primary} onClick={() => { const r = importForVideoPages(entry as any)?.profile; if (r) onUse(r, `Using the profile saved for ${entry.clientName}. No website was read. Check it and approve what you want, then choose what to apply to the page.`) }}>Review this business</button></div>
        </div>
      ) : null}
    </div>
  )
}
