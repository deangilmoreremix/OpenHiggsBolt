import fs from 'fs';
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
  // Capture trace for the Remotion promo: timings on the video clock (seconds) and target boxes.
  const t0 = Date.now();
  const now = () => (Date.now() - t0) / 1000;
  const trace: { t: number; tEnd: number; kind: string; bbox?: { x: number; y: number; w: number; h: number } }[] = [];
  const boxOf = async (loc: Locator) => {
    try {
      await loc.scrollIntoViewIfNeeded({ timeout: 5000 });
      const b = await loc.boundingBox({ timeout: 2000 });
      return b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) } : undefined;
    } catch {
      return undefined;
    }
  };
  const stats = await installDemoMocks(context, page, { resultKind: studio.result, files: studio.files, mediaOrigin: studio.mediaOrigin, mediaExtensions: studio.mediaExtensions, videoPoster: studio.videoPoster });
  await installCursor(page);
  await studio.setup?.(page);

  await page.goto(`${DEMO_ORIGIN}${studio.route}`);
  await page.waitForLoadState('networkidle');
  await dismissModals(page);
  const startAt = now();
  await hold(page, 1600);
  await page.screenshot({ path: info.outputPath(`${studio.id}-01-open.png`) });

  let n = 2;
  for (const step of studio.steps) {
    switch (step.do) {
      case 'type': {
        const loc = locate(page, step.target);
        const bbox = await boxOf(loc);
        const t = now();
        await humanType(page, loc, step.text);
        trace.push({ t, tEnd: now(), kind: 'type', bbox });
        break;
      }
      case 'click': {
        const loc = locate(page, step.target);
        const bbox = await boxOf(loc);
        await humanClick(page, loc, { pause: step.pause });
        const tEnd = now();
        trace.push({ t: tEnd - (step.pause ?? 450) / 1000 - 0.07, tEnd, kind: 'click', bbox });
        break;
      }
      case 'upload': {
        const t = now();
        await page.locator('input[type=file]').nth(step.input).setInputFiles(path.resolve(step.file));
        await hold(page, 1400);
        trace.push({ t, tEnd: now(), kind: 'upload' });
        break;
      }
      case 'goto':
        await page.goto(`${DEMO_ORIGIN}${step.path}`);
        await page.waitForLoadState('networkidle');
        await dismissModals(page);
        await hold(page, step.pause ?? 1500);
        break;
      case 'openVideoPages':
        await page.evaluate(() => window.dispatchEvent(new CustomEvent('video-pages:open', { detail: { my: false } })));
        await hold(page, step.pause ?? 1500);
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

  // When did the result appear? Races the generation-complete toast against the hold.
  const afterSteps = now();
  let resultAt = afterSteps + 3.5;
  if (studio.done !== null) {
    void page
      .getByText(studio.done ?? /generation complete|your result is ready/i)
      .first()
      .waitFor({ timeout: studio.holdMs ?? 6500 })
      .then(() => {
        resultAt = now();
      })
      .catch(() => {});
  }
  await hold(page, studio.holdMs ?? 6500);
  // Park the pointer so no hover tooltip covers the result.
  await page.mouse.move(960, 500, { steps: 20 });
  await hold(page, 1500);
  await page.screenshot({ path: info.outputPath(`${studio.id}-99-result.png`) });
  // Largest visible image/video below the nav = the result card, for the promo's crash-zoom.
  const resultBox = await page
    .evaluate(() => {
      let best: { x: number; y: number; w: number; h: number } | null = null;
      for (const el of Array.from(document.querySelectorAll('img,video,canvas'))) {
        const r = el.getBoundingClientRect();
        if (r.width < 120 || r.height < 120 || r.width > 1500 || r.top < 70 || r.bottom > 1080 || r.right > 1920) continue;
        if (!best || r.width * r.height > best.w * best.h) best = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
      }
      return best;
    })
    .catch(() => null);
  await hold(page, 2500);
  try {
    fs.writeFileSync(
      info.outputPath('meta.json'),
      JSON.stringify({ id: studio.id, label: studio.label, startAt, videoSec: now() + 0.3, resultAt, resultBox, steps: trace }, null, 2),
    );
  } catch {
    /* meta is best-effort; the assertions below decide pass/fail */
  }

  if (studio.done !== null) {
    await expect(page.getByText(studio.done ?? /generation complete|your result is ready/i).first()).toBeVisible();
  }
  for (const re of studio.expectVisible ?? []) await expect(page.getByText(re).first()).toBeVisible();
  await expect(page.getByText(/authentication failed|unauthenticated|payment_required|generation failed/i)).toHaveCount(0);
  expect(stats.apiErrors, 'no failing /api calls during the recording').toEqual([]);
  expect(stats.unmockedExternal, 'no unmocked paid-provider requests').toEqual([]);
  if (studio.done !== null) expect(stats.muapiRequests, 'generation reached the mocked API').toBeGreaterThan(0);
}
