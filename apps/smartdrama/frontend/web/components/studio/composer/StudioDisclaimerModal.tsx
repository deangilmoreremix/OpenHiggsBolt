'use client'

import { useState } from 'react'
import { Checkbox, Modal } from 'antd'
import './studio-library-modals.css'
import {
  STUDIO_ASSET_LIBRARY_DISCLAIMER_BODY,
  STUDIO_ASSET_LIBRARY_DISCLAIMER_TITLE
} from '@/config/studioDisclaimer'

export function StudioDisclaimerModal({
  open,
  onCancel,
  onAgree
}: {
  open: boolean
  onCancel: () => void
  onAgree: () => void
  variant?: 'free' | 'flow'
}) {
  const [accepted, setAccepted] = useState(false)
  return (
    <Modal
      open={open}
      title={STUDIO_ASSET_LIBRARY_DISCLAIMER_TITLE}
      okText="Agree and continue"
      cancelText="Cancel"
      okButtonProps={{ disabled: !accepted }}
      width={760}
      centered
      className="studio-disclaimer-modal--canvas"
      onCancel={() => { setAccepted(false); onCancel() }}
      onOk={() => { if (accepted) { setAccepted(false); onAgree() } }}
    >
      <div className="studio-disclaimer-modal__content">
        <p>{STUDIO_ASSET_LIBRARY_DISCLAIMER_BODY}</p>
        <section><h3>1. Service description</h3><p>The library lets canvas nodes pick project history, upload assets and capture frames. Your content is not published automatically.</p></section>
        <section><h3>2. Content and authorization</h3><p>Make sure you have lawful rights to the files, likenesses, voices and videos you choose, and follow applicable laws and platform rules.</p></section>
        <section><h3>3. Information handling</h3><p>Assets are used only for the creation and verification you start. Do not upload sensitive or protected information you have no right to process.</p></section>
        <section><h3>4. Your responsibility</h3><p>You are responsible for how uploads, prompts and results are used, and must review rights and content before publishing.</p></section>
      </div>
      <Checkbox className="studio-disclaimer-modal__consent" checked={accepted} onChange={(event) => setAccepted(event.target.checked)}>I have read, understood and agree to the above</Checkbox>
    </Modal>
  )
}
