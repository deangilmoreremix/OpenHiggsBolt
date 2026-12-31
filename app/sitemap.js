import { getAllGuides } from '../src/studioGuides/loadGuides';
import { getAllDemos } from '../src/studioGuides/loadDemoPages.js';
import { demoHref } from '../src/studioGuides/demoPages.js';
import { SITE_ORIGIN, guideUrl, hubUrl } from '../src/studioGuides/studioGuides.core.js';

/** The public studio guides: the hub plus one page per studio. */
export default function sitemap() {
  const now = new Date();
  return [
    { url: hubUrl(), lastModified: now },
    { url: `${SITE_ORIGIN}/outcomes/`, lastModified: now },
    { url: `${SITE_ORIGIN}/smartsocial/`, lastModified: now },
    { url: `${SITE_ORIGIN}/smartsocial-demo/`, lastModified: now },
    ...['terms', 'privacy', 'support'].map((slug) => ({ url: `${SITE_ORIGIN}/${slug}/`, lastModified: now })),
    { url: `${SITE_ORIGIN}/smartchat-demo/`, lastModified: now },
    ...getAllGuides().map((g) => ({ url: guideUrl(g.slug), lastModified: now })),
    { url: `${SITE_ORIGIN}/demos/`, lastModified: now },
    ...getAllDemos().map((d) => ({ url: `${SITE_ORIGIN}${demoHref(d.id)}`, lastModified: now })),
  ];
}
