import type { Page } from '@playwright/test';
import type { DemoStudio } from '../studios';

const P = 'public/media/promptfeed/previews';
const IMAGES = [
  '2783_premium-photorealistic-fashion-commercial-and-behind-the-sce.jpg',
  '1507_15-second-hyper-realistic-cinematic-luxury-jewelry-commercia.jpg',
  '2082_tresemm-luxury-haircare-commercial.jpg',
  '3052_kitkat-break-focus-commercial.jpg',
  '2984_the-decadent-snap-artisanal-chocolate-bar-video-prompt.jpg',
  '1530_cinematic-vertical-beauty-vlog-for-skincare-product.jpg',
  '3275_glow-up-time.jpg',
  '2477_30-second-vertical-ai-ugc-product-commercial-for-premium-cof.jpg',
];

const ORIGIN = process.env.DEMO_BASE_URL || 'http://localhost:3111';

const RECORDS = [
  { t: 'Luxury fashion campaign, golden hour runway', p: 'Premium photorealistic fashion commercial, model in a flowing red dress walking a sunlit runway, shallow depth of field, 85mm, warm golden-hour rim light, editorial colour grade.', cat: 'fashion', model: 'gptimage', who: 'lumen_studio', likes: 1840 },
  { t: 'Luxury jewelry macro commercial', p: 'Hyper-realistic cinematic luxury jewelry commercial, diamond necklace on black velvet, macro lens, soft sparkle highlights, slow push-in.', cat: 'product', model: 'nanobanana', who: 'gemframe', likes: 960 },
  { t: 'Luxury haircare product hero', p: 'Silky haircare commercial, glossy hair flowing in slow motion, bottle hero shot on a pearl pedestal, soft studio light.', cat: 'beauty', model: 'gptimage', who: 'saloncraft', likes: 720 },
  { t: 'Chocolate break focus ad', p: 'Candy bar snapping in half with a crisp macro shot, crumbs floating in slow motion, warm red and gold palette, appetizing close-up.', cat: 'food', model: 'seedance', who: 'snapfoods', likes: 540 },
  { t: 'Artisanal chocolate bar close-up', p: 'The decadent snap: artisanal chocolate bar on a slate board, steam from a coffee cup, shallow depth of field, moody food photography.', cat: 'food', model: 'gptimage', who: 'cacao_lab', likes: 410 },
  { t: 'Skincare vertical beauty vlog', p: 'Cinematic vertical beauty vlog for a skincare product, dewy skin, bathroom morning light, handheld camera, soft focus.', cat: 'beauty', model: 'nanobanana', who: 'glowdaily', likes: 388 },
  { t: 'Glow-up time transformation', p: 'Glow-up transformation reveal, before and after split, vibrant magenta backlight, fashion editorial style.', cat: 'fashion', model: 'gptimage', who: 'glowup_ai', likes: 295 },
  { t: 'Premium coffee UGC ad, vertical', p: '30-second vertical AI UGC product commercial for premium coffee, barista pour-over, steam rising, cozy cafe ambience.', cat: 'food', model: 'seedance', who: 'brewmotion', likes: 260 },
];

