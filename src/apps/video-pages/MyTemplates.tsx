/* eslint-disable @typescript-eslint/no-explicit-any */
'use client'
import React from 'react'
import DesignPreview from './DesignPreview'
import { ui } from './ui'

/** The owner's saved templates as design cards. Choosing one starts a new draft from that design. */
export default function MyTemplates({ templates, disabled, onChoose }: { templates: any[]; disabled?: boolean; onChoose: (t: any) => void }) {
  if (!templates.length) return <div className="text-xs text-white/40">No templates yet. In the editor, open “Saved sections and templates” and choose “Save as template”.</div>
  return (
    <div data-my-templates className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {templates.map((t) => (
        <button key={t.id} type="button" data-template-id={t.id} disabled={disabled} onClick={() => onChoose(t)} className={`${ui.card} text-left hover:border-primary/50 transition-colors`}>
          <div className="mb-2"><DesignPreview data={t.config.puck} label={t.name} /></div>
          <div className="text-xs font-bold text-white leading-tight">{t.name}</div>
          <div className="text-[10px] text-white/40 mt-1">Your template · version {t.version}</div>
        </button>
      ))}
    </div>
  )
}
