import type { DemoStudio } from '../studios';

const P = 'public/media/promptfeed/previews';
const origin = process.env.DEMO_BASE_URL || 'http://localhost:3111';
const img = (i: number) => `${origin}/__demo_media__/image/${i}`;

const BRAND = {
  id: 'demo-brand-1',
  url: 'https://lumiere-jewelry.com',
  brand_name: 'Lumière Jewelry',
  industry: 'Luxury jewelry',
  tagline: 'Light, worn close.',
  value_proposition: 'Hand-finished diamond jewelry designed to be worn every day.',
  target_audience: 'Design-minded buyers, 28-45, gifting and self-purchase',
  tone_of_voice: 'Elegant, warm, confident',
  brand_personality: 'Refined, timeless, intimate',
  key_messages: 'Ethically sourced diamonds, Lifetime care, Made to be lived in',
  primary_colors: '#111111, #C9A24B',
  secondary_colors: '#F5EFE6, #7A6A53',
  fonts: 'Playfair Display, Inter',
  imagery_style: 'Dark velvet, soft rim light, macro details',
  layout_style: 'Generous negative space, centered hero product',
  logo_url: '',
  screenshot_url: img(0),
};

const CAMPAIGN = {
  id: 'demo-campaign-1',
  brand_id: BRAND.id,
  goal: 'product_launch',
  concepts: [
    { title: 'Light, Worn Close', tagline: 'Diamonds that move with you', visualTheme: 'Macro ring shots on dark velvet with golden rim light', copyAngle: 'Intimacy' },
    { title: 'The First Sparkle', tagline: 'Meet the new Aurora collection', visualTheme: 'Unboxing moment, soft bokeh, warm tones', copyAngle: 'Anticipation' },
    { title: 'Made to Be Lived In', tagline: 'Everyday luxury, no occasion needed', visualTheme: 'Lifestyle portraits in natural light', copyAngle: 'Daily wear' },
    { title: 'Crafted by Hand', tagline: 'Every facet, finished by a person', visualTheme: 'Workshop details, hands, tools', copyAngle: 'Craft' },
  ],
};

const ASSETS = [
  { id: 'a1', campaign_id: CAMPAIGN.id, platform: 'instagram_feed', headline: 'Light, worn close.', body: 'Meet Aurora: hand-finished diamonds made for every day.', cta: 'Shop the collection', image_url: img(0) },
  { id: 'a2', campaign_id: CAMPAIGN.id, platform: 'linkedin', headline: 'Craft you can see', body: 'Every facet finished by hand in our studio.', cta: 'Meet the makers', image_url: img(1) },
];

const def: DemoStudio = {
  id: 'brand-studio',
  route: '/brand-studio',
  label: 'Brand Studio',
  result: 'image',
  files: {
    image: [
      `${P}/1521_luxury-diamond-ring-commercial-storyboard.jpg`,
      `${P}/1507_15-second-hyper-realistic-cinematic-luxury-jewelry-commercia.jpg`,
    ],
  },
  gated: true,
  steps: [
    { do: 'type', target: { selector: 'input[type=url]' }, text: 'https://lumiere-jewelry.com' },
    { do: 'click', target: { role: 'button', name: /analyze/i } },
    { do: 'wait', ms: 5500 },
    { do: 'shot', name: '03-brand-dna' },
    { do: 'click', target: { role: 'button', name: /new campaign/i }, pause: 1200 },
    { do: 'click', target: { role: 'button', name: /product launch/i }, pause: 800 },
    { do: 'type', target: { selector: 'textarea' }, text: 'Dark velvet, golden rim light, macro close-ups of the new ring.' },
    { do: 'click', target: { role: 'button', name: /generate 4 concepts/i } },
    { do: 'wait', ms: 2500 },
    { do: 'click', target: { text: /^Light, Worn Close$/ }, pause: 800 },
    { do: 'click', target: { role: 'button', name: /^Instagram Feed$/ }, pause: 600 },
    { do: 'click', target: { role: 'button', name: /^LinkedIn$/ }, pause: 600 },
    { do: 'click', target: { role: 'button', name: /generate selected assets/i } },
    { do: 'wait', ms: 4000 },
  ],
  done: null,
  expectVisible: [/generated assets/i, /Light, worn close/i],
  holdMs: 4000,
  setup: async (page) => {
    const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
    let brandCreated = false;
    let campaignCreated = false;
    let assetsCreated = false;
    await page.route(/\/api\/brands(\?.*)?$/, (route) => {
      if (route.request().method() === 'POST') {
        brandCreated = true;
        return route.fulfill(json({ id: BRAND.id }));
      }
      return route.fulfill(json({ data: brandCreated ? [BRAND] : [] }));
    });
    await page.route(/\/api\/brand(\?.*)?$/, (route) => route.fulfill(json(BRAND)));
    await page.route(/\/api\/campaigns(\?.*)?$/, (route) => {
      if (route.request().method() === 'POST') {
        campaignCreated = true;
        return route.fulfill(json({ id: CAMPAIGN.id }));
      }
      return route.fulfill(json(campaignCreated ? [CAMPAIGN] : []));
    });
    await page.route(/\/api\/assets(\?.*)?$/, (route) => {
      if (route.request().method() === 'POST') {
        assetsCreated = true;
        return route.fulfill(json(ASSETS[0]));
      }
      return route.fulfill(json(assetsCreated ? ASSETS : []));
    });
  },
};
export default def;
