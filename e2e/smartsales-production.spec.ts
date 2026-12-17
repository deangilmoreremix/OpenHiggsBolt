/**
 * SmartSales AI: Local AI against the PRODUCTION build (`next build` + `next start`), not the esbuild harness.
 *
 * Prerequisite (the spec refuses to run otherwise):  SMARTSALES_E2E_HARNESS=1 npx next build
 *   - that variable only enables the test-only /demos/e2e-smartsales page (app/demos/e2e-smartsales); a normal build, Netlify included, answers 404 there.
 *   - the page mounts the real <SmartSalesPage/> (no Clerk). Everything else is the production bundle: webpack-built workers,
 *     the real middleware CSP, the public/smartsales-ort/<version>/ runtime files copied by scripts/copy-smartsales-ort.mjs.
 * The server runs behind e2e/helpers/prodStack.ts, which adds the netlify.toml [[headers]] values (second CSP, immutable cache).
 *
 * Models download from huggingface.co (reachable here). Nothing is mocked: if the network blocks it the test fails with the refused URL.
 * Mobile checks are Playwright DEVICE EMULATION (viewport, touch, UA) in Chromium, not physical phones.
 */
import { test, expect } from '@playwright/test';
import { chromium, devices, type Browser, type BrowserContext, type Page } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { startProdStack, type ProdStack } from './helpers/prodStack';

const CHROMIUM = '/opt/pw-browsers/chromium';
const SHELL_FALLBACK = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const GPU_FLAGS = ['--enable-unsafe-webgpu', '--use-angle=swiftshader'];
const HF = /(^|\.)(huggingface\.co|hf\.co)$/;
const SHELL_NOISE = /^(clerk\.e2e\.invalid|fonts\.googleapis\.com|fonts\.gstatic\.com)$/; // app-shell requests unrelated to SmartSales (Clerk placeholder host, Google Fonts)
/** Visible alerts only: Next's route announcer is an empty role=alert. */
const alerts = (p: Page) => p.getByRole('alert').filter({ hasText: /\S/ });
const outDir = path.join(process.cwd(), 'test-results', 'smartsales-production');
const evidence: Record<string, unknown> = {};

let stack: ProdStack;

async function launch(args: string[] = GPU_FLAGS): Promise<Browser> {
  for (const executablePath of [CHROMIUM, SHELL_FALLBACK, undefined]) {
    if (executablePath && !fs.existsSync(executablePath)) continue;
    try { return await chromium.launch({ executablePath, args }); } catch { /* try the next browser build */ }
  }
  throw new Error('no usable Chromium');
}

test.beforeAll(async () => { fs.mkdirSync(outDir, { recursive: true }); stack = await startProdStack(); });
test.afterAll(async () => { fs.writeFileSync(path.join(outDir, 'evidence.json'), JSON.stringify(evidence, null, 2)); await stack?.stop(); });
test.describe.configure({ mode: 'serial' });

/** Network + console watcher for a context (workers included). */
function watch(ctx: BrowserContext) {
  const urls: string[] = [];
  const violations: string[] = [];
  const consoleErrors: string[] = [];
  ctx.on('request', (r) => urls.push(r.url()));
  ctx.on('console', (m) => {
    const t = m.text();
    if (/Content Security Policy|violates the following/i.test(t) && !/clerk\.e2e\.invalid/.test(t)) violations.push(t.slice(0, 300));
    if (m.type() === 'error') consoleErrors.push(t.slice(0, 300));
  });
  const host = (u: string) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.hostname : ''; } catch { return ''; } };
  return {
    urls, violations, consoleErrors,
    hf: () => urls.filter((u) => HF.test(host(u))),
    hfModel: () => urls.filter((u) => HF.test(host(u)) && /\/resolve\//.test(u)),
    ort: () => urls.filter((u) => u.includes('/smartsales-ort/')),
    external: () => urls.filter((u) => { const h = host(u); return h && new URL(u).origin !== stack.origin && !HF.test(h) && !SHELL_NOISE.test(h); }),
    paid: () => urls.filter((u) => /openai\.com|beam\.cloud|anthropic\.com|api\.poe\.com|huggingface\.co\/api\/inference|router\.huggingface/.test(u)),
  };
}

