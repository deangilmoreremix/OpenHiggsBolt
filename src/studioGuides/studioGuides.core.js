// Public studio guide pages (/studios and /studios/<slug>) built from the
// per-studio knowledge files in src/data/askKb/<studio>.json. Pure JS with no
// browser or build-only APIs, so the Next.js pages and the tests share it.
// Pages render the same HTML design as the other studio guide pages.

export const SITE_NAME = 'SmartVideo GO';
/** Public origin the guides are served from; canonical URLs, Open Graph URLs and the sitemap are built on it. */
export const SITE_ORIGIN = 'https://go.smartvid.app';
/** The one public address of the hub and of each guide: full origin, trailing slash. */
export const hubUrl = (origin = SITE_ORIGIN) => `${String(origin).replace(/\/$/, '')}/studios/`;
export const guideUrl = (slug, origin = SITE_ORIGIN) => `${hubUrl(origin)}${slug}/`;

// Category order and the heading shown on the hub.
export const GUIDE_CATEGORIES = [
  { id: 'Image', title: 'Image Studios', blurb: 'Generate, edit, upscale and brand still images.' },
  { id: 'Video', title: 'Video Studios', blurb: 'Generate, direct, animate, voice and finish video.' },
  { id: 'Generate', title: 'Quick Generators', blurb: 'Single-purpose pages and an all-in-one hub for fast image and video generation.' },
  { id: 'Brand', title: 'Brand & Campaigns', blurb: 'Brand kits, product photo shoots, campaigns and asset editing.' },
  { id: 'Agents', title: 'AI Agents & Automation', blurb: 'Agents and tools that plan, build, personalize and send video for you.' },
];

// Studio id -> guide category.
const CATEGORY_BY_STUDIO = {
  image: 'Image', 'thumbnail-studio': 'Image', recast: 'Image', layers: 'Image', 'ai-influencer': 'Image',
  'photo-studio': 'Image', edit: 'Image',
  video: 'Video', audio: 'Video', clipping: 'Video', lipsync: 'Video', cinema: 'Video', storyboard: 'Video',
  'vfx-studio': 'Video', 'go-ai-viral': 'Video', 'motion-director': 'Video', 'motion-control': 'Video', zackd: 'Video',
  apps: 'Generate', 'muapi-studio': 'Generate',
  marketing: 'Brand', 'social-publishing': 'Brand', 'brand-studio': 'Brand', 'video-pages': 'Brand',
  'smartdownloader': 'Video', 'caption-studio': 'Video', 'video-outreach': 'Brand', recipes: 'Generate',
  agents: 'Agents', 'design-agent': 'Agents', workflows: 'Agents', smartwarmupai: 'Agents', agentsdr: 'Agents', smartsales: 'Agents', smartreports: 'Agents',
};

// Used only for a studio with no video poster.
const DEFAULT_IMAGE = '/banner.png';

export function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const arr = (v) => (Array.isArray(v) ? v : []);
const strs = (v) => arr(v).filter((x) => typeof x === 'string' && x.trim());

function clip(s, n) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n - 1);
  return cut.slice(0, cut.lastIndexOf(' ') > 40 ? cut.lastIndexOf(' ') : cut.length).replace(/[,;:.\s]+$/, '') + '…';
}

// Glossary is a {term: definition} object in most files, a list in a few.
function glossaryList(g) {
  if (Array.isArray(g)) return g.filter((x) => x && x.term).map((x) => ({ term: x.term, definition: x.definition || '' }));
  if (g && typeof g === 'object') return Object.entries(g).map(([term, definition]) => ({ term, definition: String(definition) }));
  return [];
}

function titled(list, toObj) {
  return arr(list).map((x) => (typeof x === 'string' ? toObj(x) : x)).filter(Boolean);
}

function uniqueIds(names) {
  const seen = {};
  return names.map((n) => {
    const id = slugify(n) || 'feature';
    if (seen[id]) {
      seen[id] += 1;
      return `${id}-${seen[id]}`;
    }
    seen[id] = 1;
    return id;
  });
}

/**
 * Build the guides.
 * @param {Record<string, object>} kbByStudio knowledge files keyed by studio id (e.g. "image")
 * @param {{ includeUnlisted?: boolean }} [options]
 * @param {Record<string, {video?: string, poster?: string, seconds?: number, image: string, tagline?: string, videos?: object[], videosIntro?: string}>} [media]
 *        the studio's tour video, hero image, tagline and extra videos, keyed by studio id (see loadGuides.js)
 */
