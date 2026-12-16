'use client'
// TEMPORARY e2e harness (copied to app/harness-e2e-outreach by scripts/e2e-outreach/host.sh, never committed). It mounts the REAL
// VideoOutreachFrame (the host side of the bridge) inside the REAL LandingPagePickerProvider and DemoPersonalizeProvider.
// STAND-INS: the signed-in user (window.Clerk) and the purchase (access context), so the windows open without a login.
import { useEffect, useState } from 'react'
import { SmartVideoAccessContext } from '@/access/SmartVideoAccessProvider'
import { LandingPagePickerProvider } from '@/src/apps/video-pages/LandingPagePicker'
import { DemoPersonalizeProvider } from '@/shared/personalization'
import { VideoOutreachFrame } from '@/src/apps/video-outreach/VideoOutreachStudio'

const access = {
  accessResult: { state: 'paid', access: null }, accessState: { clerkUserId: 'user_standin' }, isLoading: false, isPaid: true, isAuthenticatedUnpaid: false,
  isSignedOut: false, isSignedIn: true, hasSmartVideoViral: true, hasVideoOutreach: true, isSuperUser: false,
  requireEntitlement: async (_e: string, ok: () => unknown) => ok(), openUpgradeModal: () => {}, restoreAccess: () => {},
  upgradeModal: { isOpen: false, source: 'default' }, setUpgradeModal: () => {},
} as never

export default function Harness() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>
    w.Clerk = { loaded: true, user: { id: 'user_standin', firstName: 'Stand-in' }, session: { getToken: () => Promise.resolve('standin-token') }, addListener: () => {} }
    setReady(true)
  }, [])
  if (!ready) return null
  return (
    <div style={{ height: '100vh', background: '#050505' }}>
      <SmartVideoAccessContext.Provider value={access}>
        <DemoPersonalizeProvider>
          <LandingPagePickerProvider><VideoOutreachFrame userId="user_standin" /></LandingPagePickerProvider>
        </DemoPersonalizeProvider>
      </SmartVideoAccessContext.Provider>
    </div>
  )
}
