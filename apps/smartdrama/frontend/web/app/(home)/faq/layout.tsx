import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'FAQ',
  description: 'Shijue AID FAQ, product guide and help center',
  keywords: ['AID', 'FAQ', 'Help', 'AI video creation']
}

export default function FaqLayout({ children }: { children: React.ReactNode }) {
  return children
}
