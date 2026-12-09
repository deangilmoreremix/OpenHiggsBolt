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
import { findSavedProfile, importForVideoPages, saveProfileToClients, describeAge } from '@/src/shared/profileBridge/savedProfileStore'
import { ui } from './ui'

export function SavedProfileOffer({ website, previousRevision, onUse }: { website: string; previousRevision?: number; onUse: (profile: any, brandKit: any, note: string) => void }) {
  const { user } = useUser()
  const entry = useMemo(() => (user?.id && website.trim() ? findSavedProfile(user.id, website, { includeDeviceLocal: true }) : null), [user?.id, website])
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
  const save = () => {
    const r = saveProfileToClients(user?.id, profile)
    setMessage(r.ok ? (r.created ? 'Saved to your clients. Personalization and Video Outreach can start from it.' : 'Updated in your clients.')
      : r.reason === 'no-user' ? 'Sign in to save this to your clients.' : r.reason === 'too-big' ? 'This profile is too large to save to your clients.' : 'We could not save this to your clients.')
  }
  return (
    <div data-save-to-clients className="flex flex-wrap items-center gap-2">
      <button type="button" className={ui.ghost} disabled={!user?.id || !profile?.website} onClick={save}>Save to my clients</button>
      <span className="text-[11px] text-white/40">Shares only what you approved, only on this device and only with your own account.</span>
      {message ? <span role="status" className="text-xs text-primary font-bold">{message}</span> : null}
    </div>
  )
}
