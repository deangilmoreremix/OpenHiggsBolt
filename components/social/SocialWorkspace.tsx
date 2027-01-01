'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@clerk/nextjs'
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider'
import { SocialPreview, SOCIAL_LOCKED_ERRORS } from '@/components/social/SocialPreview'
import { SocialBridge } from '@/shared/personalization/SocialBridge'
import { AgentSpendHost } from '@/shared/personalization/AgentSpendHost'
import { POSTMILL_ERROR_LINES, POSTMILL_GENERIC_ERROR, POSTMILL_STARTING_NOTE, waitForPostmillUrl } from '@/lib/postmill/sessionClient'

/**
 * The SmartSocial workspace body: the shared Postmill service framed from its own origin, plus the host side of Postmill's Bulk
 * Create "Personalized video" output. Used by the /social page and by the SmartSocial tab inside the studio shell, so both behave
 * the same. The server decides access (netlify/functions/postmill-session.mjs); the render bridge mounts only after it handed back
 * a Postmill URL.
 *
 * Signed-out visitors and people who have not bought full access (server answers signed_out / not_entitled, before the service is
 * checked or woken) see a locked preview of real screenshots with the upgrade modal on any click. After they upgrade, or press
 * "I have upgraded", the server is asked again and the real workspace opens without a reload.
 *
 * Fills its parent (a flex column), so the caller decides the height: 100vh on the page, the tab area in the shell.
 * The caller also provides the upgrade dialog (the studio shell already renders one).
 */
export default function SocialWorkspace() {
  const { isLoaded, isSignedIn, getToken, userId } = useAuth()
  const { isPaid, openUpgradeModal } = useSmartVideoAccess()
  const [frameUrl, setFrameUrl] = useState<string | null>(null)
  const [message, setMessage] = useState('Opening Social…')
  const [locked, setLocked] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const checkAgain = useCallback(() => { setLocked(false); setFailed(false); setMessage('Opening Social…'); setAttempt((n) => n + 1) }, [])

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
      else { setFailed(true); setMessage(POSTMILL_ERROR_LINES[result.error ?? ''] || POSTMILL_GENERIC_ERROR) }
    })
    return () => { cancelled = true }
    // isPaid: a purchase made in the upgrade modal asks the server again; the server still decides.
  }, [isLoaded, isSignedIn, getToken, attempt, isPaid])

  if (frameUrl) {
    return (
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
    )
  }
  if (locked) return <SocialPreview onUnlock={() => openUpgradeModal('social')} onCheckAgain={isSignedIn ? checkAgain : undefined} />
  return (
    <div style={{ margin: 0, padding: 24, color: '#a1a1aa', fontSize: 14 }}>
      <p data-social-status="" style={{ margin: 0 }}>{message}</p>
      {/* A failed open (network, server error, or the service did not wake in time) can be retried without reloading the page. */}
      {failed && (
        <button type="button" data-social-retry="" onClick={checkAgain} style={{ marginTop: 12, padding: '6px 14px', borderRadius: 6, border: '1px solid #3f3f46', background: '#18181b', color: '#fafafa', cursor: 'pointer' }}>
          Try again
        </button>
      )}
    </div>
  )
}
