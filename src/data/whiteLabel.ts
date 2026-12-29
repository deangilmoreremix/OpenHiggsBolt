// Content for the public White Label page (/white-label) and its link in the landing header menu.
// One source for the price, the purchase link, the inclusions, the earnings disclaimers and the videos,
// so the page, the menu and the tests cannot drift apart.
import { deepDiveForStudio } from './studioDeepDives';
import { STUDIO_TOUR } from './studioDemos';
import { VSL } from './vsl';
import { TAB_DESCRIPTIONS, TAB_GROUPS, TAB_LABELS, groupItemIds } from '../../components/studioMenuGroups';

export const WHITE_LABEL_PATH = '/white-label';
export const WHITE_LABEL_NAME = 'SmartVideo GO White Label Business Edition';
export const WHITE_LABEL_PRICE_USD = 999;
export const WHITE_LABEL_PRICE_LABEL = '$999/year';
export const WHITE_LABEL_CTA = 'Launch My White Label Business';
/** The Stripe payment link for the $999/year plan (live mode). */
export const WHITE_LABEL_BUY_URL = 'https://buy.stripe.com/9B6aEW3Ss5E46e1faM5Rm1i';

export const WHITE_LABEL_COST_NOTE = 'AI usage and third-party costs are billed separately.';
export const WHITE_LABEL_EARNINGS_NOTE = 'Illustrative gross revenue, not profit. Not guaranteed.';

export const WHITE_LABEL_INCLUDES = [
  { title: 'Your own brand', body: 'Your logo, your name and your custom domain on the platform you sell.' },
  { title: 'Every studio and tool + personalization', body: 'Every studio and tool, including GO-Viral, Video Outreach, SmartWarmupAI and SmartAgentSDR, plus the personalization workflow that turns one video into one for each business.' },
  { title: 'Resale rights + client accounts', body: 'Sell access or video services to your own customers, and serve them under your name.' },
  { title: 'Training + sales and launch kit', body: 'Training and a sales and launch kit to help you package, price and sell.' },
] as const;

export const WHITE_LABEL_WAYS = [
  { title: 'Sell software access', body: 'Your brand, your customers, your monthly price.' },
  { title: 'Sell video services', body: 'Local businesses on monthly video packages.' },
  { title: 'Do both', body: 'Hybrid: software access plus done-for-you video.' },
] as const;

export type RevenueExample = { tag: string; amount: string; math: string };
/** Plain arithmetic only: assumes a full 12 months with no churn, refunds or costs. */
export const WHITE_LABEL_EXAMPLES: readonly RevenueExample[] = [
  { tag: 'Example 1 · Software', amount: '$23,760', math: '20 software customers × $99/month × 12' },
  { tag: 'Example 2 · Local agency', amount: '$30,000', math: '5 service clients × $500/month × 12' },
  { tag: 'Example 3 · Hybrid', amount: '$71,760', math: '20 software × $99/month + 4 service clients × $1,000/month, × 12' },
];
export const WHITE_LABEL_EXAMPLES_FOOTNOTE =
  'Examples, not forecasts. Assumes a full 12 months with no churn, refunds or costs. Excludes AI usage, hosting, payment fees, labor and taxes. Your results depend on your offer, your sales and your delivery.';

export const WHITE_LABEL_ROADMAP = [
  'Pick one market',
  'Build a sample campaign',
  'Make one clear offer',
  'Show it to qualified businesses',
  'Onboard your first customers',
  'Deliver consistently',
] as const;

export const WHITE_LABEL_FAQ = [
  { q: 'What is included in the $999/year?', a: 'Your own brand, logo and custom domain; every studio and tool (GO-Viral, Video Outreach, SmartWarmupAI and SmartAgentSDR included) plus the personalization workflow; resale rights and client accounts; and training with a sales and launch kit.' },
  { q: 'What costs extra?', a: `${WHITE_LABEL_COST_NOTE} Every studio and tool, including GO-Viral, Video Outreach, SmartWarmupAI and SmartAgentSDR, is included in the ${WHITE_LABEL_PRICE_LABEL}.` },
  { q: 'Will I make money?', a: 'The revenue figures on this page are arithmetic examples, not forecasts or promises. Results depend on your offer, your sales and your delivery.' },
  { q: 'Do I need to build anything myself?', a: 'No. The studios, the personalization workflow, client accounts and the training are part of the platform you are buying. Your work is choosing a market, making an offer and selling it.' },
  { q: 'How do I make my first sale?', a: 'Pick one market, build a sample campaign for a real business in it, and show them the result. The roadmap above and the training and launch kit walk through each step.' },
  { q: 'Can I see the studios before I buy?', a: 'Yes. Every studio has a recorded walkthrough on this page, and the how-to videos and studio guides cover each one in detail.' },
  { q: 'Are the videos on this page real?', a: 'The product footage is recorded from the app, and the generated clips shown were made in GO AI Studio. Results shown in the studio walkthroughs are sample content.' },
] as const;

