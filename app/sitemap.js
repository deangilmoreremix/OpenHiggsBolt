import { getAllGuides } from '../src/studioGuides/loadGuides';
import { UPGRADE_PRODUCTS } from '../src/data/upgradePricing';
import { guideUrl, hubUrl } from '../src/studioGuides/studioGuides.core.js';

/** The public studio guides: the hub plus one page per studio. */
export default function sitemap() {
  const now = new Date();
  return [
    { url: hubUrl(), lastModified: now },
    ...UPGRADE_PRODUCTS.map((p) => ({ url: `${hubUrl().replace(/\/studios\/?$/, '')}/offer/${p.id}`, lastModified: now })),
    ...getAllGuides().map((g) => ({ url: guideUrl(g.slug), lastModified: now })),
  ];
}
