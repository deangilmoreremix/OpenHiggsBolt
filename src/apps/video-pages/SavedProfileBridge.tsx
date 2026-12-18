'use client'
/**
 * Reuse a business that was already read, without reading it again:
 *  - SavedProfileOffer: "Use saved profile" for the website being entered, when THIS signed-in user has a saved profile
 *    for that website in this browser (saved from Personalization, Video Outreach or another Video Pages page). It uses
 *    the saved copy (no new website read) and hands it over as a profile to REVIEW: nothing is approved yet.
 *  - SaveToClients: "Save to my clients" hands the owner's reviewed profile to Personalization and Video Outreach.
 * Both act only when the owner presses the button. Nothing is sent to a server and nothing reaches a public page.
 */
import { useMemo, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import type { SaveChange } from '@/src/shared/profileBridge/sharedProfile'
import { findSavedProfile, importForVideoPages, saveProfileToClients, describeAge } from '@/src/shared/profileBridge/savedProfileStore'
import { ui } from './ui'

export function SavedProfileOffer({ website, previousRevision, ownerId, onUse }: { website: string; previousRevision?: number; ownerId?: string | null; onUse: (profile: any, brandKit: any, note: string) => void }) {
  const { user } = useUser()
  const owner = ownerId !== undefined ? ownerId : user?.id   // the picker passes the owner it already resolved
  const entry = useMemo(() => (owner && website.trim() ? findSavedProfile(owner, website, { includeDeviceLocal: true }) : null), [owner, website])
  if (!entry) return null
  const use = () => {
    const r = importForVideoPages(entry, { previousRevision })
    if (r) onUse(r.profile, r.brandKit, `Using the profile saved for ${entry.clientName}. ${describeAge(entry)} Check it and approve what you want to use.`)
  }
  return (
    <div data-use-saved-profile role="group" aria-label="Saved profile" className={`${ui.card} grid gap-2 max-w-xl`}>
      <p className="text-xs text-white/70"><span className="font-bold text-white">{entry.clientName}</span> is already saved in your clients. {describeAge(entry)}{entry.deviceLocal ? ' Saved on this device.' : ''}</p>
      <p className="text-[11px] text-white/40">We will not read the website again. You still check and approve every fact and picture.</p>
      <div><button type="button" className={ui.ghost} onClick={use}>Use saved profile</button></div>
    </div>
  )
}

export function SaveToClients({ profile }: { profile: any }) {
  const { user } = useUser()
  const [message, setMessage] = useState('')
  const [conflict, setConflict] = useState<SaveChange[] | null>(null)
  const done = (r: ReturnType<typeof saveProfileToClients>) => {
    if (r.ok) {
      setConflict(null)
      const n = r.changes.length
      setMessage(r.created ? 'Saved to your clients. Personalization and Video Outreach can start from it.'
        : n ? `Updated in your clients (${n} change${n === 1 ? '' : 's'} reconciled).` : 'Updated in your clients.')
      return
    }
    if (r.reason === 'conflict') { setConflict(r.changes); setMessage('Both this profile and the saved copy were edited. Choose which version to keep.'); return }
    setMessage(r.reason === 'no-user' ? 'Sign in to save this to your clients.' : r.reason === 'too-big' ? 'This profile is too large to save to your clients.' : 'We could not save this to your clients.')
  }
  const save = () => done(saveProfileToClients(user?.id, profile))
  const resolve = (how: 'mine' | 'theirs') => done(saveProfileToClients(user?.id, profile, { resolve: how }))
  return (
    <div data-save-to-clients className="flex flex-wrap items-center gap-2">
      <button type="button" className={ui.ghost} disabled={!user?.id || !profile?.website} onClick={save}>Save to my clients</button>
      <span className="text-[11px] text-white/40">Shares only what you approved, only on this device and only with your own account.</span>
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
