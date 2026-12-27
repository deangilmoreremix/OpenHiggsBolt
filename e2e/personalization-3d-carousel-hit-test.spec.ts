import { test, expect, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import path from 'path';

// esbuild is not a direct dependency; resolve it through tsx (a root devDependency that depends on it),
// the same way scripts/build-fast-discovery.mjs does, so a strict pnpm install resolves it too.
const requireFromRoot = createRequire(path.resolve(__dirname, '../package.json'));
const { build } = createRequire(requireFromRoot.resolve('tsx/package.json'))('esbuild') as typeof import('esbuild');

/**
 * Regression test for the landing page's 3D coverflow carousel (.fx-reel / .swiper-coverflow).
 *
 * In that carousel the active card's <video> zooms on hover (scale 1.045). Inside a `preserve-3d`
 * slide that scaled video wins the hit test over the "Personalize" tab, so clicking the tab did
 * nothing. The rail root and the Before/After/Split bar are lifted forward with `translateZ(1px)`
 * to fix that. jsdom has no hit testing, so this needs a real browser.
 *
 * Self-contained: no dev server, no network, no sign-in. It bundles the REAL rail module
 * (personalizeRail.js) with esbuild, loads it into a static harness page that
 * reproduces the carousel's 3D context and hover zoom, then uses real mouse moves/clicks.
 *
 * Run: npm run test:e2e:rail-3d   (uses playwright.rail3d.config.ts, which starts no web server)
 */

const RAIL_DIR = path.resolve(__dirname, '../src/shared/personalization/rail');

// Mirrors the landing reel: perspective container, preserve-3d wrapper that ignores pointers (as in
// app/globals.css), a slide pushed back in 3D (coverflow depth), and the hover zoom on the card video.
const HARNESS = `<!doctype html><html><head><style>
  html, body { margin: 0; background: #111; }
  .fx-reel { width: 900px; height: 500px; margin: 40px auto; perspective: 1200px; }
  .swiper-coverflow { transform-style: preserve-3d; position: relative; width: 100%; height: 100%; pointer-events: none; }
  .slide { pointer-events: auto; position: absolute; left: 260px; top: 100px; width: 380px;
           transform-style: preserve-3d; transform: translate3d(0, 0, -5px); }
  .slide-frame { position: relative; }
  /* local stand-in for the card video: no network media needed */
  .slide-frame video { display: block; width: 100%; height: 214px; background: #345; transition: transform 0.2s; }
  .slide:hover video { transform: scale(1.045); }
</style></head><body data-pz-scope="landing">
  <div class="fx-reel"><div class="swiper-coverflow">
    <div class="slide swiper-slide-active"><article><div class="slide-frame" data-pz-frame data-pz-slug="x"><video muted></video></div></article></div>
  </div></div>
</body></html>`;

async function bundleRail(): Promise<string> {
  const out = await build({
    stdin: {
      contents: `
        import { createPersonalizeStore } from './personalizeStore.js';
        import { defaultDraft } from './personalizeDraft.js';
        import { createPersonalizeRail } from './personalizeRail.js';
        window.__rail = { createPersonalizeStore, defaultDraft, createPersonalizeRail };`,
      resolveDir: RAIL_DIR,
      loader: 'js',
    },
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    logLevel: 'silent',
  });
  return out.outputFiles[0].text;
}

async function openHarness(page: Page, script: string) {
  await page.setViewportSize({ width: 1000, height: 640 });
  await page.setContent(HARNESS);
  await page.addScriptTag({ content: script });
  await page.evaluate(() => {
    const { createPersonalizeStore, defaultDraft, createPersonalizeRail } = (window as any).__rail;
    // In-memory store (no localStorage). The real rail for one card, as startPersonalizeRails creates it.
    const store = createPersonalizeStore({ load: defaultDraft, save: () => {} });
    createPersonalizeRail(document.querySelector('[data-pz-frame]'), { store, onPreviewApprove: () => {}, onPractice: () => {} });
  });
  const tab = page.locator('[data-pz-rail] button').first();
  await expect(tab).toBeVisible();
  return tab;
}

test.describe('3D carousel hit-testing (real browser)', () => {
  test('the Personalize tab stays the top element and clickable after the active card is hovered', async ({ page }) => {
    const script = await bundleRail();
    const tab = await openHarness(page, script);

    // Real hover over the card video (away from the tab) so the 1.045 zoom is applied.
    const video = page.locator('.slide-frame video');
    await expect(video).toBeVisible();
    const vb = (await video.boundingBox())!;
    await page.mouse.move(vb.x + vb.width * 0.7, vb.y + vb.height * 0.5);
    await expect
      .poll(() => video.evaluate((v) => getComputedStyle(v).transform))
      .toBe('matrix(1.045, 0, 0, 1.045, 0, 0)');
    // Let the 0.2s transition and layout settle before measuring.
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

    // Move onto the tab itself and ask the browser what is on top there.
    const tb = (await tab.boundingBox())!;
    const x = tb.x + tb.width / 2;
    const y = tb.y + tb.height / 2;
    await page.mouse.move(x, y);
    const top = await page.evaluate(
      ([px, py]) => {
        const hit = document.elementFromPoint(px, py);
        return { insideRail: !!hit?.closest('[data-pz-rail]'), tag: hit?.tagName };
      },
      [x, y],
    );
    expect(top, `top element at the tab is <${top.tag}>, not the rail`).toEqual(expect.objectContaining({ insideRail: true }));

    // And a real click on it works: the pop-out stage opens.
    await expect(page.locator('[data-pz-stage-root]')).toHaveCount(0);
    await page.mouse.click(x, y);
    await expect(page.locator('[data-pz-stage-root]')).toHaveCount(1);
  });
});
