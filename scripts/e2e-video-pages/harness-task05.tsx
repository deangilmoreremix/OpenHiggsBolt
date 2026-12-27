'use client'
// TEMPORARY e2e harness (copied into app/harness-e2e-task05 by run.sh, removed afterwards): mounts the REAL "Create from website" picker modal with a FIXED
// owner id (?owner=user_a), because the browser sessions here are signed out and the picker normally takes the owner from Clerk. Everything it renders is
// production code. window.__t5.seed(owner, raw, website) puts a reviewed profile into the real shared-profile store for that owner (the Task 04 path).
import { useEffect, useState } from 'react'
import LandingPagePickerModal from '@/src/apps/video-pages/LandingPagePickerModal'
import { normalizeDiscovery, approveProfile } from '@/src/lib/landingPages/enhance/businessProfile.js'
import { saveProfileToClients } from '@/src/shared/profileBridge/savedProfileStore'

export default function HarnessTask05() {
  const [owner, setOwner] = useState<string | null>(null)
  const [open, setOpen] = useState(true)
  const [withVideo, setWithVideo] = useState(false)   // ?video=1: the studio hands the picker a video (needed to start a page from a design or a saved template)
  useEffect(() => {
    const w = window as any
    w.__t5 = {
      picked: [] as any[], closed: 0, studio: 0,
      seed: (who: string, raw: any, website: string, ids: string[]) => saveProfileToClients(who, approveProfile(normalizeDiscovery(raw, { websiteUrl: website, now: new Date().toISOString() }), ids)),
    }
    const q = new URLSearchParams(window.location.search)
    setWithVideo(q.get('video') === '1')
    setOwner(q.get('owner') || 'user_a')
    w.__t5ready = true
  }, [])
  if (owner === null) return null
  return open
    ? <LandingPagePickerModal video={withVideo ? { url: 'https://cdn.test/a.mp4', posterUrl: null, title: 'Hello', source: { studio: 'video', kind: 'video' } } as any : null} customers={[]} ownerId={owner} onPick={(p) => (window as any).__t5.picked.push(p)} onClose={() => { (window as any).__t5.closed += 1; setOpen(false) }} openStudio={() => { (window as any).__t5.studio += 1 }} />
    : <p data-closed style={{ color: '#fff' }}>closed</p>
}
