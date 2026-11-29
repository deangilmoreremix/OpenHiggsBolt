import { test, expect } from '@playwright/test';
import path from 'path';
import { installDemoMocks, DEMO_ORIGIN, SAMPLE_MEDIA } from '../fixtures/mock-muapi';
import { installCursor, humanClick, humanType, hold } from '../helpers/human';
import { dismissModals } from '../helpers/demo';
import { PILOT_STUDIOS } from './studios';

for (const studio of PILOT_STUDIOS) {
  test(`demo: ${studio.id}`, async ({ page, context }, info) => {
    const stats = await installDemoMocks(context, page, { resultKind: studio.resultKind });
    await installCursor(page);

    await page.goto(`${DEMO_ORIGIN}${studio.route}`);
    await page.waitForLoadState('networkidle');
    await dismissModals(page);
    await hold(page, 1500);
    await page.screenshot({ path: info.outputPath(`${studio.id}-01-open.png`) });

    for (const u of studio.uploads ?? []) {
      await page.locator('input[type=file]').nth(u.inputIndex).setInputFiles(path.resolve(SAMPLE_MEDIA[u.sample]));
      await hold(page, 1200);
    }
    const prompt = page.locator(studio.promptSelector ?? 'textarea').first();
    await humanType(page, prompt, studio.prompt);
    await page.screenshot({ path: info.outputPath(`${studio.id}-02-prompt.png`) });

    await humanClick(page, page.getByRole('button', { name: studio.generateName ?? /generate/i }).first());
    await hold(page, 6000);
    await page.screenshot({ path: info.outputPath(`${studio.id}-03-result.png`) });
    await hold(page, 2500);

    expect(stats.muapiRequests, 'generation reached the mocked API').toBeGreaterThan(0);
    await expect(page.getByText(/authentication failed|unauthenticated|payment_required|generation failed/i)).toHaveCount(0);
    expect(stats.apiErrors, 'no failing /api calls during the recording').toEqual([]);
    expect(stats.unmockedExternal, 'no unmocked paid-provider requests').toEqual([]);
  });
}
