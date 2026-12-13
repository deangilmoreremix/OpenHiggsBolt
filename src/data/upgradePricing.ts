import { ENTITLEMENTS } from '@/access/entitlements';
import { RESELLER_PACKAGES } from '@/lib/reseller/packages';

/**
 * The separately sold upgrades: price, billing options and the full feature list shown in the pricing pop-up.
 * Prices are in dollars. Each option checks out through Stripe (see /api/stripe/checkout, which reads the
 * Stripe price id from the env key for the product and billing) except the AI Apps packages, which use
 * /api/reseller/checkout.
 */
export type UpgradeBilling = 'once' | 'yearly' | 'monthly';

export type UpgradeOption = {
  /** Sent to checkout as `billing`, or as the reseller `package` for AI Apps. */
  id: string;
  billing: UpgradeBilling;
  label: string;
  price: number;
  /** "one time", "/year" or "/month". */
  period: string;
  blurb?: string;
  highlight?: boolean;
  /** Extra features this option adds (AI Apps). */
  features?: string[];
};

export type UpgradeProductId = 'go-viral' | 'smart-warmup' | 'video-outreach' | 'smart-agent-sdr' | 'ai-apps';

export type UpgradeProduct = {
  id: UpgradeProductId;
  name: string;
  tagline: string;
  /** Landing page headline and the line under it (/offer/<id>). */
  headline: string;
  sub: string;
  /** Deep dive video (public/deep-dives/<id>.mp4) shown on the offer page. */
  deepDiveId: string;
  /** Studio demo ids / entitlement sources that open this pop-up. */
  demoIds: string[];
  entitlement: string;
  /** How the options are paid: the shared checkout route, or the AI Apps reseller route. */
  checkout: 'stripe' | 'reseller';
  options: UpgradeOption[];
  features: { group: string; items: string[] }[];
};

const apps = RESELLER_PACKAGES;

