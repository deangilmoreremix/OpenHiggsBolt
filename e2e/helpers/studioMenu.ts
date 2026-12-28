import type { Page } from '@playwright/test';
import { groupIdForTab } from '../../components/studioMenuGroups';

/** The studio's entry in the side menu. */
export const studioLink = (page: Page, tabId: string) => page.locator(`aside nav [data-tab="${tabId}"]`);

/** Studios open full screen by default: bring the side menu and top bar back if they are hidden. */
export async function showStudioMenu(page: Page): Promise<void> {
  const menu = page.getByRole('button', { name: 'Show menu and top bar' });
  await page.locator('aside nav').or(menu).first().waitFor({ state: 'attached', timeout: 120_000 });
  if (await menu.isVisible()) await menu.click();
}

/**
 * Open a studio from the side menu (desktop viewport).
 * Studios deliberately left out of the menu (Vibe Motion, Motion Studio) are opened by their URL, which still works.
 */
export async function openStudio(page: Page, tabId: string): Promise<void> {
  if (!groupIdForTab(tabId)) {
    const origin = new URL(page.url()).origin;
    await page.goto(`${origin}/studio/${tabId}`, { waitUntil: 'load' });
    return;
  }
  await showStudioMenu(page);
  const link = studioLink(page, tabId);
  await link.scrollIntoViewIfNeeded();
  await link.click();
}
