'use client'

import { ArrowRightOutlined, CloseOutlined, GiftOutlined } from '@ant-design/icons'
import { createPortal } from 'react-dom'
import { getAidPortalRoot } from '~/utils/portalRoot'
import './InvitePromoPanel.css'

interface InvitePromoPanelProps {
  rebateRatioText: string
  onClose: () => void
  onInvite: () => void
}

export default function InvitePromoPanel({ rebateRatioText, onClose, onInvite }: InvitePromoPanelProps) {
  const portalRoot = getAidPortalRoot()
  if (!portalRoot) return null

  return createPortal(
    <aside className="invite-promo-panel" aria-label="Invite rewards promotion">
      <button type="button" className="invite-promo-panel__close" aria-label="Close invite card" onClick={onClose}>
        <CloseOutlined aria-hidden />
      </button>
      <span className="invite-promo-panel__icon"><GiftOutlined aria-hidden /></span>
      <h3>Invite rewards</h3>
      <p>When friends register through your invite and top up, you get <strong>{rebateRatioText}%</strong>  in credit rebates.</p>
      <button type="button" className="invite-promo-panel__cta" onClick={onInvite}>
        Invite now <ArrowRightOutlined aria-hidden />
      </button>
    </aside>,
    portalRoot
  )
}