export type WhiteLabelVideo = { id: string; name: string; tagline: string; videoSrc: string; posterSrc: string; seconds: number; square?: boolean };

/** The main film, shown first and larger than the rest. */
export const WHITE_LABEL_FILM: WhiteLabelVideo = {
  id: 'film',
  name: 'The SmartVideo GO White Label business, in four minutes',
  tagline: 'Your own AI video business: the proof, every studio and tool, how you earn and what is included.',
  videoSrc: '/white-label/smartvideo-go-white-label.mp4',
  posterSrc: '/white-label/poster.jpg',
  seconds: 249,
};

const dive = (id: string, tagline: string): WhiteLabelVideo => {
  const d = deepDiveForStudio(id);
  if (!d) throw new Error(`Missing deep dive: ${id}`);
  return { id: `dive-${d.id}`, name: d.name, tagline, videoSrc: d.videoSrc, posterSrc: d.posterSrc, seconds: d.seconds };
};

/** "See it work": real product footage that backs up the film. */
export const WHITE_LABEL_VIDEOS: readonly WhiteLabelVideo[] = [
  { id: 'before-after', name: 'One video, personalized for each business', tagline: 'The original on the left, the version made for one business on the right.', videoSrc: '/landing/before-after-personalize.mp4', posterSrc: '/landing/before-after-personalize-poster.jpg', seconds: 6 },
  { id: 'personalization', name: 'The personalization workflow', tagline: 'Find a business, pull in its logo, colors, photos and offer, and make the video theirs.', videoSrc: '/demos/personalization.mp4', posterSrc: '/demos/personalization.jpg', seconds: 50 },
  { id: 'tour', name: 'Studio tour', tagline: `Every studio in one video, ${STUDIO_TOUR.studios} highlights in four chapters.`, videoSrc: STUDIO_TOUR.videoSrc, posterSrc: STUDIO_TOUR.posterSrc, seconds: STUDIO_TOUR.seconds },
  dive('brand-studio', 'Paste a website and get a Brand DNA to build campaigns on.'),
  dive('video', 'Text to video, animate an image, extend and edit.'),
  dive('lipsync', 'Make a portrait or a video speak any audio.'),
  dive('workflows', 'A whole production pipeline as one reusable recipe.'),
  { id: 'academy-pricing', name: 'Training: pricing your service', tagline: 'From the Academy: how to put a price on what you sell.', videoSrc: '/academy/14-ai-freelancing-and-agency-business/templates/examples/agency-pricing-deck-motion.mp4', posterSrc: '/academy/14-ai-freelancing-and-agency-business/templates/examples/agency-pricing-deck-mockup.jpg', seconds: 5 },
  { id: 'academy-pitch', name: 'Training: pitching a client', tagline: 'From the Academy: how to present your work to a business.', videoSrc: '/academy/04-ai-content-factories/templates/examples/agency-pitch-clip.mp4', posterSrc: '/academy/04-ai-content-factories/templates/examples/agency-client-pitch.jpg', seconds: 5 },
  { id: 'overview', name: 'SmartVideo GO overview', tagline: 'The full walkthrough of what SmartVideo GO does and how the studios fit together.', videoSrc: VSL.videoSrc, posterSrc: VSL.posterSrc, seconds: VSL.seconds },
];

// --- Every studio -----------------------------------------------------------------------------------------------

export type WhiteLabelStudio = { id: string; label: string; description: string; badge?: string; video?: WhiteLabelVideo };
export type WhiteLabelStudioGroup = { id: string; label: string; hint: string; studios: WhiteLabelStudio[] };

/** Studios that have a recorded demo under public/demos but no deep-dive walkthrough yet. */
const DEMO_ONLY_STUDIOS: Record<string, { videoSrc: string; posterSrc: string; seconds: number }> = {
  smartsales: { videoSrc: '/demos/smartsales.mp4', posterSrc: '/demos/smartsales.jpg', seconds: 69 },
};

