'use client'

import Link from 'next/link'
import UpgradeModal from '@/access/UpgradeModal'
import SocialWorkspace from '@/components/social/SocialWorkspace'
import { SMARTSOCIAL_HOST } from '@/smartsocial/renderSmartSocial.js'

/**
 * Social (the shared Postmill service) as its own page. The same workspace opens inside the studio shell as the SmartSocial tab
 * (components/social/SocialStudio.tsx); the behaviour (access check, locked preview, frame, render bridge) lives in
 * components/social/SocialWorkspace.tsx.
 */
export default function SocialPage() {
  return (
    <main style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: '#09090b', color: '#fafafa' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '16px 24px' }}>
        <h1 style={{ margin: 0, fontSize: 20 }}>SmartSocial</h1>
        <Link href="/studio" data-social-home="" style={{ color: '#a1a1aa', fontSize: 14, textDecoration: 'none' }}>Back to {SMARTSOCIAL_HOST.name}</Link>
      </header>
      <SocialWorkspace />
      {/* openUpgradeModal only sets state; this route is not inside StandaloneShell (the only other mount), so it renders the dialog itself. */}
      <UpgradeModal />
    </main>
  )
}
