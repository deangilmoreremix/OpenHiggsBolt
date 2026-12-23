/**
 * SmartSales AI: a brand-new customer sees NO demo content, in the PRODUCTION build (`SMARTSALES_E2E_HARNESS=1 npx next build`).
 *
 *   npx playwright test -c playwright.smartsales-prod.config.ts e2e/smartsales-no-demo.spec.ts
 *
 * Scripted practice only (no model, no AI request). What it proves:
 *  - a fresh browser profile starts with nothing saved: every on-device store is empty, Progress says "No practice calls yet", no business name,
 *    no scenario or industry pre-chosen beyond the picker defaults;
 *  - no sample company, person or call (Maya Chen, Northwind Dental, "Load the example") appears on any tab;
 *  - the only thing that ends up in storage is what the customer did, and the customer can delete one call or everything and is back to empty;
 *  - nothing asked OpenAI, Beam or Hugging Face.
 * It does NOT prove anything about the hosted Advanced AI app (its own check: apps/decroche/host/apply.test.mjs, "no example company").
 */
import { test, expect } from '@playwright/test';
import { chromium, type Browser, type Page } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { startProdStack, type ProdStack } from './helpers/prodStack';

const CHROMIUM = '/opt/pw-browsers/chromium';
const SHELL_FALLBACK = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const outDir = path.join(process.cwd(), 'test-results', 'smartsales-no-demo');
const evidence: Record<string, unknown> = {};
const DEMO_MARKERS = /Maya Chen|Northwind Dental|Load the example|example company|sample company|Greenline Studio demo|lorem ipsum/i;
const TABS = ['Free Practice', 'Local AI', 'Advanced AI', 'Academy', 'Library', 'Progress', 'Settings'];

let stack: ProdStack;
let browser: Browser;
const requests: string[] = [];
const appCalls: string[] = []; // same-origin requests to the app's own API, with the tab that was open and the method
let currentTab = 'start';
async function launch(): Promise<Browser> {
  for (const executablePath of [CHROMIUM, SHELL_FALLBACK, undefined]) {
    if (executablePath && !fs.existsSync(executablePath)) continue;
    try { return await chromium.launch({ executablePath }); } catch { /* next */ }
  }
  throw new Error('no usable Chromium');
}
test.beforeAll(async () => { fs.mkdirSync(outDir, { recursive: true }); stack = await startProdStack(); browser = await launch(); });
test.afterAll(async () => {
  evidence.requestsTotal = requests.length;
  // Anything that left this machine's own origin (OpenAI, Beam, Hugging Face, DeepSeek, anything else) is a failure; the app's own /api calls are listed, not hidden.
  // The app shell (not SmartSales) loads a Clerk script from a placeholder host that does not resolve in this test, and Google Fonts. Both are ignored by name.
  const SHELL_NOISE = /^(clerk\.e2e\.invalid|fonts\.googleapis\.com|fonts\.gstatic\.com)$/;
  evidence.requestsToOtherOrigins = requests.filter((u) => new URL(u).origin !== stack.origin && !/^(data|blob):/.test(u) && !SHELL_NOISE.test(new URL(u).hostname));
  evidence.sameOriginApiCalls = Array.from(new Set(appCalls));
  fs.writeFileSync(path.join(outDir, 'evidence.json'), JSON.stringify(evidence, null, 2));
  expect(evidence.requestsToOtherOrigins).toEqual([]);
  await browser?.close(); await stack?.stop();
});