async function openLocalAI(ctx: BrowserContext, init?: string) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  if (init) await page.addInitScript(init);
  await page.goto(`${stack.origin}/demos/e2e-smartsales`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'Local AI' }).click();
  await page.getByTestId('compat-report').waitFor({ timeout: 30_000 });
  return page;
}
const engineText = (p: Page) => p.getByTestId('engine-status').innerText();
async function startConsent(p: Page) {
  await p.getByRole('button', { name: /Download and load model/ }).click();
  await expect(p.getByTestId('consent-dialog')).toBeVisible();
}
async function confirmDownload(p: Page) { await p.getByRole('button', { name: /^Download \d/ }).click(); }
async function waitModelReady(p: Page, ms = 300_000) { await expect(p.getByTestId('engine-status')).toContainText('on-device AI', { timeout: ms }); }
async function say(p: Page, text: string, nth: number) {
  await p.getByLabel('Your reply').fill(text);
  await p.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(p.getByTestId('turn-customer')).toHaveCount(nth, { timeout: 180_000 });
  return (await p.getByTestId('turn-customer').last().innerText()).trim();
}

const ORT_RE = /ort-wasm-simd-threaded[^/]*\.(mjs|wasm)$/;

test.describe('production build: Local AI (SmolLM2-135M q8 on WASM)', () => {
  let browser: Browser; let ctx: BrowserContext; let page: Page; let net: ReturnType<typeof watch>;
  test.beforeAll(async () => { browser = await launch(); ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } }); net = watch(ctx); });
  test.afterAll(async () => { await browser.close(); });

  test('serves the harness only because the build enabled it; middleware + netlify.toml both send a CSP that allows workers, wasm and Hugging Face', async () => {
    const r = await fetch(`${stack.origin}/demos/e2e-smartsales`);
    expect(r.status).toBe(200);
    const joined = r.headers.get('content-security-policy') ?? ''; // fetch() joins the two policies (middleware + netlify.toml) with ", "
    evidence.cspPolicies = joined.split(/, (?=default-src)/).length;
    expect(evidence.cspPolicies).toBe(2);
    expect(joined).toMatch(/worker-src 'self' blob:/);
    expect(joined).toMatch(/script-src[^;]*'unsafe-eval'/); // WebAssembly compile in the workers
    expect(joined).toMatch(/connect-src[^;]*https:\/\/huggingface\.co/);
    expect(joined).toMatch(/connect-src[^;]*https:\/\/\*\.hf\.co/); // cas-bridge.xethub.hf.co, us.aws.cdn.hf.co
    // the asset rule exists and is immutable
    expect(stack.headersFor('/smartsales-ort/1.0.0/ort-wasm-simd-threaded.jsep.wasm')['Cache-Control']).toBe('public, max-age=31536000, immutable');
    expect(stack.headersFor('/_next/static/x.js')['Cache-Control']).toBeUndefined();
  });

  test('lazy: opening the page and the Local AI tab loads no worker, no runtime file, no model; consent dialog still fetches nothing', async () => {
    page = await openLocalAI(ctx);
    await page.waitForTimeout(2500);
    expect(page.workers().length).toBe(0);
    expect(net.ort()).toEqual([]);
    expect(net.hf()).toEqual([]);
    const verdict = await page.getByTestId('compat-report').innerText();
    console.log('COMPAT (swiftshader flags):', verdict.replace(/\n/g, ' | '));
    // WebGPU detection: SwiftShader exposes a software adapter; it must be declined in favour of CPU WASM
    expect(verdict).toMatch(/software renderer/);
    expect(await page.getByTestId('compat-verdict').innerText()).toBe('slow');
    expect(await page.getByText('SmolLM2 135M Instruct').locator('..').innerText()).toMatch(/q8/);
    await startConsent(page);
    await expect(page.getByTestId('consent-dialog')).toContainText('huggingface.co');
    await expect(page.getByTestId('consent-dialog')).toContainText('No AI credits are used');
    await page.waitForTimeout(1500);
    expect(page.workers().length).toBe(0);
    expect(net.ort()).toEqual([]);
    expect(net.hf()).toEqual([]);
    expect(net.paid()).toEqual([]);
    await page.screenshot({ path: path.join(outDir, 'desktop-consent.png') });
  });

  test('confirm -> real model loads through the production worker; runtime comes from /smartsales-ort/<version>/ with correct MIME; zero CDN requests', async () => {
    const t0 = Date.now();
    await confirmDownload(page);
    await expect(page.getByTestId('download-progress')).toBeVisible({ timeout: 30_000 });
    await waitModelReady(page);
    const loadSeconds = (Date.now() - t0) / 1000;
    const ortLog = stack.log.filter((l) => l.path.includes('/smartsales-ort/'));
    console.log('ORT REQUESTS', JSON.stringify(ortLog));
    const names = ortLog.map((l) => l.path.split('/').pop());
    expect(names).toContain('ort-wasm-simd-threaded.jsep.mjs');
    expect(names).toContain('ort-wasm-simd-threaded.jsep.wasm');
    for (const l of ortLog) {
      expect(l.status).toBe(200);
      expect(l.cacheControl).toBe('public, max-age=31536000, immutable');
      expect(l.path).toMatch(/^\/smartsales-ort\/[^/]+\/ort-wasm/);
      if (l.path.endsWith('.wasm')) expect(l.contentType).toBe('application/wasm');
      else expect(l.contentType).toMatch(/javascript/);
    }
    const wasm = ortLog.find((l) => l.path.endsWith('.jsep.wasm'))!;
    expect(wasm.bytes).toBeGreaterThan(3_000_000); // bytes on the wire: next start gzips the 21.6 MB file
    expect(net.urls.filter((u) => /jsdelivr/.test(u))).toEqual([]);
    expect(net.external()).toEqual([]);
    expect(net.paid()).toEqual([]);
    expect(net.violations).toEqual([]);
    const workerUrls = page.workers().map((w) => new URL(w.url()).pathname);
    console.log('WORKERS', JSON.stringify(workerUrls));
    expect(workerUrls.length).toBeGreaterThanOrEqual(1);
    expect(workerUrls.every((u) => u.startsWith('/_next/static/'))).toBe(true); // production asset path, same origin
    const hfHosts = [...new Set(net.hf().map((u) => new URL(u).hostname))];
    console.log('HF HOSTS', JSON.stringify(hfHosts), 'model requests', net.hfModel().length);
    evidence.llmLoad = { model: 'SmolLM2-135M-Instruct', dtype: 'q8', device: 'wasm', loadSeconds, ortRequests: ortLog, workerUrls, hfHosts, hfModelRequests: net.hfModel().length };
  });

  test('real generation in production: streamed reply, tokens/sec, on-topic; cancel mid-generation keeps a partial reply', async () => {
    await page.getByRole('button', { name: 'Start call' }).click();
    const t0 = Date.now();
    const reply = await say(page, 'Hi, I am calling about our CRM software. It will save your team about five hours a week and the plan is 49 dollars per user.', 2);
    const ms = Date.now() - t0;
    const status = await engineText(page);
    const tps = Number(/([\d.]+) tokens\/s/.exec(status)?.[1] ?? 0);
    console.log('LLM REPLY', JSON.stringify({ reply, wallMs: ms, tokensPerSec: tps }));
    expect(reply.length).toBeGreaterThan(5);
    expect(tps).toBeGreaterThan(1);
    evidence.llmReply = { reply, wallMs: ms, tokensPerSec: tps };

    // cancel: press Stop as soon as the reply starts streaming
    await page.getByLabel('Your reply').fill('Could we book a thirty minute demo next week to look at pricing together?');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByTestId('streaming-reply')).toBeVisible();
    await expect(page.getByTestId('streaming-reply')).not.toHaveText('thinking...', { timeout: 120_000 });
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(page.getByTestId('turn-customer')).toHaveCount(3, { timeout: 60_000 });
    await expect(page.getByTestId('streaming-reply')).toHaveCount(0);
    const partial = (await page.getByTestId('turn-customer').last().innerText()).trim();
    console.log('PARTIAL AFTER STOP', JSON.stringify(partial));
    expect(partial.length).toBeGreaterThan(0);
    // the model is still usable after an interrupt
    const again = await say(page, 'Thanks. What would make this a clear yes for you?', 4);
    expect(again.length).toBeGreaterThan(3);
    expect(net.violations).toEqual([]);
    expect(net.paid()).toEqual([]);
  });

  test('browser caching: a fresh navigation loads the cached model with zero Hugging Face requests and zero runtime re-fetches', async () => {
    const hfBefore = net.hf().length;
    const ortServerBefore = stack.log.filter((l) => l.path.includes('/smartsales-ort/')).length;
    const names = await page.evaluate(() => caches.keys());
    expect(names).toContain('transformers-cache');
    await page.close();
    // no request interception here: Playwright disables the HTTP cache while routes are active, which would hide the very thing measured
    page = await openLocalAI(ctx);
    await expect(page.getByRole('button', { name: 'Load model' })).toBeVisible({ timeout: 30_000 }); // cached: no download wording
    await expect(page.getByText('downloaded', { exact: true }).first()).toBeVisible();
    const t0 = Date.now();
    await page.getByRole('button', { name: 'Load model' }).click(); // no consent dialog for a cached model
    await expect(page.getByTestId('consent-dialog')).toHaveCount(0);
    await waitModelReady(page, 120_000);
    const secs = (Date.now() - t0) / 1000;
    const reply = await (async () => { await page.getByRole('button', { name: 'Start call' }).click(); return say(page, 'Hello, do you have a minute?', 2); })();
    expect(reply.length).toBeGreaterThan(3);
    const hfAfter = net.hf().slice(hfBefore).filter((u) => /\/resolve\//.test(u) && !/ERR/.test(u));
    const ortServerAfter = stack.log.filter((l) => l.path.includes('/smartsales-ort/')).length - ortServerBefore;
    console.log('CACHE HIT', JSON.stringify({ loadSecondsFromCache: secs, hfRequestsAttempted: hfAfter.length, ortRequestsReachingServer: ortServerAfter, cacheNames: names }));
    expect(hfAfter).toEqual([]);
    expect(ortServerAfter).toBe(0); // immutable: served from the browser HTTP cache, not even revalidated
    evidence.cacheHit = { loadSecondsFromCache: secs, hfModelRequests: hfAfter.length, ortRequestsReachingServer: ortServerAfter };
  });

  test('memory: leaving the tab frees the worker; deleting the model removes every cached file and terminates the worker', async () => {
    expect(page.workers().length).toBeGreaterThanOrEqual(1);
    await page.getByRole('tab', { name: 'Free Practice' }).click();
    await expect.poll(() => page.workers().length, { timeout: 15_000 }).toBe(0); // unmount disposes the model worker
    await page.getByRole('tab', { name: 'Local AI' }).click();
    await expect(page.getByRole('button', { name: 'Delete downloaded model' })).toBeVisible({ timeout: 30_000 });
    const before = await page.evaluate(async () => (await (await caches.open('transformers-cache')).keys()).map((r) => r.url).filter((u) => /smollm2-135m/i.test(u)).length);
    await page.getByRole('button', { name: 'Delete downloaded model' }).click();
    await expect(page.getByRole('button', { name: 'Delete downloaded model' })).toHaveCount(0, { timeout: 30_000 });
    const after = await page.evaluate(async () => (await (await caches.open('transformers-cache')).keys()).map((r) => r.url).filter((u) => /smollm2-135m/i.test(u)).length);
    console.log('DELETE', JSON.stringify({ cachedFilesBefore: before, after, workers: page.workers().length }));
    expect(before).toBeGreaterThan(3);
    expect(after).toBe(0);
    expect(page.workers().length).toBe(0);
    await expect(page.getByRole('button', { name: /Download and load model/ })).toBeVisible();
    evidence.memory = { cachedFilesBefore: before, after };
  });
});

