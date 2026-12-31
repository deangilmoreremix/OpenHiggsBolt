'use client'

import SmartSocialDemo from '../../src/smartsocial/SmartSocialDemo'
import { SMARTSOCIAL_HOST } from '../../src/smartsocial/renderSmartSocial.js'

// Public SmartSocial demo: calendar, composer, Bulk Create and approvals on made-up sample data. No sign-in (middleware.js protects only
// the listed routes), no network call, nothing saved or posted. Branded as SmartVideo GO AI (SMARTSOCIAL_HOST); the tab title and icons
// come from layout.tsx.
export default function SmartSocialDemoPage() {
  return (
    <SmartSocialDemo
      openUrl="/social"
      aboutUrl="/smartsocial/"
      iconSrc="/smartsocial/icon-192.png"
      hostName={SMARTSOCIAL_HOST.name}
      homeUrl={SMARTSOCIAL_HOST.home}
      legal={{ termsUrl: SMARTSOCIAL_HOST.termsUrl, privacyUrl: SMARTSOCIAL_HOST.privacyUrl, supportUrl: SMARTSOCIAL_HOST.supportUrl }}
    />
  )
}
