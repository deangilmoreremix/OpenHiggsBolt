import { test, expect } from '@playwright/test';
import { BASE_URL, installStudioSession } from './helpers/motion-studio';
import { openStudio, showStudioMenu, studioLink } from './helpers/studioMenu';

test.describe('Studio side menu on desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('a studio opens full screen, and Menu brings the side menu back', async ({ page }) => {
    await installStudioSession(page);
    await page.goto(`${BASE_URL}/studio/image`);
    await expect(page.getByRole('button', { name: 'Show menu and top bar' })).toBeVisible({ timeout: 120_000 });
    await expect(page.locator('aside nav')).toHaveCount(0);
    await showStudioMenu(page);
    const groups = page.locator('aside nav [role="group"]');
    expect(await groups.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).toEqual([
      'Start here: check prices', 'Plan', 'Images', 'Video', 'Voice & Audio', 'Ready-Made Formats', 'Edit', 'Sell & Outreach', 'Automate',
    ]);
    await page.keyboard.press('Shift+F');
    await expect(page.locator('aside nav')).toHaveCount(0);
  });

  test('AI Apps keeps the menu, and a studio opened from it is marked', async ({ page }) => {
    await installStudioSession(page);
    await page.goto(`${BASE_URL}/studio/apps`);
    await expect(studioLink(page, 'apps')).toBeAttached({ timeout: 120_000 });
    await openStudio(page, 'image');
    await expect(page).toHaveURL(/\/studio\/image/);
  });
});

test.describe('Studio side menu on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('slides in from the menu button and closes after a pick', async ({ page }) => {
    await installStudioSession(page);
    await page.goto(`${BASE_URL}/studio/apps`);
    await page.getByRole('button', { name: 'Open studio menu' }).click({ timeout: 120_000 });
    await expect(studioLink(page, 'apps')).toBeInViewport();
    await studioLink(page, 'apps').click();
    await expect(page.getByTestId('studio-menu-backdrop')).toHaveCount(0);
  });
});