export const UPGRADE_PRODUCTS: readonly UpgradeProduct[] = [
  {
    id: 'go-viral',
    name: 'GO-Viral & Smart Video Viral',
    tagline: 'The viral prompt feed. One payment, yours to keep.',
    headline: 'Stop guessing prompts. Start from videos that already work.',
    sub: 'The full viral prompt feed, Seedance video prompts, one-click send to the studio that can run them, and personalization for any client business.',
    deepDiveId: 'go-ai-viral',
    demoIds: ['go-ai-viral', 'smartvideo_viral', 'go_viral_ai'],
    entitlement: ENTITLEMENTS.GO_VIRAL_AI,
    checkout: 'stripe',
    options: [{ id: 'once', billing: 'once', label: 'Lifetime access', price: 99, period: 'one time', highlight: true }],
    features: [
      {
        group: 'Prompt library',
        items: [
          'The full viral prompt feed, searchable and filterable by category and model',
          'Seedance video prompts behind videos that already work',
          'Copy any prompt to use anywhere',
        ],
      },
      {
        group: 'Send and personalize',
        items: ['One-click send of any prompt to the studio that can run it', 'Personalize any viral prompt for a client business'],
      },
    ],
  },
  {
    id: 'smart-warmup',
    name: 'SmartWarmupAI',
    tagline: 'Warm up your mailboxes and land in the inbox.',
    headline: 'Land in the inbox, not the spam folder.',
    sub: 'Warm up your mailboxes automatically, then watch deliverability, analytics and every campaign from one dashboard.',
    deepDiveId: 'smartwarmupai',
    demoIds: ['smartwarmupai', 'smart_warmup'],
    entitlement: ENTITLEMENTS.SMART_WARMUP,
    checkout: 'stripe',
    options: [
      { id: 'yearly', billing: 'yearly', label: 'Yearly', price: 499, period: '/year', highlight: true, blurb: 'Save $1,049 a year vs monthly' },
      { id: 'monthly', billing: 'monthly', label: 'Monthly', price: 129, period: '/month' },
    ],
    features: [
      {
        group: 'Warm-up',
        items: ['Automatic mailbox warm-up on autopilot', 'Connect your own mailboxes', 'Add-on to SmartVideo GO'],
      },
      {
        group: 'Deliverability',
        items: ['Analytics and deliverability dashboard', 'Every campaign in one dashboard'],
      },
    ],
  },
  {
    id: 'video-outreach',
    name: 'Video Outreach',
    tagline: 'Personalized prospecting videos, from list to send.',
    headline: 'One video. A personal version for everyone on your list.',
    sub: "Record once, merge in each person's details, and send a personalized video campaign from your own mailbox.",
    deepDiveId: 'outreach',
    demoIds: ['video-outreach', 'video_outreach'],
    entitlement: ENTITLEMENTS.VIDEO_OUTREACH,
    checkout: 'stripe',
    options: [
      { id: 'yearly', billing: 'yearly', label: 'Yearly', price: 399, period: '/year', highlight: true, blurb: 'Save $789 a year vs monthly' },
      { id: 'monthly', billing: 'monthly', label: 'Monthly', price: 99, period: '/month' },
    ],
    features: [
      {
        group: 'Campaigns',
        items: ['Personalized video campaigns', 'One message with merge tags, one email per person', 'Import your list from a CSV'],
      },
      {
        group: 'Send',
        items: ['Per-recipient preview', 'Copy and mail-merge export'],
      },
    ],
  },
  {
    id: 'smart-agent-sdr',
    name: 'SmartAgentSDR',
    tagline: 'Your AI sales rep, working your pipeline for you.',
    headline: 'An AI sales rep that works your pipeline for you.',
    sub: 'Leads, email, LinkedIn and WhatsApp outreach, and an inbox where the AI drafts every reply and you approve it.',
    deepDiveId: 'agentsdr',
    demoIds: ['agentsdr', 'smart_agent_sdr'],
    entitlement: ENTITLEMENTS.SMART_AGENT_SDR,
    checkout: 'stripe',
    options: [
      { id: 'yearly', billing: 'yearly', label: 'Yearly', price: 499, period: '/year', highlight: true, blurb: 'Save $1,889 a year vs monthly' },
      { id: 'monthly', billing: 'monthly', label: 'Monthly', price: 199, period: '/month' },
    ],
    features: [
      {
        group: 'Prospecting',
        items: ['Lead database and enrichment', 'Email and LinkedIn outreach sequences'],
      },
      {
        group: 'Replies and follow-up',
        items: ['AI drafts every reply, you approve it', 'Your own private workspace'],
      },
    ],
  },
  {
    id: 'ai-apps',
    name: 'SmartVideo GO AI Apps',
    tagline: 'The full app collection, source code included. Pay once, resell as your own.',
    headline: 'A collection of ready-made AI apps. Source code included.',
    sub: 'Every app in the reseller collection with its full source and setup guide. Pay once, rebrand them and resell them as your own.',
    deepDiveId: 'apps',
    demoIds: ['apps'],
    entitlement: 'apps_studio_diy',
    checkout: 'reseller',
    options: [
      {
        id: 'diy',
        billing: 'once',
        label: apps.diy.name,
        price: apps.diy.priceCents / 100,
        period: 'one time',
        blurb: 'Build at your own pace',
      },
      {
        id: 'training',
        billing: 'once',
        label: apps.training.name,
        price: apps.training.priceCents / 100,
        period: 'one time',
        highlight: true,
        blurb: 'Most complete',
        features: ['Instructor-led training', 'Guided implementation lessons', 'Deployment walkthroughs in the Academy'],
      },
    ],
    features: [
      {
        group: 'Included in both packages',
        items: [
          'Every application in the reseller collection',
          'Complete source code for each app',
          'Setup documentation and the Deployment Center guide',
          'Shared Supabase setup and Vercel deployment flow',
          'Rebrand, change the copy and set your own pricing',
        ],
      },
    ],
  },
];

export function upgradeProductFor(key: string | null | undefined): UpgradeProduct | undefined {
  return key ? UPGRADE_PRODUCTS.find((p) => p.id === key || p.demoIds.includes(key)) : undefined;
}

export const formatUpgradePrice = (n: number): string => `$${n.toLocaleString('en-US')}`;

/** The upgrade sold on a deep dive's page, if the deep dive is for one of the upgrade products. */
export function upgradeProductForDeepDive(deepDiveId: string | null | undefined): UpgradeProduct | undefined {
  return deepDiveId ? UPGRADE_PRODUCTS.find((p) => p.deepDiveId === deepDiveId) : undefined;
}
