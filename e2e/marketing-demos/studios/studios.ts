import type { Page } from '@playwright/test';
import type { MediaFiles, MediaKind } from '../fixtures/mock-muapi';

/** How to find an element. First match wins unless `nth` is given. */
export type Target = {
  selector?: string;
  role?: 'button' | 'textbox' | 'link';
  name?: RegExp;
  title?: string;
  text?: RegExp;
  nth?: number | 'last';
};

export type Step =
  | { do: 'type'; target: Target; text: string }
  | { do: 'click'; target: Target; pause?: number }
  | { do: 'upload'; input: number; file: string }
  | { do: 'wait'; ms: number }
  | { do: 'shot'; name: string }
  | { do: 'dialogs' }; // accept window.confirm/alert for the rest of the run

export type DemoStudio = {
  id: string;
  route: string;
  label: string;
  /** Kind of media the mocked API returns. */
  result: MediaKind;
  /** Result files (index → /__demo_media__/<kind>/<i>) that match the prompt on screen. */
  files?: MediaFiles;
  steps: Step[];
  /** Text that must be visible at the end (defaults to the generation-complete toast). */
  done?: RegExp | null;
  /** Seconds to hold on the finished result before the recording ends. */
  holdMs?: number;
  /** Extra per-studio route mocks (Supabase/Clerk-backed /api routes etc.), run before navigation. */
  setup?: (page: Page) => Promise<void>;
  /** Studio needs the paid/signed-in demo access flag. */
  gated?: boolean;
  /** Extra text that must be visible at the end (in addition to `done`). */
  expectVisible?: RegExp[];
};

const P = 'public/media/promptfeed';
const RECAST = 'public/media/recast-example';
const GEN = /generate$/i;

