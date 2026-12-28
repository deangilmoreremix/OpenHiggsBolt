import { test, expect } from '@playwright/test';
import { installDemoMocks, DEMO_ORIGIN } from '../fixtures/mock-muapi';
import { dismissModals } from '../helpers/demo';

// Every studio tab has a Personalize button (see docs/features/studio/prompt-bar-personalize-button.md).
// Studios without a prompt bar get one in the app header that hands over the latest saved image/video;
// with an empty library it is visible but disabled. Local only (dev auth bypass, mocked MuAPI), no credit spent:
//   npx playwright test -c playwright.studio-demos.config.ts personalize-all-studios
const NO_PROMPT_BAR_TABS = [
  'audio',
  'workflows',
  'agents',
  'smartwarmupai',
  'agentsdr',
  'go-ai-viral',
  'smartdownloader',
  'video-outreach',
  'smartchat',
  'smartreports',
  'smartsales',
  'apps',
  'brand-studio',
];

for (const tab of NO_PROMPT_BAR_TABS) {
  test(`${tab}: Personalize is visible, and disabled with the create-first hint when the library is empty`, async ({ page, context }) => {
    test.setTimeout(300_000);
    await installDemoMocks(context, page, { resultKind: 'image' });
    await page.route('**/api/generations', (route) =>
      route.request().method() === 'GET' ? route.fulfill({ json: { items: [] } }) : route.continue(),
    );
    await page.goto(`${DEMO_ORIGIN}${tab === 'brand-studio' ? '/brand-studio' : `/studio/${tab}`}`);
    await page.waitForLoadState('domcontentloaded');
    await dismissModals(page);

    const button = page.locator('[data-testid="studio-personalize-toolbar-button"]').first();
    await expect(button).toBeVisible({ timeout: 120_000 });
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    await expect(button).toHaveAttribute('title', /image or video studio first/i);
  });
}

test('audio: with a saved video in the library the button opens the Personalization modal', async ({ page, context }) => {
  test.setTimeout(300_000);
  await installDemoMocks(context, page, { resultKind: 'image' });
  await page.route('**/api/generations', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: {
            items: [
              { id: 'v1', url: 'https://cdn.example.test/v1.mp4', type: 'video', studio: 'video', prompt: 'a dog', timestamp: '2026-12-02T00:00:00Z' },
              { id: 'a1', url: 'https://cdn.example.test/a1.mp3', type: 'audio', studio: 'audio', timestamp: '2026-12-03T00:00:00Z' },
            ],
          },
        })
      : route.continue(),
  );
  await page.goto(`${DEMO_ORIGIN}/studio/audio`);
  await dismissModals(page);
  const button = page.locator('[data-testid="studio-personalize-toolbar-button"]').first();
  await expect(button).toHaveAttribute('aria-disabled', 'false', { timeout: 120_000 });
  await button.click();
  await expect(page.getByRole('dialog', { name: /personali[sz]e/i }).first()).toBeVisible({ timeout: 15_000 });
});
