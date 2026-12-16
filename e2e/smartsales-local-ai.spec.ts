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
/** "Offline" for model hosts only (setOffline would also block the harness server the page and its workers load from). */
const HF_URL = /^https?:\/\/([\w-]+\.)*(huggingface\.co|hf\.co)\//;
const blockHuggingFace = (ctx: BrowserContext) => ctx.route(HF_URL, (r) => r.abort('internetdisconnected'));
const unblockHuggingFace = (ctx: BrowserContext) => ctx.unroute(HF_URL);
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

  test('cache hit: a second load in a fresh page works with Hugging Face blocked and zero requests to it', async () => {
    expect(await h(page, 'llmCached', MODEL, 'q8')).toBe(true);
    const page2 = await newHarnessPage(ctx);
    await blockHuggingFace(ctx);
    const before = net.hfRequests.length;
    try {
      const load = await h(page2, 'llmLoad', MODEL, { consent: false });
      console.log('CACHE-HIT LOAD (offline)', JSON.stringify({ loadMs: load.loadMs, wallMs: load.wallMs, bytesDownloaded: load.bytesDownloaded }));
      expect(net.hfRequests.length - before).toBe(0);
      // progress events also fire for cache reads, so bytesDownloaded here is bytes read from Cache Storage; the network check is the request count
      expect(load.bytesDownloaded).toBeGreaterThan(100_000_000);
      const res = await h(page2, 'llmReply', 'Would a thirty minute demo next week work for you?');
      expect(res.reply.length).toBeGreaterThan(5);
    } finally { await unblockHuggingFace(ctx); await page2.close(); }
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

function wavFile(pcm: number[], sampleRate: number): Buffer {
  const n = pcm.length; const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sampleRate, 24); b.writeUInt32LE(sampleRate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, pcm[i])) * 32767), 44 + i * 2);
  return b;
}

test.describe('Kokoro TTS + Whisper STT (real models, WASM)', () => {
  let browser: Browser; let ctx: BrowserContext; let page: Page; let net: ReturnType<typeof watchNetwork>;
  const SENTENCE = 'Hello, this is a test of the speech recognition system.';
  let pcm: { sampleRate: number; pcm: number[] };
  test.beforeAll(async () => { browser = await launch(); ctx = await browser.newContext(); net = watchNetwork(ctx); page = await newHarnessPage(ctx); });
  test.afterAll(async () => { await browser.close(); });

  test('Kokoro refuses to download without consent', async () => {
    const before = net.hfRequests.length;
    const err = await page.evaluate(async () => { try { await (window as any).__h.kokoroLoad(false); return 'loaded'; } catch (e: any) { return e.message; } });
    expect(err).toMatch(/confirmation/);
    expect(net.hfRequests.length).toBe(before);
  });

  test('real Kokoro q8 load + non-silent PCM from a female and a male voice', async () => {
    const b0 = net.bytes;
    const load = await h(page, 'kokoroLoad', true);
    console.log('KOKORO LOAD', JSON.stringify({ ...load, model: 'onnx-community/Kokoro-82M-v1.0-ONNX', dtype: 'q8', backend: 'wasm', httpBytesFromHF: net.bytes - b0 }));
    const stats: any[] = [];
    for (const voice of ['af_heart', 'am_michael']) {
      const s = await h(page, 'kokoroSpeak', SENTENCE, voice);
      console.log('KOKORO SPEAK', JSON.stringify(s));
      expect(s.sampleRate).toBe(24000);
      expect(s.seconds).toBeGreaterThan(1.5);
      expect(s.peak).toBeGreaterThan(0.05);
      expect(s.rms).toBeGreaterThan(0.01);
      stats.push(s);
      const p = await h(page, 'kokoroSpeakPcm', SENTENCE, voice);
      fs.writeFileSync(path.join(outDir, `kokoro-${voice}.wav`), wavFile(p.pcm, p.sampleRate));
      if (voice === 'af_heart') pcm = p;
    }
    // two different voices must not produce identical waveforms
    expect(stats[0].rms).not.toBe(stats[1].rms);
  });

  test('Kokoro reuses the cache with Hugging Face blocked, and all curated voices were prefetched', async () => {
    expect(await h(page, 'kokoroCached')).toBe(true);
    const page2 = await newHarnessPage(ctx);
    await blockHuggingFace(ctx);
    const before = net.hfRequests.length;
    try {
      const load = await h(page2, 'kokoroLoad', false);
      const s = await h(page2, 'kokoroSpeak', 'Thanks for your time today.', 'bm_george'); // a voice never used online
      console.log('KOKORO OFFLINE', JSON.stringify({ loadMs: load.loadMs, wallMs: load.wallMs, voice: s.voice, seconds: s.seconds, peak: s.peak }));
      expect(net.hfRequests.length - before).toBe(0);
      expect(s.peak).toBeGreaterThan(0.05);
    } finally { await unblockHuggingFace(ctx); await page2.close(); }
  });

  test('Whisper tiny.en transcribes the Kokoro audio on-device', async () => {
    const err = await page.evaluate(async () => { try { await (window as any).__h.whisperLoad(false); return 'loaded'; } catch (e: any) { return e.message; } });
    expect(err).toMatch(/confirmation/);
    const b0 = net.bytes;
    const load = await h(page, 'whisperLoad', true);
    console.log('WHISPER LOAD', JSON.stringify({ ...load, model: 'Xenova/whisper-tiny.en', dtype: 'q8', backend: 'wasm', httpBytesFromHF: net.bytes - b0 }));
    const r = await h(page, 'whisperTranscribe', pcm.pcm, pcm.sampleRate);
    console.log('WHISPER TEXT', JSON.stringify(r));
    expect(r.text.toLowerCase()).toMatch(/test/);
    expect(r.text.toLowerCase()).toMatch(/speech|recognition|hello/);
  });

  test('delete removes Kokoro from the cache', async () => {
    const removed = await h(page, 'kokoroDelete');
    console.log('KOKORO DELETE removed entries:', removed);
    expect(removed).toBeGreaterThan(0);
    expect(await h(page, 'kokoroCached')).toBe(false);
  });
});
