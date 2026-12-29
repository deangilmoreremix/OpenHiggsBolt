'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Copy, ExternalLink, Save } from 'lucide-react'
import { useUser } from '@clerk/nextjs'
import { Puck, Render } from '@puckeditor/core'
import '@puckeditor/core/no-external.css'
import '@/src/lib/landingPages/puck/designCss.js'
import '@/src/styles/landing-pages/studio-puck-theme.css'
import { puckConfig } from '@/src/lib/landingPages/puck/config.jsx'
import { PageContext, ProfileImagesContext, ProfileVideosContext } from '@/src/lib/landingPages/puck/context.js'
import { brandImageLibrary } from '@/src/lib/landingPages/enhance/profileImages.js'
import { approvedProfileVideos } from '@/src/lib/landingPages/enhance/profileVideos.js'
import { getTemplate, sanitizeConfig, sanitizePuck } from '@/src/lib/landingPages/templates.js'
import { sampleSections } from '@/src/lib/landingPages/sampleContent.js'
import { deletePage, updatePage, listContacts } from '@/src/lib/landingPages/api.js'
import { embedCode, pageUrl } from '@/src/lib/landingPages/ids.js'
import { claimedSlug, shareKey, publishErrorFor } from '@/src/lib/landingPages/enhance/publishing.js'
import { ensureBrandFonts, brandFontKeys } from '@/src/lib/landingPages/enhance/brandFonts.js'
import { withNextRevision } from '@/src/lib/landingPages/enhance/businessProfile.js'
import { savedProfileOf } from '@/src/lib/landingPages/enhance/savedProfile.js'
import { applyVariantToPuck, posterForVariant, previewVariantFor } from '@/src/lib/landingPages/enhance/variants.js'
import AnalyticsTab from './AnalyticsTab'
import ContactsTab from './ContactsTab'
import LeadsTab from './LeadsTab'
import AiRewritePanel from './AiRewritePanel'
import BusinessProfilePanel from './BusinessProfilePanel'
import QualityPanel, { qualitySummary, runQuality } from './QualityPanel'
import PublishPanel, { type PublishServerErrors } from './PublishPanel'
import { PuckSelectBridge, type SelectBlock } from './PuckSelectBridge'
import LibraryPanel from './LibraryPanel'
import VersionHistory, { localVersionStore } from './VersionHistory'
import { useAutosave } from './useAutosave'
import { useVersions } from './useVersions'
import { remoteDrafts, remoteVersions } from './draftSync'
import Disclosure from './Disclosure'
import { senderCta, heroWords } from '@/src/lib/landingPages/enhance/personalize.js'
import { ui } from './ui'
import VpTip from './VpTip'
import type { PageRow } from './VideoPagesStudio'

const SAMPLE_TOKENS = { firstname: 'Alex', lastname: 'Rivera', company: 'Brightline', role: 'Head of Growth' }
type Tab = 'design' | 'contacts' | 'leads' | 'analytics'

/** The page's editable data; pages saved before the visual editor (or with an empty config) get the complete starter content. */
export function startingPuck(config: any) {
  return config?.puck && Array.isArray(config.puck.content) ? config.puck : sanitizeConfig(config || {}).puck
}

