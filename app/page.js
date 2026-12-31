import LandingPageClient from '../components/landing/LandingPageClient';
import LandingOutcomes from '../components/landing/LandingOutcomes';

export const metadata = {
  title: 'SmartVideo GO — Premium AI Video Studio',
  description: 'Generate videos, VFX, and campaign assets using 200+ models — Flux, Midjourney, Kling, Veo, Seedance and more.'
};

export default function Home() {
  // Rendered on the server and handed to the client page, so the outcomes text adds nothing to its JavaScript bundle.
  return <LandingPageClient outcomes={<LandingOutcomes />} />;
}
