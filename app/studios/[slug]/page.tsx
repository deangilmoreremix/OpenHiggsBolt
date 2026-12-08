import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GUIDES, SITE_ORIGIN, getGuide } from '@/data/studioGuides';
import { GUIDE_CSS, guideJsonLd, jsonLdScript, renderGuideHtml } from '@/lib/studioGuidesRender';

export const dynamicParams = false;
export const generateStaticParams = () => GUIDES.map((g) => ({ slug: g.slug }));

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const g = getGuide((await params).slug);
  if (!g) return {};
  const url = `${SITE_ORIGIN}/studios/${g.slug}`;
  return {
    title: g.seo.title,
    description: g.seo.description,
    keywords: g.seo.keywords,
    alternates: { canonical: url },
    openGraph: { title: g.seo.title, description: g.seo.description, url, type: 'article', images: [{ url: `${SITE_ORIGIN}${g.poster}` }] },
    twitter: { card: 'summary_large_image', title: g.seo.title, description: g.seo.description },
  };
}

export default async function StudioGuidePage({ params }: Props) {
  const g = getGuide((await params).slug);
  if (!g) notFound();
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: GUIDE_CSS }} />
      {guideJsonLd(g, SITE_ORIGIN).map((ld, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(ld) }} />
      ))}
      <div dangerouslySetInnerHTML={{ __html: renderGuideHtml(g) }} />
    </>
  );
}
