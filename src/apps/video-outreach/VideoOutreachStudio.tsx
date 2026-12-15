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
import { Component, useEffect, useMemo, useRef, type ReactNode } from 'react'
import VideoOutreachPreview from './VideoOutreachPreview'
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider'
import { outreachBusinessesFor, outreachContextFor } from '@/src/lib/outreach/profileContext'
import { installPersonalPageHooks } from '@/src/lib/outreach/personalPageHost'
import { createVideoPagesBridge, createPersonalizationBridge, installStudioHostHooks, type OpenPersonalizationRequest } from '@/src/lib/outreach/studioHost'
import { useStudioPersonalize, type StudioPersonalizeOptions } from '@/src/shared/personalization/studioEntry'
import { useLandingPagePicker } from '@/src/apps/video-pages/LandingPagePicker'
import { normalizeCustomer } from '@/src/lib/landingPages/customerProfile.js'
import { getPage, createPage, addContacts, setContactVariant, removeContact, fetchPageInteractionsResult } from '@/src/lib/landingPages/api.js'

export const VIDEO_OUTREACH_APP_URL = '/video-outreach-app/index.html'

function PersonalizationBridgeHost() {
  const { open: openPersonalize, isOpen } = useStudioPersonalize()
  const openRef = useRef(openPersonalize)
  openRef.current = openPersonalize
  const bridge = useMemo(() => createPersonalizationBridge({ open: (a) => openRef.current(a as unknown as StudioPersonalizeOptions) }), [])
  const wasOpen = useRef(false)
  useEffect(() => { if (isOpen) bridge.notifyOpened(); if (wasOpen.current && !isOpen) bridge.notifyClosed(); wasOpen.current = isOpen }, [isOpen, bridge])
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>
    w.__ovOpenPersonalization = (req: OpenPersonalizationRequest) => bridge.open(req)
    return () => { delete w.__ovOpenPersonalization; bridge.dispose() }
  }, [bridge])
  return null
}

class PersonalizationBridgeBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error) { console.warn('[video-outreach] Personalized Images is not available here:', error.message) }
  render() { return this.state.failed ? null : this.props.children }
}

function VideoOutreachFrame({ userId }: { userId: string }) {
  // The studio asks the host whether this user may use it (it has no entitlement of its own here).
  useEffect(() => {
    ;(window as unknown as { __ovHasVideoOutreach?: boolean }).__ovHasVideoOutreach = true
    return () => { delete (window as unknown as { __ovHasVideoOutreach?: boolean }).__ovHasVideoOutreach }
  }, [])
  // The saved business profiles of THIS user (read once, never re-read from the website), for the studio to start a campaign from.
  // Read-only getters: they return plain data, never a handle to storage, and only for the signed-in user.
  const businesses = useMemo(() => outreachBusinessesFor(userId), [userId])
  useEffect(() => {
    const w = window as unknown as { __ovSavedBusinesses?: () => unknown; __ovSavedBusiness?: (website: string) => unknown }
    w.__ovSavedBusinesses = () => outreachBusinessesFor(userId)
    w.__ovSavedBusiness = (website: string) => outreachContextFor(userId, String(website || ''))
    return () => { delete w.__ovSavedBusinesses; delete w.__ovSavedBusiness }
  }, [userId])
  // "Create personal page" and the page visit events: the studio has no landing-page builder, so it asks this window, which uses the existing
  // Video Pages client. Pages are created unpublished; nothing here publishes or sends.
  useEffect(() => installPersonalPageHooks(window, { getPage, createPage, addContacts, setContactVariant, removeContact }, fetchPageInteractionsResult), [])
  // "Pages" / "Choose landing page" / "Edit page": the studio asks this window to open the completed Video Pages window (Puck editor, the whole
  // template library, saved pages, personal links) through the host's one picker provider, instead of its own older copy of the picker.
  const { open: openPicker } = useLandingPagePicker()
  const openPickerRef = useRef(openPicker)
  openPickerRef.current = openPicker
  useEffect(() => {
    const bridge = createVideoPagesBridge({ openPicker: (r) => openPickerRef.current(r), normalizeCustomer })
    return installStudioHostHooks(window as unknown as Record<string, unknown>, bridge)
  }, [])
  return (
    <div className="flex h-full w-full flex-col bg-[#050505]" data-testid="video-outreach-studio">
      {businesses.length ? (
        <div data-testid="outreach-saved-businesses" className="flex flex-wrap items-center gap-2 border-b border-white/5 px-4 py-2 text-xs text-white/60">
          <span className="font-bold text-white/80">Saved businesses:</span>
          {businesses.slice(0, 6).map((b) => (
            <span key={b.host} className="rounded border border-white/10 bg-white/5 px-2 py-0.5" title={b.freshness}>{b.fields.my_company || b.host}{b.stale ? ' (may be out of date)' : ''}</span>
          ))}
          <span className="text-white/40">Already read and saved for you, so these websites are not read again.</span>
        </div>
      ) : null}
      {/* "Personalized Images": the same way, over the host's one Personalization Modal. Without the host's provider (it throws) this renders nothing and the studio simply has no such tool. */}
      <PersonalizationBridgeBoundary><PersonalizationBridgeHost /></PersonalizationBridgeBoundary>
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
