'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@clerk/nextjs'
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider'
import UpgradeModal from '@/access/UpgradeModal'
import { SocialPreview, SOCIAL_LOCKED_ERRORS } from '@/components/social/SocialPreview'
import { SMARTSOCIAL_HOST } from '@/smartsocial/renderSmartSocial.js'
import { SocialBridge } from '@/shared/personalization/SocialBridge'
import { AgentSpendHost } from '@/shared/personalization/AgentSpendHost'
import { POSTMILL_ERROR_LINES, POSTMILL_GENERIC_ERROR, POSTMILL_STARTING_NOTE, waitForPostmillUrl } from '@/lib/postmill/sessionClient'

/**
 * Social (the shared Postmill service) framed from its own origin, plus the host side of Postmill's Bulk Create "Personalized
 * video" output. The server decides access (netlify/functions/postmill-session.mjs); the render bridge mounts only after it
 * handed back a Postmill URL, and only on this page. Linked from the studio menu as SmartSocial (Finish > Publish).
 *
 * Signed-out visitors and people who have not bought full access (server answers signed_out / not_entitled, before the service is
 * checked or woken) see a locked preview of real screenshots with the upgrade modal on any click. After they upgrade, or press
 * "I have upgraded", the server is asked again and the real workspace opens without a reload.
 */
export default function SocialPage() {
  const { isLoaded, isSignedIn, getToken, userId } = useAuth()
  const { isPaid, openUpgradeModal } = useSmartVideoAccess()
  const [frameUrl, setFrameUrl] = useState<string | null>(null)
  const [message, setMessage] = useState('Opening Social…')
  const [locked, setLocked] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const checkAgain = useCallback(() => { setLocked(false); setMessage('Opening Social…'); setAttempt((n) => n + 1) }, [])

  useEffect(() => {
    if (!isLoaded) return
    if (!isSignedIn) { setLocked(true); return }
    let cancelled = false
    waitForPostmillUrl(() => getToken(), {
      isCancelled: () => cancelled,
      onStarting: () => setMessage(POSTMILL_STARTING_NOTE),
    }).then((result) => {
      if (cancelled) return
      if (result.url) setFrameUrl(result.url)
      else if (SOCIAL_LOCKED_ERRORS.has(result.error ?? '')) setLocked(true)
      else setMessage(POSTMILL_ERROR_LINES[result.error ?? ''] || POSTMILL_GENERIC_ERROR)
    })
    return () => { cancelled = true }
    // isPaid: a purchase made in the upgrade modal asks the server again; the server still decides.
  }, [isLoaded, isSignedIn, getToken, attempt, isPaid])

  return (
    <main style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: '#09090b', color: '#fafafa' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '16px 24px' }}>
        <h1 style={{ margin: 0, fontSize: 20 }}>SmartSocial</h1>
        <Link href="/studio" data-social-home="" style={{ color: '#a1a1aa', fontSize: 14, textDecoration: 'none' }}>Back to {SMARTSOCIAL_HOST.name}</Link>
      </header>
      {frameUrl ? (
        <>
          <div style={{ flex: 'none', padding: '6px 14px', borderBottom: '1px solid #27272a' }}>
            <SocialBridge />
          </div>
          {/* Where the customer approves or rejects what an AI agent wants to spend; renders nothing until an agent asks. */}
          <div data-social-agent-spend="" style={{ flex: 'none', padding: '0 14px' }}>
            <AgentSpendHost userId={userId} />
          </div>
          <iframe title="Social" src={frameUrl} allow="clipboard-write; fullscreen" style={{ flex: 1, minHeight: 0, width: '100%', border: 'none', background: '#09090b' }} />
        </>
      ) : locked ? (
        <SocialPreview onUnlock={() => openUpgradeModal('social')} onCheckAgain={isSignedIn ? checkAgain : undefined} />
      ) : (
        <p data-social-status="" style={{ margin: 0, padding: 24, color: '#a1a1aa', fontSize: 14 }}>{message}</p>
      )}
      {/* openUpgradeModal only sets state; this route is not inside StandaloneShell (the only other mount), so it renders the dialog itself. */}
      <UpgradeModal />
    </main>
  )
}
