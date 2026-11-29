import type { DemoStudio } from '../studios';

const P = 'public/media/promptfeed/previews';
const O = 'http://localhost:3111/__demo_media__/image';

const TEMPLATES = [
  { agent_id: 'caption-crafter', name: 'Caption Crafter', category: 'Social', owner_username: 'smartvideo', icon_url: `${O}/0` },
  { agent_id: 'ad-script-writer', name: 'Ad Script Writer', category: 'Marketing', owner_username: 'smartvideo', icon_url: `${O}/1` },
  { agent_id: 'product-photographer', name: 'Product Photographer', category: 'Commerce', owner_username: 'smartvideo', icon_url: `${O}/2` },
  { agent_id: 'storyboard-director', name: 'Storyboard Director', category: 'Video', owner_username: 'smartvideo', icon_url: `${O}/3` },
  { agent_id: 'ugc-creator', name: 'UGC Creator', category: 'Social', owner_username: 'smartvideo', icon_url: `${O}/4` },
  { agent_id: 'brand-voice-coach', name: 'Brand Voice Coach', category: 'Brand', owner_username: 'smartvideo', icon_url: `${O}/5` },
];
const MINE = [
  { agent_id: 'spring-campaign-planner', name: 'Spring Campaign Planner', category: 'Marketing', owner_username: 'you', icon_url: `${O}/6` },
  { agent_id: 'jewelry-launch-copy', name: 'Jewelry Launch Copy', category: 'Commerce', owner_username: 'you', icon_url: `${O}/7` },
  { agent_id: 'travel-vlog-scripter', name: 'Travel Vlog Scripter', category: 'Video', owner_username: 'you', icon_url: `${O}/8` },
];
const CHATS = [
  { id: 'c1', agent_slug: 'ad-script-writer', agent_name: 'Ad Script Writer', agent_icon_url: `${O}/1`, title: '15s script for a diamond ring ad', updated_at: new Date(Date.now() - 12 * 60_000).toISOString(), message_count: 8 },
  { id: 'c2', agent_slug: 'caption-crafter', agent_name: 'Caption Crafter', agent_icon_url: `${O}/0`, title: 'Captions for the spring collection reel', updated_at: new Date(Date.now() - 3 * 3600_000).toISOString(), message_count: 6 },
  { id: 'c3', agent_slug: 'storyboard-director', agent_name: 'Storyboard Director', agent_icon_url: `${O}/3`, title: 'Storyboard: chocolate bar snap shot list', updated_at: new Date(Date.now() - 26 * 3600_000).toISOString(), message_count: 14 },
  { id: 'c4', agent_slug: 'brand-voice-coach', agent_name: 'Brand Voice Coach', agent_icon_url: `${O}/5`, title: 'Warm and playful tone guide', updated_at: new Date(Date.now() - 3 * 86400_000).toISOString(), message_count: 5 },
];

const study: DemoStudio = {
  id: 'agents', route: '/studio/agents', label: 'Agents Studio', result: 'image',
  files: {
    image: [
      '1507_15-second-hyper-realistic-cinematic-luxury-jewelry-commercia.jpg',
      '2082_tresemm-luxury-haircare-commercial.jpg',
      '2783_premium-photorealistic-fashion-commercial-and-behind-the-sce.jpg',
      '3285_morning-rush-cinematic-sequence-prompt.jpg',
      '2477_30-second-vertical-ai-ugc-product-commercial-for-premium-cof.jpg',
      '3275_glow-up-time.jpg',
      '2216_a-peaceful-winter-night-in-finland.jpg',
      '1521_luxury-diamond-ring-commercial-storyboard.jpg',
      '2781_30-second-photorealistic-smartphone-travel-vlog-of-a-japanes.jpg',
    ].map((f) => `${P}/${f}`),
  },
  setup: async (page) => {
    const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    await page.route('**/api/agents/templates/agents', (r) => r.fulfill(json(TEMPLATES)));
    await page.route('**/api/agents/user/agents', (r) => r.fulfill(json(MINE)));
    await page.route('**/api/agents/user/conversations', (r) => r.fulfill(json(CHATS)));
    await page.route('**/api/agents/featured/agents', (r) => r.fulfill(json(TEMPLATES)));
  },
  steps: [
    { do: 'wait', ms: 1800 },
    { do: 'click', target: { role: 'button', name: /^my chats$/i }, pause: 2200 },
    { do: 'click', target: { role: 'button', name: /^my agents$/i }, pause: 2200 },
    { do: 'click', target: { role: 'button', name: /^templates$/i }, pause: 1500 },
  ],
  done: null,
  expectVisible: [/ad script writer/i, /brand voice coach/i],
};
export default study;
