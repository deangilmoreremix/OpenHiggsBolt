'use client'
// TEMPORARY e2e harness (copied to app/harness-e2e-analytics/page.tsx by features-analytics.cjs, not shipped).
// Mounts AnalyticsTab and ContactsTab on their own with the optional props the studio does not pass yet
// (`fetchInteractions`, `videoSeconds`, `videos`, and with `experimentEditor` the A/B test editor, whose current value is kept in window.__experiments), so the real components can be driven with detailed event rows.
// Everything it needs comes from /__e2e/setup, which the Playwright spec answers.
import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
const AnalyticsTab = dynamic(() => import('@/src/apps/video-pages/AnalyticsTab'), { ssr: false })
const ContactsTab = dynamic(() => import('@/src/apps/video-pages/ContactsTab'), { ssr: false })

const loadRows = (pageId: string) => fetch(`/__e2e/interactions?page=${encodeURIComponent(pageId)}`).then((r) => { if (!r.ok) throw new Error('no events'); return r.json() })

export default function HarnessAnalytics() {
  const [setup, setSetup] = useState<any>(null)
  const [cfg, setCfg] = useState<any>(null)
  useEffect(() => { fetch('/__e2e/setup' + window.location.search).then((r) => r.json()).then((s) => { setSetup(s); setCfg(s.config) }) }, [])
  if (!setup) return null
  return (
    <div style={{ minHeight: '100vh', background: '#050505', color: '#fff' }}>
      <div data-tab-root className="w-full max-w-7xl mx-auto px-4 md:px-6 pt-8 pb-16">
        {setup.view === 'contacts'
          ? <ContactsTab pageId={setup.pageId} published={setup.published !== false} ownerId="anaOwner" videos={setup.videos} profileRevision={setup.profileRevision} senderName={setup.senderName} cta={setup.cta} pageWords={setup.pageWords} />
          : <AnalyticsTab pageId={setup.pageId} published={setup.published !== false} config={setup.experimentEditor ? cfg : setup.config} onExperimentsChange={setup.experimentEditor ? (n: any[]) => { setCfg((c: any) => ({ ...c, experiments: n })); (window as any).__experiments = n } : undefined} videoSeconds={setup.videoSeconds} fetchInteractions={setup.withInteractions ? loadRows : undefined} />}
      </div>
    </div>
  )
}
