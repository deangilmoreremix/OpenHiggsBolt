'use client'
import { lazy, Suspense } from 'react'

const FreeAiPanel = lazy(() => import('./FreeAiPanel'))

/** A closed "Free AI (on this device)" section. The panel (and anything it loads) is fetched only when it is opened. */
export function FreeAiDisclosure({ accent = '#22d3ee', initialText = '' }: { accent?: string; initialText?: string }) {
  return (
    <details data-free-ai-disclosure style={{ border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, padding: 10, marginTop: 8 }}>
      <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 700 }}>Free AI (on this device)</summary>
      <div style={{ marginTop: 10 }}>
        <Suspense fallback={<div style={{ fontSize: 12, opacity: 0.7 }}>Loading…</div>}><FreeAiPanel accent={accent} initialText={initialText} /></Suspense>
      </div>
    </details>
  )
}

export default FreeAiDisclosure
