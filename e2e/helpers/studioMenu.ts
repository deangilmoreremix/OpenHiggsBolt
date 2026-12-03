import type { Page } from '@playwright/test';
import { groupIdForTab } from '../../components/studioMenuGroups';

/** The studio's link in the signed-in header's row (the row is in the order a user makes a video). */
export const studioLink = (page: Page, tabId: string) => page.locator(`header nav [data-tab="${tabId}"]`);

/**
 * Open a studio from the header row (desktop viewport). The row scrolls sideways, so the link is scrolled into view first.
 * Studios deliberately left out of the row (Vibe Motion, Motion Studio) are opened by their URL, which still works.
 */
export async function openStudio(page: Page, tabId: string): Promise<void> {
  if (!groupIdForTab(tabId)) {
    const origin = new URL(page.url()).origin;
    await page.goto(`${origin}/studio/${tabId}`, { waitUntil: 'load' });
    return;
  }
  const link = studioLink(page, tabId);
  await link.scrollIntoViewIfNeeded();
  await link.click();
}