export default function PageEditor({ page, onBack, onChanged }: { page: PageRow; onBack: () => void; onChanged: (p: PageRow) => void }) {
  const [tab, setTab] = useState<Tab>('design')
  const [title, setTitle] = useState(page.title)
  const [published, setPublished] = useState(page.published)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const { user } = useUser()
  const userId = user?.id || ''
  const [publish, setPublish] = useState<any>(page.config?.publish || {})
  // The link name the server claimed (the saved page row's `slug`); share links, QR and embed use it, else the page id.
  const [claimed, setClaimed] = useState<string>(claimedSlug(page))
  // What the server refused on the last save/publish, shown where it belongs (Publish settings fields, Quality check).
  const [serverErrors, setServerErrors] = useState<PublishServerErrors>({})
  const [serverIssues, setServerIssues] = useState<any[]>([])
  const [qualityOpen, setQualityOpen] = useState(false)
  const [publishOpen, setPublishOpen] = useState(false)
  // Qualification rules, form steps and experiments edited in the Leads and Analytics tabs; saved with the page.
  const [extras, setExtras] = useState<any>({ qualification: page.config?.qualification, experiments: page.config?.experiments })
  const [profile, setProfile] = useState<any>(savedProfileOf(page.config))
  const profileVideos = useMemo(() => approvedProfileVideos(profile), [profile])   // approved videos with a rights decision, offered in the video fields
  const [brandKit, setBrandKit] = useState<any>(page.config?.brandKit || null)   // colours, fonts, logo, tagline and the chosen tone
  const profileImages = useMemo(() => brandImageLibrary(profile, brandKit), [profile, brandKit])   // approved, rights-cleared business pictures offered in every picture field, plus the business's reusable set kept in its brand kit
  const [fontNote, setFontNote] = useState('')
  // VP-026: ask the browser to load the kit's self-hosted brand fonts (FontFace); a font that cannot load keeps the stack's system fallback.
  useEffect(() => {
    const keys = brandFontKeys({ headingFont: brandKit?.fonts?.[0], bodyFont: brandKit?.fonts?.[1] })
    if (!keys.length) { setFontNote(''); return }
    let live = true
    ensureBrandFonts(keys).then((r) => { if (live) setFontNote(r.some((x) => x.status === 'fallback') ? 'A brand font is not ready yet, so a similar system font is used for now.' : '') })
    return () => { live = false }
  }, [brandKit?.fonts])
  // An older page (no Puck data yet, or an empty config) opens on the same complete starter content the public page shows, not on a crash.
  const startPuck = useMemo(() => startingPuck(page.config), [])   // eslint-disable-line react-hooks/exhaustive-deps
  const data = useRef<any>(startPuck)
  const selectBlock = useRef<SelectBlock | null>(null)   // filled by PuckSelectBridge from inside <Puck>
  const autosave = useAutosave({
    userId: userId || 'anonymous', pageId: page.id, getData: () => data.current, getTitle: () => title,
    baseUpdatedAt: page.updated_at, serverUpdatedAt: page.updated_at, serverPuck: startPuck,
    storage: userId ? undefined : null,
    ...(userId ? remoteDrafts(page.id) : {}),   // private server draft; this device stays the offline/crash layer
  })
  const versionStore = useMemo(() => localVersionStore(userId || 'anonymous', page.id, userId ? undefined : null), [userId, page.id])
  const remoteVer = useMemo(() => remoteVersions(page.id), [page.id])
  const history = useVersions({ local: versionStore, remote: remoteVer, enabled: !!userId })
  // Puck keeps its own copy of the data: when the AI rewrite (or undo) changes it, the editor is remounted on the new data.
  const [initial, setInitial] = useState<any>(startPuck)
  const [rev, setRev] = useState(0)
  const applyData = (next: any) => {
    const clean = sanitizePuck(next)
    if (!clean) return
    data.current = clean; setInitial(clean); setRev((r) => r + 1); setDirty(true); autosave.markEdited(); setSampleCount(countSamples(clean))
  }
  const [sampleCount, setSampleCount] = useState(0)

  // Preview as the page's first personal-link contact (the customer it was made for); the sample person when it has none.
  const [contactRows, setContactRows] = useState<{ id: string; fields: Record<string, string> }[]>([])
  const [previewContact, setPreviewContact] = useState('')
  useEffect(() => {
    let live = true
    listContacts(page.id).then((rows: any[]) => { if (live && Array.isArray(rows)) setContactRows(rows.filter((r) => r?.fields).map((r) => ({ id: String(r.id), fields: r.fields }))) }).catch(() => {})
    return () => { live = false }
  }, [page.id])
  // The prospect chosen in "Preview as" (the first one until a choice is made); each prospect's own words only, never a mix.
  const chosenContact = contactRows.find((r) => r.id === previewContact) || contactRows[0] || null
  const contactTokens: Record<string, string> | null = chosenContact ? Object.fromEntries(['firstname', 'lastname', 'company', 'companylogo', 'role', 'city'].filter((k) => chosenContact.fields[k]).map((k) => [k, String(chosenContact.fields[k])])) : null
  // What this prospect's own link shows (their video, logo, picture, cards and offer), built by the same code the public page uses. Read-only; the saved page is never changed by it.
  const [asProspect, setAsProspect] = useState(false)
  const prospectVariant = useMemo(() => previewVariantFor(chosenContact?.fields, { ...page.config, ...(profile ? { businessProfile: profile } : {}) }), [chosenContact, page.config, profile])
  const prospectData = useMemo(() => {
    if (!asProspect || !prospectVariant) return null
    try { return sanitizePuck(applyVariantToPuck(data.current, prospectVariant).data) } catch { return null }
  }, [asProspect, prospectVariant, rev, dirty])   // eslint-disable-line react-hooks/exhaustive-deps
  const senderLabel = String(profile?.business?.name?.value || page.config?.brand?.name || page.config?.sender?.name || '').slice(0, 80)
  const tpl = getTemplate(page.config?.template)
  const countSamples = useCallback((d: any) => sampleSections(d, tpl.puckData, tpl.sampleTypes || []).length, [tpl])
  useEffect(() => { setSampleCount(countSamples(data.current)) }, [countSamples])

  const save = async (patch: Partial<{ published: boolean }> = {}, publishOverride?: any) => {
    setBusy(true); setNote(null)
    try {
      const puck = sanitizePuck(data.current)
      const saved: PageRow = await updatePage(page.id, { title, config: { ...page.config, puck, publish: publishOverride || publish, ...(extras.qualification ? { qualification: extras.qualification } : {}), ...(extras.experiments ? { experiments: extras.experiments } : {}), ...(profile ? { businessProfile: profile, profileRevision: Math.max(Number(profile.revision) || 0, Number(page.config?.profileRevision) || 0) } : {}), ...(brandKit ? { brandKit } : {}) }, ...patch })
      setPublished(saved.published); setDirty(false)
      setClaimed(claimedSlug(saved)); setServerErrors({}); setServerIssues([])
      autosave.markSaved()
      if (userId) history.record({ puck, title, label: patch.published !== undefined ? (patch.published ? 'published' : 'unpublished') : 'saved' })
      setNote({ kind: 'ok', text: 'Saved' })
      onChanged(saved)
      return saved
    } catch (err) {
      const e = publishErrorFor(err)
      if (e.field === 'slug' || e.field === 'schedule' || e.field === 'expiredUrl') {
        // Shown next to the field, not as a general message. The page was not saved, so it stays as it was (unpublished stays unpublished).
        setServerErrors((cur) => ({ ...cur, [e.field as keyof PublishServerErrors]: e.message })); setPublishOpen(true); setNote(null)
      } else if (e.field === 'quality') {
        setServerIssues(e.issues); setQualityOpen(true)
        setNote({ kind: 'error', text: `${e.message} Open "Quality check" below to see what to fix.` })
      } else setNote({ kind: 'error', text: err instanceof Error ? err.message : 'Could not save' })
      return null
    } finally { setBusy(false) }
  }

  const togglePublish = async () => {
    if (!published) {
      const report = runQuality({ data: data.current, page, templateId: page.config?.template || '', imports: profile?.assets || [], profile, doc: previewDocument() })
      const gate = qualitySummary(report)
      const onlySamples = gate.blocking && gate.critical.every((i: any) => i.rule === 'sample-content' || i.rule === 'placeholder-text')
      if (onlySamples) {   // a page made from a business profile: the design's made-up words are blocked unless the owner says so, and the choice is saved with the page
        if (!window.confirm(`${gate.critical.length} section${gate.critical.length === 1 ? ' still uses' : 's still use'} sample content or placeholder words (made-up names, numbers or quotes). Visitors would see them. Publish anyway?`)) { setQualityOpen(true); return }
        const next = { ...publish, samplesOk: true }; setPublish(next); await save({ published: true }, next); return
      }
      if (gate.blocking) { setQualityOpen(true); setNote({ kind: 'error', text: `Fix before publishing: ${gate.text}. The Quality check is open below.` }); return }
      const samples = sampleSections(data.current, tpl.puckData, tpl.sampleTypes || [])
      if (samples.length && !window.confirm(`${samples.length} section${samples.length === 1 ? ' still uses' : 's still use'} sample content (made-up names, numbers or quotes). Publish anyway?`)) return
    }
    await save({ published: !published })
  }

  const remove = async () => {
    if (!window.confirm('Delete this page and its analytics? The link will stop working.')) return
    try { await deletePage(page.id); onBack() } catch (err) { setNote({ kind: 'error', text: err instanceof Error ? err.message : 'Could not delete' }) }
  }

  const clearServerError = (field: keyof PublishServerErrors) => setServerErrors((cur) => (cur[field] ? { ...cur, [field]: undefined } : cur))

  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); setNote({ kind: 'ok', text: `${what} copied` }) } catch { setNote({ kind: 'error', text: 'Copy failed' }) }
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const previewDocument = () => { try { return (document.querySelector('iframe#preview-frame') as HTMLIFrameElement | null)?.contentDocument ?? null } catch { return null } }

  return (
    <div className="w-full flex-1 flex flex-col min-h-0">
      <div className="w-full max-w-7xl mx-auto px-4 md:px-6 pt-5 flex flex-wrap items-center gap-3">
        <button type="button" className={ui.ghost} onClick={onBack}><ArrowLeft size={14} /> Pages</button>
        <input aria-label="Page title" className={`${ui.input} max-w-sm`} value={title} maxLength={200} onChange={(e) => { setTitle(e.target.value); setDirty(true) }} />
        <span className={published ? ui.chip : ui.chipMuted}>{published ? 'Published' : 'Draft'}</span>
        <div className="flex-1" />
        {published ? (
          <>
            <button type="button" className={ui.ghost} onClick={() => void copy(pageUrl(shareKey({ id: page.id, slug: claimed }), origin), 'Link')}><Copy size={14} /> Copy link</button>
            <button type="button" className={ui.ghost} onClick={() => void copy(embedCode(shareKey({ id: page.id, slug: claimed }), origin), 'Embed code')}>Embed</button>
            <a className={ui.ghost} href={pageUrl(shareKey({ id: page.id, slug: claimed }), '')} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Open</a>
          </>
        ) : null}
        <button type="button" className={ui.ghost} disabled={busy} onClick={() => void togglePublish()}>{published ? 'Unpublish' : 'Publish'}</button>
        <button type="button" className={ui.primary} disabled={busy || !dirty} onClick={() => void save()}><Save size={14} /> {busy ? 'Saving…' : 'Save'}</button>
      </div>
      <div className="w-full max-w-7xl mx-auto px-4 md:px-6 mt-3 flex items-center gap-6 border-b border-white/5">
        {(['design', 'contacts', 'leads', 'analytics'] as Tab[]).map((t) => (
          <button key={t} type="button" className={ui.tab(tab === t)} onClick={() => setTab(t)}>
            {t === 'design' ? 'Design' : t === 'contacts' ? 'Personal links' : t === 'leads' ? 'Leads' : 'Analytics'}
            {tab === t ? <span className={ui.tabLine} /> : null}
          </button>
        ))}
      </div>
      {note ? <div className={`max-w-7xl mx-auto w-full px-4 md:px-6 mt-3`}><div className={note.kind === 'ok' ? ui.ok : ui.error}>{note.text}</div></div> : null}

      <div className="flex-1 min-h-0 w-full max-w-7xl mx-auto px-4 md:px-6 py-4 overflow-y-auto custom-scrollbar">
        {tab === 'design' ? (
          <div className="flex flex-col gap-3">
            {sampleCount ? <div className="text-xs text-amber-300 font-bold">{sampleCount} section{sampleCount === 1 ? '' : 's'} still use sample content (made-up names, numbers, quotes). Replace before sharing.</div> : null}
            <p className="text-xs text-white/40">Click any text on the page to edit it. Use the left panel to add, remove and reorder sections, then Save.</p>
            {autosave.recovery ? (
              <div role="alert" className={`${ui.warn} flex flex-wrap items-center gap-3`}>
                <span>We found unsaved changes from {autosave.recovery.serverIsNewer ? 'an older session (the saved page is newer)' : 'your last session'}.</span>
                <button type="button" className={ui.ghost} onClick={() => { const r = autosave.restore(); if (r?.puck) { applyData(r.puck); if (r.title) setTitle(r.title) } }}>Restore them</button>
                <button type="button" className={ui.ghost} onClick={() => autosave.discard()}>Discard</button>
              </div>
            ) : null}
            {autosave.statusText ? <div className="text-xs text-white/40" aria-live="polite">{autosave.statusText}{autosave.state?.status === 'conflict' ? <> <VpTip id="saveConflict" /></> : null}</div> : null}
            <div className="flex flex-col gap-2">
            <AiRewritePanel getData={() => data.current} applyData={applyData} context={`${title} (${page.config?.template || ''})`} />
            <BusinessProfilePanel templateId={page.config?.template || ''} getData={() => data.current} applyData={applyData} profile={profile} onProfile={(p: any) => { setProfile(withNextRevision(p, Math.max(Number(profile?.revision) || 0, Number(page.config?.profileRevision) || 0))); setDirty(true) }} brandKit={brandKit} onBrandKit={(k: any) => { setBrandKit(k); setDirty(true) }} publish={publish} onPublish={(next: any) => { setPublish(next); setDirty(true) }} />
            <Disclosure title="Quality check" open={qualityOpen} onToggle={setQualityOpen}>
              <QualityPanel getData={() => data.current} page={page} templateId={page.config?.template || ''} imports={profile?.assets || []} profile={profile} previewDocument={previewDocument} onFix={(id: string) => { selectBlock.current?.(id) }} serverIssues={serverIssues} onRecheck={() => setServerIssues([])} />
            </Disclosure>
            <Disclosure title="Publish settings" open={publishOpen} onToggle={setPublishOpen}>
              <PublishPanel page={{ ...page, title, published, slug: claimed || undefined, config: { ...page.config, publish } }} publish={publish} onChange={(next: any) => { setPublish(next); setDirty(true) }} origin={origin} serverErrors={serverErrors} onClearError={clearServerError} dirty={dirty} />
            </Disclosure>
            <Disclosure title="Version history">
              <VersionHistory versions={history.versions} onDelete={(v: any) => { void history.remove(v).then((ok) => { if (!ok) setNote({ kind: 'error', text: 'Could not delete that version. Try again.' }) }) }} onRestore={(v: any) => { history.resolve(v).then((r) => { applyData(r.puck); if (r.title) setTitle(r.title) }).catch(() => setNote({ kind: 'error', text: 'Could not load that version. Try again.' })) }} />
            </Disclosure>
            <Disclosure title="Saved sections and templates">
              <LibraryPanel ownerId={userId} getData={() => data.current} getConfig={() => ({ ...page.config, puck: data.current, publish, ...(extras.qualification ? { qualification: extras.qualification } : {}), ...(profile ? { businessProfile: profile } : {}), ...(brandKit ? { brandKit } : {}) })} applyData={applyData} brandKit={brandKit} onBrandKit={(k: any) => { setBrandKit(k); setDirty(true) }} />
            </Disclosure>
            </div>
            {fontNote ? <p role="status" data-font-note className="text-xs text-white/50">{fontNote}</p> : null}
            {contactRows.length ? (
              <label className="flex flex-wrap items-center gap-2 text-xs text-white/70" data-preview-as>Preview as
                <select className={ui.input} style={{ width: 'auto' }} value={chosenContact?.id || ''} onChange={(e) => setPreviewContact(e.target.value)} aria-label="Preview the page as a prospect" data-preview-as-select>
                  {contactRows.map((r) => <option key={r.id} value={r.id}>{[r.fields.firstname, r.fields.company].filter(Boolean).join(' at ') || 'Contact'}</option>)}
                </select>
                <span className="text-white/40">Names and business show as this prospect sees them. Your words and button links are not changed.</span>
              </label>
            ) : null}
            {contactRows.length ? (
              <label className="flex flex-wrap items-center gap-2 text-xs text-white/70" data-prospect-view-toggle>
                <input type="checkbox" checked={asProspect && !!prospectVariant} disabled={!prospectVariant} onChange={(e) => setAsProspect(e.target.checked)} />
                Show this prospect&apos;s own page (their video, logo, picture, products and offer)
                <span className="text-white/40">{prospectVariant ? 'Read-only: exactly what their personal link shows. Switch it off to edit.' : 'This prospect has no approved personal page yet (prepare and save it in Personal links), so the standard page is shown.'}</span>
              </label>
            ) : null}
            {prospectData ? (
              <div className="hb-puck rounded-2xl border border-white/10 overflow-auto bg-white" style={{ height: '76vh' }} data-prospect-preview data-prospect-contact={chosenContact?.id}>
                <PageContext.Provider key={chosenContact?.id} value={{ page: { ...page, poster_url: posterForVariant(page.poster_url, prospectVariant) }, tokens: { ...(contactTokens && Object.keys(contactTokens).length ? contactTokens : SAMPLE_TOKENS), ...(senderLabel ? { sender: senderLabel } : {}) }, handlers: {}, preview: true }}>
                  <Render key={chosenContact?.id} config={puckConfig as any} data={prospectData} />
                </PageContext.Provider>
              </div>
            ) : null}
            {/* the editor stays mounted (hidden) while the prospect's page is shown, so nothing unsaved is lost */}
            <div className="hb-puck rounded-2xl border border-white/10 overflow-hidden" style={{ height: '76vh', ...(prospectData ? { display: 'none' } : {}) }}>
              <ProfileImagesContext.Provider value={profileImages}>
              <ProfileVideosContext.Provider value={profileVideos}>
              <PageContext.Provider value={{ page, tokens: { ...(contactTokens && Object.keys(contactTokens).length ? contactTokens : SAMPLE_TOKENS), ...(senderLabel ? { sender: senderLabel } : {}) }, handlers: {}, preview: true }}>
                <Puck
                  key={rev}
                  config={puckConfig as any}
                  overrides={{ headerActions: ({ children }) => <><PuckSelectBridge selectRef={selectBlock} />{children}</> }}
                  data={initial}
                  onChange={(d) => { const next = sanitizePuck(d); if (!next) return; data.current = next; setDirty(true); autosave.markEdited(); setSampleCount(countSamples(next)) }}
                  onPublish={() => void save()}
                />
              </PageContext.Provider>
              </ProfileVideosContext.Provider>
              </ProfileImagesContext.Provider>
            </div>
            <button type="button" className={`${ui.danger} self-start mt-4`} onClick={() => void remove()}>Delete this page</button>
          </div>
        ) : tab === 'contacts' ? (
          <ContactsTab pageId={page.id} published={published} ownerId={userId || 'local'} profileRevision={Number(page.config?.profileRevision) || 0} senderName={senderLabel} cta={senderCta(data.current)} pageWords={heroWords(data.current)} />
        ) : tab === 'leads' ? (
          <LeadsTab pageId={page.id} published={published} config={{ ...page.config, ...extras }} onConfigChange={(next: any) => { setExtras((e: any) => ({ ...e, qualification: next.qualification })); setDirty(true) }} />
        ) : (
          <AnalyticsTab pageId={page.id} published={published} config={{ ...page.config, ...extras }} onExperimentsChange={(next: any[]) => { setExtras((e: any) => ({ ...e, experiments: next })); setDirty(true) }} />
        )}
      </div>
    </div>
  )
}
