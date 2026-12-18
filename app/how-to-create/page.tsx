import type { Metadata } from 'next';
import HowToCreate from '@/components/landing/HowToCreate';

export const metadata: Metadata = {
  title: 'How to Create — Every Studio, Start to Finish | SmartVideo GO',
  description:
    'Full-length how-to videos for every SmartVideo GO studio, grouped by what you want to do: create media, characters and performance, edit and finish, plan and brand, automate, publish and grow.',
};

export default function HowToCreatePage() {
  return <HowToCreate />;
}