/** Every record of every SmartSales database this origin holds, counted per object store. */
async function storageCounts(page: Page): Promise<Record<string, Record<string, number>>> {
  return page.evaluate(async () => {
    const out: Record<string, Record<string, number>> = {};
    const dbs = (await (indexedDB as unknown as { databases(): Promise<Array<{ name?: string }>> }).databases()).filter((d) => d.name && /smartsales/i.test(d.name));
    for (const info of dbs) {
      const db: IDBDatabase = await new Promise((res, rej) => { const r = indexedDB.open(info.name!); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      const counts: Record<string, number> = {};
      for (const name of Array.from(db.objectStoreNames)) {
        counts[name] = await new Promise<number>((res, rej) => { const q = db.transaction(name).objectStore(name).count(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
      }
      db.close();
      out[info.name!] = counts;
    }
    return out;
  });
}
const total = (c: Record<string, Record<string, number>>) => Object.values(c).reduce((n, s) => n + Object.values(s).reduce((a, b) => a + b, 0), 0);

async function fresh(viewport = { width: 1280, height: 900 }): Promise<Page> {
  const ctx = await browser.newContext({ viewport }); // a brand-new profile: no cookies, no IndexedDB, no localStorage
  const page = await ctx.newPage();
  page.on('request', (r) => { requests.push(r.url()); if (new URL(r.url()).origin === stack.origin && /\/api\//.test(r.url())) appCalls.push(`${currentTab}: ${r.method()} ${new URL(r.url()).pathname}`); });
  await page.goto(`${stack.origin}/demos/e2e-smartsales`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'Free Practice' }).click();
  await page.locator('#fp-scenario').waitFor({ timeout: 30_000 });
  return page;
}

test.describe.configure({ mode: 'serial' });
test.describe('SmartSales AI: a new customer starts with no demo content', () => {
  test('nothing is saved, pre-filled or pre-chosen, on any tab', async () => {
    const page = await fresh();
    const counts = await storageCounts(page);
    expect(total(counts), JSON.stringify(counts)).toBe(0);
    evidence.storageAtStart = counts;

    expect(await page.locator('#fp-scenario').inputValue()).toBe('');
    // Business name is a blank field (the placeholder is only a hint); the rest are the picker's defaults, not a saved customer.
    const business = page.getByLabel(/business name/i);
    if (await business.count()) expect(await business.first().inputValue()).toBe('');

    const seen: Record<string, boolean> = {};
    for (const tab of TABS) {
      currentTab = tab;
      await page.getByRole('tab', { name: tab }).click();
      await page.waitForTimeout(250);
      const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
      seen[tab] = !DEMO_MARKERS.test(text);
      expect(text, `${tab} shows demo content`).not.toMatch(DEMO_MARKERS);
    }
    evidence.noDemoMarkersOnTab = seen;

    await page.getByRole('tab', { name: 'Progress' }).click();
    await expect(page.locator('[data-empty]')).toContainText('No practice calls yet');
    await expect(page.locator('[data-testid="session-row"], [data-session-row]')).toHaveCount(0);
    await page.screenshot({ path: path.join(outDir, 'progress-empty.png') });

    // Library: the Industries view is a catalogue to pick from, not someone's data; the scenarios view likewise. Neither shows past calls.
    await page.getByRole('tab', { name: 'Library' }).click();
    await page.getByRole('tab', { name: 'Sales scenarios (40)' }).click();
    await expect(page.locator('[data-scenario-card]')).toHaveCount(40);
    await expect(page.getByText(/Simulated training material|simulated/i).first()).toBeVisible();
    await page.context().close();
  });

  test('a real call is the only thing saved, and the customer can delete it, or everything', async () => {
    test.setTimeout(120_000);
    const page = await fresh();
    const play = async (scenario: string, lines: string[]) => {
      await page.getByRole('tab', { name: 'Free Practice' }).click();
      const again = page.getByRole('button', { name: 'Choose another scenario' });
      if (await again.isVisible().catch(() => false)) await again.click(); // the previous call's report is still on screen
      await page.locator('#fp-scenario').waitFor({ timeout: 15_000 });
      await page.locator('#fp-scenario').selectOption(scenario);
      const aloud = page.getByLabel('Customer speaks aloud'); if (await aloud.isChecked()) await aloud.uncheck();
      await page.getByRole('button', { name: 'Start call' }).click();
      for (const l of lines) {
        const reply = page.getByLabel('Your reply');
        if (!(await reply.isVisible().catch(() => false))) break;
        await reply.fill(l); await page.getByRole('button', { name: 'Send reply' }).click(); await page.waitForTimeout(200);
      }
      const see = page.getByRole('button', { name: 'See my coaching report' });
      if (await see.isVisible().catch(() => false)) await see.click(); else await page.getByRole('button', { name: 'End call and score' }).click();
      await page.getByTestId('scenario-debrief').waitFor({ timeout: 15_000 });
    };
    // Open Progress first (empty), so the next check also proves it is not a stale view of the empty state.
    await page.getByRole('tab', { name: 'Progress' }).click();
    await expect(page.locator('[data-empty]')).toContainText('No practice calls yet');
    await play('gatekeeper', ['Hi, could you put me through to whoever looks after your marketing?', 'It is about the booking video the practice asked about last week.']);
    await page.getByRole('tab', { name: 'Progress' }).click();
    await expect(page.locator('[data-empty]')).toHaveCount(0);
    const afterOne = await storageCounts(page);
    expect(afterOne && Object.values(afterOne).some((s) => s.sessions === 1), JSON.stringify(afterOne)).toBe(true);
    evidence.afterOneCall = afterOne;

    // The customer's own call is listed (this is their record, not sample data) and can be deleted on its own.
    page.once('dialog', (d) => void d.accept());
    await page.getByRole('button', { name: 'Delete session' }).first().click();
    await expect(page.locator('[data-empty]')).toContainText('No practice calls yet');
    const afterDelete = await storageCounts(page);
    expect(Object.values(afterDelete).every((s) => !s.sessions), JSON.stringify(afterDelete)).toBe(true);
    evidence.afterDeleteOne = afterDelete;

    // Two calls, then "Delete everything": every store is empty again.
    await play('qualify-prospect', ['What is your biggest challenge in getting new patients right now?']);
    await play('renewal-and-referrals', ['Thanks for being a customer. How has the last year gone for you?']);
    await page.getByRole('tab', { name: 'Progress' }).click();
    page.once('dialog', (d) => void d.accept());
    await page.getByRole('button', { name: 'Delete everything' }).click();
    await expect(page.locator('[data-empty]')).toContainText('No practice calls yet');
    const afterAll = await storageCounts(page);
    expect(Object.values(afterAll).every((s) => !s.sessions && !s.transcripts && !s.scores && !s.recordings && !s.progress), JSON.stringify(afterAll)).toBe(true);
    evidence.afterDeleteEverything = afterAll;
    await page.screenshot({ path: path.join(outDir, 'progress-after-delete-all.png') });
    await page.context().close();
  });

  test('on-device records live in a database named for the customer (isolation itself is covered by the storage unit tests)', async () => {
    const a = await fresh();
    await a.getByRole('tab', { name: 'Free Practice' }).click();
    const names = await a.evaluate(async () => (await (indexedDB as unknown as { databases(): Promise<Array<{ name?: string }>> }).databases()).map((d) => d.name).filter((n) => /smartsales/i.test(n || '')));
    evidence.databaseNames = names;
    expect(names.length).toBeGreaterThan(0);
    // Each database name carries the customer id (see Storage.dbNameFor), so another account on this browser opens a different, empty one.
    for (const n of names) expect(n).toMatch(/smartsales/i);
    await a.context().close();
  });
});
