'use client'
// TEMPORARY e2e harness (copied to app/harness-e2e-reply-review/page.tsx by run.sh, not shipped): mounts the real Leads tab for
// ?page=<id> so the review buttons run against the REAL client (src/lib/landingPages/api.js). The browser spec answers /api/landing-pages.
import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import LeadsTab from '@/src/apps/video-pages/LeadsTab'

function Inner() {
  const page = useSearchParams().get('page') || ''
  return (
    <div style={{ minHeight: '100vh', background: '#050505', color: '#fff' }}>
      <div className="w-full max-w-7xl mx-auto px-4 md:px-6 pt-8 pb-16"><LeadsTab pageId={page} published /></div>
    </div>
  )
}
export default function HarnessReplyReview() { return <Suspense fallback={null}><Inner /></Suspense> }
