import type { Metadata } from 'next';
import { GUIDES, SITE_NAME, SITE_ORIGIN } from '@/data/studioGuides';
import { GUIDE_CSS, guideJsonLd, jsonLdScript, renderHubHtml } from '@/lib/studioGuidesRender';

export const metadata: Metadata = {
  title: `Studio Guides: Every ${SITE_NAME} Studio, Feature by Feature`,
  description: `${GUIDES.length} guides covering every ${SITE_NAME} studio: what each feature does, what it needs, step-by-step use and a full video walkthrough.`,
  alternates: { canonical: `${SITE_ORIGIN}/studios` },
};

export default function StudiosHubPage() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: GUIDE_CSS }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(guideJsonLd(null, SITE_ORIGIN)) }} />
      <div dangerouslySetInnerHTML={{ __html: renderHubHtml() }} />
    </>
  );
}
