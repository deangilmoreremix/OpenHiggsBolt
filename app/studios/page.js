import { GUIDE_CSS, renderHubHtml } from '../../src/studioGuides/renderGuide.js';
import GuideClient from './GuideClient';
import { getAllGuides, getGuideGroups } from '../../src/studioGuides/loadGuides.js';
import { SITE_NAME, SITE_ORIGIN } from '../../src/studioGuides/studioGuides.core.js';

export const metadata = {
  title: 'Studio Guides: Every SmartVideo GO Studio, Explained',
  description: 'A feature-by-feature guide to every SmartVideo GO studio: what it does, how to use it, its inputs, limits and related studios.',
  alternates: { canonical: `${SITE_ORIGIN}/studios/` },
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    url: `${SITE_ORIGIN}/studios/`,
    title: 'Studio Guides: Every SmartVideo GO Studio, Explained',
    description: 'A feature-by-feature guide to every SmartVideo GO studio: what it does, how to use it, its inputs, limits and related studios.',
  },
};

export default function StudiosHubPage() {
  const guides = getAllGuides();
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: GUIDE_CSS }} />
      <GuideClient />
      <div dangerouslySetInnerHTML={{ __html: renderHubHtml(getGuideGroups(), guides.length) }} />
    </>
  );
}
