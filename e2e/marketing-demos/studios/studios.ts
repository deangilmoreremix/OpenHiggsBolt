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
  | { do: 'goto'; path: string; pause?: number } // open another page of the app (like following a link)
  | { do: 'openVideoPages'; pause?: number } // open the Video Pages window with no video, as an "Add to Video Page" button does with none attached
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
  /** Origin the mocked result media appears to be served from (default: the local dev server). */
  mediaOrigin?: string;
  /** Serve result URLs with real file extensions (.mp4/.jpg/.mp3), for studios that sniff the URL. */
  mediaExtensions?: boolean;
  /** Poster frame served to plain <img> requests for the result video (the product has no thumbnail for it). */
  videoPoster?: string;
  /** Studio needs the paid/signed-in demo access flag. */
  gated?: boolean;
  /** Extra text that must be visible at the end (in addition to `done`). */
  expectVisible?: RegExp[];
};

const P = 'public/media/promptfeed';
const RECAST = 'public/media/recast-example';
const GEN = /generate$/i;
const A = 'public/academy';
const DM = 'playwright/demo-media'; // derived files: node e2e/marketing-demos/scripts/prepare-demo-media.mjs

const BASE_STUDIOS: DemoStudio[] = [
  {
    id: 'image', route: '/studio/image', label: 'Image Studio', result: 'image',
    files: { image: [`${A}/07-ai-product-photography/templates/examples/perfume-bottle-studio.jpg`] },
    steps: [
      { do: 'type', target: { selector: 'textarea' }, text: 'A luxury perfume bottle on a travertine slab, warm golden light, product photography' },
      { do: 'click', target: { role: 'button', name: /^generate$/i } },
    ],
  },
  {
    id: 'cinema', route: '/studio/cinema', label: 'Cinema Studio', result: 'image',
    files: { image: [`${A}/02-ai-filmmaking/templates/examples/the-last-signal-poster.jpg`] },
    steps: [
      { do: 'type', target: { selector: 'textarea' }, text: 'An astronaut at a spaceship window watching a glowing green nebula, cinematic, anamorphic' },
      { do: 'click', target: { role: 'button', name: /shoot/i } },
    ],
  },
  {
    id: 'ai-influencer', route: '/studio/ai-influencer', label: 'AI Influencer Studio', result: 'image',
    files: { image: [`${A}/05-ai-avatars-and-influencers/templates/examples/emma-master.jpg`] },
    steps: [
      { do: 'click', target: { role: 'button', name: /shuffle/i }, pause: 900 },
      { do: 'type', target: { selector: 'input[type=text]' }, text: 'clean studio portrait, soft grey background, friendly smile' },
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
    files: { video: [`${P}/videos/1521_luxury-diamond-ring-commercial-storyboard.mp4`] },
    steps: [
      { do: 'type', target: { selector: 'textarea' }, text: 'A luxury jewelry commercial: a velvet box opens to reveal a sparkling diamond ring, slow push-in' },
      { do: 'click', target: { role: 'button', name: /^generate$/i } },
    ],
  },
  {
    id: 'vibe-motion', route: '/studio/vibe-motion', label: 'Vibe Motion', result: 'video',
    files: { video: [`${A}/14-ai-freelancing-and-agency-business/templates/examples/client-dashboard-motion.mp4`] },
    steps: [
      { do: 'type', target: { selector: 'textarea' }, text: 'An animated client dashboard with a funnel chart, revenue numbers and rising bar charts' },
      { do: 'click', target: { role: 'button', name: GEN, nth: 'last' } },
    ],
  },
  {
    id: 'lipsync', route: '/studio/lipsync', label: 'Lip Sync', result: 'video',
    files: { image: [`${DM}/lipsync-portrait.jpg`], video: [`${DM}/lipsync-result.mp4`] },
    steps: [
      { do: 'upload', input: 0, file: `${DM}/lipsync-portrait.jpg` },
      { do: 'upload', input: 1, file: `${DM}/lipsync-speech.mp3` },
      { do: 'type', target: { selector: 'textarea' }, text: 'Casual, upbeat and conversational, like a quick selfie video' },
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
    files: { video: ['public/media/minimax-h3/videos/emerald-bio-serum-product-film.webm'] },
    steps: [
      { do: 'upload', input: 0, file: `${DM}/serum-product.jpg` },
      { do: 'type', target: { selector: 'textarea' }, text: 'Show @image1 in a calm, premium 15-second ad: close-up of the dropper, soft emerald light, elegant end card.' },
      { do: 'click', target: { role: 'button', name: /launch/i } },
    ],
  },
  {
    id: 'clipping', route: '/studio/clipping', label: 'AI Clipping', result: 'video',
    files: { video: [`${DM}/clip-1.mp4`, `${DM}/clip-2.mp4`, `${DM}/clip-3.mp4`] },
    steps: [
      { do: 'upload', input: 0, file: 'public/media/seedance-25/videos/video-3f856d6f703053cd.webm' },
      { do: 'click', target: { role: 'button', name: /^generate$/i } },
    ],
  },
  {
    id: 'audio', route: '/studio/audio', label: 'Audio Studio', result: 'audio',
    files: { audio: ['public/motion-studio/bgmlib/tonight-hiphop.mp3'] },
    steps: [
      { do: 'type', target: { selector: 'input[type=text]' }, text: 'confident hip hop, punchy 808 bass, crisp hi-hats' },
      { do: 'type', target: { selector: 'textarea' }, text: 'City lights and late night plans, we run it back again' },
      { do: 'click', target: { role: 'button', name: /generate track/i } },
    ],
  },
  {
    id: 'edit', route: '/studio/edit/image-upscale', label: 'Edit Studio', result: 'image',
    files: { image: [`${A}/07-ai-product-photography/templates/examples/perfume-bottle-studio.jpg`] },
    steps: [
      { do: 'upload', input: 0, file: `${DM}/perfume-lowres.jpg` },
      { do: 'click', target: { role: 'button', name: /^generate$/i } },
    ],
    done: null,
    expectVisible: [/image upscale/i],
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
