'use client'

import { Megaphone } from 'lucide-react'
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider'
import { ENTITLEMENTS } from '@/access/entitlements'
import { saveBriefing, type PracticeBriefing } from '@/src/lib/smartsales/briefing'
import { openSmartSalesHref } from '@/src/lib/smartsalesNav'
// @ts-ignore -- untyped JS module (the SmartSales link contract is tested in tests/smartsales)
import { openVideoPractice } from '@/src/lib/smartsalesLinks.js'
import { C, hintStyle, secondaryButtonStyle, softPanelStyle } from './tokens'

export interface VideoPracticeProfile {
  /** The saved business/profile id, when the surface knows it. */
  id?: string | null
  /** The saved business/profile id, when it is sent apart from the project id. */
  businessId?: string | null
  /** The saved project row the video belongs to. */
  videoId?: string | null
  businessName?: string | null
}

/**
 * "Practice Selling This Video" on the personalized video's preview/approve step (port of the reference VideoPracticeAction). It only
 * navigates: it does not duplicate the video, upload anything, change the project, send email, or contact the prospect.
 *
 * Disabled only when the surface has neither an id nor a business name to carry. A name alone is still a real target. `briefing` is what
 * the modal already knows about the business and the video's title; it is saved locally for the studio (no new discovery request).
 * Gated by the `smartsalesai` entitlement: without it the shared upgrade modal opens instead.
 */
export function VideoPracticeAction({ profile, briefing, onNavigate = openSmartSalesHref }: {
  profile?: VideoPracticeProfile | null
  briefing?: PracticeBriefing | null
  onNavigate?: (href: string) => unknown
}): React.JSX.Element {
  const { requireEntitlement } = useSmartVideoAccess()
  const businessName = typeof profile?.businessName === 'string' ? profile.businessName.trim() : ''
  const hasId = Boolean(profile?.id || profile?.businessId || profile?.videoId)
  const disabled = !hasId && !businessName

  return (
    <div data-testid="video-practice-action" style={{ ...softPanelStyle, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <div style={{ flex: '1 1 220px', minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 800, color: C.text }}>Practice Selling This Video</div>
        <p style={{ ...hintStyle, margin: '2px 0 0' }}>
          {businessName
            ? `Rehearse the pitch for ${businessName} in SmartSales AI. Practice only: no one is contacted.`
            : 'Rehearse the pitch for this video in SmartSales AI. Practice only: no one is contacted.'}
        </p>
      </div>
      <button
        type="button"
        data-practice-video=""
        disabled={disabled}
        title={disabled ? 'Add the business this video was made for before practising its pitch.' : 'Rehearse pitching this video in SmartSales AI'}
        onClick={() => {
          void requireEntitlement(ENTITLEMENTS.SMART_SALES_AI, () => {
            if (briefing) saveBriefing(briefing)
            onNavigate(openVideoPractice(profile ?? {}))
          })
        }}
        style={{ ...secondaryButtonStyle, display: 'inline-flex', alignItems: 'center', gap: 8, opacity: disabled ? 0.5 : 1 }}
      >
        <Megaphone size={14} />
        Practice Selling This Video
      </button>
    </div>
  )
}
