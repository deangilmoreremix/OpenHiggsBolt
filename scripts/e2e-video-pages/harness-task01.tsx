'use client'
// TEMPORARY e2e harness (not committed to app/): mounts the real useBusinessDiscovery hook, the real DiscoveryStatus panel and the real
// RecoveredReadBanner with a FIXED owner id (?owner=user_a), because the browser sessions here are signed out and the picker takes the
// owner from Clerk. Everything else (IndexedDB recovery, stale guard, cancel, retry, cache) is the production code.
// ?owner=user_a  (empty = signed out)   Buttons: "Sign out" sets the owner to '' the way a Clerk sign-out does.
import { useEffect, useState } from 'react'
import { useBusinessDiscovery, type DiscoveryScope } from '@/src/apps/video-pages/useBusinessDiscovery'
import DiscoveryStatus, { RecoveredReadBanner, DiscoveryModePicker } from '@/src/apps/video-pages/DiscoveryStatus'

export default function HarnessTask01() {
  const [owner, setOwner] = useState<string | null>(null)
  const [site, setSite] = useState('https://recover.test')
  const [mode, setMode] = useState<DiscoveryScope>('deep')
  const [draftName, setDraftName] = useState('')
  useEffect(() => { setOwner(new URLSearchParams(window.location.search).get('owner') || '') }, [])
  const d = useBusinessDiscovery({ ownerId: owner, pollMs: 150 })
  // what the owner types into the reviewed profile is remembered (as the picker does with the whole reviewed profile)
  const [edited, setEdited] = useState<any>(null)
  useEffect(() => { if (d.profile) setEdited((p: any) => (p && p.website === d.profile.website ? p : d.profile)) }, [d.profile])
  useEffect(() => { if (edited) d.remember(edited) }, [edited]) // eslint-disable-line react-hooks/exhaustive-deps
  if (owner === null) return null
  const name = edited?.business?.name?.value || ''
  return (
    <div style={{ padding: 16, background: '#050505', color: '#fff', minHeight: '100vh', maxWidth: 720 }}>
      <h1 style={{ fontSize: 16 }}>Discovery recovery harness</h1>
      <p data-owner>{owner || 'signed out'}</p>
      <RecoveredReadBanner recovered={d.recovered} onResume={() => { void d.resume() }} onDiscard={() => d.forget()} />
      <input aria-label="Website" value={site} onChange={(e) => setSite(e.target.value)} style={{ color: '#000' }} />
      <DiscoveryModePicker value={mode} onChange={setMode} disabled={d.busy} />
      <button type="button" disabled={d.busy} onClick={() => { setEdited(null); void d.start(site, mode) }}>Start discovery</button>
      <button type="button" onClick={() => { setOwner(''); }}>Sign out</button>
      <DiscoveryStatus d={d} assetsShown={edited?.assets?.length} onCancel={() => d.cancel()} onRetry={() => void d.retry()} />
      {edited ? (
        <label>Business name <input aria-label="Business name" style={{ color: '#000' }} value={draftName || name} onChange={(e) => { setDraftName(e.target.value); setEdited((p: any) => ({ ...p, business: { ...p.business, name: { ...(p.business?.name || {}), value: e.target.value, method: 'manual' } } })) }} /></label>
      ) : null}
      <p data-profile-name>{name}</p>
      <p data-profile-site>{edited?.website || ''}</p>
    </div>
  )
}
