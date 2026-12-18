/**
 * SmartSales AI: speech and recording on the PRODUCTION build (see e2e/smartsales-production.spec.ts for the prerequisite build).
 * Chromium fake media: --use-fake-ui-for-media-stream (auto-grant), --use-fake-device-for-media-stream, --use-file-for-fake-audio-capture.
 *
 * Real in this file: getUserMedia, MediaRecorder, AudioContext meter, Kokoro TTS, Whisper STT, IndexedDB persistence.
 * Scripted in this file: the browser's Web Speech API ENGINE (a stand-in class that emits the error / result events the real one emits),
 * because headless Chromium has no speech service. The app's handling of those events is what is verified, not Google's recogniser.
 */
import { test, expect } from '@playwright/test';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startProdStack, type ProdStack } from './helpers/prodStack';

const CHROMIUM = '/opt/pw-browsers/chromium';
const SHELL_FALLBACK = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const FAKE_MEDIA = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];
/** Visible alerts only: Next's route announcer is an empty role=alert. */
const alerts = (p: Page) => p.getByRole('alert').filter({ hasText: /\S/ });
const outDir = path.join(process.cwd(), 'test-results', 'smartsales-speech');
let stack: ProdStack;

async function launch(args: string[] = FAKE_MEDIA): Promise<Browser> {
  for (const executablePath of [CHROMIUM, SHELL_FALLBACK, undefined]) {
    if (executablePath && !fs.existsSync(executablePath)) continue;
    try { return await chromium.launch({ executablePath, args: [...args, '--autoplay-policy=no-user-gesture-required'] }); } catch { /* next */ }
  }
  throw new Error('no usable Chromium');
}
test.beforeAll(async () => { fs.mkdirSync(outDir, { recursive: true }); stack = await startProdStack(); });
test.afterAll(async () => { await stack?.stop(); });
test.describe.configure({ mode: 'serial' });

/** Records every MediaStream the page opens, so tests can prove the microphone was released. */
const TRACK_SPY = `(() => { window.__streams = []; const o = navigator.mediaDevices && navigator.mediaDevices.getUserMedia && navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  if (o) navigator.mediaDevices.getUserMedia = async (c) => { const s = await o(c); window.__streams.push(s); return s; }; })();`;

/** A stand-in for the browser's SpeechRecognition engine. `mode` picks the event it emits after start(). */
const fakeSpeech = (mode: string) => `(() => { const mode = ${JSON.stringify(mode)}; window.__srStarts = 0;
  if (mode === 'absent') { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; return; }
  class FakeSR { constructor() { this.onresult = null; this.onerror = null; this.onend = null; this.alive = false; }
    start() { window.__srStarts++; this.alive = true; setTimeout(() => {
      if (!this.alive) return;
      if (mode === 'result') {
        const interim = [{ transcript: 'we can start with' }]; interim.isFinal = false;
        this.onresult && this.onresult({ resultIndex: 0, results: [interim] });
        setTimeout(() => { const fin = [{ transcript: 'we can start with a small pilot' }]; fin.isFinal = true; this.onresult && this.onresult({ resultIndex: 0, results: [fin] }); }, 150);
        return;
      }
      this.onerror && this.onerror({ error: mode }); this.alive = false; this.onend && this.onend();
    }, 120); }
    stop() { this.alive = false; setTimeout(() => this.onend && this.onend(), 10); }
    abort() { this.alive = false; } }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR; })();`;

