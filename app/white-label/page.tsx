import type { Metadata } from 'next';
import WhiteLabelPage from '@/components/landing/WhiteLabelPage';

export const metadata: Metadata = {
  title: 'White Label Business Edition — $999/year | SmartVideo GO',
  description:
    'Put your own brand on SmartVideo GO and sell it. Your logo and custom domain, all creative studios with the personalization workflow, resale rights with client accounts, and training with a sales and launch kit, for $999/year. AI usage and third-party costs are billed separately.',
  openGraph: {
    title: 'SmartVideo GO White Label Business Edition — $999/year',
    description: 'Your brand, your AI video platform, your business. Watch the film and see every studio you get.',
    type: 'website',
    images: ['https://go.smartvid.app/white-label/poster.jpg'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SmartVideo GO White Label Business Edition — $999/year',
    description: 'Your brand, your AI video platform, your business.',
    images: ['https://go.smartvid.app/white-label/poster.jpg'],
  },
};

export default function WhiteLabelRoutePage() {
  return <WhiteLabelPage />;
}