function toRecord(r: (typeof RECORDS)[number], i: number) {
  const slug = r.t.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const url = `${ORIGIN}/__demo_media__/image/${i}`;
  return {
    id: `demo-${i}`, slug, imglumeId: 9000 + i, revision: '1', title: r.t, prompt: r.p,
    mediaType: 'image', recommendedModel: r.model, sourceModels: [r.model], categories: [r.cat],
    tags: [r.cat, 'commercial'], language: 'en',
    recommended: { quality: 'high', aspectRatio: '16:9', durationSeconds: null, generateAudio: null },
    source: {
      platform: 'x', postId: `100${i}`, url: `https://x.com/${r.who}/status/100${i}`,
      author: { handle: r.who, name: r.who },
      publishedAt: new Date(Date.UTC(2026, 9, 28 - i)).toISOString(), discoveredAt: new Date(Date.UTC(2026, 9, 29)).toISOString(),
      engagement: { likes: r.likes, reposts: Math.round(r.likes / 8), replies: Math.round(r.likes / 20) },
      attribution: `@${r.who}`, license: 'CC-BY-4.0', rightsHolder: r.who,
    },
    media: [{ type: 'image', role: 'result', previewUrl: url, posterUrl: null, sourceUrl: url, altText: r.t, width: 1280, height: 720, license: 'CC-BY-4.0', rightsHolder: r.who }],
    curation: { creator: 'ImgLume', url: 'https://imglume.com', recordUrl: 'https://imglume.com', license: 'CC-BY-4.0', contributions: [] },
    provenance: { discoveredBy: 'ByRadar', collection: 'demo', importedAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    isViral: r.likes > 500,
  };
}

async function setup(page: Page) {
  await page.route('**/api/go-ai-viral/prompts**', (route) => {
    const u = new URL(route.request().url());
    const q = (u.searchParams.get('search') || '').toLowerCase();
    const cat = u.searchParams.get('category') || '';
    const model = u.searchParams.get('model') || '';
    let all = RECORDS.map(toRecord);
    if (q) all = all.filter((r) => `${r.title} ${r.prompt} ${r.tags.join(' ')}`.toLowerCase().includes(q));
    if (cat) all = all.filter((r) => r.categories.includes(cat));
    if (model) all = all.filter((r) => r.recommendedModel === model);
    const cats: Record<string, { total: number }> = {};
    const models: Record<string, number> = {};
    RECORDS.forEach((r) => {
      cats[r.cat] = { total: (cats[r.cat]?.total || 0) + 1 };
      models[r.model] = (models[r.model] || 0) + 1;
    });
    return route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({
        data: all,
        pagination: { page: 1, pageSize: 24, total: all.length, totalPages: 1 },
        meta: {
          stats: {
            schemaVersion: '1', generatedAt: new Date().toISOString(), total: 1248, mediaTypes: { image: 1010, video: 238 },
            authors: 412, sourcePosts: 1190, mediaAssets: 1500, categories: cats, recommendedModels: models, sourceModels: models, languages: { en: 1100 },
          },
          availableCategories: Object.keys(cats), availableModels: Object.keys(models),
          availableNiches: [], availableSubNiches: {}, fetchedAt: Date.now(),
        },
      }),
    });
  });
  await page.route('**/api/go-ai-viral/seedance**', (route) =>
    route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ data: [], pagination: { page: 1, pageSize: 24, total: 0, totalPages: 1 }, meta: { stats: null, availableLanguages: [], fetchedAt: Date.now() } }),
    }),
  );
}

const def: DemoStudio = {
  id: 'go-ai-viral',
  route: '/studio/go-ai-viral',
  label: 'GO Viral AI',
  result: 'image',
  files: { image: IMAGES.map((f) => `${P}/${f}`) },
  gated: true,
  setup,
  steps: [
    { do: 'wait', ms: 1500 },
    { do: 'type', target: { selector: 'input[aria-label="Search prompts"]' }, text: 'luxury' },
    { do: 'wait', ms: 1500 },
    { do: 'click', target: { role: 'button', name: /^All categories$/ }, pause: 600 },
    { do: 'click', target: { role: 'button', name: /fashion/i, nth: 0 }, pause: 1200 },
    { do: 'click', target: { role: 'button', name: /^View Prompt$/ }, pause: 1500 },
    { do: 'click', target: { role: 'button', name: /copy prompt/i }, pause: 1500 },
    { do: 'shot', name: '05-copied' },
    { do: 'click', target: { selector: '[role="dialog"][aria-label="Image viewer"] button:has-text("Create This Style")' }, pause: 1500 },
    { do: 'shot', name: '06-picker' },
  ],
  done: null,
  expectVisible: [/open in\.\.\./i, /luxury/i],
  holdMs: 3000,
};
export default def;