async function openCall(ctx: BrowserContext, init: string[] = []) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  for (const s of init) await page.addInitScript(s);
  await page.goto(`${stack.origin}/demos/e2e-smartsales`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'Local AI' }).click();
  await page.getByTestId('compat-report').waitFor({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Start call' }).click();
  await page.getByTestId('mic-controls').waitFor();
  return page;
}
const mic = (p: Page) => p.getByTestId('mic-controls');
const streamsEnded = (p: Page) => p.evaluate(() => (window as any).__streams.every((s: MediaStream) => s.getTracks().every((t) => t.readyState === 'ended')));

test.describe('speech recognition: capability detection and error handling', () => {
  let browser: Browser; let ctx: BrowserContext;
  test.beforeAll(async () => { browser = await launch(); ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } }); });
  test.afterAll(async () => { await browser.close(); });

  test('real Chromium (nothing mocked): Web Speech API is present; Start talking ends in a clean state, never a hang', async () => {
    const page = await openCall(ctx, [TRACK_SPY]);
    const present = await page.evaluate(() => ({ SpeechRecognition: typeof (window as any).SpeechRecognition, webkit: typeof (window as any).webkitSpeechRecognition, synthesis: typeof speechSynthesis, voices: speechSynthesis.getVoices().length }));
    console.log('WEB SPEECH PRESENCE (real)', JSON.stringify(present));
    expect(await mic(page).getAttribute('data-engine')).toBe(present.webkit === 'function' || present.SpeechRecognition === 'function' ? 'web-speech' : 'none');
    await page.getByRole('button', { name: 'Start talking' }).click();
    // either the recogniser runs (pressed) or it reports a readable error and releases the microphone
    await expect.poll(async () => (await alerts(page).count()) > 0 || (await page.getByRole('button', { name: 'Stop / mute' }).count()) > 0, { timeout: 20_000 }).toBe(true);
    const state = (await alerts(page).count()) ? `error: ${await alerts(page).first().innerText()}` : 'listening';
    console.log('REAL START OUTCOME:', state);
    if (state !== 'listening') { expect(state).toMatch(/speech|network|microphone|blocked|allow/i); await expect.poll(() => streamsEnded(page)).toBe(true); }
    else await page.getByRole('button', { name: 'Stop / mute' }).click();
    await page.close();
  });

  test('unsupported (no SpeechRecognition): text input replaces the microphone and the local Whisper option is offered; the typed answer reaches the call', async () => {
    const page = await openCall(ctx, [fakeSpeech('absent')]);
    await expect(mic(page)).toHaveAttribute('data-engine', 'none');
    await expect(page.getByTestId('text-fallback')).toBeVisible();
    await expect(page.getByTestId('whisper-panel')).toContainText('Download');
    await expect(page.getByRole('button', { name: 'Start talking' })).toHaveCount(0);
    await page.getByLabel('Type your answer').fill('We can start with a small pilot.');
    await page.getByRole('button', { name: 'Send answer' }).click();
    await expect(page.getByTestId('turn-salesperson').last()).toHaveText('We can start with a small pilot.');
    await expect(page.getByTestId('turn-customer')).toHaveCount(2, { timeout: 60_000 });
    await page.close();
  });

  test('permission denied by the user: message, text fallback, microphone not left open', async () => {
    const b2 = await launch(['--use-fake-device-for-media-stream']); // no auto-grant UI flag: the request is refused by the browser itself
    try {
      const page = await openCall(await b2.newContext(), [TRACK_SPY, fakeSpeech('result')]);
      await page.getByRole('button', { name: 'Start talking' }).click();
      await expect(alerts(page).first()).toContainText(/microphone/i, { timeout: 15_000 });
      await expect(page.getByTestId('text-fallback')).toBeVisible();
      console.log('DENIED MESSAGE:', await alerts(page).first().innerText(), '| permission attr:', await mic(page).getAttribute('data-permission'));
      expect(await page.evaluate(() => (window as any).__srStarts)).toBe(0); // never started recognition without a stream
    } finally { await b2.close(); }
  });

  test('NotAllowedError from getUserMedia marks the permission denied and offers typing', async () => {
    const deny = `navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Permission denied', 'NotAllowedError'); };`;
    const page = await openCall(ctx, [fakeSpeech('result'), deny]);
    await page.getByRole('button', { name: 'Start talking' }).click();
    await expect(mic(page)).toHaveAttribute('data-permission', 'denied');
    await expect(alerts(page).first()).toContainText('Microphone access is blocked');
    await expect(page.getByTestId('text-fallback')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start talking' })).toHaveCount(0); // controls swap for the typed answer
    await page.close();
  });

  test('result events: interim then final text lands in the reply box; listening continues until stopped; microphone released on stop', async () => {
    const page = await openCall(ctx, [TRACK_SPY, fakeSpeech('result')]);
    await page.getByRole('button', { name: 'Start talking' }).click();
    await expect(page.getByLabel('Your reply')).toHaveValue(/small pilot/, { timeout: 10_000 });
    await expect(mic(page)).toHaveAttribute('data-permission', 'granted');
    await page.getByRole('button', { name: 'Stop / mute' }).click();
    await expect.poll(() => streamsEnded(page)).toBe(true);
    await page.close();
  });

  test('no-speech: hint after the first silent round; after three the recogniser stops with a clear message, microphone released, typing offered', async () => {
    const page = await openCall(ctx, [TRACK_SPY, fakeSpeech('no-speech')]);
    await page.getByRole('button', { name: 'Start talking' }).click();
    await expect(page.getByTestId('mic-notice')).toContainText('did not hear anything', { timeout: 10_000 });
    await expect(alerts(page).first()).toContainText('No speech was detected', { timeout: 15_000 });
    expect(await page.evaluate(() => (window as any).__srStarts)).toBeGreaterThanOrEqual(3);
    await expect(page.getByRole('button', { name: 'Start talking' })).toBeVisible(); // not stuck in "listening"
    await expect(page.getByTestId('text-fallback')).toBeVisible();
    await expect.poll(() => streamsEnded(page)).toBe(true);
    await page.close();
  });

  for (const [code, expected] of [['network', /network connection/], ['service-not-allowed', /Microphone access is blocked/], ['not-allowed', /Microphone access is blocked/], ['audio-capture', /No microphone was found/]] as const) {
    test(`${code} error: readable message, listening stops, microphone released, typing offered`, async () => {
      const page = await openCall(ctx, [TRACK_SPY, fakeSpeech(code)]);
      await page.getByRole('button', { name: 'Start talking' }).click();
      await expect(alerts(page).first()).toContainText(expected, { timeout: 10_000 });
      if (code === 'network') await expect(alerts(page).first()).toContainText('Whisper');
      await expect(page.getByTestId('text-fallback')).toBeVisible();
      await expect.poll(() => streamsEnded(page)).toBe(true);
      expect(await page.evaluate(() => (window as any).__srStarts)).toBe(1); // a fatal error does not restart in a loop
      await page.close();
    });
  }
});

