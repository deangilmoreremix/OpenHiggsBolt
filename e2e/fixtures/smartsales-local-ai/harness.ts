// Page-side harness: exposes the real browserAI clients on window.__h so Playwright can drive them.
import { probeBrowserCaps, assessCompatibility } from '../../../src/lib/smartsales/browserAI/capabilities';
import { LlmClient } from '../../../src/lib/smartsales/browserAI/llmClient';
import { KokoroClient } from '../../../src/lib/smartsales/browserAI/kokoroClient';
import { WhisperClient } from '../../../src/lib/smartsales/browserAI/whisperClient';
import { getModel, buildConsentRequest, grantConsent, cacheFragments, repoFragment, dtypeFor, KOKORO_MODEL, WHISPER_MODEL } from '../../../src/lib/smartsales/browserAI/modelRegistry';
import { isCached, deleteCached, KOKORO_VOICES_CACHE } from '../../../src/lib/smartsales/browserAI/cache';
import { buildMessages, cleanReply } from '../../../src/lib/smartsales/browserAI/conversation';

const base = new URL('./', location.href).href;
const wp = base; // ort wasm files are served beside the bundle
const mk = (n: string) => () => new Worker(new URL(`${n}.worker.js`, base), { type: 'module' }) as never;

const llm = new LlmClient({ workerFactory: mk('llm'), wasmPaths: wp });
const kokoro = new KokoroClient(mk('kokoro'), wp);
const whisper = new WhisperClient(mk('whisper'), wp);

const api = {
  async caps() { const c = await probeBrowserCaps(); return { caps: c, report: assessCompatibility(c) }; },
  async llmCached(modelId: string, dtype: 'q8' | 'q4' | 'q4f16') { return isCached(cacheFragments(getModel(modelId)!, dtype)); },
  async llmLoad(modelId: string, opts: { consent: boolean; cached?: boolean }) {
    const caps = await probeBrowserCaps();
    const spec = getModel(modelId)!;
    const device = 'wasm' as const;
    const cached = opts.cached ?? (await isCached(cacheFragments(spec, dtypeFor(device, caps))));
    const consent = opts.consent ? grantConsent(buildConsentRequest(spec, device, caps)) : null;
    const progress: number[] = [];
    const t0 = performance.now();
    const r = await llm.load(spec, caps, device, { cached, consent, onProgress: (p) => { progress.push(+p.fraction.toFixed(3)); (window as unknown as { __p: unknown }).__p = p; } });
    return { ...r, wallMs: Math.round(performance.now() - t0), progressSamples: progress.length, lastProgress: progress[progress.length - 1] ?? null };
  },
  llmCancelLoad() { llm.cancelLoad(); },
  async llmReply(salesText: string) {
    const persona = { industry: 'Software (SaaS)', objection: 'Too expensive', difficulty: 'medium' as const };
    const { messages } = buildMessages(persona, [{ speaker: 'salesperson', text: salesText, time: 0 }], { contextTokens: 2048, reserveForReply: 120 });
    const pieces: string[] = [];
    const stamps: number[] = [];
    const t0 = performance.now();
    const r = await llm.generate(messages, { maxNewTokens: 60, temperature: 0.6, onToken: (p) => { pieces.push(p); stamps.push(performance.now() - t0); } });
    return { raw: r.text, reply: cleanReply(r.text), tokens: r.tokens, ms: r.ms, tokensPerSec: r.tokensPerSec, streamedPieces: pieces.length, firstTokenMs: Math.round(stamps[0] ?? -1), prompt: messages };
  },
  async llmDelete(modelId: string) { return deleteCached(repoFragment(getModel(modelId)!)); },
  async kokoroCached() { return isCached(KOKORO_MODEL.cacheFragments); },
  async kokoroLoad(consented: boolean) {
    const cached = await isCached(KOKORO_MODEL.cacheFragments);
    const t0 = performance.now();
    const r = await kokoro.load('wasm', { cached, consented });
    return { ...r, wallMs: Math.round(performance.now() - t0) };
  },
  async kokoroSpeak(text: string, voice: string) {
    const a = await kokoro.speak(text, voice, 1);
    let peak = 0, sum = 0;
    for (const v of a.samples) { const x = Math.abs(v); if (x > peak) peak = x; sum += v * v; }
    return { voice, sampleRate: a.sampleRate, samples: a.samples.length, seconds: +(a.samples.length / a.sampleRate).toFixed(2), peak: +peak.toFixed(4), rms: +Math.sqrt(sum / a.samples.length).toFixed(4), ms: a.ms, pcm: Array.from(a.samples.slice(0, 0)) };
  },
  async kokoroSpeakPcm(text: string, voice: string) { const a = await kokoro.speak(text, voice, 1); return { sampleRate: a.sampleRate, pcm: Array.from(a.samples) }; },
  async kokoroDelete() { return (await deleteCached(KOKORO_MODEL.repoFragment)) + (await deleteCached('', KOKORO_VOICES_CACHE)); },
  async whisperLoad(consented: boolean) {
    const cached = await isCached(WHISPER_MODEL.cacheFragments);
    const t0 = performance.now();
    const r = await whisper.load('wasm', { cached, consented });
    return { ...r, wallMs: Math.round(performance.now() - t0) };
  },
  async whisperTranscribe(pcm: number[], sampleRate: number) {
    // resample to 16 kHz mono (linear)
    const ratio = sampleRate / 16000;
    const out = new Float32Array(Math.floor(pcm.length / ratio));
    for (let i = 0; i < out.length; i++) out[i] = pcm[Math.floor(i * ratio)];
    return whisper.transcribe(out, 'en');
  },
  async cacheNames() { return caches.keys(); },
};
(window as unknown as { __h: typeof api }).__h = api;
document.getElementById('log')!.textContent = 'harness ready';
