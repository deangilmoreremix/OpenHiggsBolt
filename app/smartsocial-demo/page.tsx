'use client'

import SmartSocialDemo from '../../src/smartsocial/SmartSocialDemo'

// Public SmartSocial demo: calendar, composer, Bulk Create and approvals on made-up sample data. No sign-in (middleware.js protects only
// the listed routes), no network call, nothing saved or posted.
export default function SmartSocialDemoPage() {
  return <SmartSocialDemo openUrl="/social" aboutUrl="/smartsocial/" iconSrc="/smartsocial/icon-192.png" />
}
