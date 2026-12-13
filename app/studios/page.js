import { GUIDE_CSS, guideHead, renderHubHtml } from '../../src/studioGuides/renderGuide.js';
import GuideClient from './GuideClient';
import { getAllGuides, getGuideGroups } from '../../src/studioGuides/loadGuides.js';
import { SITE_NAME, SITE_ORIGIN, hubUrl } from '../../src/studioGuides/studioGuides.core.js';

const TITLE = 'Studio Guides: Every SmartVideo GO Studio, Explained';
const DESCRIPTION = 'A feature-by-feature guide to every SmartVideo GO studio: what it does, how to use it, its inputs, limits and related studios.';

export function generateMetadata() {
  const { image } = guideHead(null, SITE_ORIGIN, getGuideGroups());
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: hubUrl() },
    openGraph: { type: 'website', siteName: SITE_NAME, url: hubUrl(), title: TITLE, description: DESCRIPTION, images: [image] },
    twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION, images: [image] },
  };
}

export default function StudiosHubPage() {
  const guides = getAllGuides();
  const { jsonLd } = guideHead(null, SITE_ORIGIN, getGuideGroups());
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <style dangerouslySetInnerHTML={{ __html: GUIDE_CSS }} />
      <GuideClient />
      <div dangerouslySetInnerHTML={{ __html: renderHubHtml(getGuideGroups(), guides.length) }} />
    </>
  );
}
