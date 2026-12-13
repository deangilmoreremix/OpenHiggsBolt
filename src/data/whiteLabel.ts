// Content for the public White Label page (/white-label) and its link in the landing header menu.
// One source for the price, the purchase link, the inclusions, the earnings disclaimers and the videos,
// so the page, the menu and the tests cannot drift apart.
import { deepDiveForStudio } from './studioDeepDives';
import { STUDIO_TOUR } from './studioDemos';
import { VSL } from './vsl';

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
  { title: 'All creative studios + personalization', body: 'Every studio, plus the personalization workflow that turns one video into one for each business.' },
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
  { q: 'What is included in the $999/year?', a: 'Your own brand, logo and custom domain; all of the creative studios plus the personalization workflow; resale rights and client accounts; and training with a sales and launch kit.' },
  { q: 'What costs extra?', a: `${WHITE_LABEL_COST_NOTE} Studios marked Upgrade or Add-on in the studio menu are priced separately.` },
  { q: 'Will I make money?', a: 'The revenue figures on this page are arithmetic examples, not forecasts or promises. Results depend on your offer, your sales and your delivery.' },
  { q: 'Are the videos on this page real?', a: 'The product footage is recorded from the app, and the generated clips shown were made in GO AI Studio. Results shown in the studio walkthroughs are sample content.' },
] as const;

export type WhiteLabelVideo = { id: string; name: string; tagline: string; videoSrc: string; posterSrc: string; seconds: number };

/** The main film, shown first and larger than the rest. */
export const WHITE_LABEL_FILM: WhiteLabelVideo = {
  id: 'film',
  name: 'The SmartVideo GO White Label business, in six minutes',
  tagline: 'Everything you get, the studios behind it, how it is sold and what is included.',
  videoSrc: '/white-label/smartvideo-go-white-label.mp4',
  posterSrc: '/white-label/poster.jpg',
  seconds: 360,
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
