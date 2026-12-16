import { getAllGuides } from '../src/studioGuides/loadGuides';
import { getAllDemos } from '../src/studioGuides/loadDemoPages.js';
import { demoHref } from '../src/studioGuides/demoPages.js';
import { SITE_ORIGIN } from '../src/studioGuides/studioGuides.core.js';
import { guideUrl, hubUrl } from '../src/studioGuides/studioGuides.core.js';

/** The public studio guides: the hub plus one page per studio. */
export default function sitemap() {
  const now = new Date();
  return [
    { url: hubUrl(), lastModified: now },
    ...getAllGuides().map((g) => ({ url: guideUrl(g.slug), lastModified: now })),
    { url: `${SITE_ORIGIN}/demos/`, lastModified: now },
    ...getAllDemos().map((d) => ({ url: `${SITE_ORIGIN}${demoHref(d.id)}`, lastModified: now })),
  ];
}
