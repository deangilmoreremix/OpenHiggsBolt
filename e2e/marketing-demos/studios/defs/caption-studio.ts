import type { DemoStudio } from '../studios';

const P = 'public/media/promptfeed';

// Transcript the stubbed Whisper worker returns (word-level, seconds). Matches the diamond-ring clip.
const WORDS = 'Meet the one piece that turns every moment into a forever. Hand cut, flawless, and made to catch the light.'.split(' ');

const def: DemoStudio = {
  id: 'caption-studio',
  route: '/studio/clipping',
  label: 'Caption Studio (free on-device captions, from an AI Clipping result)',
  result: 'video',
  files: { video: [`${P}/videos/1521_luxury-diamond-ring-commercial-storyboard.mp4`] },
  gated: true,
  setup: async (page) => {
    // Auto-accept the one-time "download speech model" confirm; nothing is downloaded because the worker is stubbed.
    page.on('dialog', (d) => d.accept());
    // Replace the Whisper worker (model weights come from huggingface.co) with an offline stub that
    // answers the same message protocol as transcribe.worker.js.
    await page.addInitScript((words: string[]) => {
      const RealWorker = window.Worker;
      class FakeTranscribeWorker extends EventTarget {
        onmessage: ((e: MessageEvent) => void) | null = null;
        postMessage(data: { type: string; id: number }) {
          if (data?.type !== 'transcribe') return;
          const emit = (payload: unknown) => {
            const ev = new MessageEvent('message', { data: payload });
            this.dispatchEvent(ev);
            this.onmessage?.(ev);
          };
          setTimeout(() => emit({ type: 'progress', id: data.id, stage: 'download', progress: 0.6 }), 400);
          setTimeout(() => emit({ type: 'progress', id: data.id, stage: 'transcribe', progress: 0 }), 1100);
          setTimeout(() => {
            const step = 13.5 / words.length;
            const chunks = words.map((text, i) => ({ text: ` ${text}`, timestamp: [0.6 + i * step, 0.6 + (i + 1) * step - 0.05] }));
            emit({ type: 'done', id: data.id, text: words.join(' '), chunks });
          }, 2400);
        }
        terminate() {}
      }
      window.Worker = function (url: string | URL, opts?: WorkerOptions) {
        if (/transcribe/i.test(String(url))) return new FakeTranscribeWorker() as unknown as Worker;
        return new RealWorker(url, opts);
      } as unknown as typeof Worker;
    }, WORDS);
  },
  steps: [
    { do: 'upload', input: 0, file: `${P}/videos/2984_the-decadent-snap-artisanal-chocolate-bar-video-prompt.mp4` },
    { do: 'click', target: { role: 'button', name: /^generate$/i } },
    { do: 'wait', ms: 4000 },
    // Each generated clip has a captions icon next to Post to social.
    { do: 'click', target: { selector: 'button[title^="Add captions on your device"]' }, pause: 2200 },
    // Language: type-ahead on the focused <select>.
    { do: 'type', target: { selector: 'select[data-set="language"]' }, text: 'English' },
    { do: 'click', target: { selector: '[data-act="generate"]' }, pause: 5000 },
    { do: 'click', target: { selector: '[data-act="tab"][data-tab="style"]' }, pause: 1500 },
    { do: 'click', target: { selector: '[data-act="preset"][data-preset="capite-luxury"]' }, pause: 1800 },
    { do: 'wait', ms: 1500 },
    { do: 'click', target: { selector: '[data-act="tab"][data-tab="edit"]' }, pause: 2500 },
  ],
  done: null,
  expectVisible: [/find & replace/i],
  holdMs: 5000,
};
export default def;
