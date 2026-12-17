import { GUIDE_CSS } from '../../../src/studioGuides/renderGuide.js';
import { renderDemoHtml } from '../../../src/studioGuides/renderDemo.js';
import { demoHead } from '../../../src/studioGuides/demoPages.js';
import { getAllDemos, getDemoPage } from '../../../src/studioGuides/loadDemoPages.js';
import { getAllGuides, getGuideGroups } from '../../../src/studioGuides/loadGuides.js';
import { SITE_ORIGIN } from '../../../src/studioGuides/studioGuides.core.js';
import GuideClient from '../../studios/GuideClient';

export const dynamicParams = false;

export function generateStaticParams() {
  return getAllDemos().map((d) => ({ id: d.id }));
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const page = getDemoPage(id);
  if (!page) return {};
  const h = demoHead(page, SITE_ORIGIN);
  return {
    title: h.title,
    description: h.description,
    alternates: { canonical: h.canonical },
    openGraph: { type: 'website', url: h.canonical, title: h.title, description: h.description, images: [h.image] },
    twitter: { card: 'summary_large_image', title: h.title, description: h.description, images: [h.image] },
  };
}

export default async function StudioDemoPage({ params }) {
  const { id } = await params;
  const page = getDemoPage(id);
  if (!page) return null;
  const { jsonLd } = demoHead(page, SITE_ORIGIN);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <style dangerouslySetInnerHTML={{ __html: GUIDE_CSS }} />
      <GuideClient />
      <div dangerouslySetInnerHTML={{ __html: renderDemoHtml(page, getAllGuides().length, getGuideGroups()) }} />
    </>
  );
}
