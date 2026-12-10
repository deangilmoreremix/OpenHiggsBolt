import { getAllGuides } from '../src/studioGuides/loadGuides';

const BASE = 'https://go.smartvid.app';

/** The public studio guides: the hub plus one page per studio. */
export default function sitemap() {
  const now = new Date();
  return [
    { url: `${BASE}/studios`, lastModified: now },
    ...getAllGuides().map((g) => ({ url: `${BASE}/studios/${g.slug}`, lastModified: now })),
  ];
}
