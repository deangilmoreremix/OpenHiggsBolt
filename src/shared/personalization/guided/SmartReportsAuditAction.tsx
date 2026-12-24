'use client'

import { FileSearch } from 'lucide-react'
import { smartreportsAuditHref } from '@/src/lib/smartreports/handoff'
import { secondaryButtonStyle } from './tokens'

/**
 * "Audit website" on a business card (Lead Finder result, or the website being worked on): opens the SmartReports free audit with that website,
 * name and town already in its form. It only navigates: nothing is read, created or sent until the person presses Audit there. SmartReports keeps
 * its own purchase check (the tab shows Unlock to anyone without access). Renders nothing when the business has no website.
 */
export function SmartReportsAuditAction({ website, name, place, compact = false }: { website?: string | null; name?: string | null; place?: string | null; compact?: boolean }): React.JSX.Element | null {
  const href = smartreportsAuditHref({ website, name, place })
  if (!href) return null
  return (
    <a
      data-audit-website=""
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title="Open this website in a SmartReports audit. Nothing runs until you press Audit there."
      style={{ ...secondaryButtonStyle, minHeight: compact ? 32 : 36, display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
    >
      <FileSearch size={13} aria-hidden />
      Audit website
    </a>
  )
}
