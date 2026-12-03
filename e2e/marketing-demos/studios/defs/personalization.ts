// Personalization modal recorded from a generated video (Video Studio -> Personalize). Selectors verified
// against the live UI; API shapes follow e2e/personalization-*.spec.ts.
import type { Page, Route } from '@playwright/test';
import type { DemoStudio } from '../studios';

const P = 'public/media/promptfeed/previews';
const ORIGIN = process.env.DEMO_BASE_URL || 'http://localhost:3111';
const img = (i: number) => `${ORIGIN}/__demo_media__/image/${i}`;

const asset = (i: number, category: string, section: string | null) => ({
  id: `asset-${i}`, sourceUrl: img(i), previewUrl: img(i), sourceType: 'WEBSITE', category,
  confidence: 0.9, qualityScore: 0.9, relevanceScore: 0.9, selected: true, recommended: true,
  rejected: false, assignedSection: section, autoAssigned: true,
});

async function setup(page: Page) {
  // The uploaded source is a video, so the Personalize preview must get a playable video URL.
  await page.route('**/api/v1/upload_file', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: `${ORIGIN}/__demo_media__/video/0` }) }),
  );
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

  await page.route('**/api/personalization/project**', (r) => json(r, { projects: [], sourceFilter: 'not-requested' }));
  await page.route('**/api/personalization/leads**', (r) => json(r, { leads: [] }));
  await page.route('**/api/personalization/saved-searches**', (r) => json(r, { searches: [] }));
  await page.route('**/api/personalization/lead-feedback**', (r) => json(r, { feedback: [] }));
  await page.route('**/api/personalization/record**', (r) => json(r, { ok: true }));
  await page.route('**/api/personalization/find-businesses', (r) => json(r, { ok: true, businesses: [] }));
  await page.route('**/api/personalization/resolve-website', (r) => json(r, { website: 'https://lumiere-jewelry.com' }));
  await page.route('**/api/personalization/enrich-business', (r) => json(r, { ok: true, enrichment: {} }));
  await page.route('**/api/personalization/image-analyze', (r) => json(r, { ok: true, analysis: { summary: 'Product photo', preserve: [] } }));
  await page.route('**/api/personalization/download-image', (r) => r.continue());
  await page.route('**/api/personalization/research-business', (r) =>
    json(r, {
      research: {
        canonicalUrl: 'https://lumiere-jewelry.com', finalUrl: 'https://lumiere-jewelry.com', reachable: true, statusCode: 200,
        title: 'Lumière Jewelry | Fine diamond jewelry in Austin', description: 'Family-owned fine jewelers serving Austin, Texas.',
        socialLinks: {}, jsonLd: [], openGraph: {}, twitterCard: {}, contactInfo: { phones: ['(512) 555-0142'], emails: [], addresses: [] },
        brandColors: { primary: '#1b1b2f', accent: '#c9a24b', palette: ['#1b1b2f', '#c9a24b'] },
      },
    }),
  );
  await page.route('**/api/personalization/discover-assets', (r) =>
    json(r, {
      status: 'complete', providerUsed: 'demo',
      discoveredAssets: [asset(0, 'logo', 'logo'), asset(0, 'product', 'products'), asset(1, 'person', 'person')].map((a, i) => ({ ...a, id: `asset-${i}` })),
    }),
  );
  // Prompt personalization goes through the OpenAI proxy.
  await page.route('**/api/proxy/openai-enhance', (r) =>
    json(r, { text: 'Cinematic close-up for Lumière Jewelry in Austin, Texas: a velvet box opens to a sparkling diamond ring, soft golden light, logo on the box, end card "Book a private consultation".' }),
  );
}

const def: DemoStudio = {
  id: 'personalization',
  route: '/studio/lipsync',
  label: 'Personalization',
  result: 'video',
  files: {
    video: ['public/media/promptfeed/videos/1521_luxury-diamond-ring-commercial-storyboard.mp4'],
    // 0 = the ring box (logo and product), 1 = the business owner (person)
    image: [`${P}/1521_luxury-diamond-ring-commercial-storyboard.jpg`, 'public/academy/05-ai-avatars-and-influencers/templates/examples/avatar-brand-sponsor.jpg'],
  },
  gated: true,
  setup,
  steps: [
    // Generate a video, then personalize it for a client business.
    { do: 'click', target: { role: 'button', name: /^video$/i }, pause: 900 },
    { do: 'upload', input: 0, file: 'public/media/promptfeed/videos/1521_luxury-diamond-ring-commercial-storyboard.mp4' },
    { do: 'click', target: { role: 'button', name: /^personalize$/i }, pause: 2500 },
    { do: 'type', target: { selector: 'input[placeholder="Your business name"]' }, text: 'Lumière Jewelry' },
    { do: 'type', target: { selector: 'input[placeholder="https://yourbusiness.com"]' }, text: 'https://lumiere-jewelry.com' },
    { do: 'click', target: { role: 'button', name: /find business assets/i }, pause: 4500 },
    { do: 'shot', name: '06-found' },
    { do: 'click', target: { role: 'button', name: /^continue/i }, pause: 2500 },
    { do: 'shot', name: '07-step2' },
    { do: 'click', target: { role: 'button', name: /^continue/i }, pause: 2500 },
    { do: 'shot', name: '08-step3' },
    { do: 'click', target: { role: 'button', name: /^continue/i }, pause: 3500 },
    // Step 4: flip from the original video to the personalized preview and play it.
    { do: 'click', target: { role: 'button', name: /^before$/i }, pause: 1500 },
    { do: 'click', target: { selector: 'button[aria-label="Play preview"]' }, pause: 1500 },
    { do: 'wait', ms: 3500 },
    { do: 'shot', name: '09-branded' },
    { do: 'click', target: { role: 'button', name: /service promotion/i }, pause: 1500 },
    { do: 'click', target: { selector: 'button[aria-label="Play preview"]' }, pause: 1500 },
    { do: 'wait', ms: 3500 },
  ],
  done: null,
  expectVisible: [/lumière jewelry/i],
  holdMs: 3000,
};
export default def;
