import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Content preview',
  robots: { index: false, follow: false }
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
