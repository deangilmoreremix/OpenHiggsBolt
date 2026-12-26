import { getAllGuides } from '../src/studioGuides/loadGuides';
import { SITE_ORIGIN, guideUrl, hubUrl } from '../src/studioGuides/studioGuides.core.js';

/** The public studio guides: the hub plus one page per studio. */
export default function sitemap() {
  const now = new Date();
  return [
    { url: hubUrl(), lastModified: now },
    { url: `${SITE_ORIGIN}/smartsocial/`, lastModified: now },
    { url: `${SITE_ORIGIN}/smartsocial-demo/`, lastModified: now },
    ...['terms', 'privacy', 'support'].map((slug) => ({ url: `${SITE_ORIGIN}/${slug}/`, lastModified: now })),
    ...getAllGuides().map((g) => ({ url: guideUrl(g.slug), lastModified: now })),
  ];
}
