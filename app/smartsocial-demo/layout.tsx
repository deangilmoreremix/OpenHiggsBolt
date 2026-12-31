import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { SMARTSOCIAL_HOST, SMARTSOCIAL_ICONS, SMARTSOCIAL_NAME } from '../../src/smartsocial/renderSmartSocial.js'

// Tab title and icons for the public demo: SmartSocial's own favicon set, titled with this app's name.
export const metadata: Metadata = {
  title: `Try ${SMARTSOCIAL_NAME}: demo | ${SMARTSOCIAL_HOST.name}`,
  description: `A hands-on demo of ${SMARTSOCIAL_NAME}, the social workspace inside ${SMARTSOCIAL_HOST.name}, on made-up sample data.`,
  alternates: { canonical: `${SMARTSOCIAL_HOST.origin}/smartsocial-demo/` },
  icons: SMARTSOCIAL_ICONS,
}

export default function SmartSocialDemoLayout({ children }: { children: ReactNode }) {
  return children
}
