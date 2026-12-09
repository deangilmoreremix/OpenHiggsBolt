import { GUIDE_CSS, renderGuideHtml } from '../../../src/studioGuides/renderGuide.js';
import GuideClient from "../GuideClient";
import { getAllGuides, getGuideBySlug } from '../../../src/studioGuides/loadGuides.js';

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
    alternates: { canonical: `/studios/${g.slug}` },
  };
}

export default async function StudioGuidePage({ params }) {
  const { slug } = await params;
  const g = getGuideBySlug(slug);
  if (!g) return null;
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: GUIDE_CSS }} />
      <GuideClient />
      <div dangerouslySetInnerHTML={{ __html: renderGuideHtml(g, getAllGuides().length) }} />
    </>
  );
}
