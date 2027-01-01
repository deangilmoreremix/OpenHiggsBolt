'use client'

import SocialWorkspace from '@/components/social/SocialWorkspace'

/** The SmartSocial tab inside the studio shell. The shell supplies sign-in, the access provider and the upgrade dialog. */
export default function SocialStudio() {
  return (
    <div data-social-studio="" role="region" aria-label="SmartSocial" style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', background: '#09090b', color: '#fafafa', overflow: 'auto' }}>
      <SocialWorkspace />
    </div>
  )
}
