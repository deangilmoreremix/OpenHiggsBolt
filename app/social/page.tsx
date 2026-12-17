'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@clerk/nextjs'
import { PostmillBulkBridgeHost } from '@/shared/personalization/PostmillBulkBridgeHost'
import { POSTMILL_ERROR_LINES, POSTMILL_GENERIC_ERROR, POSTMILL_STARTING_NOTE, waitForPostmillUrl } from '@/lib/postmill/sessionClient'

/**
 * Social (the shared Postmill service) framed from its own origin, plus the host side of Postmill's Bulk Create "Personalized
 * video" output. The server decides access (netlify/functions/postmill-session.js); the render bridge mounts only after it
 * handed back a Postmill URL, and only on this page. Not linked from any menu yet.
 */
export default function SocialPage() {
  const { isLoaded, isSignedIn, getToken } = useAuth()
  const [frameUrl, setFrameUrl] = useState<string | null>(null)
  const [message, setMessage] = useState('Opening Social…')

  useEffect(() => {
    if (!isLoaded) return
    if (!isSignedIn) { setMessage(POSTMILL_ERROR_LINES.signed_out); return }
    let cancelled = false
    waitForPostmillUrl(() => getToken(), {
      isCancelled: () => cancelled,
      onStarting: () => setMessage(POSTMILL_STARTING_NOTE),
    }).then((result) => {
      if (cancelled) return
      if (result.url) setFrameUrl(result.url)
      else setMessage(POSTMILL_ERROR_LINES[result.error ?? ''] || POSTMILL_GENERIC_ERROR)
    })
    return () => { cancelled = true }
  }, [isLoaded, isSignedIn, getToken])

  return (
    <main style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: '#09090b', color: '#fafafa' }}>
      <h1 style={{ margin: 0, padding: '16px 24px', fontSize: 20 }}>Social</h1>
      {frameUrl ? (
        <>
          <div style={{ flex: 'none', padding: '6px 14px', borderBottom: '1px solid #27272a' }}>
            <PostmillBulkBridgeHost />
          </div>
          <iframe title="Social" src={frameUrl} allow="clipboard-write; fullscreen" style={{ flex: 1, minHeight: 0, width: '100%', border: 'none', background: '#09090b' }} />
        </>
      ) : (
        <p data-social-status="" style={{ margin: 0, padding: 24, color: '#a1a1aa', fontSize: 14 }}>{message}</p>
      )}
    </main>
  )
}
