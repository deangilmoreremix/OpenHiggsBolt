import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'FAQ',
  description: 'SmartDrama FAQ, product guide and help center',
  keywords: ['SmartDrama', 'FAQ', 'Help', 'AI video creation']
}

export default function FaqLayout({ children }: { children: React.ReactNode }) {
  return children
}
