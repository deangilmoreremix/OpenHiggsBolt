'use client'
/**
 * Video Outreach. Everyone can open the studio and look around (a read-only sample); only buyers get the working
 * studio, which is the full remix-new-editor Video Outreach app (apps/video-outreach, built by
 * `npm run build:video-outreach` into public/video-outreach-app) in the OpenHiggsBolt colours.
 *
 * It runs in a same-origin iframe: the app brings its own Tailwind 4 reset, and the iframe keeps that away from this
 * page. The iframe reads the signed-in Clerk session from this window (see apps/video-outreach/index.html).
 * The API routes enforce the purchase too, so this screen is not the security boundary.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import VideoOutreachPreview from './VideoOutreachPreview'
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider'
import { outreachBusinessesFor, outreachContextFor } from '@/src/lib/outreach/profileContext'
import { sharedPayloadFor } from '@/src/shared/profileBridge/savedProfileStore'
import { pullSavedClients } from '@/src/shared/profileBridge/profileServerSync'
import { installPersonalPageHooks } from '@/src/lib/outreach/personalPageHost'
import { installPublishHook } from '@/src/lib/outreach/personalPagePublish'
import { installOutreachModalHooks, createModalGate, cleanPickedPage, cleanPersonalizationOutput, type OpenVideoPagesRequest, type PickedVideoPage, type OpenPersonalizationRequest, type PersonalizationOutput } from '@/src/lib/outreach/hostModals'
import { useLandingPagePicker } from '@/src/apps/video-pages/LandingPagePicker'
import { useStudioPersonalize } from '@/src/shared/personalization/studioEntry'
import { getPage, createPage, updatePage, revokeContactLink, restoreContactLink, addContacts, setContactVariant, removeContact, fetchPageInteractionsResult } from '@/src/lib/landingPages/api.js'

// Loaded only when "Edit page" is used (the Puck editor is large).
const PageEditor = dynamic(() => import('@/src/apps/video-pages/PageEditor'), { ssr: false })

export const VIDEO_OUTREACH_APP_URL = '/video-outreach-app/index.html'

export function VideoOutreachFrame({ userId }: { userId: string }) {
  // The studio asks the host whether this user may use it (it has no entitlement of its own here).
  useEffect(() => {
    ;(window as unknown as { __ovHasVideoOutreach?: boolean }).__ovHasVideoOutreach = true
    return () => { delete (window as unknown as { __ovHasVideoOutreach?: boolean }).__ovHasVideoOutreach }
  }, [])
  const [pulled, setPulled] = useState(0)
  // A business saved on another device lives on the account; Video Pages pulls it when it opens, so the studio does the same, once, so a prospect
  // whose website matches a saved business shows its shared profile here without opening Video Pages first. Best effort: offline changes nothing.
  useEffect(() => {
    let live = true
    void pullSavedClients(userId).then((r) => { if (live && r.changed) setPulled((n) => n + 1) })
    return () => { live = false }
  }, [userId])
  // The saved business profiles of THIS user (read once, never re-read from the website), for the studio to start a campaign from.
  // Read-only getters: they return plain data, never a handle to storage, and only for the signed-in user.
  // `pulled` is bumped when the account pull changed this device's list, so the cached list below is read again.
  const businesses = useMemo(() => outreachBusinessesFor(userId), [userId, pulled])
  useEffect(() => {
    const w = window as unknown as { __ovSavedBusinesses?: () => unknown; __ovSavedBusiness?: (website: string) => unknown; __ovSharedProfile?: (website: string) => unknown }
    w.__ovSavedBusinesses = () => outreachBusinessesFor(userId)
    w.__ovSavedBusiness = (website: string) => outreachContextFor(userId, String(website || ''))
    // The shared Video Pages profile of one business (approved, rights-cleared items only; this owner's saves only). Null when there is none.
    w.__ovSharedProfile = (website: string) => sharedPayloadFor(userId, String(website || ''))
    return () => { delete w.__ovSavedBusinesses; delete w.__ovSavedBusiness; delete w.__ovSharedProfile }
  }, [userId])
  // "Create personal page" and the page visit events: the studio has no landing-page builder, so it asks this window, which uses the existing
  // Video Pages client. Pages are created unpublished; nothing here publishes or sends.
  useEffect(() => installPersonalPageHooks(window, { getPage, createPage, addContacts, setContactVariant, removeContact }, fetchPageInteractionsResult), [])
  // The review table's Publish button (a person ticks the pages and confirms): the one place the studio can ask for a page to go live.
  useEffect(() => installPublishHook(window, { updatePage, revokeContactLink, restoreContactLink }), [])

  // The completed host windows the studio must not copy: Video Pages (Puck picker and editor), the Personalization Modal and My pages.
  // They are the same providers every other studio uses (components/StandaloneShell.js), so there is no second modal, entitlement path or login.
  const picker = useLandingPagePicker()
  const personalize = useStudioPersonalize()
  const live = useRef({ picker, personalize })
  live.current = { picker, personalize }
  // "Edit page": the page already saved for this campaign opens in the Video Pages (Puck) editor, in front of the studio. Going back returns it.
  const [editing, setEditing] = useState<any | null>(null)
  const [editError, setEditError] = useState('')
  const editSettle = useRef<((r: PickedVideoPage | null) => void) | null>(null)
  const run = useRef<{ sawOpen: boolean; output: PersonalizationOutput | null; settle: ((r: PersonalizationOutput | null) => void) | null }>({ sawOpen: false, output: null, settle: null })
  useEffect(() => {
    const origin = window.location.origin
    const pages = createModalGate<OpenVideoPagesRequest, PickedVideoPage>((req, settle) => {
      if (req.edit && req.masterPageId) {
        setEditError('')
        getPage(req.masterPageId).then((page: any) => { editSettle.current = settle; setEditing(page) }).catch((err: unknown) => {
          setEditError(`That page could not be opened: ${err instanceof Error ? err.message : 'try again'}`); settle(null)
        })
        return
      }
      let picked: PickedVideoPage | null = null
      live.current.picker.open({
        video: req.video ? { url: req.video.url, name: req.video.title, thumbnail_url: req.video.posterUrl, kind: req.video.kind, studio: req.video.studio } : null,
        customers: req.customers,
        preselect: 'active',
        onPick: (p) => { picked = cleanPickedPage(p, origin) },
        onClose: () => settle(picked),
      })
    }, () => {})
    const people = createModalGate<OpenPersonalizationRequest, PersonalizationOutput>((req, settle) => {
      run.current = { sawOpen: false, output: null, settle }
      const logo = req.business.logoUrl
      Promise.resolve(live.current.personalize.open({
        originStudio: 'video-outreach',
        media: { url: req.media.url, mediaType: req.media.mediaType, poster: req.media.poster },
        title: req.title,
        studioProjectId: req.prospectId || req.campaignId || 'campaign',
        ...(logo ? { initialAssets: { logo: [{ id: 'outreach-logo', url: logo, name: 'Business logo' }] } as never } : {}),
        onComplete: (c) => { run.current.output = cleanPersonalizationOutput(c) },
      })).then(() => {
        // Blocked by the purchase check (or refused): the modal never opened, so do not leave the request pending.
        window.setTimeout(() => { if (!run.current.sawOpen) settle(null) }, 1500)
      }).catch(() => settle(null))
    }, () => {})
    const off = installOutreachModalHooks(window, {
      openVideoPages: (r) => pages.open(r),
      openPersonalization: (r) => people.open(r),
      openMyPages: () => live.current.picker.openMyPages(),
    })
    return () => { off(); pages.dispose(); people.dispose() }
  }, [])
  // The Personalization Modal closed: hand back what the run finished (nothing when it was closed without a result).
  useEffect(() => {
    if (personalize.isOpen) { run.current.sawOpen = true; return }
    if (run.current.sawOpen && run.current.settle) { const s = run.current.settle; const out = run.current.output; run.current = { sawOpen: false, output: null, settle: null }; s(out && (out.images.length || out.videos.length) ? out : null) }
  }, [personalize.isOpen])
  const closeEditor = () => {
    const page = editing; setEditing(null)
    const settle = editSettle.current; editSettle.current = null
    settle?.(page ? cleanPickedPage({ id: page.id, url: undefined, published: page.published, page }, window.location.origin) : null)
  }
  return (
    <div className="relative flex h-full w-full flex-col bg-[#050505]" data-testid="video-outreach-studio">
      {editError ? <div role="alert" data-testid="outreach-edit-error" className="border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-200">{editError}</div> : null}
      {editing ? (
        <div data-testid="outreach-page-editor" className="absolute inset-0 z-[150] overflow-auto bg-[#050505]">
          <PageEditor page={editing} onBack={closeEditor} onChanged={(page: any) => setEditing(page)} />
        </div>
      ) : null}
      {businesses.length ? (
        <div data-testid="outreach-saved-businesses" className="flex flex-wrap items-center gap-2 border-b border-white/5 px-4 py-2 text-xs text-white/60">
          <span className="font-bold text-white/80">Saved businesses:</span>
          {businesses.slice(0, 6).map((b) => (
            <span key={b.host} className="rounded border border-white/10 bg-white/5 px-2 py-0.5" title={b.freshness}>{b.fields.my_company || b.host}{b.stale ? ' (may be out of date)' : ''}</span>
          ))}
          <span className="text-white/40">Already read and saved for you, so these websites are not read again.</span>
        </div>
      ) : null}
      <iframe
        title="Video Outreach"
        src={VIDEO_OUTREACH_APP_URL}
        className="min-h-0 w-full flex-1 border-0"
        allow="camera; microphone; display-capture; clipboard-write; autoplay; fullscreen"
      />
    </div>
  )
}

export default function VideoOutreachStudio() {
  const { hasVideoOutreach, isSuperUser, isLoading, openUpgradeModal, accessState } = useSmartVideoAccess()
  if (isLoading) return <div className="h-full w-full bg-[#050505]" aria-busy="true" data-testid="video-outreach-loading" />
  if (!hasVideoOutreach && !isSuperUser) return <VideoOutreachPreview onUnlock={() => openUpgradeModal('video-outreach')} />
  return <VideoOutreachFrame userId={accessState?.clerkUserId || ''} />
}