const BASE_STUDIOS: DemoStudio[] = [
  {
    id: 'image', route: '/studio/image', label: 'Image Studio', result: 'image',
    files: { image: [`${P}/previews/2783_premium-photorealistic-fashion-commercial-and-behind-the-sce.jpg`] },
    steps: [
      { do: 'type', target: { selector: 'textarea' }, text: 'A glass perfume bottle on wet black stone, golden-hour rim light, product photography' },
      { do: 'click', target: { role: 'button', name: /^generate$/i } },
    ],
  },
  {
    id: 'cinema', route: '/studio/cinema', label: 'Cinema Studio', result: 'image',
    steps: [
      { do: 'type', target: { selector: 'textarea' }, text: 'A lone astronaut walking through a neon-lit rain-soaked alley, anamorphic lens flare' },
      { do: 'click', target: { role: 'button', name: /shoot/i } },
    ],
  },
  {
    id: 'ai-influencer', route: '/studio/ai-influencer', label: 'AI Influencer Studio', result: 'image',
    steps: [
      { do: 'click', target: { role: 'button', name: /shuffle/i }, pause: 900 },
      { do: 'type', target: { selector: 'input[type=text]' }, text: 'neon cyberpunk lighting, dramatic shadows' },
      { do: 'click', target: { role: 'button', name: /generate character/i } },
    ],
  },
  {
    id: 'layers', route: '/studio/layers', label: 'Layers Studio', result: 'image',
    files: { image: [1, 2, 3, 4, 5].map((n) => `public/layers-demo/layer-${n}.webp`) },
    steps: [
      { do: 'type', target: { selector: 'input[type=text]' }, text: 'Split this image into foreground, subject and background layers' },
      { do: 'click', target: { title: 'Run Layer Decomposition' } },
    ],
    done: null,
  },
  {
    id: 'video', route: '/studio/video', label: 'Video Studio', result: 'video',
    steps: [
      { do: 'type', target: { selector: 'textarea' }, text: 'A slow cinematic push-in on a luxury diamond ring on velvet, soft bokeh' },
      { do: 'click', target: { role: 'button', name: /^generate$/i } },
    ],
  },
  {
    id: 'vibe-motion', route: '/studio/vibe-motion', label: 'Vibe Motion', result: 'video',
    steps: [
      { do: 'type', target: { selector: 'textarea' }, text: 'Animated sales dashboard with glowing bar charts and rising numbers' },
      { do: 'click', target: { role: 'button', name: GEN, nth: 'last' } },
    ],
  },
  {
    id: 'lipsync', route: '/studio/lipsync', label: 'Lip Sync', result: 'video',
    steps: [
      { do: 'upload', input: 0, file: `${RECAST}/character.jpg` },
      { do: 'upload', input: 1, file: 'public/motion-studio/sfxlib/crowd/applause-rhythmic-loop.mp3' },
      { do: 'type', target: { selector: 'textarea' }, text: 'Welcome to our spring collection. Every piece is made to be lived in.' },
      { do: 'click', target: { role: 'button', name: /sync lip/i } },
    ],
  },
  {
    id: 'recast', route: '/studio/recast', label: 'Body Swap', result: 'video',
    files: { video: [`${RECAST}/recast-result.mp4`] },
    steps: [
      { do: 'upload', input: 0, file: `${RECAST}/source-performance.mp4` },
      { do: 'upload', input: 1, file: `${RECAST}/character.jpg` },
      { do: 'type', target: { selector: 'textarea' }, text: 'Keep the performance, swap in the new character' },
      { do: 'click', target: { role: 'button', name: /swap body/i } },
    ],
  },
  {
    id: 'motion-control', route: '/studio/motion-control', label: 'Motion Control', result: 'video',
    files: { video: [`${RECAST}/recast-result.mp4`] },
    steps: [
      { do: 'upload', input: 0, file: `${RECAST}/source-performance.mp4` },
      { do: 'upload', input: 1, file: `${RECAST}/character.jpg` },
      { do: 'type', target: { selector: 'textarea' }, text: 'Soft studio lighting, smooth handheld motion' },
      { do: 'click', target: { role: 'button', name: /generate motion/i } },
    ],
  },
  {
    id: 'marketing', route: '/studio/marketing', label: 'Marketing Studio', result: 'video',
    steps: [
      { do: 'upload', input: 0, file: `${P}/previews/2783_premium-photorealistic-fashion-commercial-and-behind-the-sce.jpg` },
      { do: 'type', target: { selector: 'textarea' }, text: 'Show @image1 in a bright, upbeat 15-second ad: close-up, lifestyle shot, big logo end card.' },
      { do: 'click', target: { role: 'button', name: /launch/i } },
    ],
  },
  {
    id: 'clipping', route: '/studio/clipping', label: 'AI Clipping', result: 'video',
    files: { video: [`${P}/videos/1521_luxury-diamond-ring-commercial-storyboard.mp4`, `${P}/videos/1950_animated-forest-riverside-picnic.mp4`, `${P}/videos/3283_whole-life-cycle-time-lapse-of-a-seed-in-a-glass-jar.mp4`] },
    steps: [
      { do: 'upload', input: 0, file: `${P}/videos/2984_the-decadent-snap-artisanal-chocolate-bar-video-prompt.mp4` },
      { do: 'click', target: { role: 'button', name: /^generate$/i } },
    ],
  },
  {
    id: 'audio', route: '/studio/audio', label: 'Audio Studio', result: 'audio',
    steps: [
      { do: 'type', target: { selector: 'input[type=text]' }, text: 'warm lo-fi hip hop, mellow piano, vinyl crackle' },
      { do: 'type', target: { selector: 'textarea' }, text: 'Late night city lights, we keep on dreaming' },
      { do: 'click', target: { role: 'button', name: /generate track/i } },
    ],
  },
  {
    id: 'edit', route: '/studio/edit/ai-image-editor', label: 'Edit Studio', result: 'image',
    steps: [
      { do: 'upload', input: 0, file: `${P}/previews/2783_premium-photorealistic-fashion-commercial-and-behind-the-sce.jpg` },
      { do: 'type', target: { selector: 'textarea' }, text: 'Change the red dress to emerald green, keep everything else the same' },
      { do: 'click', target: { role: 'button', name: /^generate$/i } },
    ],
    done: null,
  },
  {
    id: 'apps', route: '/studio/apps', label: 'SmartVideo GO AI Apps', result: 'image',
    steps: [
      { do: 'type', target: { selector: 'input[type=text], input[type=search]' }, text: 'video' },
      { do: 'wait', ms: 2500 },
    ],
    done: null,
  },
];

// One file per studio in ./defs, each default-exporting a DemoStudio (or array).
import { DEFS } from './defs';
export const STUDIOS: DemoStudio[] = [...BASE_STUDIOS, ...DEFS];
