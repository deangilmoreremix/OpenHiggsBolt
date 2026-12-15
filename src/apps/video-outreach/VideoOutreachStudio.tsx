'use client'
/**
 * Video Outreach. Everyone can open the studio and look around (a read-only sample); only buyers get the working
 * studio, which is the full remix-new-editor Video Outreach app (apps/video-outreach, built by
 * `npm run build:video-outreach` into public/video-outreach-app) in the OpenHiggsBolt colours.
 *
 * It runs in a same-origin iframe: the app brings its own Tailwind 4 reset, and the iframe keeps that away from this
 * page. The iframe reads the signed-in Clerk session from this window (see apps/video-outreach/index.html).
 * The studio opens the app's finished Video Pages, Personalization and Thumbnail Designer windows through VideoOutreachHostModals.
 * The API routes enforce the purchase too, so this screen is not the security boundary.
 */
import { Component, useEffect, useMemo, type ReactNode } from 'react'
import VideoOutreachPreview from './VideoOutreachPreview'
import VideoOutreachHostModals from './VideoOutreachHostModals'
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider'
import { outreachBusinessesFor, outreachContextFor } from '@/src/lib/outreach/profileContext'
import { installPersonalPageHooks } from '@/src/lib/outreach/personalPageHost'
import { getPage, createPage, addContacts, setContactVariant, removeContact, fetchPageInteractionsResult } from '@/src/lib/landingPages/api.js'

export const VIDEO_OUTREACH_APP_URL = '/video-outreach-app/index.html'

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
      {/* The app's finished windows (Video Pages, Personalization, Thumbnail Designer) that the studio opens through window.__ovOpen*. */}
      <HostModalsBoundary><VideoOutreachHostModals /></HostModalsBoundary>
      <iframe
        title="Video Outreach"
        src={VIDEO_OUTREACH_APP_URL}
        className="min-h-0 w-full flex-1 border-0"
        allow="camera; microphone; display-capture; clipboard-write; autoplay; fullscreen"
      />
    </div>
  )
}

/** The host windows need the app's providers. If they are missing the studio must still work (with its own simpler panels), so a failure here renders nothing. */
class HostModalsBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(err: unknown) { console.warn('Video Outreach host windows are unavailable:', err instanceof Error ? err.message : err) }
  render() { return this.state.failed ? null : this.props.children }
}

export default function VideoOutreachStudio() {
  const { hasVideoOutreach, isSuperUser, isLoading, openUpgradeModal, accessState } = useSmartVideoAccess()
  if (isLoading) return <div className="h-full w-full bg-[#050505]" aria-busy="true" data-testid="video-outreach-loading" />
  if (!hasVideoOutreach && !isSuperUser) return <VideoOutreachPreview onUnlock={() => openUpgradeModal('video-outreach')} />
  return <VideoOutreachFrame userId={accessState?.clerkUserId || ''} />
}
