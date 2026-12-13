import { GUIDE_CSS, guideHead, renderGuideHtml } from '../../../src/studioGuides/renderGuide.js';
import GuideClient from "../GuideClient";
import { getAllGuides, getGuideBySlug, getGuideGroups } from '../../../src/studioGuides/loadGuides.js';
import { SITE_NAME, SITE_ORIGIN, guideUrl } from '../../../src/studioGuides/studioGuides.core.js';

export const dynamicParams = false;

export function generateStaticParams() {
  return getAllGuides().map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const g = getGuideBySlug(slug);
  if (!g) return {};
  const { image } = guideHead(g, SITE_ORIGIN, getGuideGroups());
  return {
    title: g.seo.title,
    description: g.seo.description,
    keywords: g.seo.keywords,
    alternates: { canonical: guideUrl(g.slug) },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      url: guideUrl(g.slug),
      title: g.seo.title,
      description: g.seo.description,
      images: [image],
    },
    twitter: { card: 'summary_large_image', title: g.seo.title, description: g.seo.description, images: [image] },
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
      <div dangerouslySetInnerHTML={{ __html: renderGuideHtml(g, getAllGuides().length, getGuideGroups()) }} />
    </>
  );
}