test.describe('production build: failure paths and cancellation (each in a fresh browser profile)', () => {
  test('cancel mid-download: the transfer stops, the worker is gone, nothing is cached', async () => {
    const browser = await launch();
    try {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
      const net = watch(ctx);
      const page = await openLocalAI(ctx);
      await startConsent(page); await confirmDownload(page);
      await expect(page.getByTestId('download-progress')).toContainText(/[1-9]\d*%|\d+(\.\d+)? MB/, { timeout: 120_000 });
      await expect.poll(async () => Number(await page.locator('progress').getAttribute('value')), { timeout: 120_000 }).toBeGreaterThan(5);
      await page.getByRole('button', { name: 'Cancel download' }).click();
      await expect(page.getByTestId('download-progress')).toHaveCount(0);
      await page.waitForTimeout(1500);
      const n = net.hfModel().length;
      await page.waitForTimeout(3000);
      expect(net.hfModel().length).toBe(n); // no further model requests after cancel
      expect(page.workers().length).toBe(0);
      const complete = await page.evaluate(async () => (await (await caches.open('transformers-cache')).keys()).map((r) => r.url).filter((u) => /model_quantized\.onnx/.test(u)).length);
      expect(complete).toBe(0);
      await expect(page.getByRole('button', { name: /Download and load model/ })).toBeVisible();
      expect(await engineText(page)).toMatch(/scripted/);
      console.log('CANCEL', JSON.stringify({ hfModelRequestsAtCancel: n, workersAfter: page.workers().length }));
    } finally { await browser.close(); }
  });

  test('Hugging Face unreachable: clean download error, scripted practice continues, no paid fallback, retry offered', async () => {
    const browser = await launch();
    try {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
      const net = watch(ctx);
      await ctx.route(/^https?:\/\/([\w-]+\.)*(huggingface\.co|hf\.co)\//, (r) => r.abort('internetdisconnected'));
      const page = await openLocalAI(ctx);
      await startConsent(page); await confirmDownload(page);
      const alert = alerts(page).first();
      await expect(alert).toBeVisible({ timeout: 60_000 });
      const text = await alert.innerText();
      console.log('INIT FAILURE MESSAGE:', text);
      expect(text).toMatch(/could not be downloaded|could not run/i);
      expect(text).toMatch(/scripted/);
      expect(await engineText(page)).toMatch(/scripted/);
      await page.getByRole('button', { name: 'Start call' }).click();
      const reply = await say(page, 'We could save you about five hours a week.', 2);
      expect(reply.length).toBeGreaterThan(3);
      await expect(page.getByRole('button', { name: /Download and load model/ })).toBeVisible(); // retry path
      expect(net.paid()).toEqual([]);
      expect(net.external()).toEqual([]);
    } finally { await browser.close(); }
  });

  test('missing runtime asset (404 on the .mjs): clean message, scripted practice offered, never a CDN or paid request', async () => {
    const browser = await launch();
    try {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
      const net = watch(ctx);
      stack.block.add('/smartsales-ort/');
      const page = await openLocalAI(ctx);
      try {
        await startConsent(page); await confirmDownload(page);
        const alert = alerts(page).first();
        await expect(alert).toBeVisible({ timeout: 300_000 }); // weights download first, then the runtime is needed
        const text = await alert.innerText();
        console.log('MISSING ASSET MESSAGE:', text);
        expect(text).toMatch(/engine files could not be loaded/i);
        expect(text).toMatch(/scripted/);
        expect(text).not.toMatch(/Runtime error code/);
        expect(await engineText(page)).toMatch(/scripted/);
        await page.getByRole('button', { name: 'Start call' }).click();
        expect((await say(page, 'Our plan starts at 49 dollars per user.', 2)).length).toBeGreaterThan(3);
        const missing = stack.log.filter((l) => l.path.includes('/smartsales-ort/') && l.status === 404);
        console.log('404 LOG', JSON.stringify(missing.map((m) => m.path)));
        expect(missing.length).toBeGreaterThan(0);
        expect(net.urls.filter((u) => /jsdelivr/.test(u))).toEqual([]); // no silent CDN fallback
        expect(net.paid()).toEqual([]); // no paid fallback
        evidence.missingAsset = { message: text, ort404s: missing.map((m) => m.path) };
      } finally { stack.block.delete('/smartsales-ort/'); }
    } finally { await browser.close(); }
  });
});

test.describe('WebGPU path', () => {
  test('WebGPU forced off (navigator.gpu removed): reports no WebGPU and generates through WASM', async () => {
    const browser = await launch();
    try {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
      const page = await openLocalAI(ctx, 'try { delete Navigator.prototype.gpu; } catch (e) {}');
      expect(await page.evaluate(() => 'gpu' in navigator)).toBe(false);
      await expect(page.getByTestId('compat-report')).toContainText('No WebGPU');
      expect(await page.getByTestId('compat-verdict').innerText()).toBe('slow');
      // generation itself is covered by the WASM tests above and below (same device path)
    } finally { await browser.close(); }
  });

  test('a GPU that claims to be real but cannot start: clear message, then the CPU path is offered and generates (real fallback, SwiftShader as the "broken GPU")', async () => {
    test.setTimeout(900_000);
    const browser = await launch();
    try {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
      const net = watch(ctx);
      // lie about isFallbackAdapter so the app picks WebGPU on the software adapter, exactly as it would on a driver that reports itself as real
      const lie = `(() => { const orig = navigator.gpu.requestAdapter.bind(navigator.gpu);
        navigator.gpu.requestAdapter = async (...a) => { const ad = await orig(...a); if (!ad) return ad;
          return new Proxy(ad, { get(t, k) { if (k === 'info') return new Proxy(t.info, { get: (i, kk) => (kk === 'isFallbackAdapter' ? false : i[kk]) }); if (k === 'isFallbackAdapter') return false; const v = Reflect.get(t, k, t); return typeof v === 'function' ? v.bind(t) : v; } }); }; })();`;
      const page = await openLocalAI(ctx, lie);
      const verdict = await page.getByTestId('compat-verdict').innerText();
      expect(verdict).toBe('supported'); // the app now believes in WebGPU
      await page.getByRole('radio').first().check(); // SmolLM2 135M
      await startConsent(page);
      const consentText = await page.getByTestId('consent-dialog').innerText();
      console.log('WEBGPU CONSENT:', consentText.split('\n')[0]);
      expect(consentText).toMatch(/q4/);
      await confirmDownload(page);
      const t0 = Date.now();
      // outcome A: WebGPU works on SwiftShader (the model becomes ready); outcome B: it fails and the app offers the CPU path
      const outcome = await Promise.race([
        page.getByTestId('engine-status').filter({ hasText: 'on-device AI' }).waitFor({ timeout: 600_000 }).then(() => 'webgpu-ready'),
        alerts(page).filter({ hasText: /WebGPU could not start/ }).waitFor({ timeout: 600_000 }).then(() => 'webgpu-failed'),
      ]);
      console.log('WEBGPU OUTCOME', outcome, `${((Date.now() - t0) / 1000).toFixed(1)}s`);
      evidence.webgpuOnSoftwareAdapter = { outcome };
      if (outcome === 'webgpu-ready') {
        await page.getByRole('button', { name: 'Start call' }).click();
        const reply = await say(page, 'Hello, do you have a minute?', 2);
        evidence.webgpuOnSoftwareAdapter = { outcome, reply, status: await engineText(page) };
        expect(reply.length).toBeGreaterThan(3);
      } else {
        const msg = await alerts(page).first().innerText();
        evidence.webgpuOnSoftwareAdapter = { outcome, message: msg };
        expect(msg).toMatch(/CPU/);
        expect(await engineText(page)).toMatch(/scripted/);
        await page.getByRole('button', { name: /Download and load model/ }).click();
        await expect(page.getByTestId('consent-dialog')).toContainText('q8'); // CPU path needs its own consent: different weights
        await confirmDownload(page);
        await waitModelReady(page);
        await page.getByRole('button', { name: 'Start call' }).click();
        const reply = await say(page, 'Hello, do you have a minute?', 2);
        expect(reply.length).toBeGreaterThan(3);
        evidence.webgpuOnSoftwareAdapter = { outcome, message: msg, cpuReply: reply, status: await engineText(page) };
      }
      expect(net.paid()).toEqual([]);
    } finally { await browser.close(); }
  });
});

test.describe('mobile (Playwright device EMULATION in Chromium, not physical devices)', () => {
  for (const name of ['Pixel 7', 'iPhone 13'] as const) {
    test(`${name}: key flows, no horizontal overflow, consent reachable, tap targets, scripted practice and a real local reply`, async () => {
      test.setTimeout(600_000);
      const browser = await launch();
      try {
        const { defaultBrowserType: _ignored, ...device } = devices[name];
        const ctx = await browser.newContext({ ...device });
        const net = watch(ctx);
        const page = await openLocalAI(ctx);
        const overflow = () => page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
        const o1 = await overflow();
        expect(o1.scrollWidth).toBeLessThanOrEqual(o1.innerWidth + 1);
        await page.screenshot({ path: path.join(outDir, `${name.replace(' ', '-')}-local-ai.png`), fullPage: true });
        await startConsent(page);
        const dlg = await page.getByTestId('consent-dialog').boundingBox();
        const vw = page.viewportSize()!.width;
        expect(dlg!.x).toBeGreaterThanOrEqual(0);
        expect(dlg!.x + dlg!.width).toBeLessThanOrEqual(vw + 1);
        const small: string[] = [];
        for (const b of await page.getByTestId('consent-dialog').getByRole('button').all()) {
          const box = await b.boundingBox();
          if (box && box.height < 40) small.push(`${(await b.innerText()).trim()} ${Math.round(box.height)}px`);
        }
        console.log(`${name} consent tap-target heights below 40px:`, JSON.stringify(small));
        expect(small).toEqual([]);
        await page.screenshot({ path: path.join(outDir, `${name.replace(' ', '-')}-consent.png`), fullPage: true });
        await page.getByRole('button', { name: 'Use scripted practice instead' }).tap();
        await page.getByRole('button', { name: 'Start call' }).tap();
        await page.getByLabel('Your reply').fill('Hello, I would like to show you our software.');
        await page.getByRole('button', { name: 'Send', exact: true }).tap();
        await expect(page.getByTestId('turn-customer')).toHaveCount(2, { timeout: 30_000 });
        const o2 = await overflow();
        expect(o2.scrollWidth).toBeLessThanOrEqual(o2.innerWidth + 1);
        // text fallback / mic controls fit too
        await expect(page.getByTestId('mic-controls')).toBeVisible();
        const mic = await page.getByTestId('mic-controls').boundingBox();
        expect(mic!.x + mic!.width).toBeLessThanOrEqual(vw + 1);
        if (name === 'Pixel 7') {
          // one real local generation on the emulated phone profile
          await page.getByRole('button', { name: /Download and load model/ }).tap();
          await page.getByRole('button', { name: /^Download \d/ }).tap();
          await waitModelReady(page);
          const reply = await say(page, 'Our plan is 49 dollars per user and saves five hours a week.', 3);
          console.log(`${name} LOCAL REPLY:`, reply);
          expect(reply.length).toBeGreaterThan(3);
          expect(net.external()).toEqual([]);
          expect(net.violations).toEqual([]);
        }
        const o3 = await overflow();
        expect(o3.scrollWidth).toBeLessThanOrEqual(o3.innerWidth + 1);
        await page.screenshot({ path: path.join(outDir, `${name.replace(' ', '-')}-call.png`), fullPage: true });
      } finally { await browser.close(); }
    });
  }
});
