// UNVERIFIED DRAFT: written while the demo dev server was down (restarted without Clerk/demo env), so it
// has not been run end to end. Selectors follow e2e/personalization-full-flow.spec.ts and
// personalization-phase8-journey.spec.ts. Re-run and adjust before relying on it.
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
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

  await page.route('**/api/personalization/project**', (r) => json(r, { projects: [], sourceFilter: 'not-requested' }));
  await page.route('**/api/personalization/leads**', (r) => json(r, { leads: [] }));
  await page.route('**/api/personalization/saved-searches**', (r) => json(r, { searches: [] }));
  await page.route('**/api/personalization/lead-feedback**', (r) => json(r, { feedback: [] }));
  await page.route('**/api/personalization/record**', (r) => json(r, { ok: true }));
  await page.route('**/api/personalization/find-businesses', (r) => json(r, { ok: true, businesses: [] }));
  await page.route('**/api/personalization/resolve-website', (r) => json(r, { website: 'https://joesroofing.com' }));
  await page.route('**/api/personalization/enrich-business', (r) => json(r, { ok: true, enrichment: {} }));
  await page.route('**/api/personalization/image-analyze', (r) => json(r, { ok: true, analysis: { summary: 'Product photo', preserve: [] } }));
  await page.route('**/api/personalization/download-image', (r) => r.continue());
  await page.route('**/api/personalization/research-business', (r) =>
    json(r, {
      research: {
        canonicalUrl: 'https://joesroofing.com', finalUrl: 'https://joesroofing.com', reachable: true, statusCode: 200,
        title: 'ABC Roofing | Tampa roof repair and replacement', description: 'Family-owned roofers serving Tampa, Florida.',
        socialLinks: {}, jsonLd: [], openGraph: {}, twitterCard: {}, contactInfo: { phones: ['(813) 555-0142'], emails: [], addresses: [] },
        brandColors: { primary: '#0b3d91', accent: '#ff8a1f', palette: ['#0b3d91', '#ff8a1f'] },
      },
    }),
  );
  await page.route('**/api/personalization/discover-assets', (r) =>
    json(r, {
      status: 'complete', providerUsed: 'demo',
      discoveredAssets: [asset(0, 'logo', 'logo'), asset(0, 'product', 'products'), asset(0, 'person', 'person')].map((a, i) => ({ ...a, id: `asset-${i}` })),
    }),
  );
  // Prompt personalization goes through the OpenAI proxy.
  await page.route('**/api/proxy/openai-enhance', (r) =>
    json(r, { text: 'Cinematic close-up for ABC Roofing in Tampa, Florida: a crew finishing a new roof at golden hour, logo on the truck, confident narrator, end card "Free roof inspection".' }),
  );
}

const def: DemoStudio = {
  id: 'personalization',
  route: '/studio/image',
  label: 'Personalization',
  result: 'image',
  files: { image: [`${P}/1521_luxury-diamond-ring-commercial-storyboard.jpg`] },
  gated: true,
  setup,
  steps: [
    // The Personalize button shows under the uploaded source image.
    { do: 'upload', input: 0, file: `${P}/1521_luxury-diamond-ring-commercial-storyboard.jpg` },
    { do: 'click', target: { role: 'button', name: /^personalize$/i }, pause: 2500 },
    { do: 'click', target: { role: 'button', name: /Advanced Editing/i }, pause: 1200 },
    { do: 'type', target: { selector: 'input[placeholder="https://joesroofing.com"]' }, text: 'https://joesroofing.com' },
    { do: 'type', target: { selector: 'input[placeholder="ABC Roofing"]' }, text: 'ABC Roofing' },
    { do: 'type', target: { selector: 'input[placeholder="Roofing"]' }, text: 'Roofing' },
    { do: 'type', target: { selector: 'input[placeholder="Tampa, Florida"]' }, text: 'Tampa, Florida' },
    { do: 'click', target: { role: 'button', name: /^Find Business Assets$/ }, pause: 4000 },
    { do: 'click', target: { role: 'button', name: /Personalize Prompt/ }, pause: 4000 },
  ],
  done: null,
  expectVisible: [/ABC Roofing/, /Tampa, Florida/],
  holdMs: 3000,
};
export default def;
