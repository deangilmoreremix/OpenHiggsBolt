'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, Copy, ExternalLink, Globe, Search, X } from 'lucide-react'
import { Puck } from '@puckeditor/core'
import { useUser } from '@clerk/nextjs'
import '@puckeditor/core/no-external.css'
import '@/src/lib/landingPages/puck/designCss.js'
import '@/src/styles/landing-pages/studio-puck-theme.css'
import { puckConfig } from '@/src/lib/landingPages/puck/config.jsx'
import { PageContext, ProfileImagesContext, ProfileVideosContext } from '@/src/lib/landingPages/puck/context.js'
import { approvedProfileImages } from '@/src/lib/landingPages/enhance/profileImages.js'
import { approvedProfileVideos } from '@/src/lib/landingPages/enhance/profileVideos.js'
import { TEMPLATES, defaultConfig, sanitizeConfig, sanitizePuck } from '@/src/lib/landingPages/templates.js'
import { useLibrarySync } from './useLibrarySync'
import { createLibraryStore, templateToDraftConfig } from '@/src/lib/landingPages/enhance/library.js'
import { sampleSections } from '@/src/lib/landingPages/sampleContent.js'
import { createPage, updatePage, addContacts } from '@/src/lib/landingPages/api.js'
import { applyAuditSeedToPuck, type AuditPageSeed } from '@/src/lib/smartreports/auditPage'
import { publishErrorFor } from '@/src/lib/landingPages/enhance/publishing.js'
import { pageUrl, personalUrl } from '@/src/lib/landingPages/ids.js'
import { exportLinksCsv } from '@/src/lib/landingPages/csv.js'
import { normalizeWebsite, mergeOwnerDecisions } from '@/src/lib/landingPages/enhance/businessProfile.js'
import { OBJECTIVE_KEYS } from '@/src/lib/landingPages/enhance/brand.js'
import { objectiveLabel, resolveObjective } from '@/src/lib/landingPages/enhance/objectives.js'
import { recommendDesigns } from '@/src/lib/landingPages/enhance/templateRecommend.js'
import { previewCreation as previewCreationFn } from '@/src/lib/landingPages/enhance/creationSummary.js'
import { headlineCandidates, applyHeadline, undoHeadline } from '@/src/lib/landingPages/enhance/pageHeadlines.js'
import { DESIGN_CATEGORIES, categorizeTemplate } from '@/src/lib/landingPages/enhance/sales.js'
import { applySiteProfile } from '@/src/lib/landingPages/enhance/applySiteProfile.js'
import { applyConfirmedFacts, applyCustomerToPuck, brandForConfig, customerTokens, toContactFields } from '@/src/lib/landingPages/customerProfile.js'
import CustomerPanel, { useCustomerChoice } from './CustomerPanel'
import { useCustomers } from './useCustomers'
import DesignPreview from './DesignPreview'
import MyTemplates from './MyTemplates'
import MediaChooser from './MediaChooser'
import BusinessProfileReview, { approvedView, ToneField } from './BusinessProfileReview'
import { useBusinessDiscovery, type DiscoveryScope } from './useBusinessDiscovery'
import DiscoveryStatus, { DiscoveryModePicker, RecoveredReadBanner } from './DiscoveryStatus'
import { SavedProfileOffer } from './SavedProfileBridge'
import CreateFromPanel from './CreateFromPanel'
import { RecommendedDesigns, CreationSummary, HeadlinePanel } from './WebsiteFlowPanels'
import LogoVariants from './LogoVariants'
import { mergeLogoEdits } from '@/src/lib/landingPages/enhance/logos.js'
import { CatalogPicker, SectionsPanel, type CatalogSelections } from './SectionsPanels'
import { catalogOverview as catalogOverviewFn } from '@/src/lib/landingPages/enhance/catalogSections.js'
// The lib modules are plain JavaScript with narrowly inferred option objects; these are the documented options.
const previewCreation: (...a: any[]) => any = previewCreationFn as any
const catalogOverview: (...a: any[]) => any[] = catalogOverviewFn as any
import { SOURCES } from '@/src/lib/landingPages/enhance/createFrom.js'
import { ui } from './ui'
import type { PickedPage } from './LandingPagePicker'
import { applyPageCopyToPuck, clearSalesHandoff, peekSalesHandoff, type PageCopyHandoff } from '@/src/lib/smartsales/handoffs'

import type { Video } from './MediaChooser'
const SAMPLE_TOKENS = { firstname: 'Alex', lastname: 'Rivera', company: 'Brightline', role: 'Head of Growth' }
const CHIPS: { id: string; label: string; match: (id: string) => boolean }[] = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'saas', label: 'SaaS & outreach', match: (id) => /^puck-(starter|leadiq|lead|reach|mono|poster|enterprise|neon|pb-(pro|agency|enterprise|analytics|creator))$/.test(id) },
  { id: 'local', label: 'Local business', match: (id) => /^puck-(local|persona|spark|pb-(eats|auto|health|shop)|pa-(bistro|motors|local|spa|fitness)|pc-gym|pc-(grooming|drone)-short|pc-bees-short|pd-(grooming|drone|bees)-long|pd-restaurant)$/.test(id) },
  { id: 'real', label: 'Property & travel', match: (id) => /^puck-(pb-agent|pa-(estate|travel)|pc-realestate|realtor|dreamhome)$/.test(id) },
  { id: 'trades', label: 'Home services', match: (id) => /^puck-pc-(plumbing|pest|landscape|cleaning|moving|solar|roofing|hvac|detailing|(septic|radon|crawl|tub|pool)-(long|short))$|^puck-pd-(grease-long|backflow-long|septic-pumping|crawl-worker|crawl-neon)$|^puck-pc-(crawl-beforeafter|septic-elite)$/.test(id) },
  { id: 'care', label: 'Health, beauty & kids', match: (id) => /^puck-pc-(vet|vision|preschool)$/.test(id) || /^puck-pd-(dental|chiro|medspa|salon)$/.test(id) },
  { id: 'more', label: 'Other', match: (id) => /^puck-(pa-(business|learn|creative)|results|pc-insurance)$/.test(id) },
]

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])'

