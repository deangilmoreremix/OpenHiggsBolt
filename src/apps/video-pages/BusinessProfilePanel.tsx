'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, RefreshCw, Undo2 } from 'lucide-react'
import { diffProfiles, mergeRefresh, mergeOwnerDecisions, describeChange } from '@/src/lib/landingPages/enhance/businessProfile.js'
import { buildProposals, applyProposals, groupProposals, defaultSelection, manualPathsSince } from '@/src/lib/landingPages/enhance/profilePatch.js'
import { brandKitFrom, planBrandRoot } from '@/src/lib/landingPages/enhance/brand.js'
import { useAssetAnalysis, AssetCheckBar, ColourSuggestions } from './AssetChecks'
import BusinessProfileReview, { approvedView, ToneField, Testimonials } from './BusinessProfileReview'
import { normalizeWebsite } from '@/src/lib/landingPages/enhance/businessProfile.js'
import { useBusinessDiscovery } from './useBusinessDiscovery'
import DiscoveryStatus from './DiscoveryStatus'
import Disclosure from './Disclosure'
import { SavedProfileOffer, SaveToClients, SavedProfileUpdate, SwitchBusiness } from './SavedProfileBridge'
import { finishSavedImport } from '@/src/shared/profileBridge/profileSync'
import { SectionsPanel } from './SectionsPanels'
import LogoVariants from './LogoVariants'
import { getTemplate } from '@/src/lib/landingPages/templates.js'
import { ui } from './ui'
import VpTip from './VpTip'

export type BusinessProfilePanelProps = {
  getData: () => any
  applyData: (next: any) => void
  profile: any | null
  onProfile: (p: any) => void
  rootBrand?: { accent?: string; headingFont?: string; bodyFont?: string }
  /** The brand kit saved on the page (config.brandKit) and the way to change it; the page saves it with everything else. */
  brandKit?: any | null
  onBrandKit?: (kit: any) => void
  defaultOpen?: boolean
  /** The page's search and sharing settings (config.publish) and the way to change them; the description ideas can fill them. */
  publish?: any
  onPublish?: (next: any) => void
  /** The design this page started from: wording the owner changed from the design's own text is never replaced by default. */
  templateId?: string
}

const GROUP_LABEL: Record<string, string> = { brand: 'Brand', copy: 'Words', sections: 'Sections', gallery: 'Pictures', contact: 'Contact' }
const show = (v: any) => (v == null ? 'nothing' : typeof v === 'string' ? v : JSON.stringify(v)).slice(0, 80)