/** 16-bit mono WAV from float samples. */
function wav(samples: Float32Array, rate: number): Buffer {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return b;
}
const upsample2x = (s: Float32Array) => { const o = new Float32Array(s.length * 2); for (let i = 0; i < s.length; i++) { const n = s[i + 1] ?? s[i]; o[2 * i] = s[i]; o[2 * i + 1] = (s[i] + n) / 2; } return o; };

test.describe('speech synthesis (Kokoro) -> fake microphone -> on-device Whisper, all in the production build', () => {
  const speech = path.join(os.tmpdir(), 'smartsales-kokoro-speech-48k.wav');
  let seconds = 0;

  test('Kokoro: consent first, download, then a female and a male voice produce audible, different audio; browser voices reported', async () => {
    test.setTimeout(600_000);
    const browser = await launch();
    try {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
      const urls: string[] = []; ctx.on('request', (r) => urls.push(r.url()));
      const spy = `(() => { window.__played = []; const o = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { try { const d = this.buffer.getChannelData(0); let s = 0; for (const v of d) s += v * v; window.__played.push({ rate: this.buffer.sampleRate, n: d.length, rms: Math.sqrt(s / d.length), pcm: window.__played.length < 3 ? Array.from(d) : null }); } catch (e) {} return o.apply(this, a); }; })();`;
      const page = await ctx.newPage();
      await page.addInitScript(spy);
      await page.goto(`${stack.origin}/demos/e2e-smartsales`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('tab', { name: 'Local AI' }).click();
      await page.getByTestId('compat-report').waitFor();
      await page.getByRole('button', { name: 'Voice settings' }).click();
      const synth = await page.evaluate(() => ({ speechSynthesis: typeof speechSynthesis, browserVoices: speechSynthesis.getVoices().length }));
      console.log('SPEECH SYNTHESIS (browser)', JSON.stringify(synth));
      await expect(page.getByText('natural (download to use)').first()).toBeVisible();
      expect(urls.filter((u) => /huggingface|hf\.co/.test(u))).toEqual([]); // nothing downloaded before consent
      await page.getByRole('button', { name: 'Download natural voices' }).click();
      await expect(page.getByRole('alertdialog', { name: 'Confirm download' })).toContainText('Hugging Face');
      expect(urls.filter((u) => /huggingface|hf\.co/.test(u))).toEqual([]);
      const t0 = Date.now();
      await page.getByRole('button', { name: /^Download \d/ }).click();
      await expect(page.getByTestId('kokoro-panel')).toContainText('Ready', { timeout: 300_000 });
      console.log('KOKORO READY in', ((Date.now() - t0) / 1000).toFixed(1), 's; ORT requests:', stack.log.filter((l) => /smartsales-ort/.test(l.path)).map((l) => `${l.path.split('/').pop()} ${l.status} ${l.contentType}`).join(', '));
      expect(urls.some((u) => /jsdelivr/.test(u))).toBe(false);
      const rms: number[] = [];
      for (const name of ['Heart (US)', 'Michael (US)']) {
        const before = await page.evaluate(() => (window as any).__played.length);
        await page.getByRole('button', { name: `Preview ${name}` }).click();
        await expect.poll(() => page.evaluate(() => (window as any).__played.length), { timeout: 120_000 }).toBeGreaterThan(before);
        const p = await page.evaluate((i) => (window as any).__played[i], before);
        console.log('KOKORO PLAYED', name, JSON.stringify({ rate: p.rate, seconds: +(p.n / p.rate).toFixed(2), rms: +p.rms.toFixed(4) }));
        expect(p.rate).toBe(24000);
        expect(p.rms).toBeGreaterThan(0.01);
        rms.push(p.rms);
        if (name === 'Heart (US)' && p.pcm) {
          const pcm = Float32Array.from(p.pcm as number[]);
          seconds = pcm.length / 24000;
          fs.writeFileSync(speech, wav(upsample2x(pcm), 48000));
          fs.writeFileSync(path.join(outDir, 'kokoro-heart-preview.wav'), wav(pcm, 24000));
        }
        // let the preview finish before the next one
        await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeDisabled({ timeout: 30_000 });
      }
      expect(rms[0]).not.toBe(rms[1]);
      // interruption: Stop cancels speech
      await page.getByRole('button', { name: 'Preview Michael (US)' }).click();
      await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeEnabled({ timeout: 60_000 });
      await page.getByRole('button', { name: 'Stop', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeDisabled();
      // memory: removing the download terminates the worker and empties the caches
      await page.getByRole('button', { name: 'Remove download' }).click();
      await expect(page.getByRole('button', { name: 'Download natural voices' })).toBeVisible({ timeout: 30_000 });
      expect(await page.evaluate(async () => (await (await caches.open('transformers-cache')).keys()).filter((r) => /kokoro/i.test(r.url)).length)).toBe(0);
      await expect.poll(() => page.workers().length, { timeout: 10_000 }).toBe(0);
    } finally { await browser.close(); }
  });

  test('fake microphone plays the Kokoro speech; browser recogniser reports service-not-allowed; Whisper (already downloaded) takes over and transcribes it', async () => {
    test.setTimeout(600_000);
    test.skip(!fs.existsSync(speech), 'needs the Kokoro audio from the previous test');
    const browser = await launch([...FAKE_MEDIA, `--use-file-for-fake-audio-capture=${speech}`]);
    try {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
      const page = await openCall(ctx, [TRACK_SPY, fakeSpeech('service-not-allowed')]);
      // 1. Whisper: consent, download, load (production worker + /smartsales-ort/)
      await page.getByTestId('whisper-panel').getByRole('button', { name: 'Download' }).click();
      await expect(page.getByRole('alertdialog', { name: 'Confirm download' })).toContainText('Whisper');
      const t0 = Date.now();
      await page.getByRole('button', { name: /^Download \d/ }).click();
      await expect(page.getByTestId('whisper-panel')).toContainText('Use Whisper instead', { timeout: 300_000 });
      console.log('WHISPER READY in', ((Date.now() - t0) / 1000).toFixed(1), 's');
      // 2. the browser recogniser is unavailable -> automatic switch to Whisper with a visible notice
      await page.getByRole('button', { name: 'Start talking' }).click();
      await expect(page.getByTestId('mic-notice')).toContainText('on-device Whisper will be used', { timeout: 10_000 });
      await expect(mic(page)).toHaveAttribute('data-engine', 'whisper');
      await expect.poll(() => streamsEnded(page)).toBe(true);
      // 3. record the fake microphone (the Kokoro speech) and transcribe on this device
      await page.getByRole('button', { name: 'Start talking' }).click();
      const levels: number[] = [];
      const end = Date.now() + (seconds + 1.5) * 1000;
      while (Date.now() < end) { levels.push(Number(await page.getByTestId('mic-level').getAttribute('aria-valuenow'))); await page.waitForTimeout(100); }
      console.log('INPUT METER max %', Math.max(...levels), 'recording seconds', ((seconds + 1.5)).toFixed(1));
      expect(Math.max(...levels)).toBeGreaterThan(5);
      await page.getByRole('button', { name: 'Stop / mute' }).click();
      const t1 = Date.now();
      await expect(page.getByLabel('Your reply')).toHaveValue(/\w{3,}/, { timeout: 120_000 });
      const text = await page.getByLabel('Your reply').inputValue();
      console.log('WHISPER TRANSCRIPT:', JSON.stringify(text), `${((Date.now() - t1) / 1000).toFixed(1)}s`);
      expect(text.toLowerCase()).toMatch(/minute|call|talk|thank|hello/);
      await expect.poll(() => streamsEnded(page)).toBe(true);
      // 4. delete: removes the model files and the worker
      await page.getByRole('button', { name: 'Remove download' }).click();
      await expect(page.getByTestId('whisper-panel').getByRole('button', { name: 'Download' })).toBeVisible({ timeout: 30_000 });
      const left = () => page.evaluate(async () => (await (await caches.open('transformers-cache')).keys()).map((r) => r.url).filter((u) => /whisper/i.test(u)));
      await expect.poll(left, { timeout: 15_000 }).toEqual([]); // entries are removed one by one, the panel flips to idle as soon as the model is unloaded
    } finally { await browser.close(); }
  });
});

test.describe('recording (Free Practice call) with the Chromium fake microphone', () => {
  const wavFile = path.join(os.tmpdir(), 'smartsales-fake-mic-tone.wav');
  test('permission, meter, record -> pause -> resume -> stop, playback, download, delete, mic disconnect mid-recording', async () => {
    test.setTimeout(300_000);
    const rate = 48000, n = rate * 8, s = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / rate; s[i] = 0.45 * (0.55 + 0.45 * Math.sin(2 * Math.PI * 3 * t)) * (Math.sin(2 * Math.PI * 220 * t) + 0.5 * Math.sin(2 * Math.PI * 440 * t)); }
    fs.writeFileSync(wavFile, wav(s, rate));
    const browser = await launch([...FAKE_MEDIA, `--use-file-for-fake-audio-capture=${wavFile}`]);
    try {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 1100 }, acceptDownloads: true });
      const page = await ctx.newPage();
      await page.addInitScript(TRACK_SPY);
      page.on('pageerror', (e) => console.log('[pageerror]', e.message));
      await page.goto(`${stack.origin}/demos/e2e-smartsales`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: 'Start call' }).click();
      const rec = page.getByTestId('audio-recorder');
      await rec.waitFor();
      const maxLevel = async (ms: number) => { let m = 0; const e = Date.now() + ms; while (Date.now() < e) { m = Math.max(m, Number(await page.getByTestId('rec-level').getAttribute('aria-valuenow'))); await page.waitForTimeout(60); } return m; };
      // input meter (mic test)
      await rec.getByRole('button', { name: 'Test microphone' }).click();
      const testPeak = await maxLevel(2000);
      await rec.getByRole('button', { name: 'Stop mic test' }).click();
      expect(testPeak).toBeGreaterThan(5);
      // record / pause / resume / stop
      await rec.getByRole('button', { name: 'Record' }).click();
      await expect(page.getByTestId('rec-status')).toHaveText('recording');
      expect(await maxLevel(1500)).toBeGreaterThan(5);
      await rec.getByRole('button', { name: 'Pause' }).click();
      await expect(page.getByTestId('rec-status')).toHaveText('paused');
      const t1 = await page.getByTestId('rec-time').textContent();
      await page.waitForTimeout(1500);
      expect(await page.getByTestId('rec-time').textContent()).toBe(t1);
      await rec.getByRole('button', { name: 'Resume' }).click();
      await expect(page.getByTestId('rec-status')).toHaveText('recording');
      await page.waitForTimeout(1200);
      await rec.getByRole('button', { name: 'Stop', exact: true }).click();
      await expect(page.getByTestId('recording-item')).toHaveCount(1);
      await expect.poll(() => streamsEnded(page)).toBe(true);
      // (fetch() of a blob: URL is refused by netlify.toml's connect-src, which the app never needs; the audio element and the download are checked instead)
      const info = await page.evaluate(async () => {
        const a = document.querySelector<HTMLAudioElement>('[data-testid=rec-audio]')!;
        await a.play(); await new Promise((r) => setTimeout(r, 700)); const played = a.currentTime; a.pause();
        return { played, src: a.src.slice(0, 5) };
      });
      console.log('RECORDING PLAYBACK', JSON.stringify(info));
      expect(info.src).toBe('blob:');
      expect(info.played).toBeGreaterThan(0.2);
      const [dl] = await Promise.all([page.waitForEvent('download'), rec.getByRole('button', { name: 'Download' }).click()]);
      const saved = path.join(outDir, dl.suggestedFilename()); await dl.saveAs(saved);
      console.log('RECORDING DOWNLOAD', dl.suggestedFilename(), fs.statSync(saved).size, 'bytes');
      expect(dl.suggestedFilename()).toMatch(/\.(webm|ogg)$/);
      expect(fs.statSync(saved).size).toBeGreaterThan(5000);
      // interruption: the microphone disappears while recording -> recording stops, what was captured is kept, a notice explains
      await rec.getByRole('button', { name: 'Record' }).click();
      await expect(page.getByTestId('rec-status')).toHaveText('recording');
      await page.waitForTimeout(1500);
      await page.evaluate(() => { const s = (window as any).__streams.at(-1) as MediaStream; s.getTracks().forEach((t) => { t.stop(); t.dispatchEvent(new Event('ended')); }); });
      await expect(page.getByTestId('rec-notice')).toContainText('microphone was disconnected');
      await expect(page.getByTestId('rec-status')).toHaveText('stopped');
      await expect(page.getByTestId('recording-item')).toHaveCount(2);
      // delete
      await rec.getByRole('button', { name: 'Delete' }).first().click();
      await expect(page.getByTestId('recording-item')).toHaveCount(1);
      await rec.getByRole('button', { name: 'Delete' }).first().click();
      await expect(page.getByTestId('recording-item')).toHaveCount(0);
      // recorder UI also works for a second take after an interruption
      await rec.getByRole('button', { name: 'Record' }).click();
      await expect(page.getByTestId('rec-status')).toHaveText('recording');
      await page.waitForTimeout(800);
      await rec.getByRole('button', { name: 'Stop', exact: true }).click();
      await expect(page.getByTestId('recording-item')).toHaveCount(1);
    } finally { await browser.close(); }
  });
});
