'use client'

import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { ui } from './ui'

/** One collapsible section, the same header everywhere in the editor (title, optional hint, chevron). */
export default function Disclosure({ title, hint, icon, open, onToggle, children }: { title: string; hint?: string; icon?: ReactNode; open?: boolean; onToggle?: (open: boolean) => void; children: ReactNode }) {
  return (
    <details className={`${ui.panel} group`} {...(open === undefined ? {} : { open })} onToggle={onToggle ? (e) => onToggle((e.currentTarget as HTMLDetailsElement).open) : undefined}>
      <summary className={ui.summary}>
        <ChevronRight size={14} aria-hidden className="shrink-0 text-white/50 transition-transform group-open:rotate-90" />
        {icon}
        <span>{title}</span>
        {hint ? <span className={ui.hint}>{hint}</span> : null}
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  )
}
