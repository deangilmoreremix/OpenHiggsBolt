import { test, expect } from '@playwright/test';
import { BASE_URL, installStudioSession } from './helpers/motion-studio';
import { openStudio, studioLink } from './helpers/studioMenu';

/**
 * The studio header is one row of links in the order a user makes a video, with a small label for each step
 * (Plan, Images, Video, Audio, Edit, Publish, Automate). There are no dropdowns. The row is wider than a
 * desktop header, so it scrolls (mouse wheel included) and the open studio's link is scrolled into view.
 */
test.describe('Studio link row on desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('lists the seven steps in workflow order, with no dropdowns', async ({ page }) => {
    await installStudioSession(page);
    await page.goto(`${BASE_URL}/studio/image`);
    const groups = page.locator('header nav [role="group"]');
    await expect(groups).toHaveCount(7, { timeout: 120_000 });
    expect(await groups.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).toEqual([
      'Plan', 'Images', 'Video', 'Audio', 'Edit', 'Publish', 'Automate',
    ]);
    await expect(page.locator('header [aria-haspopup]')).toHaveCount(0);
    await expect(page.locator('header a', { hasText: /guide$/ })).toHaveCount(0);
  });

  test('the last studios are reachable with the mouse wheel', async ({ page }) => {
    await installStudioSession(page);
    await page.goto(`${BASE_URL}/studio/image`);
    const nav = page.locator('header nav').first();
    const tab = studioLink(page, 'apps');
    await expect(tab).toBeAttached({ timeout: 120_000 });
    expect(await nav.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    const box = (await nav.boundingBox())!;
    await page.mouse.move(box.x + 200, box.y + box.height / 2);
    for (let i = 0; i < 20 && !(await tab.isVisible()); i++) {
      await page.mouse.wheel(0, 300);
      await page.waitForTimeout(100);
    }
    await tab.click();
    await expect(page).toHaveURL(/\/studio\/apps/, { timeout: 30_000 });
  });

  test('opening a studio scrolls its link into view', async ({ page }) => {
    await installStudioSession(page);
    await page.goto(`${BASE_URL}/studio/motion-director`);
    await expect(studioLink(page, 'motion-director')).toBeInViewport({ timeout: 120_000 });
    await openStudio(page, 'image');
    await expect(page).toHaveURL(/\/studio\/image/);
  });
});

test.describe('Studio link row on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('keeps enough room to scroll, and scrolls the open studio into view', async ({ page }) => {
    await installStudioSession(page);
    await page.goto(`${BASE_URL}/studio/apps`);
    const nav = page.locator('header nav').first();
    await expect(studioLink(page, 'apps')).toBeAttached({ timeout: 120_000 });
    // The balance, Settings and Sign out buttons are icon-sized below md, so the row is not squeezed to a sliver.
    expect(await nav.evaluate((el) => el.clientWidth)).toBeGreaterThanOrEqual(180);
    await expect(async () => {
      const inView = await studioLink(page, 'apps').evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.right <= window.innerWidth;
      });
      expect(inView).toBe(true);
    }).toPass({ timeout: 10_000 });
  });
});