export function buildGuides(kbByStudio, { includeUnlisted = false } = {}, media = {}) {
  const ids = Object.keys(kbByStudio).filter((id) => !id.startsWith('_') && (includeUnlisted || kbByStudio[id]));
  const guides = ids.sort().map((studioId) => {
    const kb = kbByStudio[studioId];
    const name = kb.name || studioId;
    const fx = arr(kb.featureExplanations).filter((f) => f && f.feature);
    const featureIds = uniqueIds(fx.map((f) => f.feature));
    const features = fx.map((f, i) => ({
      id: featureIds[i],
      name: f.feature,
      definition: f.explanation || '',
      // A longer plain-language write-up of the feature (two short paragraphs), when one has been written.
      details: f.details || '',
      whyToUse: f.whyToUse || '',
      inputRequired: f.inputRequired || '',
      restrictions: f.restrictions || '',
    }));
    const m = media[studioId];
    // A live screenshot of the feature itself, when one was captured and matched (src/studioGuides/shots.json).
    for (const f of features) {
      const s = m && m.featureShots && m.featureShots[f.name];
      if (s) { f.screenshot = s.src; f.caption = s.caption || ''; f.hasOwnScreenshot = true; }
    }
    const keywords = [`${name} guide`, `${name} features`, `how to use ${name}`, ...features.slice(0, 6).map((f) => `${f.name} AI`)];
    return {
      slug: slugify(name),
      studioId,
      // Stored without the leading slash: the renderer builds the link as `/${route}`.
      route: String(kb.route || `/studio/${studioId}`).replace(/^\/+/, ''),
      name,
      category: CATEGORY_BY_STUDIO[studioId] || 'Agents',
      shortDescription: kb.shortDescription || '',
      description: kb.description || '',
      fullDescription: kb.fullDescription || '',
      bestFor: kb.bestFor || '',
      whenToUse: strs(kb.whenToUse),
      keyFeatures: strs(kb.keyFeatures),
      features,
      howToUse: kb.howToUse || '',
      steps: strs(kb.howToSteps),
      gettingStarted: strs(kb.gettingStarted),
      inputs: arr(kb.inputDetails).filter((x) => x && x.name),
      modes: titled(kb.modeExplanations, null)
        .filter((m) => m && m.mode)
        .map((m) => ({ mode: m.mode, description: m.description || m.explanation || '', useCase: m.useCase || '' })),
      modelCapabilities: kb.modelCapabilities || '',
      outputs: strs(kb.outputs),
      limitations: arr(kb.limitationDetails).filter((x) => x && x.limitation),
      useCases: titled(kb.useCases, (s) => ({ title: s, description: '', steps: [] })).filter((u) => u.title),
      workflows: titled(kb.exampleWorkflows, (s) => ({ title: s, steps: [] })).filter((w) => w.title),
      problems: titled(kb.commonProblems, (s) => ({ problem: s })).filter((p) => p.problem),
      tips: [...strs(kb.tips), ...strs(kb.bestPractices)],
      faqs: arr(kb.faqs).filter((q) => q && q.question && q.answer),
      glossary: glossaryList(kb.glossary),
      relatedRoutes: strs(kb.relatedStudios),
      relatedGuidance: arr(kb.relatedStudioGuidance).filter((x) => x && x.studio),
      // The studio's narrated how-to video (public/deep-dives); the hero image is a frame of it.
      tour: m && m.video ? { video: m.video, poster: m.poster, seconds: Math.round(m.seconds || 0), captions: '' } : null,
      // The studio's short promo (public/demos): {name, src, poster, seconds}. Shown as the guide's "Promo video" section.
      promo: m && m.promo ? m.promo : null,
      // Extra videos for this studio: {title, src, poster, seconds, description}.
      videos: (m && m.videos) || [],
      videosIntro: (m && m.videosIntro) || '',
      thumbnail: (m && m.image) || DEFAULT_IMAGE,
      overview: (m && m.image) || DEFAULT_IMAGE,
      tagline: (m && m.tagline) || '',
      seo: {
        title: `${name}: Features, How It Works & Complete Guide | ${SITE_NAME}`,
        description: clip(`${name}: ${kb.description || kb.shortDescription}`, 158),
        keywords: [...new Set(keywords.map((k) => k.toLowerCase()))].join(', '),
      },
    };
  });

  // Related studios: match by studio id or by the route, then link to the guide.
  const byRoute = Object.fromEntries(guides.map((g) => [g.studioId, g]));
  for (const g of guides) {
    const guidance = {};
    for (const x of g.relatedGuidance) guidance[x.studio] = x;
    g.related = g.relatedRoutes
      .map((id) => byRoute[id])
      .filter(Boolean)
      .map((r) => {
        const info = guidance[r.studioId] || guidance[r.name] || {};
        return { slug: r.slug, name: r.name, shortDescription: r.shortDescription, thumbnail: r.thumbnail, why: info.relationship || info.why || '', whenToMove: info.whenToMove || '' };
      });
  }

  const order = GUIDE_CATEGORIES.map((c) => c.id);
  guides.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.name.localeCompare(b.name));
  return guides;
}

export function groupByCategory(guides) {
  return GUIDE_CATEGORIES.map((c) => ({ ...c, guides: guides.filter((g) => g.category === c.id) })).filter((c) => c.guides.length);
}
