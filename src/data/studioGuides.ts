// Public studio feature guides (/studios and /studios/<slug>): built from the per-studio knowledge base
// (src/data/studioKnowledgeBase.json, the same text the in-app assistant uses) and the studio deep-dive videos
// (src/data/studioDeepDives.ts). One guide per knowledge-base entry; the slug is the entry id.
import kb from './studioKnowledgeBase.json';
import { DEEP_DIVE_FAMILIES, deepDiveForStudio, type DeepDiveFamily } from './studioDeepDives';

export const SITE_NAME = 'SmartVideo GO';
export const SITE_ORIGIN = (process.env.NEXT_PUBLIC_SITE_URL || 'https://go.smartvid.app').replace(/\/$/, '');

/** Hub headings, in the order of the landing page's deep-dive families. */
export const GUIDE_CATEGORIES: readonly { id: DeepDiveFamily; blurb: string }[] = [
  { id: 'Create media', blurb: 'Generate images, video, audio, ads and thumbnails.' },
  { id: 'Characters and performance', blurb: 'Lip sync, motion, body swap, AI influencers and VFX.' },
  { id: 'Edit and finish', blurb: 'Clip, layer, edit and caption what you have made.' },
  { id: 'Plan and brand', blurb: 'Storyboards, brand kits, photo shoots and design chat.' },
  { id: 'Automate', blurb: 'Workflows, agents, recipes and ready-made apps.' },
  { id: 'Publish and grow', blurb: 'Video pages, social posting, outreach and cold email.' },
];

// Hero image used instead of the deep-dive poster where the poster frame is nearly empty: a frame taken from the same video.
const HERO_FRAMES: Record<string, string> = {
  edit: '/studio-guides/edit.jpg',
  layers: '/studio-guides/layers.jpg',
  lipsync: '/studio-guides/lipsync.jpg',
  'design-agent': '/studio-guides/design-agent.jpg',
  'brand-studio': '/studio-guides/brand-studio.jpg',
};

type Json = Record<string, any>;
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const strs = (v: unknown): string[] => arr(v).filter((x) => typeof x === 'string' && x.trim());

const clip = (s: string, n: number) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n - 1);
  return cut.slice(0, cut.lastIndexOf(' ') > 40 ? cut.lastIndexOf(' ') : cut.length).replace(/[,;:.\s]+$/, '') + '…';
};

export const slugify = (s: string) =>
  String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export type GuideFeature = { id: string; name: string; definition: string; whyToUse: string; inputRequired: string; restrictions: string };
export type Guide = ReturnType<typeof toGuide>;

function toGuide(e: Json) {
  const dive = deepDiveForStudio(e.id);
  const seen: Record<string, number> = {};
  const features: GuideFeature[] = arr(e.featureExplanations)
    .filter((f) => f && f.feature)
    .map((f) => {
      let id = slugify(f.feature) || 'feature';
      seen[id] = (seen[id] || 0) + 1;
      if (seen[id] > 1) id = `${id}-${seen[id]}`;
      return { id, name: f.feature, definition: f.explanation || '', whyToUse: f.whyToUse || '', inputRequired: f.inputRequired || '', restrictions: f.restrictions || '' };
    });
  const glossary = Array.isArray(e.glossary)
    ? arr(e.glossary).map((x) => ({ term: x.term, definition: x.definition || '' }))
    : Object.entries(e.glossary || {}).map(([term, definition]) => ({ term, definition: String(definition) }));
  const name: string = e.name;
  return {
    slug: e.id as string,
    name,
    route: (e.route as string) || '/studio',
    category: (dive?.family ?? 'Plan and brand') as DeepDiveFamily,
    tagline: dive?.tagline || '',
    shortDescription: (e.shortDescription as string) || '',
    description: (e.description as string) || '',
    fullDescription: (e.fullDescription as string) || '',
    bestFor: (e.bestFor as string) || '',
    whenToUse: strs(e.whenToUse),
    keyFeatures: strs(e.keyFeatures),
    features,
    steps: strs(e.howToSteps),
    gettingStarted: strs(e.gettingStarted),
    inputs: arr(e.inputDetails).filter((x) => x && x.name),
    modes: arr(e.modeExplanations).filter((m) => m && m.mode),
    outputs: strs(e.outputs),
    limitations: arr(e.limitationDetails).filter((x) => x && x.limitation),
    useCases: arr(e.useCases).filter((u) => u && u.title),
    workflows: arr(e.exampleWorkflows).filter((w) => w && w.title),
    problems: arr(e.commonProblems).filter((p) => p && p.problem),
    tips: [...strs(e.tips), ...strs(e.bestPractices)],
    faqs: arr(e.faqs).filter((q) => q && q.question && q.answer),
    glossary: glossary.filter((g) => g.term),
    relatedIds: strs(e.relatedStudios),
    relatedGuidance: arr(e.relatedStudioGuidance).filter((x) => x && x.studio),
    video: dive ? { src: dive.videoSrc, poster: HERO_FRAMES[e.id] || dive.posterSrc, seconds: dive.seconds } : null,
    poster: HERO_FRAMES[e.id] || dive?.posterSrc || '/thumbnails/seed-marketing-1.jpeg',
    seo: {
      title: `${name}: Features, How It Works & Complete Guide | ${SITE_NAME}`,
      description: clip(`${name}: ${e.description || e.shortDescription}`, 158),
      keywords: [...new Set([`${name} guide`, `${name} features`, `how to use ${name}`, ...features.slice(0, 6).map((f) => `${f.name} AI`)].map((k) => k.toLowerCase()))].join(', '),
    },
  };
}

const order = DEEP_DIVE_FAMILIES as readonly string[];
export const GUIDES = (kb.studios as Json[])
  .map(toGuide)
  .sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.name.localeCompare(b.name));

export const getGuide = (slug: string) => GUIDES.find((g) => g.slug === slug) ?? null;

export const GUIDES_BY_CATEGORY = GUIDE_CATEGORIES.map((c) => ({ ...c, guides: GUIDES.filter((g) => g.category === c.id) })).filter((c) => c.guides.length);

/** Related studios that have a guide, with why/when text from the knowledge base (matched by studio name). */
export const relatedGuides = (g: Guide) => {
  const byName = Object.fromEntries(g.relatedGuidance.map((x: Json) => [x.studio, x]));
  return g.relatedIds
    .map((id) => getGuide(id))
    .filter((r): r is Guide => Boolean(r))
    .map((r) => ({ guide: r, why: byName[r.name]?.relationship || '', whenToMove: byName[r.name]?.whenToMove || '' }));
};
