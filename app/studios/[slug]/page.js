import { GUIDE_CSS, guideHead, renderGuideHtml } from '../../../src/studioGuides/renderGuide.js';
import GuideClient from "../GuideClient";
import { getAllGuides, getGuideBySlug, getGuideGroups } from '../../../src/studioGuides/loadGuides.js';
import { SITE_NAME, SITE_ORIGIN } from '../../../src/studioGuides/studioGuides.core.js';

export const dynamicParams = false;

export function generateStaticParams() {
  return getAllGuides().map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const g = getGuideBySlug(slug);
  if (!g) return {};
  return {
    title: g.seo.title,
    description: g.seo.description,
    keywords: g.seo.keywords,
    alternates: { canonical: `${SITE_ORIGIN}/studios/${g.slug}/` },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      url: `${SITE_ORIGIN}/studios/${g.slug}/`,
      title: g.seo.title,
      description: g.seo.description,
    },
  };
}

export default async function StudioGuidePage({ params }) {
  const { slug } = await params;
  const g = getGuideBySlug(slug);
  if (!g) return null;
  const { jsonLd } = guideHead(g, SITE_ORIGIN, getGuideGroups());
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <style dangerouslySetInnerHTML={{ __html: GUIDE_CSS }} />
      <GuideClient />
      <div dangerouslySetInnerHTML={{ __html: renderGuideHtml(g, getAllGuides().length) }} />
    </>
  );
}
