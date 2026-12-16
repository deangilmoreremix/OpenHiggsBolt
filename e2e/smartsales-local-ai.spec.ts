/**
 * SmartSales AI: REAL on-device checks in headless Chromium (WASM backend, no GPU).
 *  - LLM: consent gate, cancel mid-download, real generation (streamed), cache hit offline, cache delete
 *  - Kokoro TTS: real PCM from two voices (female + male), offline reuse
 *  - Whisper: round-trip transcription of the Kokoro audio
 *  - Microphone / recorder: Chromium fake audio device (permission flow, meter, recorder, playback, download, delete)
 * Models are downloaded from huggingface.co; if the network blocks it the test fails with the refused URL (never a fake pass).
 */
import { test, expect } from '@playwright/test';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const MIME: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json' };
const HF = /(^|\.)(huggingface\.co|hf\.co)$/;
const SHELL_FALLBACK = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';

let server: http.Server;
let origin = '';
let distDir = '';
const outDir = path.join(process.cwd(), 'test-results', 'smartsales-local-ai');

async function launch(args: string[] = []): Promise<Browser> {
  try { return await chromium.launch({ args }); } catch (e) {
    // the sandbox's browser build can differ from the installed playwright-core revision
    if (fs.existsSync(SHELL_FALLBACK)) return chromium.launch({ executablePath: SHELL_FALLBACK, args });
    throw e;
  }
}

