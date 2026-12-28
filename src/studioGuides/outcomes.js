// The public /outcomes page: pick a goal, see the studios for it, open each studio's guide or demo.
// Same design as the studio guide and demo pages; pure string functions, shared by the Next.js page and the tests.
import { esc, img, topBar, footer } from './renderGuide.js';
import { demoHref, demoLength, GUIDE_ID_FOR_DEMO } from './demoPages.js';
import { SITE_NAME, SITE_ORIGIN } from './studioGuides.core.js';
import { TAB_LABELS, TAB_DESCRIPTIONS } from '../../components/studioMenuGroups.js';

// Studio ids are the shell's tab ids. Every id in TAB_LABELS sits under one goal (checked by a test).
export const STUDIO_GOALS = [
  { id: 'product-video', title: 'Sell a product with video', promise: 'Ads, brand campaigns and product films from your own product shots.',
    studios: ['marketing', 'brand-studio', 'motion-director'] },
  { id: 'ai-character', title: 'Create a character that can talk and move', promise: 'Design a face once, then give it a voice and a performance.',
    studios: ['ai-influencer', 'image', 'lipsync', 'recast', 'motion-control'] },
  { id: 'direct-film', title: 'Direct a film from an idea', promise: 'Plan the scenes, set the camera, add effects and sound.',
    studios: ['storyboard', 'cinema', 'video', 'vfx-studio', 'microdrama', 'audio'] },
  { id: 'get-watched', title: 'Make content people stop for', promise: 'Start from proven prompts, explain one idea well and earn the click.',
    studios: ['go-ai-viral', 'zackd', 'thumbnail-studio', 'smartsocial'] },
  { id: 'edit-repurpose', title: 'Edit and repurpose what you have', promise: 'Bring footage in, cut it into clips and clean up every frame.',
    studios: ['smartdownloader', 'clipping', 'smartchat', 'edit', 'layers'] },
  { id: 'win-clients', title: 'Find clients and close them', promise: 'Audit a business, reach out with personal video and practise the sales call.',
    studios: ['smartreports', 'agentsdr', 'smartwarmupai', 'video-outreach', 'smartsales'] },
  { id: 'automate', title: 'Put the work on repeat', promise: 'Turn a process into an agent or a workflow, or reach for any model.',
    studios: ['design-agent', 'workflows', 'agents', 'muapi-studio', 'apps'] },
];

// A studio with no screenshot of its own yet shows the Video Studio one.
const FALLBACK_IMAGE = '/studio-guides/shots/video.jpg';

/** One tile per studio: the guide if it has one, else its demo page, else the studio itself (sign-in). */
export function outcomeTiles(guides, demos) {
  return Object.fromEntries(Object.entries(TAB_LABELS).map(([id, name]) => {
    const guide = guides.find((g) => g.studioId === id);
    const demo = demos.find((d) => (GUIDE_ID_FOR_DEMO[d.id] || d.id) === id && d.id !== 'caption-studio' && d.id !== 'personalization');
    const guideHref = guide ? `/studios/${encodeURIComponent(guide.slug)}/` : '';
    // /banner.png is the guides' generic last-resort image, not a picture of the studio, so it is not used here.
    const own = guide && guide.thumbnail !== '/banner.png' ? guide.thumbnail : '';
    return [id, {
      id, name,
      description: TAB_DESCRIPTIONS[id],
      image: own || demo?.posterSrc || FALLBACK_IMAGE,
      href: guideHref || (demo ? demoHref(demo.id) : `/studio/${id}`),
      action: guide ? 'Read the guide' : demo ? 'Watch the demo' : 'Open the studio',
      demoHref: guide && demo ? demoHref(demo.id) : '',
      seconds: demo?.seconds || 0,
    }];
  }));
}

const tile = (t) => `<div class="sg-tile"><a href="${esc(t.href)}" style="display:block;text-decoration:none">${img(t.image, `${t.name} screenshot`)}<div><strong>${esc(t.name)}</strong><p>${esc(t.description)}</p><span class="count">${t.action} →</span></div></a>${t.demoHref ? `<div style="padding-top:0"><a class="count" href="${esc(t.demoHref)}" aria-label="Watch the ${esc(t.name)} demo" style="margin:0">▶ Watch ${demoLength(t.seconds)} demo</a></div>` : ''}</div>`;

export function renderOutcomesHtml(tiles, guideCount, guideGroups = []) {
  return `<div class="sg" data-guide="outcomes">${topBar()}<main class="sg-wrap">
  <nav class="sg-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span aria-current="page">Outcomes</span></nav>
  <section class="sg-hero" style="grid-template-columns:1fr"><div>
    <span class="sg-eyebrow">Outcomes</span>
    <h1>Pick your outcome. <em>We'll show you the studio.</em></h1>
    <p class="sg-lead">Start from what you want to get done, then open each studio's guide or demo: what it does, how to use it and what it needs.</p>
    <div class="sg-cta"><a class="sg-btn primary" href="/studios/">Browse all studio guides</a><a class="sg-btn ghost" href="/demos/">Watch studio demos</a></div>
  </div></section>
  <nav class="sg-toc" aria-label="Outcomes"><strong>Outcomes</strong><ul>${STUDIO_GOALS.map((x) => `<li><a href="#${x.id}">${esc(x.title)}</a></li>`).join('')}</ul></nav>
  ${STUDIO_GOALS.map((x) => `<section class="sg-cat" id="${x.id}" aria-labelledby="${x.id}-h"><h2 id="${x.id}-h">${esc(x.title)}</h2><p class="sg-sub">${esc(x.promise)}</p>
    <div class="sg-rel">${x.studios.map((id) => tile(tiles[id])).join('')}</div></section>`).join('')}
  </main>${footer(guideCount, guideGroups)}</div>`;
}

export function outcomesHead(tiles, origin = SITE_ORIGIN) {
  const url = `${origin}/outcomes/`;
  const listed = STUDIO_GOALS.flatMap((x) => x.studios).map((id) => tiles[id]);
  return {
    title: `Pick your outcome: find the right AI studio | ${SITE_NAME}`,
    description: `Pick what you want to get done, such as selling a product with video, directing a film or finding clients, and open the right ${SITE_NAME} studio.`,
    canonical: url,
    image: `${origin}${FALLBACK_IMAGE}`,
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Pick your outcome', url,
        mainEntity: { '@type': 'ItemList', itemListElement: listed.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: `${origin}${t.href}` })) } },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: 'Outcomes', item: url }] },
    ],
  };
}
