import { test, expect } from '@playwright/test';
import { installDemoMocks, DEMO_ORIGIN } from '../fixtures/mock-muapi';
import { dismissModals } from '../helpers/demo';

// Click-through for the always-visible prompt-bar Personalize button (see
// docs/features/studio/prompt-bar-personalize-button.md). Local only: dev auth bypass
// + mocked MuAPI, so it spends no credit. Run with the server from docs/e2e-auth-bypass.md:
//   npx playwright test -c playwright.studio-demos.config.ts personalize-toolbar
test('Image Studio: Personalize is disabled with no media, then opens the modal for a generated image', async ({ page, context }, info) => {
  test.setTimeout(240_000);
  await installDemoMocks(context, page, { resultKind: 'image' });
  await page.goto(`${DEMO_ORIGIN}/studio/image`);
  await page.waitForLoadState('networkidle');
  await dismissModals(page);

  const button = page.locator('[data-testid="studio-personalize-toolbar-button"]');
  await expect(button).toBeVisible({ timeout: 120_000 });
  await expect(button).toHaveAttribute('aria-disabled', 'true');
  await button.click({ force: true });
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.locator('textarea').first().fill('A luxury perfume bottle on a travertine slab');
  await page.getByRole('button', { name: /^generate$/i }).click();
  await expect(button).toHaveAttribute('aria-disabled', 'false', { timeout: 60_000 });

  await button.click();
  await expect(page.getByRole('dialog', { name: /personali[sz]e/i }).first()).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: info.outputPath('personalize-modal.png') });
});
