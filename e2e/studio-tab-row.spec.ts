import { test, expect } from '@playwright/test';
import { BASE_URL, installStudioSession } from './helpers/motion-studio';
import { openStudio } from './helpers/studioMenu';

/**
 * The studio header groups the studios by the order a user makes a video (Plan, Images, Video, Audio,
 * Edit, Publish, Automate). Every group fits in the header without scrolling, every studio is two clicks
 * away, and the group of the open studio is highlighted.
 */
test.describe('Studio menu on desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('shows the seven steps in workflow order, without scrolling', async ({ page }) => {
    await installStudioSession(page);
    await page.goto(`${BASE_URL}/studio/image`);
    const groups = page.locator('header [data-group]');
    await expect(groups).toHaveCount(7, { timeout: 120_000 });
    expect(await groups.evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.group))).toEqual([
      'plan', 'images', 'video', 'audio', 'edit', 'publish', 'automate',
    ]);
    await expect(page.locator('header nav').first().getByRole('link', { name: 'Academy' })).toBeVisible();
  });

  test('the last studios are two clicks away', async ({ page }) => {
    await installStudioSession(page);
    await page.goto(`${BASE_URL}/studio/image`);
    await expect(page.locator('header [data-group="video"]')).toBeVisible({ timeout: 120_000 });
    await openStudio(page, 'motion-director');
    await expect(page).toHaveURL(/\/studio\/motion-director/, { timeout: 30_000 });
  });

  test('opening a studio highlights its step and there is no per-studio guide link', async ({ page }) => {
    await installStudioSession(page);
    await page.goto(`${BASE_URL}/studio/motion-director`);
    const video = page.locator('header [data-group="video"]');
    await expect(video).toHaveClass(/text-\[#22d3ee\]/, { timeout: 120_000 });
    await expect(page.locator('header a', { hasText: /guide$/ })).toHaveCount(0);
  });
});
