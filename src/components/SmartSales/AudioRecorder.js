'use client';

/**
 * SmartSales AI — Free audio processing
 * Web Audio API, MediaRecorder API, AudioWorklet, AnalyserNode, MediaDevices API
 */

export interface AudioStats {
  volume: number;
  peak: number;
  rms: number;
}

export class AudioRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private microphone: MediaStreamAudioSourceNode | null = null;
  private chunks: Blob[] = [];
  private isRecording = false;
  private onDataAvailable?: (blob: Blob) => void;
  private onVolumeChange?: (stats: AudioStats) => void;
  private animationFrame: number | null = null;

  async start(options: {
    mimeType?: string;
    audioBitsPerSecond?: number;
    onDataAvailable?: (blob: Blob) => void;
    onVolumeChange?: (stats: AudioStats) => void;
  } = {}): Promise<void> {
    if (this.isRecording) return;

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      throw new Error('Microphone access denied');
    }

    this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    this.microphone = this.audioContext.createMediaStreamSource(this.stream);
    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 2048;
    this.microphone.connect(this.analyser);

    const optionsMime = options.mimeType || 'audio/webm';
    const optionsBits = options.audioBitsPerSecond;

    try {
      this.mediaRecorder = new MediaRecorder(this.stream, {
        mimeType: optionsMime,
        audioBitsPerSecond: optionsBits,
      });
    } catch (err) {
      this.mediaRecorder = new MediaRecorder(this.stream);
    }

    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        this.chunks.push(event.data);
        this.onDataAvailable?.(event.data);
      }
    };

    this.mediaRecorder.onstop = () => {
      this.isRecording = false;
      this.stopAudioAnalysis();
    };

    this.mediaRecorder.start();
    this.isRecording = true;
    this.startAudioAnalysis();
  }

  private startAudioAnalysis(): void {
    if (!this.analyser || !this.audioContext) return;

    const dataArray = new Uint8Array(this.analyser.fftSize);

    const analyze = () => {
      if (!this.isRecording || !this.analyser) return;
      this.analyser.getByteFrequencyData(dataArray);

      let rms = 0;
      for (let i = 0; i < dataArray.length; i++) {
        rms += dataArray[i] * dataArray[i];
      }
      rms = Math.sqrt(rms / dataArray.length);

      const volume = rms / 255;
      const peak = Math.max(...Array.from(dataArray)) / 255;

      this.onVolumeChange?.({ volume, peak: peak, rms });

      this.animationFrame = requestAnimationFrame(analyze);
    };

    analyze();
  }

  private stopAudioAnalysis(): void {
    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = null;
    }
  }

  async stop(): Promise<Blob | null> {
    if (!this.isRecording || !this.mediaRecorder) return null;

    return new Promise((resolve) => {
      this.mediaRecorder!.onstop = () => {
        const blob = new Blob(this.chunks, { type: 'audio/webm' });
        this.chunks = [];
        this.isRecording = false;
        this.stopAudioAnalysis();
        if (this.stream) {
          this.stream.getTracks().forEach((track) => track.stop());
          this.stream = null;
        }
        resolve(blob);
      };
      this.mediaRecorder.stop();
    });
  }

  pause(): void {
    if (this.mediaRecorder && this.isRecording) {
      this.mediaRecorder.pause();
    }
  }

  resume(): void {
    if (this.mediaRecorder && this.isRecording) {
      this.mediaRecorder.resume();
    }
  }

  getIsRecording(): boolean {
    return this.isRecording;
  }
}

export const audioRecorder = new AudioRecorder();

/**
 * Play an audio blob
 */
export function playAudio(blob: Blob): Promise<void> {
  return new Promise((resolve, reject) => {
    const audio = new Audio(URL.createObjectURL(blob));
    audio.onended = () => resolve();
    audio.onerror = () => reject(new Error('Audio playback failed'));
    audio.play();
  });
}

/**
 * Download an audio blob
 */
export function downloadAudio(blob: Blob, filename: string = 'recording.webm'): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}