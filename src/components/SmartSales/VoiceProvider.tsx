'use client';

/**
 * SmartSales AI — Shared voice provider interface
 * Supports: Kokoro.js, Browser SpeechSynthesis, Pocket TTS (server-side)
 * Free modes use browser voices by default.
 */

export interface VoiceOptions {
  voice?: string;
  rate?: number;
  pitch?: number;
  volume?: number;
  lang?: string;
}

export interface VoiceProvider {
  speak(text: string, options?: VoiceOptions): Promise<void>;
  stop(): void;
  getVoices(): SpeechSynthesisVoice[];
  isAvailable(): boolean;
}

export class HouseVoiceProvider implements VoiceProvider {
  private synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
  private utterance: SpeechSynthesisUtterance | null = null;

  speak(text: string, options: VoiceOptions = {}): Promise<void> {
    if (!this.synth) return Promise.reject(new Error('SpeechSynthesis not available'));
    return new Promise((resolve, reject) => {
      this.synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = options.rate ?? 1;
      u.pitch = options.pitch ?? 1;
      u.volume = options.volume ?? 1;
      u.lang = options.lang || 'en-US';
      if (options.voice) {
        const v = this.synth.getVoices().find((v) => v.name === options.voice);
        if (v) u.voice = v;
      }
      u.onend = () => resolve();
      u.onerror = (err) => reject(err);
      this.synth.speak(u);
      this.utterance = u;
    });
  }

  stop(): void {
    if (this.synth) this.synth.cancel();
    this.utterance = null;
  }

  getVoices(): SpeechSynthesisVoice[] {
    return this.synth ? this.synth.getVoices() : [];
  }

  isAvailable(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }
}

export const voiceProvider = new HouseVoiceProvider();

/**
 * Kokoro.js integration — browser-based TTS using kokoro-js 1.2.1
 * Kokoro is loaded lazily when first used.
 */
export class KokoroVoiceProvider implements VoiceProvider {
  private kokoro: any = null;
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  private async init() {
    if (this.initialized) return;
    this.initialized = true;
    this.initPromise = (async () => {
      try {
        const { KokoroTTS } = await import('kokoro-js');
        this.kokoro = new KokoroTTS();
        await this.kokoro.loadModel();
      } catch (err) {
        console.error('Failed to load Kokoro TTS:', err);
        this.kokoro = null;
      }
    })();
    return this.initPromise;
  }

  async speak(text: string, options: VoiceOptions = {}): Promise<void> {
    await this.init();
    if (!this.kokoro) {
      throw new Error('Kokoro TTS not available');
    }
    await this.kokoro.speak(text, {
      voice: options.voice,
      speed: options.rate,
      ...(options.pitch !== undefined ? { pitch: options.pitch } : {}),
      ...(options.volume !== undefined ? { volume: options.volume } : {}),
    });
  }

  stop(): void {
    if (this.kokoro) {
      this.kokoro.stop?.();
    }
  }

  getVoices(): SpeechSynthesisVoice[] {
    // Kokoro voices are typically single-language, single-voice
    return [];
  }

  isAvailable(): boolean {
    return typeof window !== 'undefined';
  }
}

export const kokoroProvider = new KokoroVoiceProvider();

/**
 * Pocket TTS — server-side TTS (hosted only)
 * Used for advanced mode when server-side voices are needed.
 */
export class PocketTTSProvider implements VoiceProvider {
  private endpoint = import.meta.env?.VITE_POCKET_TTS_URL || 'http://localhost:8100';

  async speak(text: string, options: VoiceOptions = {}): Promise<void> {
    try {
      const response = await fetch(`${this.endpoint}/speak`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice: options.voice, speed: options.rate }),
      });
      if (!response.ok) throw new Error('Pocket TTS request failed');
      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);
      await new Promise((resolve, reject) => {
        audio.onended = resolve;
        audio.onerror = reject;
        audio.play();
      });
      URL.revokeObjectURL(audioUrl);
    } catch (err) {
      throw new Error(`Pocket TTS failed: ${err}`);
    }
  }

  stop(): void {
    // Pocket TTS is server-side, nothing to cancel locally
  }

  getVoices(): SpeechSynthesisVoice[] {
    return [];
  }

  isAvailable(): boolean {
    return typeof fetch !== 'undefined';
  }
}

export const pocketTTSProvider = new PocketTTSProvider();

/**
 * Get the appropriate voice provider based on mode
 */
export function getVoiceProvider(mode: 'free' | 'local' | 'advanced'): VoiceProvider {
  if (mode === 'advanced') {
    return pocketTTSProvider;
  }
  // Free and Local modes use browser voices
  return voiceProvider;
}