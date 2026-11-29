import path from 'path';
import { expect, type BrowserContext, type Locator, type Page, type TestInfo } from '@playwright/test';
import { installDemoMocks, DEMO_ORIGIN } from '../fixtures/mock-muapi';
import { installCursor, humanClick, humanType, hold } from '../helpers/human';
import { dismissModals } from '../helpers/demo';
import type { DemoStudio, Target } from './studios';

function locate(page: Page, t: Target): Locator {
  let loc: Locator;
  if (t.selector) loc = page.locator(t.selector);
  else if (t.title) loc = page.getByTitle(t.title);
  else if (t.role) loc = page.getByRole(t.role, t.name ? { name: t.name } : undefined);
  else if (t.text) loc = page.getByText(t.text);
  else throw new Error('Target needs selector, title, role or text');
  if (t.nth === 'last') return loc.last();
  return loc.nth(typeof t.nth === 'number' ? t.nth : 0);
}

/** Records one studio like a real user, then asserts the recording is clean. */
export async function runStudio(page: Page, context: BrowserContext, info: TestInfo, studio: DemoStudio): Promise<void> {
  const stats = await installDemoMocks(context, page, { resultKind: studio.result, files: studio.files });
  await installCursor(page);
  await studio.setup?.(page);

  await page.goto(`${DEMO_ORIGIN}${studio.route}`);
  await page.waitForLoadState('networkidle');
  await dismissModals(page);
  await hold(page, 1600);
  await page.screenshot({ path: info.outputPath(`${studio.id}-01-open.png`) });

  let n = 2;
  for (const step of studio.steps) {
    switch (step.do) {
      case 'type':
        await humanType(page, locate(page, step.target), step.text);
        break;
      case 'click':
        await humanClick(page, locate(page, step.target), { pause: step.pause });
        break;
      case 'upload':
        await page.locator('input[type=file]').nth(step.input).setInputFiles(path.resolve(step.file));
        await hold(page, 1400);
        break;
      case 'wait':
        await hold(page, step.ms);
        break;
      case 'dialogs':
        page.on('dialog', (d) => d.accept());
        break;
      case 'shot':
        await page.screenshot({ path: info.outputPath(`${studio.id}-${step.name}.png`) });
        break;
    }
    if (step.do === 'type' || step.do === 'upload') {
      await page.screenshot({ path: info.outputPath(`${studio.id}-0${n++}-${step.do}.png`) });
    }
  }

  await hold(page, studio.holdMs ?? 6500);
  // Park the pointer so no hover tooltip covers the result.
  await page.mouse.move(960, 500, { steps: 20 });
  await hold(page, 1500);
  await page.screenshot({ path: info.outputPath(`${studio.id}-99-result.png`) });
  await hold(page, 2500);

  if (studio.done !== null) {
    await expect(page.getByText(studio.done ?? /generation complete|your result is ready/i).first()).toBeVisible();
  }
  for (const re of studio.expectVisible ?? []) await expect(page.getByText(re).first()).toBeVisible();
  await expect(page.getByText(/authentication failed|unauthenticated|payment_required|generation failed/i)).toHaveCount(0);
  expect(stats.apiErrors, 'no failing /api calls during the recording').toEqual([]);
  expect(stats.unmockedExternal, 'no unmocked paid-provider requests').toEqual([]);
  if (studio.done !== null) expect(stats.muapiRequests, 'generation reached the mocked API').toBeGreaterThan(0);
}
