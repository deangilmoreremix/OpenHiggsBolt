import { GUIDE_CSS } from '../../src/studioGuides/renderGuide.js';
import { outcomeTiles, outcomesHead, renderOutcomesHtml } from '../../src/studioGuides/outcomes.js';
import { getAllDemos } from '../../src/studioGuides/loadDemoPages.js';
import { getAllGuides, getGuideGroups } from '../../src/studioGuides/loadGuides.js';
import { SITE_NAME } from '../../src/studioGuides/studioGuides.core.js';

const tiles = () => outcomeTiles(getAllGuides(), getAllDemos());

export function generateMetadata() {
  const h = outcomesHead(tiles());
  return {
    title: h.title,
    description: h.description,
    alternates: { canonical: h.canonical },
    openGraph: { type: 'website', siteName: SITE_NAME, url: h.canonical, title: h.title, description: h.description, images: [h.image] },
    twitter: { card: 'summary_large_image', title: h.title, description: h.description, images: [h.image] },
  };
}

export default function OutcomesPage() {
  const t = tiles();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(outcomesHead(t).jsonLd).replace(/</g, '\\u003c') }} />
      <style dangerouslySetInnerHTML={{ __html: GUIDE_CSS }} />
      <div dangerouslySetInnerHTML={{ __html: renderOutcomesHtml(t, getAllGuides().length, getGuideGroups(), getAllGuides(), getAllDemos()) }} />
    </>
  );
}
