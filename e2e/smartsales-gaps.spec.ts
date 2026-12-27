/**
 * SmartSales AI: the SmartVideo Sales Playbook offers and the objection depth, in a real browser against the PRODUCTION build
 * (`SMARTSALES_E2E_HARNESS=1 npx next build`).
 *
 *   npx playwright test -c playwright.smartsales-prod.config.ts e2e/smartsales-gaps.spec.ts
 *
 * Scripted practice only (no model, no AI request). It checks what the page shows, not only the engine: the recommended rebuttal is
 * hidden until asked for, two different objections get different replies to the same seller line, a playbook offer's debrief carries its
 * recommended closing strategy, and promising a guaranteed result is penalised on an offer and not on the same words elsewhere.
 */
import { test, expect } from '@playwright/test';
import { chromium, type Browser, type Page } from 'playwright-core';
import fs from 'node:fs';
import { startProdStack, type ProdStack } from './helpers/prodStack';

const CHROMIUM = '/opt/pw-browsers/chromium';
const SHELL_FALLBACK = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
let stack: ProdStack;
let browser: Browser;
async function launch(): Promise<Browser> {
  for (const executablePath of [CHROMIUM, SHELL_FALLBACK, undefined]) {
    if (executablePath && !fs.existsSync(executablePath)) continue;
    try { return await chromium.launch({ executablePath }); } catch { /* next */ }
  }
  throw new Error('no usable Chromium');
}
test.beforeAll(async () => { stack = await startProdStack(); browser = await launch(); });
test.afterAll(async () => { await browser?.close(); await stack?.stop(); });

async function open(): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${stack.origin}/demos/e2e-smartsales`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'Free Practice' }).click();
  await page.locator('#fp-scenario').waitFor({ timeout: 30_000 });
  const aloud = page.getByLabel('Customer speaks aloud');
  if (await aloud.isChecked()) await aloud.uncheck();
  return page;
}
const say = async (page: Page, line: string) => {
  const log = page.getByRole('log');
  const before = (await log.innerText()).length;
  await page.getByLabel('Your reply').fill(line);
  await page.getByRole('button', { name: 'Send reply' }).click();
  await expect.poll(async () => (await log.innerText()).length, { timeout: 10_000 }).toBeGreaterThan(before);
  return (await log.innerText()).replace(/\s+/g, ' ');
};
const finish = async (page: Page) => {
  await page.getByRole('button', { name: 'End call and score' }).click();
  const see = page.getByRole('button', { name: 'See my coaching report' });
  if (await see.isVisible().catch(() => false)) await see.click();
};

test.describe.configure({ mode: 'serial' });

test('the recommended rebuttal is hidden until the seller asks for it, and the hint lists more than one question', async () => {
  const page = await open();
  await page.locator('#fp-objection').selectOption('too-expensive');
  await page.getByRole('button', { name: 'Start call' }).click();
  await page.getByRole('button', { name: 'Show hint' }).click();
  const rebuttal = page.getByTestId('hint-rebuttal');
  await expect(rebuttal).toBeVisible();
  expect(await rebuttal.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.getByTestId('hint-other-questions').getByRole('listitem').first()).toBeVisible();
  await rebuttal.locator('summary').click();
  expect(await rebuttal.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(true);
  await page.context().close();
});

test('two different objections do not get the same reply to the same seller line', async () => {
  const empathy = 'I understand, that is fair. Can you tell me more about what is behind that?';
  const replies: Record<string, string> = {};
  for (const id of ['too-expensive', 'send-me-information']) {
    const page = await open();
    await page.locator('#fp-objection').selectOption(id);
    await page.locator('#fp-industry').selectOption('dentists');
    await page.getByRole('button', { name: 'Start call' }).click();
    const log = await say(page, empathy);
    replies[id] = log;
    await page.context().close();
  }
  expect(replies['too-expensive']).not.toEqual(replies['send-me-information']);
});

test('a SmartVideo playbook offer shows its recommended closing strategy and the briefing carries the offer, not the industry price', async () => {
  const page = await open();
  await page.locator('#fp-scenario').selectOption('sv-complete-package');
  await page.locator('#fp-industry').selectOption('dentists');
  await page.getByTestId('scenario-info').locator('input[name="fp-deal"][value="5000"]').check({ force: true });
  await page.getByRole('button', { name: 'Start call' }).click();
  const brief = page.locator('details', { hasText: 'Your brief' });
  await brief.locator('summary').click();
  const text = (await brief.innerText()).replace(/\s+/g, ' ');
  expect(text).toMatch(/\$5,000/);
  expect(text).toMatch(/Simulated training material/);
  await say(page, 'Hi, thanks for taking my call. What is going on with new patients right now?');
  await finish(page);
  await expect(page.getByTestId('recommended-close')).toBeVisible();
  await page.context().close();
});

test('promising a guaranteed result is penalised on an offer, and not told off when the seller says they cannot guarantee', async () => {
  const bad = await open();
  await bad.locator('#fp-scenario').selectOption('sv-complete-package');
  await bad.getByRole('button', { name: 'Start call' }).click();
  await say(bad, 'I guarantee this video will double your revenue, 100% guaranteed results.');
  await finish(bad);
  const badCard = (await bad.getByTestId('scenario-debrief').innerText()).replace(/\s+/g, ' ');
  expect(badCard).toMatch(/Honest about results/);
  const badScore = Number(/Honest about results[^0-9]*?(\d+)\s*\/\s*100/.exec(badCard)?.[1]);
  await bad.context().close();

  const good = await open();
  await good.locator('#fp-scenario').selectOption('sv-complete-package');
  await good.getByRole('button', { name: 'Start call' }).click();
  await say(good, 'I cannot guarantee a result, but I can show you what similar practices have seen and we can track it together.');
  await finish(good);
  const goodCard = (await good.getByTestId('scenario-debrief').innerText()).replace(/\s+/g, ' ');
  const goodScore = Number(/Honest about results[^0-9]*?(\d+)\s*\/\s*100/.exec(goodCard)?.[1]);
  await good.context().close();
  expect(Number.isFinite(badScore) && Number.isFinite(goodScore), `${badScore} / ${goodScore}`).toBe(true);
  expect(badScore).toBeLessThan(goodScore);
});
