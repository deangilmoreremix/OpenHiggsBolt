'use client'
import { useState } from 'react'
import { EmailKitDisclosure } from '@/src/components/emailMarketing/EmailKitDisclosure'
import { FreeAiDisclosure } from '@/src/components/freeAI/FreeAiDisclosure'

/**
 * A small floating button over the SmartAgentSDR frame that opens the Email kit (branded templates, domain health,
 * contact data quality) and Free AI (on this device). The frame is another app, so this lives beside it, not in it.
 * The button sits left of the "Ask GO AI" launcher (bottom right), which would otherwise cover it.
 * Nothing here sends mail or talks to the SmartAgentSDR workspace.
 */
export default function AgentToolsDock() {
  const [open, setOpen] = useState(false)
  return (
    <div data-agent-tools-dock style={{ position: 'fixed', right: 16, bottom: 22, zIndex: 40, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
      {open && (
        <div role="dialog" aria-label="Email kit and Free AI" style={{ width: 'min(460px, calc(100vw - 32px))', maxHeight: '75vh', overflow: 'auto', background: '#09090b', color: '#fafafa', border: '1px solid #27272a', borderRadius: 14, padding: 12, boxShadow: '0 12px 40px rgba(0,0,0,0.6)' }}>
          <EmailKitDisclosure accent="#22d3ee" />
          <FreeAiDisclosure accent="#22d3ee" />
        </div>
      )}
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        style={{ marginRight: 140, background: '#09090b', border: '1px solid #22d3ee', color: '#22d3ee', borderRadius: 999, padding: '8px 16px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
        {open ? 'Close tools' : 'Email kit and Free AI'}
      </button>
    </div>
  )
}
