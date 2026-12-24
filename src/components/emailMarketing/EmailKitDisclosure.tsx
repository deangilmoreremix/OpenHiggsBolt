'use client'
import { lazy, Suspense } from 'react'
import type { EmailKitProps } from './EmailKitPanel'

const EmailKitPanel = lazy(() => import('./EmailKitPanel'))

/** A closed "Email kit" section (templates, domain health, contact quality). The panel loads only when opened. */
export function EmailKitDisclosure({ accent = '#22d3ee', ...rest }: EmailKitProps) {
  return (
    <details data-email-kit-disclosure style={{ border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, padding: 10, marginTop: 8 }}>
      <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 700 }}>Email kit: templates, domain health, contact quality</summary>
      <div style={{ marginTop: 10 }}>
        <Suspense fallback={<div style={{ fontSize: 12, opacity: 0.7 }}>Loading…</div>}><EmailKitPanel accent={accent} {...rest} /></Suspense>
      </div>
    </details>
  )
}

export default EmailKitDisclosure
