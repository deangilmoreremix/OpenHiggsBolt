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
import { useEffect } from 'react'
import VideoOutreachPreview from './VideoOutreachPreview'
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider'

export const VIDEO_OUTREACH_APP_URL = '/video-outreach-app/index.html'

function VideoOutreachFrame() {
  // The studio asks the host whether this user may use it (it has no entitlement of its own here).
  useEffect(() => {
    ;(window as unknown as { __ovHasVideoOutreach?: boolean }).__ovHasVideoOutreach = true
    return () => { delete (window as unknown as { __ovHasVideoOutreach?: boolean }).__ovHasVideoOutreach }
  }, [])
  return (
    <div className="h-full w-full bg-[#050505]" data-testid="video-outreach-studio">
      <iframe
        title="Video Outreach"
        src={VIDEO_OUTREACH_APP_URL}
        className="h-full w-full border-0"
        allow="camera; microphone; display-capture; clipboard-write; autoplay; fullscreen"
      />
    </div>
  )
}

export default function VideoOutreachStudio() {
  const { hasVideoOutreach, isSuperUser, isLoading, openUpgradeModal } = useSmartVideoAccess()
  if (isLoading) return <div className="h-full w-full bg-[#050505]" aria-busy="true" data-testid="video-outreach-loading" />
  if (!hasVideoOutreach && !isSuperUser) return <VideoOutreachPreview onUnlock={() => openUpgradeModal('video-outreach')} />
  return <VideoOutreachFrame />
}
