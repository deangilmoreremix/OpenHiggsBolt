import { describe, expect, it, vi } from 'vitest';
import { generatePiperSpeech } from '../piperSpeech';
import { PIPER_VOICE_ROWS, PIPER_LANGUAGES, piperVoiceMB } from '../piperVoices.js';
import { providerDef, checkChoice, dispatchSpeech } from '../speechRegistry';

const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const run = vi.fn(async () => ({ wav: new Blob([new Uint8Array(4)], { type: 'audio/wav' }) }));

describe('Piper provider', () => {
  it('has the generated catalogue: 124 voices in 34 languages including Arabic and Chinese', () => {
    expect(PIPER_VOICE_ROWS.length).toBe(124);
    expect(PIPER_LANGUAGES.length).toBe(34);
    const codes = PIPER_LANGUAGES.map(([c]) => c);
    expect(codes).toEqual(expect.arrayContaining(['ar', 'zh', 'es', 'de', 'ru']));
    expect(providerDef('piper').voices.length).toBe(124);
  });
  it('refuses a voice of another language instead of swapping it', () => {
    const r = checkChoice({ provider: 'piper', voice: 'en_US-lessac-medium', language: 'ar' });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/does not speak Arabic/);
    expect(checkChoice({ provider: 'piper', voice: 'es_ES-davefx-medium', language: 'es' }).ok).toBe(true);
  });
  it('dispatch clamps speed to the engine range and hands the WAV to the decoder', async () => {
    const seen = [];
    const out = await dispatchSpeech({ provider: 'piper', voice: 'es_ES-davefx-medium', language: 'es', text: 'Hola', speed: 5 }, {
      piper: { storage: store(), confirmDownload: async () => true, run: async (_t, input) => { seen.push(input); return { wav: new Blob([new Uint8Array(4)]) }; } },
      decode: async () => ({ samples: new Float32Array(10), sampleRate: 22050 }),
    });
    expect(seen[0].speed).toBe(1.6);
    expect(out.sampleRate).toBe(22050);
  });
  it('asks per voice with its size, remembers the yes, and generates', async () => {
    const storage = store(); const confirmDownload = vi.fn(async () => true);
    const wav = await generatePiperSpeech({ text: 'Hola', voice: 'es_ES-davefx-medium' }, { storage, confirmDownload, run });
    expect(wav).toBeInstanceOf(Blob);
    expect(confirmDownload).toHaveBeenCalledWith(expect.objectContaining({ sizeMB: piperVoiceMB('es_ES-davefx-medium') }));
    await generatePiperSpeech({ text: 'Hola', voice: 'es_ES-davefx-medium' }, { storage, confirmDownload, run });
    expect(confirmDownload).toHaveBeenCalledTimes(1);
    await generatePiperSpeech({ text: 'Hallo', voice: 'de_DE-thorsten-medium' }, { storage, confirmDownload, run });
    expect(confirmDownload).toHaveBeenCalledTimes(2);
  });
  it('stops when the person declines and when cancelled', async () => {
    const r = vi.fn();
    await expect(generatePiperSpeech({ text: 'x', voice: 'es_ES-davefx-medium' }, { storage: store(), confirmDownload: async () => false, run: r })).rejects.toThrow(/not downloaded/);
    expect(r).not.toHaveBeenCalled();
    const c = new AbortController(); c.abort();
    await expect(generatePiperSpeech({ text: 'x', voice: 'es_ES-davefx-medium' }, { signal: c.signal, run: r })).rejects.toMatchObject({ name: 'AbortError' });
  });
});
