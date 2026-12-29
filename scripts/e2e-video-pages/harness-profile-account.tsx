'use client'
// TEMPORARY e2e harness (copied into app/harness-e2e-profile-account by run.sh, removed afterwards): mounts the REAL SaveToClients and SavedProfileOffer
// (the pieces of the Business profile panel and of the page picker that save to / read from the owner's saved clients) with a FIXED owner id, because the
// browser sessions here are signed out. Everything it renders and calls is production code.
import { useEffect, useState } from 'react'
import { SaveToClients, SavedProfileOffer } from '@/src/apps/video-pages/SavedProfileBridge'
import { normalizeDiscovery } from '@/src/lib/landingPages/enhance/businessProfile.js'

export default function HarnessProfileAccount() {
  const [owner, setOwner] = useState('')
  const [site, setSite] = useState('https://bella-pizza.example')
  const [used, setUsed] = useState('')
  const [profile, setProfile] = useState<any>(null)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    setOwner(q.get('owner') || 'owner_a'); setSite(q.get('site') || 'https://bella-pizza.example')
    const w = window as any
    w.__pa = {
      // A reviewed profile: the owner approved the business name and phone (the only things "Save to my clients" may share).
      make: (website: string, name: string) => {
        const raw = { status: 'complete', providerUsed: 'STAND-IN', pagesCrawled: 3, discoveredAssets: [], businessProfile: { website, name, phone: '+1 512 555 0100', about_text: 'We make pizza.', extracted_at: new Date().toISOString(), products: [{ name: 'Margherita', source_url: `${website}/menu`, method: 'json-ld', confidence: 0.9 }] } }
        const p = normalizeDiscovery(raw, { websiteUrl: website, now: new Date().toISOString() })
        const next = { ...p, approvedFields: ['business.name', 'business.phone', 'business.about_text'] }
        setProfile(next); return next
      },
      clients: () => JSON.parse(localStorage.getItem('smartvideo_clients') || '{}'),
      wipe: () => { localStorage.clear() },
    }
    w.__paready = true
  }, [])
  if (!owner) return null
  return (
    <div style={{ padding: 16, background: '#050505', color: '#fff', minHeight: '100vh', maxWidth: 820 }}>
      <h1 style={{ fontSize: 16 }}>Saved clients on the account (harness) <span data-owner>{owner}</span></h1>
      <div data-offer-slot><SavedProfileOffer website={site} ownerId={owner} onUse={(_p, _k, note) => setUsed(note)} /></div>
      {profile ? <div data-save-slot><SaveToClients profile={profile} ownerId={owner} /></div> : <p data-waiting>No profile yet</p>}
      <p data-used>{used}</p>
    </div>
  )
}
