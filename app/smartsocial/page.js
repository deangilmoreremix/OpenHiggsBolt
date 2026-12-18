import { renderSmartSocialHtml, smartsocialHead, SMARTSOCIAL_CSS, SMARTSOCIAL_ICONS } from '../../src/smartsocial/renderSmartSocial.js';
import { SITE_ORIGIN } from '../../src/studioGuides/studioGuides.core.js';

// Public SmartSocial page: no sign-in (middleware.js protects only the listed routes). Static copy, our own screenshots.
export function generateMetadata() {
  const h = smartsocialHead(SITE_ORIGIN);
  return {
    title: h.title,
    description: h.description,
    keywords: h.keywords,
    alternates: { canonical: h.canonical },
    icons: SMARTSOCIAL_ICONS,
    openGraph: { type: 'website', url: h.canonical, title: h.title, description: h.description, images: [h.image] },
    twitter: { card: 'summary_large_image', title: h.title, description: h.description, images: [h.image] },
  };
}

export default function SmartSocialPage() {
  const { jsonLd } = smartsocialHead(SITE_ORIGIN);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <style dangerouslySetInnerHTML={{ __html: SMARTSOCIAL_CSS }} />
      <div dangerouslySetInnerHTML={{ __html: renderSmartSocialHtml() }} />
    </>
  );
}
