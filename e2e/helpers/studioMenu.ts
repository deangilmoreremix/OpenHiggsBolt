import type { Page } from '@playwright/test';
import { groupIdForTab } from '../../components/studioMenuGroups';

/**
 * Open a studio from the signed-in header's grouped menu (desktop viewport).
 * Studios deliberately left out of the menu (Vibe Motion, Motion Studio) are opened by their URL,
 * which still works.
 */
export async function openStudio(page: Page, tabId: string): Promise<void> {
  const group = groupIdForTab(tabId);
  if (!group) {
    const origin = new URL(page.url()).origin;
    await page.goto(`${origin}/studio/${tabId}`, { waitUntil: 'load' });
    return;
  }
  await page.locator(`header [data-group="${group}"]`).click();
  await page.locator(`header [role="menu"] [data-tab="${tabId}"]`).first().click();
}

/** The header menu button of the step a studio belongs to (it stays visible while you switch studios). */
export const studioGroupButton = (page: Page, tabId: string) =>
  page.locator(`header [data-group="${groupIdForTab(tabId)}"]`);