export default function BusinessProfilePanel({ getData, applyData, profile, onProfile, rootBrand, brandKit, onBrandKit, defaultOpen = false, publish, onPublish, templateId }: BusinessProfilePanelProps) {
  const [open, setOpen] = useState(defaultOpen)
  const [proposals, setProposals] = useState<any[]>([])
  const [unplaced, setUnplaced] = useState<{ what: string; why: string }[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [last, setLast] = useState<{ previous: any; label: string } | null>(null)
  const [message, setMessage] = useState('')
  const [tone, setTone] = useState<string>(() => (typeof brandKit?.tone === 'string' ? brandKit.tone : typeof profile?.brand?.tone === 'string' ? profile.brand.tone : profile?.brand?.tone?.tone || ''))
  const baseline = useRef<any>(null)
  const analysis = useAssetAnalysis(profile, { only: (a: any) => a.isSiteLogo || a.category === 'logo' || a.approved })
  const asked = useRef(false)
  const [incoming, setIncoming] = useState<any>(null)
  const incomingFromSaved = useRef(false)
  const discovery = useBusinessDiscovery()
  const [editing, setEditing] = useState(false)

  const preview = () => {
    const data = getData()
    baseline.current = data
    const r = buildProposals(approvedView(profile), data, { insert: true, original: templateId ? getTemplate(templateId)?.puckData : undefined })
    setProposals(r.proposals); setUnplaced(r.unplaced); setSelected(new Set(defaultSelection(r.proposals)))
  }
  useEffect(() => { if (open && profile) preview() }, [open, profile]) // eslint-disable-line react-hooks/exhaustive-deps

  // A refresh answer arrives: keep it aside until the owner accepts the changes.
  useEffect(() => {
    // Only a COMPLETE read is compared with the saved profile; a stopped or failed one never replaces it (the saved profile and the owner's edits stay as they are).
    if (asked.current && discovery.phase === 'completed' && discovery.profile && discovery.result?.kind === 'complete') { asked.current = false; incomingFromSaved.current = false; setIncoming(discovery.profile) }
    if (asked.current && (discovery.phase === 'failed' || discovery.phase === 'canceled')) asked.current = false
  }, [discovery.phase, discovery.profile, discovery.result])

  const [site, setSite] = useState('')
  const [draft, setDraft] = useState<any>(null)
  const [siteError, setSiteError] = useState('')
  // A later answer for the same read (the finished job after its partial result) keeps what the owner already ticked.
  useEffect(() => { if (!profile && discovery.profile) setDraft((d: any) => (d && d.website === discovery.profile.website ? mergeOwnerDecisions(d, discovery.profile) : discovery.profile)) }, [profile, discovery.profile])
  if (!profile) {
    // A page with no saved business details yet: read the owner's website, review it, then save it on the page.
    const reading = discovery.busy
    const go = () => { const w = normalizeWebsite(site); if (!w.ok) { setSiteError(w.error); return } if (discovery.busy) return; setSiteError(''); setDraft(null); void discovery.start(w.url, 'deep') }
    return (
      <section data-business-profile-panel className={ui.panel}>
        <button type="button" aria-expanded={open} className={`${ui.summary} w-full text-left`} onClick={() => setOpen(!open)}>
          {open ? <ChevronDown size={14} className="shrink-0 text-white/50" aria-hidden /> : <ChevronRight size={14} className="shrink-0 text-white/50" aria-hidden />}
          <span>Business profile</span>
          <span className={ui.hint}>Not added yet</span>
        </button>
        {open ? (
          <div className="grid gap-3 mt-3">
            <p className="text-[11px] text-white/50">Enter the business website. We read its public pages and show you what we found. Nothing changes on your page until you approve it.</p>
            <div className="flex flex-wrap gap-2">
              <input aria-label="Business website" className={`${ui.input} max-w-sm`} placeholder="https://example.com" value={site} onChange={(e) => setSite(e.target.value)} />
              <button type="button" className={ui.ghost} disabled={reading || !site.trim()} onClick={go}>{reading ? 'Reading…' : 'Read website'}</button>
              {reading ? <button type="button" className={ui.ghost} onClick={() => void discovery.cancel()}>Cancel</button> : null}
            </div>
            {siteError ? <div role="alert" className={ui.error}>{siteError}</div> : null}
            {!reading && !draft ? <SavedProfileOffer website={site} onUse={(p, _k, note) => { setDraft(p); setMessage(note) }} /> : null}
            {message && !profile ? <div role="status" className="text-xs text-primary font-bold">{message}</div> : null}
            <DiscoveryStatus d={discovery} assetsShown={draft?.assets?.length} onCancel={() => void discovery.cancel()} onRetry={() => void discovery.retry()} />
            {draft ? <BusinessProfileReview profile={draft} onChange={setDraft}  busy={reading} approveLabel={discovery.result?.kind === 'partial' ? 'Save this partial result to this page' : 'Save these details to this page'} onApprove={(p: any) => { onProfile(p); setDraft(null) }} /> : null}
          </div>
        ) : null}
      </section>
    )
  }
  const changes = incoming ? diffProfiles(profile, incoming) : []
  const kept = changes.filter((c: any) => c.kind === 'kept')
  const toApply = changes.filter((c: any) => c.kind !== 'kept')

  const refresh = () => { setIncoming(null); setMessage(''); asked.current = true; void discovery.refresh({ website: profile.website, scope: profile.scope }) }
  const acceptRefresh = () => { onProfile(incomingFromSaved.current ? finishSavedImport(profile, incoming) : mergeRefresh(profile, incoming)); incomingFromSaved.current = false; setIncoming(null); setMessage('Updated. New items wait for your approval.') }

  const apply = () => {
    const current = getData()
    const manualPaths = manualPathsSince(baseline.current, current, proposals)
    const r = applyProposals(current, proposals, selected, { manualPaths })
    if (r.applied.length) { applyData(r.data); setLast({ previous: r.previous, label: `${r.applied.length} change${r.applied.length === 1 ? '' : 's'}` }) }
    setMessage(`${r.applied.length} applied${r.skipped.length ? `, ${r.skipped.length} kept as they were (${[...new Set(r.skipped.map((s: any) => s.reason))].join('; ')})` : ''}.`)
    const next = buildProposals(approvedView(profile), r.applied.length ? r.data : current, { insert: true, original: templateId ? getTemplate(templateId)?.puckData : undefined })
    baseline.current = r.applied.length ? r.data : current
    setProposals(next.proposals); setUnplaced(next.unplaced); setSelected(new Set(defaultSelection(next.proposals)))
  }
  const undo = () => {
    if (!last) return
    applyData(last.previous); setLast(null); setMessage('Undone.')
    preview()
  }
  // The brand kit kept with the page holds only what the owner approved (name, tagline, logo) plus the chosen tone.
  const saveKit = (t: string, applied?: any) => onBrandKit?.({ ...brandKitFrom(approvedView(profile), { tone: t || undefined }), ...((applied || brandKit?.applied) ? { applied: applied || brandKit?.applied } : {}) })
  const chooseTone = (t: string) => { setTone(t); saveKit(t) }
  const applyBrand = () => {
    const data = getData()
    // Only what the owner approved (fonts, logo, colours not switched off): never the raw profile.
    const kit = brandKitFrom(approvedView(profile), { tone: tone || undefined })
    let plan = planBrandRoot(data?.root?.props, kit, { applied: brandKit?.applied })
    // A colour or font the owner changed by hand since the brand was last applied is theirs: ask before replacing it.
    if (plan.kept.length && window.confirm(`You changed the ${plan.kept.map((k: string) => (plan.labels as any)[k] || k).join(' and ')} yourself. Replace ${plan.kept.length === 1 ? 'it' : 'them'} with the brand's?`)) plan = planBrandRoot(data?.root?.props, kit, { applied: brandKit?.applied, force: plan.kept })
    const next = { ...data, root: { ...(data?.root || {}), props: plan.props } }
    applyData(next); setLast({ previous: data, label: 'brand kit' })
    setMessage(plan.kept.length ? `Brand applied. Kept your own ${plan.kept.map((k: string) => (plan.labels as any)[k] || k).join(' and ')}.` : plan.changed.length ? 'Brand colours and fonts applied.' : 'The brand colours and fonts are already on the page.')
    saveKit(tone, plan.applied)
    baseline.current = next
  }
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const accent = rootBrand?.accent || getData()?.root?.props?.accent
  const groups = groupProposals(proposals)
  const name = profile.business?.name?.value || profile.website

  return (
    <section data-business-profile-panel className={ui.panel}>
      <button type="button" aria-expanded={open} className={`${ui.summary} w-full text-left`} onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={14} className="shrink-0 text-white/50" aria-hidden /> : <ChevronRight size={14} className="shrink-0 text-white/50" aria-hidden />}
        <span>Business profile</span>
        <span className={ui.hint}>{name}</span>
      </button>
      {open ? (
        <div className="grid gap-4 mt-3">
          <p className="text-[11px] text-white/50">Saved profile for {profile.website || 'this business'} (version {profile.revision}). Nothing changes on your page until you choose it below. Buttons and links that send people to your offer are never changed automatically.</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={ui.ghost} disabled={discovery.busy || !profile.website} onClick={refresh}><RefreshCw size={12} /> {discovery.busy ? 'Reading website…' : 'Refresh from website'}</button>
            {last ? <button type="button" className={ui.ghost} onClick={undo}><Undo2 size={12} /> Undo last apply</button> : null}
          </div>
          <SaveToClients profile={profile} />
          {!draft ? <SwitchBusiness currentWebsite={profile.website} onUse={(p, note) => { setDraft(p); setMessage(note) }} /> : null}
          {draft ? <div data-switch-review className="grid gap-2"><div className={ui.label}>Reviewing another business (this page keeps its current business until you approve)</div><BusinessProfileReview profile={draft} onChange={setDraft} approveLabel="Switch this page to this business" onApprove={(p: any) => { onProfile(p); setDraft(null); setMessage('Switched. Nothing on the page changed yet: choose what to apply below. Text you typed by hand is kept unless you ask to replace it.') }} /><button type="button" className={ui.ghost} onClick={() => setDraft(null)}>Keep my current business</button></div> : null}
          <SavedProfileUpdate profile={profile} onIncoming={(next) => { incomingFromSaved.current = true; setIncoming(next) }} />
          <DiscoveryStatus d={discovery} onCancel={() => void discovery.cancel()} onRetry={() => { asked.current = true; void discovery.retry() }} />
          {message ? <div role="status" className={ui.ok}>{message}</div> : null}

          {incoming ? (
            <div data-refresh-changes className={`${ui.card} grid gap-2`}>
              <div className={ui.label}>{incomingFromSaved.current ? 'What differs in your saved profile' : 'What changed on your website'}</div>
              {!changes.length ? <p className="text-xs text-white/50">Nothing is different.</p> : null}
              <ul className="grid gap-1 text-xs text-white/70">
                {toApply.map((c: any) => { const d = describeChange(c); return <li key={c.path}>{d.verb}: {d.what}{d.detail ? ` (${d.detail})` : ''}</li> })}
                {kept.map((c: any) => { const d = describeChange(c); return <li key={c.path} className="text-white/40">{d.verb}: {d.what}</li> })}
              </ul>
              <div className="flex gap-2">
                {toApply.length ? <button type="button" className={ui.primary} onClick={acceptRefresh}>Update my profile</button> : null}
                <button type="button" className={ui.ghost} onClick={() => setIncoming(null)}>Dismiss</button>
              </div>
            </div>
          ) : null}

          {!editing ? <Testimonials profile={profile} onChange={onProfile} /> : null}
          <Disclosure title="Edit saved details" hint="Name, contact, hours, services, pictures" open={editing} onToggle={setEditing}>
            {editing ? <BusinessProfileReview profile={profile} onChange={onProfile} /> : null}
          </Disclosure>

          <div className="grid gap-3">
            <div className={ui.label}>Changes to this page</div>
            {!proposals.length ? <p className="text-xs text-white/40">No changes to suggest. Approve more of the profile, or the page already matches.</p> : null}
            {groups.map((g: any) => (
              <fieldset key={g.group} className="grid gap-2">
                <legend className="text-xs font-bold text-white/70">{GROUP_LABEL[g.group] || g.group}</legend>
                {g.items.map((p: any) => (
                  <label key={p.id} className="flex items-start gap-2 text-xs text-white/80">
                    <input type="checkbox" className="mt-0.5" checked={selected.has(p.id)} disabled={p.status === 'blocked'} onChange={() => toggle(p.id)} />
                    <span className="grid gap-0.5">
                      <span className="font-bold">{p.label}</span>
                      <span className="text-white/40">{show(p.old)} to {show(p.next)}</span>
                      {p.status === 'blocked' ? <span className="text-red-400">Cannot apply: {p.reason}</span> : null}
                      {p.warnings.map((w: string) => <span key={w} className="text-amber-300">{w}</span>)}
                    </span>
                  </label>
                ))}
              </fieldset>
            ))}
            {unplaced.map((u) => <p key={u.what} className="text-[11px] text-white/40">{u.what}: {u.why}</p>)}
            <div><button type="button" className={ui.primary} disabled={!selected.size} onClick={apply}>Apply selected</button></div>
          </div>

          <SectionsPanel profile={profile} onProfile={onProfile} getDoc={() => ({ puck: getData(), publish: publish || {} })}
            setDoc={(d) => { if (JSON.stringify(d.puck) !== JSON.stringify(getData())) applyData(d.puck); if (d.publish && JSON.stringify(d.publish) !== JSON.stringify(publish || {})) onPublish?.(d.publish) }} />

          <LogoVariants profile={profile} onProfile={onProfile}
            getDoc={() => ({ puck: getData(), publish: publish || {} })}
            setDoc={(d) => { if (JSON.stringify(d.puck) !== JSON.stringify(getData())) applyData(d.puck); if (d.publish && JSON.stringify(d.publish) !== JSON.stringify(publish || {})) onPublish?.(d.publish) }} />

          <div className={`${ui.card} grid gap-2`}>
            <div className={ui.label}>Brand kit</div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-white/60">
              {(profile.brand?.colors || []).map((c: string) => <span key={c} className="inline-flex items-center gap-1"><span aria-hidden className="h-3 w-3 rounded-full border border-white/20" style={{ background: c }} />{c}</span>)}
              {accent ? <span>Page accent now: {accent}</span> : null}
            </div>
            <AssetCheckBar analysis={analysis} label="Find colours in logo and pictures" />
            <ColourSuggestions analysis={analysis} profile={profile} onChange={onProfile} />
            <ToneField profile={profile} value={tone} onChange={chooseTone} />
            <div><button type="button" className={ui.ghost} onClick={applyBrand}>Apply brand colours and fonts</button> <VpTip id="applyBrand" /></div>
          </div>
        </div>
      ) : null}
    </section>
  )
}