export default function LandingPagePickerModal({ video: initialVideo, onPick, onClose, openStudio, customers: given, preselect, website: initialWebsite, auditSeed, ownerId: ownerOverride }: {
  video: Video | null
  customers?: any[]
  preselect?: 'active' | 'all'
  /** Opens on "Create from website" with this address in the box (the person still presses Read my website). */
  website?: string
  /** Copy from a SmartReports audit (text only). It fills the chosen design's headline and adds text sections; the page is saved only when the person presses Save, as a draft. */
  auditSeed?: AuditPageSeed | null
  /** The signed-in owner's id. Normally read from Clerk; given only by the e2e harness, whose browser is signed out. */
  ownerId?: string | null
  onPick?: (p: PickedPage) => void
  onClose: () => void
  openStudio?: () => void
}) {
  // The video or picture going on the page: given by the studio, or chosen here (library, upload or link).
  const [video, setVideo] = useState<Video | null>(initialVideo)
  const [view, setView] = useState<'grid' | 'edit' | 'done' | 'site'>(initialWebsite ? 'site' : 'grid')
  // "Create from website": address + goal -> read the site -> owner reviews -> recommended designs
  const [siteUrl, setSiteUrl] = useState(initialWebsite || '')
  const [objective, setObjective] = useState('leads')
  const [siteStep, setSiteStep] = useState<'form' | 'review' | 'pick' | 'summary'>('form')
  const [catalog, setCatalog] = useState<CatalogSelections>({})   // which approved products / services go on the page, in what order (Task 06)
  const [pendingId, setPendingId] = useState('')   // the design chosen in the pick step, shown in the summary before the page is created
  const [resume, setResume] = useState<{ cfg: any; templateId: string; site: any } | null>(null)   // an edit in progress that the owner stepped back from
  const [siteProfile, setSiteProfile] = useState<any>(null)
  const [approvedSite, setApprovedSite] = useState<any>(null)
  const [siteTone, setSiteTone] = useState('')
  const [fromSource, setFromSource] = useState('website')   // Create from: website, brand-kit, product, service, offer, prospect
  const [reuseNote, setReuseNote] = useState('')   // set when the profile came from the owner's saved clients instead of a new read
  const [templateId, setTemplateId] = useState('')
  const [q, setQ] = useState('')
  const [chip, setChip] = useState('all')
  const [kind, setKind] = useState('all') // page type (video sales letter, product demonstration, service proposal...)
  const { user } = useUser()
  const ownerId = ownerOverride !== undefined ? ownerOverride : (user?.id || null)
  const [mode, setMode] = useState<DiscoveryScope>('deep')   // Quick / Deep / Complete: the page and picture budget of the read (discoveryModes.js)
  const discovery = useBusinessDiscovery({ ownerId })
  const [myTemplates, setMyTemplates] = useState<any[]>([])
  const accountLibrary = useLibrarySync(ownerId)   // templates saved on another device arrive here too (VP-039)
  useEffect(() => { try { setMyTemplates(ownerId ? createLibraryStore(window.localStorage, ownerId).read().templates : []) } catch { setMyTemplates([]) } }, [ownerId, accountLibrary.version])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [blocked, setBlocked] = useState<{ message: string }[]>([])   // critical problems the server found when it refused to publish
  const [saved, setSaved] = useState<PickedPage | null>(null)
  const [note, setNote] = useState('')
  const data = useRef<any>(null)
  const root = useRef<HTMLDivElement>(null)

  const { customers, activeId, loading } = useCustomers(given)
  const choice = useCustomerChoice(customers, activeId, preselect)
  // The page being edited: the design, with the chosen customer's brand written in when asked for.
  const [session, setSession] = useState<{ cfg: any; applied: string[]; plain: boolean; site: any; n: number; baseline: any; log: { slot: string; path: string; old: string; next: string; from: string }[]; salesCopy?: { copy: PageCopyHandoff; applied: string[] } | null } | null>(null)
  const template = useMemo(() => TEMPLATES.find((t: any) => t.id === templateId), [templateId])
  const kindOf = useMemo(() => new Map((TEMPLATES as any[]).map((t) => [t.id, categorizeTemplate(t) as string])), [])
  const kindCount = useMemo(() => { const n: Record<string, number> = {}; kindOf.forEach((k) => { n[k] = (n[k] || 0) + 1 }); return n }, [kindOf])
  const list = useMemo(() => {
    const m = CHIPS.find((c) => c.id === chip) || CHIPS[0]
    const s = q.trim().toLowerCase()
    return (TEMPLATES as any[]).filter((t) => m.match(t.id) && (kind === 'all' || kindOf.get(t.id) === kind) && (!s || `${t.name} ${t.description}`.toLowerCase().includes(s)))
  }, [q, chip, kind, kindOf])

  const pageRow = useMemo(() => ({ id: 'preview', title: video?.title || '', video_url: video?.url || '', poster_url: video?.posterUrl || null }), [video])
  // Each answer of the same read (cached copy, partial result, finished job) replaces the profile but keeps what the owner already ticked.
  // Only ever for the SAME website: an answer for another business replaces the profile, so one business's ticks and edits can never land on another.
  useEffect(() => { if (discovery.profile) setSiteProfile((prev: any) => (prev && prev.website === discovery.profile.website ? mergeOwnerDecisions(prev, discovery.profile) : discovery.profile)) }, [discovery.profile])
  // The owner's unsaved edits of the reviewed profile survive a reload (IndexedDB, this user only; cleared when the page is saved or they sign out).
  useEffect(() => { if (siteProfile && siteStep === 'review' && view === 'site') discovery.remember(siteProfile) }, [siteProfile]) // eslint-disable-line react-hooks/exhaustive-deps
  // The recommendation (VP-014): approved facts only, the owner's goal and tone, and whether a video is already chosen. Deterministic; no AI call.
  const rec = useMemo(() => (approvedSite ? recommendDesigns(approvedSite, TEMPLATES as any[], { objective, tone: siteTone, videoPicked: !!video }) : null), [approvedSite, objective, siteTone, video])
  const summary = useMemo(() => (approvedSite && pendingId ? previewCreation(approvedSite, pendingId, { tone: siteTone, title: video?.title || '', catalog }) : null), [approvedSite, pendingId, siteTone, video?.title, catalog])
  const catalogOv = useMemo(() => { const t: any = pendingId ? (TEMPLATES as any[]).find((x) => x.id === pendingId) : null; return approvedSite && t ? catalogOverview(approvedSite, t.puckData, catalog, { prefer: { locationId: approvedSite?.locationId } }) : [] }, [approvedSite, pendingId, catalog])
  const startSite = () => {
    const w = normalizeWebsite(siteUrl)
    if (!w.ok) { setError(w.error); return }
    if (discovery.busy) return   // one read at a time: pressing Start again never starts a second one
    setError(''); setReuseNote(''); setSiteProfile(null); setApprovedSite(null); setPendingId(''); setResume(null); setSiteTone(''); setCatalog({}); setSiteStep('review'); void discovery.start(w.url, mode)
  }
  const closeSite = () => { if (discovery.busy) void discovery.cancel(); setSiteStep('form'); setView('grid'); setError('') }
  // Closing the window stops a read that is still running (on the server too); a reload instead keeps the job reference for "Resume".
  // Unsaved edits are never thrown away silently: leaving the editor with changes asks first.
  const dirty = () => view === 'edit' && !!session && !!data.current && JSON.stringify(data.current) !== JSON.stringify(session.baseline)   // changed since the design was opened
  const closeAll = () => {
    if (dirty() && !window.confirm('This page has changes that are not saved yet. Close and lose them?')) return
    if (discovery.busy) void discovery.cancel(); discovery.forget(); onClose()
  }
  // Back from the editor keeps the edit: with a website page it returns to the designs and offers "Continue editing".
  const backFromEdit = () => {
    if (session?.site) { setResume({ cfg: { ...session.cfg, puck: data.current || session.cfg.puck }, templateId, site: session.site }); setView('site'); setSiteStep('pick') } else setView('grid')
  }
  const resumeRead = () => {
    const r = discovery.recovered; if (!r) return
    setSiteUrl(r.website); setApprovedSite(null); setPendingId(''); setResume(null); setSiteTone(''); setSiteProfile(null); setError(''); setReuseNote(''); setMode((['quick', 'deep', 'complete_profile'].includes(r.mode) ? r.mode : 'deep') as DiscoveryScope)
    setView('site'); setSiteStep('review'); void discovery.resume()
  }
  const initial = session?.cfg ?? null
  const one = choice.selected.length === 1 ? choice.selected[0] : null
  const previewTokens = choice.selected.length ? customerTokens(choice.selected[0]) : SAMPLE_TOKENS

  // Esc closes (or goes back); Tab stays inside the dialog; background does not scroll.
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); if (view === 'site' && !busy) { if (siteStep === 'summary') setSiteStep('pick'); else closeSite() } else if (view === 'edit' && !busy) backFromEdit(); else closeAll(); return }
      if (e.key !== 'Tab' || !root.current) return
      const nodes = Array.from(root.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null)
      if (!nodes.length) return
      const first = nodes[0], last = nodes[nodes.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey, true)
    root.current?.focus()
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey, true) }
  }, [view, busy, onClose, discovery.busy, siteStep, session, templateId]) // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (id: string, plain = false, site: any = null) => {
    if (!video) { setError('Choose a video or picture first (above the designs).'); return }
    const t = (TEMPLATES as any[]).find((x) => x.id === id)
    const withBrand = !!one && choice.brand && !plain
    const withImage = !!one && choice.image && !plain // the picture option works even with the brand option off
    let cfg = defaultConfig(id, { title: video?.title || '', ...(withBrand ? { brand: brandForConfig(one) } : {}) })
    let applied: string[] = []
    if (withBrand || withImage) { const r = applyCustomerToPuck(cfg.puck, one, { useImage: choice.image, brand: withBrand }); cfg = { ...cfg, puck: r.data }; applied = r.applied }
    if (one && !plain && (choice.confirmed.testimonials.length || choice.confirmed.hours)) {
      const r = applyConfirmedFacts(cfg.puck, choice.confirmed); cfg = { ...cfg, puck: r.data }; applied = [...applied, ...r.applied]
    }
    if (site && !plain) cfg = (applySiteProfile as any)(cfg, site, siteTone, { catalog })
    // "Use as Video Pages copy" from SmartSales AI: the customer's own approved pitch fills the hero's text (the Puck editor still edits everything).
    const salesCopy = peekSalesHandoff('page-copy')
    let salesApplied: { copy: PageCopyHandoff; applied: string[] } | null = null
    if (salesCopy && cfg.puck) { const r = applyPageCopyToPuck(cfg.puck, salesCopy); if (r.applied.length) { cfg = { ...cfg, puck: r.data }; salesApplied = { copy: salesCopy, applied: r.applied } } }
    // A SmartReports audit's copy (text only, labelled found vs recommended). It goes into the same design the person chose; nothing is saved until they press Save.
    let auditApplied: string[] = []
    if (auditSeed && !plain && cfg.puck) {
      const r = applyAuditSeedToPuck(cfg.puck, auditSeed)
      if (r.applied.length) { cfg = { ...cfg, puck: r.data, ...(auditSeed.accent ? { theme: { ...cfg.theme, accent: auditSeed.accent } } : {}) }; auditApplied = r.applied; applied = [...applied, ...r.applied.map((x) => `audit ${x}`)] }
    }
    void auditApplied
    data.current = cfg.puck || t?.puckData
    setSession((prev) => ({ cfg, applied, plain, site, n: (prev?.n || 0) + 1, baseline: cfg.puck, log: [], salesCopy: salesApplied }))
    setResume(null); setTemplateId(id); setError(''); setView('edit')
  }

  const chooseMine = (t: any) => {
    if (!video) { setError('Choose a video or picture first (above the designs).'); return }
    const cfg = templateToDraftConfig(t, { sanitize: sanitizeConfig })
    if (!cfg) { setError('That template could not be opened'); return }
    data.current = cfg.puck
    setSession((prev) => ({ cfg, applied: [], plain: true, site: null, n: (prev?.n || 0) + 1, baseline: cfg.puck, log: [] }))
    setTemplateId(cfg.template || 'clean'); setError(''); setView('edit')
  }

  // VP-015: headline ideas for the page's existing text boxes (approved facts only). Applied as one reviewable, undoable change; typed text asks first.
  const headlines = useMemo(() => (session?.site ? headlineCandidates(session.site, session.cfg.puck, { objective, prefer: { locationId: session.site?.locationId } }) : null), [session?.n, session?.site, objective]) // eslint-disable-line react-hooks/exhaustive-deps
  const applyHead = (slot: string, text: string, from: string) => {
    if (!session) return
    const cur = data.current || session.cfg.puck
    const last = [...session.log].reverse().find((c) => c.slot === slot)
    const cand = { text, from, formula: 'edited' }
    let r = applyHeadline(cur, slot, cand, { baseline: session.baseline, lastApplied: last?.next || '' })
    if (!r.applied && r.reason === 'typed') {
      if (!window.confirm(`You typed the current text. Replace it?\n\nNow: "${r.change?.old}"\nNew: "${text}"`)) return
      r = applyHeadline(cur, slot, cand, { baseline: session.baseline, lastApplied: last?.next || '', confirmed: true })
    }
    if (!r.applied || !r.change) { setError('That text box is no longer on the page.'); return }
    setError(''); data.current = r.data
    const change = r.change
    setSession((prev) => (prev ? { ...prev, cfg: { ...prev.cfg, puck: r.data }, n: prev.n + 1, log: [...prev.log, change] } : prev))
  }
  const undoHead = () => {
    if (!session || !session.log.length) return
    const last = session.log[session.log.length - 1]
    const u = undoHeadline(data.current || session.cfg.puck, last)
    if (!u.restored) { setError('You changed that text after applying the idea, so it was left as it is.'); setSession((prev) => (prev ? { ...prev, log: prev.log.slice(0, -1) } : prev)); return }
    setError(''); data.current = u.data
    setSession((prev) => (prev ? { ...prev, cfg: { ...prev.cfg, puck: u.data }, n: prev.n + 1, log: prev.log.slice(0, -1) } : prev))
  }

  const save = async () => {
    if (!video || !initial) return
    setBusy('Saving…'); setError(''); setBlocked([])
    try {
      const puck = sanitizePuck(data.current) || initial.puck
      const page = await createPage({ title: video.title, videoUrl: video.url, posterUrl: video.posterUrl, source: video.source, config: { ...initial, puck, ...(initial.businessProfile ? { publish: { ...(initial.publish || {}), samplesOk: false } } : {}), ...(initial.businessProfile && session?.site ? { businessProfile: { ...initial.businessProfile, featured: session.site.featured } } : {}) } })   // the featured item/video chosen while editing is kept with the page's profile
      // one personal link per chosen customer (their own name, company and city on the page)
      const rows = choice.selected.map(toContactFields).filter(Boolean).map((fields: any) => ({ fields }))
      let contacts: any[] = []; let contactError = ''
      if (rows.length) { try { contacts = await addContacts(page.id, rows) } catch (err) { contactError = err instanceof Error ? err.message : 'Could not make the personal links' } }
      const picked: PickedPage = { id: page.id, url: pageUrl(page.id, typeof window !== 'undefined' ? window.location.origin : ''), published: !!page.published, page, contacts, contactError }
      clearSalesHandoff('page-copy') // used: a later page never picks up the same copy by accident
      setSaved(picked); setView('done'); onPick?.(picked); discovery.forget()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the page')
    } finally { setBusy('') }
  }

  const publish = async () => {
    if (!saved) return
    const tpl: any = template
    const samples = tpl ? sampleSections(saved.page.config?.puck, tpl.puckData, tpl.sampleTypes || []) : []
    if (samples.length && !window.confirm(`${samples.length} section${samples.length === 1 ? ' still uses' : 's still use'} sample content (made-up names, numbers or quotes). Publish anyway?`)) return
    setBusy('Publishing…'); setError(''); setBlocked([])
    try {
      const ack = samples.length > 0   // the owner confirmed above: the choice is saved with the page, otherwise the publish gate refuses sample content on a page made from a profile
      const page = await updatePage(saved.id, ack ? { published: true, config: { ...saved.page.config, publish: { ...(saved.page.config?.publish || {}), samplesOk: true } } } : { published: true })
      const next = { ...saved, published: !!page.published, page }
      setSaved(next); onPick?.(next)
      try { await navigator.clipboard.writeText(next.url); setNote('Link copied') } catch { setNote('Published') }
    } catch (err) {
      const e = publishErrorFor(err)
      if (e.field === 'quality') { setBlocked(e.issues); setError('This page cannot be published yet. It stays a draft. Open it in My pages and fix:') } else setError(e.message || 'Could not publish')
    } finally { setBusy('') }
  }

  const copy = useCallback(async () => {
    if (!saved) return
    try { await navigator.clipboard.writeText(saved.url); setNote('Link copied') } catch { setNote('Copy failed') }
  }, [saved])

  const body = (
    <div data-landing-picker className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-xl flex items-center justify-center p-2 md:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget && view !== 'edit' && view !== 'site') closeAll() }}>
      <div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Landing pages" className="w-full max-w-7xl h-full max-h-[94vh] flex flex-col rounded-2xl border border-white/10 bg-panel-bg overflow-hidden focus:outline-none">
        <div className="flex items-center gap-3 px-4 md:px-6 py-3 border-b border-white/5">
          {view === 'edit' ? <button type="button" data-back-from-edit className={ui.ghost} onClick={backFromEdit} disabled={!!busy}><ArrowLeft size={14} /> {session?.site ? 'Back to designs' : 'All pages'}</button> : null}
          {view === 'site' ? <button type="button" className={ui.ghost} onClick={() => { if (siteStep === 'summary') setSiteStep('pick'); else closeSite() }}><ArrowLeft size={14} /> {siteStep === 'summary' ? 'Back to designs' : 'All pages'}</button> : null}
          <h2 className="text-sm font-black text-white uppercase tracking-widest">{view === 'done' ? 'Page saved' : view === 'site' ? 'Create from website' : view === 'edit' ? template?.name : 'Choose a landing page'}</h2>
          <div className="flex-1" />
          {view === 'grid' ? <button type="button" data-from-website-button className={ui.ghost} onClick={() => { setError(''); setSiteStep('form'); setView('site') }}><Globe size={14} /> Create from website</button> : null}
          {view === 'grid' && openStudio ? <button type="button" data-my-pages-button className={ui.ghost} onClick={() => { closeAll(); openStudio() }}>My pages</button> : null}
          {view === 'edit' ? <button type="button" className={ui.primary} disabled={!!busy || !video} onClick={() => void save()}>{busy || 'Save as my page'}</button> : null}
          <button type="button" aria-label="Close" className={ui.ghost} onClick={closeAll}><X size={14} /></button>
        </div>
        {error ? <div className="px-4 md:px-6 pt-3"><div className={ui.error} role="alert">{error}{blocked.length ? <ul className="mt-1 list-disc pl-5" data-testid="publish-blocked-issues">{blocked.map((i, n) => <li key={n}>{i.message}</li>)}</ul> : null}</div></div> : null}

        {discovery.recovered && (view === 'grid' || (view === 'site' && siteStep === 'form')) ? (
          <div className="px-4 md:px-6 pt-3">
            <RecoveredReadBanner recovered={discovery.recovered} onResume={resumeRead} onDiscard={() => discovery.forget()} />
          </div>
        ) : null}

        {view === 'grid' ? (
          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 md:p-6">
            {auditSeed ? (
              <p data-audit-seed className={`${ui.panel} mb-4 text-xs text-white/70`}>
                Copy from your SmartReports audit is ready: it will fill the headline and add {auditSeed.sections.length} text section{auditSeed.sections.length === 1 ? '' : 's'} to the design you choose. Add your own video or picture below, pick a design, and edit anything. Nothing is saved or published until you press Save, and Save makes a draft.
              </p>
            ) : null}
            {video ? (
              <div data-picked-media className={`${ui.panel} flex items-center gap-4 mb-4`}>
                {/\.(png|jpe?g|webp|gif|avif)$/i.test(video.url.split('?')[0])
                  ? <img src={video.url} alt="" className="h-14 w-24 rounded-lg bg-black object-cover" />
                  : <video src={video.url} className="h-14 w-24 rounded-lg bg-black object-cover" muted preload="metadata" />}
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-white/40">On the page</div>
                  <div className="text-sm font-bold text-white truncate">{video.title}</div>
                </div>
                <button type="button" className={ui.ghost} onClick={() => setVideo(null)}>Change</button>
              </div>
            ) : <MediaChooser profileImages={approvedProfileImages(approvedSite || siteProfile)} profileVideos={approvedProfileVideos(approvedSite)} onPick={(v) => { setVideo(v); setError('') }} />}
            <CustomerPanel customers={customers} loading={loading} choice={choice} />
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <label className="relative flex-1 min-w-[12rem] max-w-sm">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50" />
                <input className={`${ui.input} pl-9`} placeholder="Search designs" aria-label="Search designs" value={q} onChange={(e) => setQ(e.target.value)} />
              </label>
              <select className={`${ui.input.replace('w-full ', '')} w-auto pr-8`} aria-label="Page type" value={kind} disabled={chip === 'mine'} onChange={(e) => setKind(e.target.value)}>
                <option value="all">All page types</option>
                {(DESIGN_CATEGORIES as readonly { id: string; label: string }[]).filter((c) => kindCount[c.id]).map((c) => <option key={c.id} value={c.id}>{`${c.label} (${kindCount[c.id]})`}</option>)}
              </select>
              {[...CHIPS, ...(myTemplates.length ? [{ id: 'mine', label: 'My templates' }] : [])].map((c) => <button key={c.id} type="button" aria-pressed={chip === c.id} className={ui.pill(chip === c.id).replace('flex-1 ', 'px-3 ')} onClick={() => setChip(c.id)}>{c.label}</button>)}
            </div>
            {video ? <p className="text-xs text-white/40 mb-4">Click a design to see the full page with your video in it, edit every word, then save.</p> : null}
            {chip === 'mine' ? <MyTemplates templates={myTemplates} disabled={loading} onChoose={chooseMine} /> : (
            <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {list.map((t: any) => (
                <button key={t.id} type="button" disabled={loading} onClick={() => choose(t.id)} className={`${ui.card} text-left hover:border-primary/50 transition-colors`}>
                  <div className="mb-2"><DesignPreview data={t.puckData} label={t.name} /></div>
                  <div className="text-xs font-bold text-white leading-tight">{t.name}</div>
                  <div className="text-[10px] text-white/40 mt-1 line-clamp-2">{t.description}</div>
                </button>
              ))}
              {!list.length ? <div className="text-xs text-white/40 col-span-full">No designs match.</div> : null}
            </div>)}
          </div>
        ) : view === 'site' ? (
          <div data-from-website className="flex-1 min-h-0 w-full overflow-y-auto custom-scrollbar p-4 md:p-6 grid gap-4 content-start max-w-4xl mx-auto">
            {siteStep === 'form' ? (
              <>
              <div role="group" aria-label="Create from" data-create-from-choices className="flex flex-wrap gap-2">
                {(SOURCES as readonly { id: string; label: string }[]).map((s) => <button key={s.id} type="button" aria-pressed={fromSource === s.id} className={ui.pill(fromSource === s.id).replace('flex-1 ', 'px-3 ')} onClick={() => { setError(''); setFromSource(s.id) }}>{s.label}</button>)}
              </div>
              {fromSource !== 'website' ? <CreateFromPanel source={fromSource} ownerId={ownerId} onReady={(p, note, goal) => { discovery.cancel(); setError(''); setApprovedSite(null); setSiteTone(''); setSiteProfile(p); setReuseNote(note); setObjective(resolveObjective(goal)); setSiteStep('review') }} /> : null}
              <form className="grid gap-3 max-w-xl" hidden={fromSource !== 'website'} onSubmit={(e) => { e.preventDefault(); startSite() }}>
                <p className="text-xs text-white/50">Enter your business website. We read the public pages, show you what we found, and add only what you approve.</p>
                <label className="grid gap-1"><span className={ui.label}>Website</span>
                  <input className={ui.input} inputMode="url" autoComplete="url" placeholder="yourbusiness.com" value={siteUrl} onChange={(e) => setSiteUrl(e.target.value)} />
                </label>
                <label className="grid gap-1"><span className={ui.label}>What should the page do?</span>
                  <select className={ui.input} value={objective} onChange={(e) => setObjective(e.target.value)}>
                    {OBJECTIVE_KEYS.map((k: string) => <option key={k} value={k}>{objectiveLabel(k)}</option>)}
                  </select>
                </label>
                <DiscoveryModePicker value={mode} onChange={setMode} disabled={discovery.busy} />
                <SavedProfileOffer website={siteUrl} ownerId={ownerId} onUse={(p, _kit, note) => { discovery.cancel(); setError(''); setApprovedSite(null); setPendingId(''); setResume(null); setSiteTone(''); setSiteProfile(p); setReuseNote(note); setSiteStep('review') }} />
                <div><button type="submit" className={ui.primary} disabled={!siteUrl.trim() || discovery.busy}>Read my website</button></div>
              </form>
              </>
            ) : siteStep === 'review' ? (
              <div className="grid gap-4">
                <DiscoveryStatus d={discovery} assetsShown={siteProfile?.assets?.length} onCancel={() => void discovery.cancel()} onRetry={() => void discovery.retry()} />
                {!discovery.busy ? (
                  <details data-read-again className={ui.panel}>
                    <summary className={ui.summary}>Read again, or read a different website</summary>
                    <div className="grid gap-3 mt-3">
                      <DiscoveryModePicker value={mode} onChange={setMode} />
                      <div className="flex flex-wrap gap-2">
                        <button type="button" data-read-deeper className={ui.ghost} disabled={!siteProfile?.website} onClick={() => { if (siteProfile?.website) void discovery.start(siteProfile.website, mode) }}>Read this website with the chosen depth</button>
                        <button type="button" data-other-site className={ui.ghost} onClick={() => setSiteStep('form')}>Use a different website</button>
                      </div>
                    </div>
                  </details>
                ) : null}
                {discovery.phase === 'failed' && !siteProfile ? <div><button type="button" className={ui.ghost} onClick={() => setSiteStep('form')}>Try another address</button></div> : null}
                {reuseNote && discovery.status === 'idle' ? <div role="status" data-reused-profile className="text-xs text-white/70">{reuseNote}</div> : null}
                {siteProfile && (discovery.phase !== 'failed' || discovery.result?.kind === 'partial') ? (
                  <BusinessProfileReview profile={siteProfile} onChange={setSiteProfile} busy={discovery.busy} approveLabel={discovery.result?.kind === 'partial' ? 'Approve this partial result and see designs' : 'Approve and see designs'} onApprove={(p) => { setApprovedSite(p); setPendingId(''); setCatalog({}); setSiteStep('pick') }} />
                ) : null}
              </div>
            ) : siteStep === 'pick' ? (
              <div className="grid gap-4">
                <p className="text-xs text-white/50">Best fits for {approvedSite?.business?.name?.value || 'your business'}, ranked from your approved details only. You see what will be filled before the page is created, and you can pick any other design.</p>
                {resume ? (
                  <div data-resume-edit className={`${ui.panel} flex flex-wrap items-center gap-3`}>
                    <span className="text-xs text-white/70">You have an edit in progress ({(TEMPLATES as any[]).find((t) => t.id === resume.templateId)?.name || 'your page'}). Nothing was lost.</span>
                    <button type="button" className={ui.ghost} onClick={() => { data.current = resume.cfg.puck; setSession((prev) => ({ cfg: resume.cfg, applied: [], plain: false, site: resume.site, n: (prev?.n || 0) + 1, baseline: prev?.baseline ?? resume.cfg.puck, log: prev?.log || [] })); setTemplateId(resume.templateId); setView('edit') }}>Continue editing</button>
                  </div>
                ) : null}
                <LogoVariants profile={approvedSite} onProfile={(next) => { setApprovedSite(next); setSiteProfile((prev: any) => mergeLogoEdits(prev, next)) }} />
                <div className="flex flex-wrap gap-3">
                  <div data-site-tone className={`${ui.panel} max-w-md`}><ToneField profile={approvedSite} value={siteTone} onChange={setSiteTone} /></div>
                  <label className={`${ui.panel} grid gap-1 max-w-xs`}><span className={ui.label}>What should the page do?</span>
                    <select data-pick-objective className={ui.input} value={objective} onChange={(e) => setObjective(e.target.value)}>
                      {OBJECTIVE_KEYS.map((k: string) => <option key={k} value={k}>{objectiveLabel(k)}</option>)}
                    </select>
                  </label>
                </div>
                {!video ? <MediaChooser profileImages={approvedProfileImages(approvedSite || siteProfile)} profileVideos={approvedProfileVideos(approvedSite)} onPick={(v) => { setVideo(v); setError('') }} /> : <p data-picked-video className="text-xs text-white/40">On the page: {video.title} <button type="button" className="underline text-white/70" onClick={() => setVideo(null)}>Change</button></p>}
                {rec ? <RecommendedDesigns rec={rec as any} templates={TEMPLATES as any[]} disabled={loading} onChoose={(id) => { setPendingId(id); setError(''); setSiteStep('summary') }} /> : null}
                <div className="flex gap-2">
                  <button type="button" className={ui.ghost} onClick={() => setSiteStep('review')}>Back to review</button>
                  <button type="button" className={ui.ghost} onClick={() => setView('grid')}>Browse all designs</button>
                </div>
              </div>
            ) : (
              <CreationSummary summary={summary} designName={summary?.template?.name || 'the design'} hasVideo={!!video} busy={loading} onCreate={() => choose(pendingId, false, approvedSite)} onBack={() => setSiteStep('pick')}>
                <CatalogPicker overview={catalogOv} onChange={(k, s) => setCatalog((p) => ({ ...p, [k]: s }))} />
                <LogoVariants profile={approvedSite} onProfile={(next) => { setApprovedSite(next); setSiteProfile((prev: any) => mergeLogoEdits(prev, next)) }} />
                {!video ? <MediaChooser profileImages={approvedProfileImages(approvedSite || siteProfile)} profileVideos={approvedProfileVideos(approvedSite)} onPick={(v) => { setVideo(v); setError('') }} /> : <p data-picked-video className="text-xs text-white/40">On the page: {video.title} <button type="button" className="underline text-white/70" onClick={() => setVideo(null)}>Change</button></p>}
              </CreationSummary>
            )}
          </div>
        ) : view === 'edit' && initial ? (
          <div className="flex-1 min-h-0 p-3 md:p-4 flex flex-col gap-2">
            <p className="text-xs text-white/40">Click any text to edit it. Use the left panel to add, remove or reorder sections.</p>
            {session?.salesCopy ? (
              <p data-smartsales-copy-note className="text-xs text-white/70">
                From your SmartSales AI pitch for {session.salesCopy.copy.businessName}: {session.salesCopy.applied.join(', ')} filled in.{' '}
                {session.salesCopy.copy.provenance.assumed.length
                  ? <span className="text-amber-300">The wording is a draft. It states no fact about the business; the industry points it is based on are assumptions, so check them before you publish.</span>
                  : <span>It states no fact about the business.</span>}
              </p>
            ) : null}
            {choice.selected.length ? (
              <p data-personalized-note className="text-xs text-primary flex flex-wrap items-center gap-2">
                <span>
                  {session && !session.plain && one && (choice.brand || choice.image)
                    ? `Personalized for ${one.label}${session.applied.length ? `: ${session.applied.join(', ')} filled in` : ''}. Previewing as ${choice.selected[0].label}.`
                    : one ? `Plain design. Previewing as ${one.label}.` : `${choice.selected.length} personal links will be made when you save. Previewing as ${choice.selected[0].label}.`}
                </span>
                {session && !session.plain && one && (choice.brand || choice.image) ? <button type="button" className="underline text-white" onClick={() => choose(templateId, true, session?.site)}>Use the plain design</button> : null}
              </p>
            ) : null}
            {session?.site && headlines ? <HeadlinePanel result={headlines} puck={data.current || session.cfg.puck} baseline={session.baseline} log={session.log} onApply={applyHead} onUndo={undoHead} /> : null}
            {session?.site ? <SectionsPanel profile={session.site} onProfile={(site) => setSession((prev) => (prev ? { ...prev, site } : prev))} baseline={session.baseline} objective={objective} prefer={{ locationId: session.site?.locationId }}
              getDoc={() => ({ puck: data.current || session.cfg.puck, publish: session.cfg.publish || {} })}
              setDoc={(d) => { data.current = d.puck; setSession((prev) => (prev ? { ...prev, cfg: { ...prev.cfg, puck: d.puck, ...(d.publish ? { publish: d.publish } : {}) }, n: prev.n + 1 } : prev)) }} /> : null}
            <div className="hb-puck flex-1 min-h-0 rounded-2xl border border-white/10 overflow-hidden">
              <ProfileImagesContext.Provider value={approvedProfileImages(approvedSite || siteProfile)}><ProfileVideosContext.Provider value={approvedProfileVideos(approvedSite)}><PageContext.Provider value={{ page: pageRow, tokens: previewTokens, handlers: {}, preview: true }}>
                <Puck key={session?.n} config={puckConfig as any} data={initial.puck} onChange={(d) => { const n = sanitizePuck(d); if (n) data.current = n }} onPublish={() => void save()} />
              </PageContext.Provider></ProfileVideosContext.Provider></ProfileImagesContext.Provider>
            </div>
          </div>
        ) : saved ? (
          <div className="flex-1 overflow-y-auto p-6 flex flex-col items-start gap-4 max-w-2xl">
            <div className={ui.ok}>Saved to Video Pages with your video attached{saved.published ? ' and published.' : ' as a draft.'}</div>
            <div className={`${ui.panel} w-full break-all text-xs text-white/70`}>{saved.url}</div>
            {saved.contactError ? <div className="text-sm text-amber-300">The page is saved, but the personal links were not made: {saved.contactError}. Add them from Video Pages &gt; Personal links.</div> : null}
            {saved.contacts?.length ? (
              <div data-personal-links className={`${ui.panel} w-full grid gap-1 text-xs`}>
                <div className="text-white/80">{saved.contacts.length} personal link{saved.contacts.length === 1 ? '' : 's'} (they work once the page is published)</div>
                {saved.contacts.slice(0, 4).map((c: any) => <div key={c.id} className="break-all text-white/50">{[c.fields?.firstname, c.fields?.lastname].filter(Boolean).join(' ') || c.fields?.company || 'Contact'}: {personalUrl(saved.id, c.id, typeof window !== 'undefined' ? window.location.origin : '')}</div>)}
                {saved.contacts.length > 4 ? <div className="text-white/40">and {saved.contacts.length - 4} more</div> : null}
                <button type="button" className={`${ui.ghost} justify-self-start`} onClick={async () => { try { await navigator.clipboard.writeText(exportLinksCsv(saved.contacts, saved.id, window.location.origin)); setNote('Links copied') } catch { setNote('Copy failed') } }}>Copy all links (CSV)</button>
              </div>
            ) : null}
            {note ? <div className="text-xs text-primary font-bold">{note}</div> : null}
            <div className="flex flex-wrap gap-2">
              {saved.published ? <button type="button" className={ui.ghost} onClick={() => void copy()}><Copy size={14} /> Copy link</button> : <button type="button" className={ui.primary} disabled={!!busy} onClick={() => void publish()}>{busy || 'Publish and copy link'}</button>}
              {saved.published ? <a className={ui.ghost} href={pageUrl(saved.id, '')} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Open</a> : null}
              {openStudio ? <button type="button" className={ui.ghost} onClick={() => { onClose(); openStudio() }}>Open in Video Pages</button> : null}
              <button type="button" className={ui.ghost} onClick={onClose}>Done</button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
  return typeof document === 'undefined' ? null : createPortal(body, document.body)
}
