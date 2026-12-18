'use client'
// TEMPORARY e2e harness (copied into app/harness-e2e-task04 by run.sh, removed afterwards): mounts the REAL BusinessProfileReview and exposes the real
// profile pipeline and the real shared-profile store to the spec on window.__t4, with FIXED owner ids (the browser sessions here are signed out and the
// real components take the owner from Clerk). Nothing here is production code; everything it calls is.
import { useEffect, useState } from 'react'
import BusinessProfileReview from '@/src/apps/video-pages/BusinessProfileReview'
import { normalizeDiscovery, mergeRefresh } from '@/src/lib/landingPages/enhance/businessProfile.js'
import { sanitizeSavedProfile } from '@/src/lib/landingPages/enhance/savedProfile.js'
import { saveProfileToClients, sharedPayloadFor, previewSaveToClients } from '@/src/shared/profileBridge/savedProfileStore'
import { readSharedProfile, contactFieldsFrom } from '@vo/lib/outreach/review/sharedProfile.js'

let cur: any = null
export default function HarnessTask04() {
  const [profile, setProfile] = useState<any>(null)
  useEffect(() => {
    const w = window as any
    const set = (p: any) => { cur = p; setProfile(p) }
    w.__t4set = set
    w.__t4 = {
      discover: (raw: any, website: string) => { set(normalizeDiscovery(raw, { websiteUrl: website, now: new Date().toISOString() })); return cur },
      refresh: (raw: any, website: string) => { set(mergeRefresh(cur, normalizeDiscovery(raw, { websiteUrl: website, now: new Date().toISOString() }))); return cur },
      load: (p: any) => { set(sanitizeSavedProfile(p)); return cur },
      get: () => cur,
      saved: () => sanitizeSavedProfile(cur),
      save: (owner: string, opts?: any) => saveProfileToClients(owner, cur, opts),
      preview: (owner: string) => previewSaveToClients(owner, cur),
      shared: (owner: string, website: string) => sharedPayloadFor(owner, website),
      // What the Video Outreach host exposes: window.__ovSharedProfile, for ONE owner, read through the real Outreach validator.
      outreachRead: (owner: string, website: string, contact: any) => {
        const win: any = { __ovSharedProfile: (x: string) => sharedPayloadFor(owner, x) }
        const p = readSharedProfile(website, win)
        return p ? { payload: p, fields: contactFieldsFrom(p, contact || {}) } : null
      },
      clear: () => localStorage.removeItem('smartvideo_clients'),
      clients: () => JSON.parse(localStorage.getItem('smartvideo_clients') || '{}'),
      poke: (id: string, fn: string) => { const c = JSON.parse(localStorage.getItem('smartvideo_clients') || '{}'); const k = Object.keys(c).find((x) => x === id) || Object.keys(c)[0]; const f = new Function('c', fn) as any; f(c[k]); localStorage.setItem('smartvideo_clients', JSON.stringify(c)); return true },
    }
    w.__t4ready = true
  }, [])
  return (
    <div style={{ padding: 16, background: '#050505', color: '#fff', minHeight: '100vh', maxWidth: 820 }}>
      <h1 style={{ fontSize: 16 }}>Task 04 review harness</h1>
      {profile ? <BusinessProfileReview profile={profile} onChange={(n: any) => { cur = n; setProfile(n) }} /> : <p data-waiting>Waiting for a profile</p>}
    </div>
  )
}
