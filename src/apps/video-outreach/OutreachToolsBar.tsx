'use client'
import { EmailKitDisclosure } from '@/src/components/emailMarketing/EmailKitDisclosure'
import { FreeAiDisclosure } from '@/src/components/freeAI/FreeAiDisclosure'

/** Above the Video Outreach frame: closed sections for the Email kit and Free AI (on this device). Both load only when opened. */
export default function OutreachToolsBar() {
  return (
    <div data-testid="outreach-tools-bar" className="max-h-[55vh] overflow-auto border-b border-white/5 px-4 pb-2 text-white/80">
      <EmailKitDisclosure accent="#22d3ee" />
      <FreeAiDisclosure accent="#22d3ee" />
    </div>
  )
}