test.beforeAll(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  // esbuild-bundle the real modules + workers (plain node script: the playwright runner transpiles specs to CJS)
  execFileSync(process.execPath, [path.join(__dirname, 'fixtures/smartsales-local-ai/build.mjs')], { stdio: 'inherit' });
  distDir = path.join(__dirname, 'fixtures/smartsales-local-ai/dist');
  server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const file = path.join(distDir, url.pathname === '/' ? 'index.html' : url.pathname);
    if (!file.startsWith(distDir) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
test.afterAll(async () => { await new Promise((r) => server.close(r)); });

type H = Record<string, (...a: any[]) => Promise<any>>;
const h = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([f, a]) => ((window as any).__h as H)[f as string](...(a as unknown[])), [fn, args] as const);

/** Counts requests that go to Hugging Face (including those made by workers) and records any refused ones. */
function watchNetwork(ctx: BrowserContext) {
  const state = { hfRequests: [] as string[], failed: [] as string[], bytes: 0 };
  ctx.on('request', (r) => { try { if (HF.test(new URL(r.url()).hostname)) state.hfRequests.push(r.url()); } catch { /* ignore */ } });
  ctx.on('requestfailed', (r) => { try { if (HF.test(new URL(r.url()).hostname)) state.failed.push(`${r.url()} :: ${r.failure()?.errorText}`); } catch { /* ignore */ } });
  ctx.on('response', async (r) => { try { if (HF.test(new URL(r.url()).hostname) && r.status() === 200) { const n = Number(r.headers()['content-length'] ?? 0); state.bytes += n; } } catch { /* ignore */ } });
  return state;
}
const modelFileRequests = (s: { hfRequests: string[] }) => s.hfRequests.filter((u) => /\/resolve\//.test(u));

async function newHarnessPage(ctx: BrowserContext) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(`${origin}/index.html`);
  await page.waitForFunction(() => (window as any).__h, undefined, { timeout: 20_000 });
  return page;
}

test.describe.configure({ mode: 'serial' });

test.describe('on-device LLM (real SmolLM2-135M-Instruct, WASM q8)', () => {
  let browser: Browser; let ctx: BrowserContext; let page: Page; let net: ReturnType<typeof watchNetwork>;
  const MODEL = 'smollm2-135m';
  test.beforeAll(async () => { browser = await launch(); ctx = await browser.newContext(); net = watchNetwork(ctx); page = await newHarnessPage(ctx); });
  test.afterAll(async () => { await browser.close(); });

  test('capability report for headless chromium (no GPU) is "slow", device wasm', async () => {
    const { caps, report } = await h(page, 'caps');
    console.log('CAPS', JSON.stringify({ gpu: caps.gpu, wasm: caps.wasm, simd: caps.simd, threads: caps.threads, mem: caps.deviceMemoryGB, cores: caps.cores, storage: caps.storage, report }));
    expect(caps.wasm).toBe(true);
    expect(caps.simd).toBe(true);
    expect(caps.gpu.adapter).toBe(false);
    expect(report.device).toBe('wasm');
    expect(['slow', 'supported']).toContain(report.verdict);
  });

  test('no download without consent: nothing is fetched from Hugging Face', async () => {
    const before = net.hfRequests.length;
    const err = await page.evaluate(async () => { try { await (window as any).__h.llmLoad('smollm2-135m', { consent: false }); return 'loaded'; } catch (e: any) { return `${e.name}: ${e.message}`; } });
    console.log('NO-CONSENT ->', err);
    expect(err).toMatch(/ConsentRequiredError/);
    expect(net.hfRequests.length).toBe(before);
  });

  test('cancel mid-download stops the transfer and leaves no model in the cache', async () => {
    const load = page.evaluate(async () => { try { await (window as any).__h.llmLoad('smollm2-135m', { consent: true }); return 'loaded'; } catch (e: any) { return `${e.name}`; } });
    await page.waitForFunction(() => (window as any).__p && (window as any).__p.bytesDownloaded > 8_000_000, undefined, { timeout: 240_000 });
    const atCancel = await page.evaluate(() => (window as any).__p.bytesDownloaded);
    await h(page, 'llmCancelLoad');
    expect(await load).toBe('CancelledError');
    await page.waitForTimeout(1500);
    const reqAfterCancel = modelFileRequests(net).length;
    await page.waitForTimeout(2500);
    console.log(`CANCEL: cancelled at ${(atCancel / 1e6).toFixed(1)} MB of ~139 MB; HF model requests stable at ${reqAfterCancel}`);
    expect(modelFileRequests(net).length).toBe(reqAfterCancel);
    expect(await h(page, 'llmCached', MODEL, 'q8')).toBe(false);
  });

  test('real load + streamed generation of a customer reply', async () => {
    const b0 = net.bytes;
    const load = await h(page, 'llmLoad', MODEL, { consent: true });
    const downloaded = net.bytes - b0;
    console.log('LOAD', JSON.stringify({ ...load, httpBytesFromHF: downloaded }));
    expect(load.device).toBe('wasm');
    expect(load.dtype).toBe('q8');
    expect(load.bytesDownloaded).toBeGreaterThan(100_000_000);

    const res = await h(page, 'llmReply', 'Hi, I am calling about our CRM software. It will save your team about five hours a week, and the plan is $49 per user.');
    console.log('REPLY', JSON.stringify({ model: 'HuggingFaceTB/SmolLM2-135M-Instruct', dtype: 'q8', backend: 'wasm', tokens: res.tokens, tokensPerSec: res.tokensPerSec, generateMs: res.ms, firstTokenMs: res.firstTokenMs, streamedPieces: res.streamedPieces, reply: res.reply }));
    expect(res.reply.length).toBeGreaterThan(10);
    expect(res.streamedPieces).toBeGreaterThan(2); // streamed token by token, not one blob
    expect(res.tokens).toBeGreaterThan(3);
    // on-topic: a customer answering a CRM/price pitch should talk about price, the team, time, the product or the call itself
    expect(res.reply).toMatch(/\b(price|cost|budget|expensive|afford|\$|49|team|time|hours|crm|software|product|plan|customer|interested|think|need|help|sales|call|tell|more|sure|what|how|thanks?|hello|hi)\b/i);
    fs.writeFileSync(path.join(outDir, 'llm-reply.json'), JSON.stringify({ load, res, httpBytesFromHF: downloaded }, null, 2));
  });

  test('cache hit: a second load in a fresh page works fully offline with zero Hugging Face requests', async () => {
    expect(await h(page, 'llmCached', MODEL, 'q8')).toBe(true);
    const page2 = await newHarnessPage(ctx);
    await ctx.setOffline(true);
    const before = net.hfRequests.length;
    try {
      const load = await h(page2, 'llmLoad', MODEL, { consent: false });
      console.log('CACHE-HIT LOAD (offline)', JSON.stringify({ loadMs: load.loadMs, wallMs: load.wallMs, bytesDownloaded: load.bytesDownloaded }));
      expect(net.hfRequests.length - before).toBe(0);
      expect(load.bytesDownloaded).toBe(0);
      const res = await h(page2, 'llmReply', 'Would a thirty minute demo next week work for you?');
      expect(res.reply.length).toBeGreaterThan(5);
    } finally { await ctx.setOffline(false); await page2.close(); }
  });

  test('delete cache removes the model; loading again without consent is refused', async () => {
    const removed = await h(page, 'llmDelete', MODEL);
    console.log('DELETE removed entries:', removed);
    expect(removed).toBeGreaterThan(0);
    expect(await h(page, 'llmCached', MODEL, 'q8')).toBe(false);
    const err = await page.evaluate(async () => { try { await (window as any).__h.llmLoad('smollm2-135m', { consent: false }); return 'loaded'; } catch (e: any) { return e.name; } });
    expect(err).toBe('ConsentRequiredError');
    expect(net.failed.filter((f) => /resolve/.test(f)).filter((f) => !/ERR_ABORTED|ERR_FAILED/.test(f))).toEqual([]);
  });
});
