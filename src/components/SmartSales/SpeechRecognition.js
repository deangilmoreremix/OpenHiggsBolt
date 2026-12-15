'use client';

/**
 * SmartSales AI — Shared transcription provider interface
 * Supports Web Speech API (SpeechRecognition / webkitSpeechRecognition) + text fallback
 */

export interface TranscriptionResult {
  text: string;
  isFinal: boolean;
  confidence: number;
}

export interface TranscriptionOptions {
  lang?: string;
  continuous?: boolean;
  interimResults?: boolean;
}

export class WebSpeechProvider {
  private recognition: SpeechRecognition | null = null;
  private isListening = false;
  private onResult?: (result: TranscriptionResult) => void;
  private onError?: (error: string) => void;

  constructor() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = 'en-US';
      this.recognition.onresult = (event) => {
        let final = '';
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal) final += result[0].transcript;
          else interim += result[0].transcript;
        }
        this.onResult?.({
          text: final || interim,
          isFinal: !!final,
          confidence: result[0].confidence,
        });
      };
      this.recognition.onerror = () => {
        this.onError?.('Speech recognition error');
        this.isListening = false;
      };
      this.recognition.onend = () => {
        this.isListening = false;
      };
    }
  }

  isAvailable(): boolean {
    return this.recognition !== null;
  }

  async start(options: TranscriptionOptions = {}): Promise<void> {
    if (!this.recognition) throw new Error('Speech recognition not available');
    this.recognition.lang = options.lang || 'en-US';
    this.recognition.continuous = options.continuous ?? true;
    this.recognition.interimResults = options.interimResults ?? true;
    try {
      this.recognition.start();
      this.isListening = true;
    } catch (err) {
      throw new Error('Failed to start speech recognition');
    }
  }

  stop(): void {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {}
      this.isListening = false;
    }
  }

  setOnResult(callback: (result: TranscriptionResult) => void): void {
    this.onResult = callback;
  }

  setOnError(callback: (error: string) => void): void {
    this.onError = callback;
  }
}

export const webSpeechProvider = new WebSpeechProvider();

/**
 * Get available microphones
 */
export async function getMicrophones(): Promise<MediaDeviceInfo[]> {
  if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === 'audioinput');
  }
  return [];
}

/**
 * Check microphone permission
 */
export async function checkMicrophonePermission(): Promise<'granted' | 'denied' | 'prompt'> {
  if (typeof navigator === 'undefined' || !navigator.permissions) return 'prompt';
  try {
    const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
    return status.state;
  } catch {
    return 'prompt';
  }
}

/**
 * Request microphone permission
 */
export async function requestMicrophonePermission(): Promise<MediaStream> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
    throw new Error('MediaDevices not available');
  }
  return navigator.mediaDevices.getUserMedia({ audio: true });
}