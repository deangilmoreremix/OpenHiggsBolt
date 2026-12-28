import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'About us',
  description: 'Learn about the product, services and creation platform',
  robots: { index: true, follow: true }
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
