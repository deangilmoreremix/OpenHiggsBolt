/**
 * Cyber Week bundle: GO AI (the full SmartVideo GO studio) plus three
 * upgrade tools, sold together at two price points. Centralized here so the
 * banner, the promo boxes, and the exit-intent modal all quote the same
 * numbers and link to the same Stripe Payment Links.
 *
 * `endsAt` is the one thing to change when the deal's window moves — every
 * countdown on the page reads from it.
 */
export const CYBER_WEEK = {
  endsAt: '2026-12-07T23:59:59-05:00',
  normalPrice: 399,
  annualPrice: 99,
  lifetimePrice: 299,
  get lifetimeSavings() {
    return this.normalPrice - this.lifetimePrice;
  },
  annualLink: 'https://buy.stripe.com/4gM14magQ2rS1XLfaM5Rm1f',
  lifetimeLink: 'https://buy.stripe.com/cNidR8ex63vWeKx2o05Rm1g',
};

export type CyberWeekIncluded = {
  name: string;
  desc: string;
};

/** What's in the bundle, shown in the promo boxes and the exit-intent modal. */
export const CYBER_WEEK_INCLUDES: CyberWeekIncluded[] = [
  {
    name: 'SmartVideo GO — full AI studio',
    desc: '20+ tools: image, video, audio, clipping, lip sync, motion director, agents, design agent, and more.',
  },
  {
    name: 'SmartWarmupAI',
    desc: 'Mailbox warmup, cold email sequences, a shared inbox, and a built-in CRM.',
  },
  {
    name: 'Video Outreach',
    desc: 'Personalized video links, voice cloning, and a watch/click dashboard.',
  },
  {
    name: 'Viral Studio',
    desc: 'Trending AI prompt feed from X, with one-click remix.',
  },
];

/** The fuller function-by-function list for the exit-intent modal's table. */
export const CYBER_WEEK_FUNCTIONS: { group: string; items: string[] }[] = [
  {
    group: 'SmartVideo GO AI studio',
    items: [
      'Image & video generation across 300+ models',
      'AI music, voice & sound (Suno, ElevenLabs, Minimax)',
      'Auto viral clipping & highlight extraction',
      'Lip sync for portraits, video & avatars',
      'Cinema Studio — director-grade camera control',
      'Storyboard & multi-scene planning',
      'Marketing Studio — AI video ads',
      'Body swap, motion graphics & VFX',
      'Workflow Studio — node-based pipeline builder',
      'Agents & Design Agent ("Go-AI")',
      'Motion Director — prompt to cinematic film',
      'Direct publishing to YouTube, TikTok, IG & more',
    ],
  },
  {
    group: 'SmartWarmupAI',
    items: ['Automated mailbox warmup', 'Cold email sequences', 'Shared team inbox', 'Built-in CRM'],
  },
  {
    group: 'Video Outreach',
    items: ['Personalized video links', 'Voice cloning', 'Watch & click dashboard'],
  },
  {
    group: 'Viral Studio',
    items: ['Live trending AI prompt feed from X', 'One-click remix of any trending prompt'],
  },
];