const studioFor = (id: string): WhiteLabelStudio => {
  const d = deepDiveForStudio(id) ?? DEMO_ONLY_STUDIOS[id];
  const label = (TAB_LABELS as Record<string, string>)[id] ?? id;
  const description = (TAB_DESCRIPTIONS as Record<string, string>)[id] ?? '';
  return {
    id,
    label,
    description,
    video: d ? { id: `studio-${id}`, name: label, tagline: description, videoSrc: d.videoSrc, posterSrc: d.posterSrc, seconds: d.seconds } : undefined,
  };
};

/** Every studio in the landing menu, in the same groups and order, each with its walkthrough where one exists. */
export const WHITE_LABEL_STUDIO_GROUPS: readonly WhiteLabelStudioGroup[] = TAB_GROUPS.map((g: { id: string; label: string; hint: string }) => ({
  id: g.id,
  label: g.label,
  hint: g.hint,
  studios: groupItemIds(g as Parameters<typeof groupItemIds>[0]).map(studioFor),
}));

export const WHITE_LABEL_STUDIO_COUNT = WHITE_LABEL_STUDIO_GROUPS.reduce((n, g) => n + g.studios.length, 0);

// --- More proof: made in GO AI Studio, and one platform for every niche -------------------------------------------

const reel = (n: number, name: string, tagline: string): WhiteLabelVideo => ({
  id: `reel-${n}`,
  name,
  tagline,
  videoSrc: `/white-label/studio-reel/reel-${n}.mp4`,
  posterSrc: `/white-label/studio-reel/reel-${n}.jpg`,
  seconds: 5,
});

/** Clips generated in GO AI Studio, labelled by what made them. */
export const WHITE_LABEL_REEL: readonly WhiteLabelVideo[] = [
  reel(1, 'Text to video', 'One sentence in, a fantasy flyover out.'),
  reel(2, 'Text to video: product macro', 'A product close-up from a text prompt.'),
  reel(3, 'Text to video: cinematic', 'A cinematic character scene from a prompt.'),
  reel(5, 'Image to video', 'A still photograph brought to life.'),
  reel(6, 'Image to video: character', 'A character image animated into a scene.'),
  reel(7, 'Image to video: concept', 'A concept image turned into motion.'),
  reel(8, 'Image to video: portrait', 'A portrait animated with natural movement.'),
];

const niche = (id: string, name: string): WhiteLabelVideo => ({
  id: `niche-${id}`,
  name,
  tagline: `Personalized video made for a ${name.toLowerCase()}.`,
  videoSrc: `/landing/personalized/1x1/${id}.mp4`,
  posterSrc: `/landing/personalized/1x1/${id}.jpg`,
  seconds: 0,
  square: true,
});

/** The personalized videos, one per kind of business: same platform, a different result for every client. */
export const WHITE_LABEL_NICHES: readonly WhiteLabelVideo[] = [
  niche('early-bird-coffee', 'Coffee shop'),
  niche('brightsmile-dental', 'Dental office'),
  niche('keystone-realty', 'Realtor'),
  niche('southpaw-boxing', 'Boxing gym'),
  niche('lumen-perfumery', 'Perfumery'),
  niche('lagoon-kayak', 'Kayak outfitter'),
  niche('bloom-room-florist', 'Florist'),
  niche('stillwater-yoga', 'Yoga studio'),
];

// --- Cost and money ---------------------------------------------------------------------------------------------

/** What it takes to run this kind of business, and what is already in the box. No competitor prices are quoted. */
export const WHITE_LABEL_COMPARE = [
  { need: 'A creative engine for video, images, audio and effects', diy: 'Choose, connect and maintain each model yourself', wl: 'Every studio, ready to use' },
  { need: 'A way to make one video personal for each business', diy: 'Design and build the workflow', wl: 'The personalization workflow, included' },
  { need: 'Your brand, logo and domain on the product', diy: 'Build a separate branded app and login', wl: 'Your brand and custom domain' },
  { need: 'Accounts for the customers you sell to', diy: 'Build accounts and permissions', wl: 'Resale rights and client accounts' },
  { need: 'Know how to package, price and sell it', diy: 'Work it out by trial and error', wl: 'Training and a sales and launch kit' },
] as const;

export const WHITE_LABEL_MONEY_STEPS = [
  { title: 'Choose who you sell to', body: 'One kind of business: dentists, realtors, gyms, cafes, florists.' },
  { title: 'Make their sample', body: 'Use the personalization workflow to make a video that is already theirs, and show it first.' },
  { title: 'Sell it your way', body: 'Software access at a monthly price, a monthly video package, or both together.' },
  { title: 'Repeat it', body: 'Run the same process for the next business in the same market.' },
] as const;
