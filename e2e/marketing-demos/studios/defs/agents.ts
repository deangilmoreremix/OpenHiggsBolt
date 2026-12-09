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

const REPLY = [
  "Here are **three 15-second script options** for your diamond ring ad:",
  '',
  '1. **The reveal.** A velvet box opens in slow motion. Voice-over: "Some moments deserve to last forever."',
  '2. **The close-up.** Macro shot of light catching the stone. Voice-over: "Cut to be remembered."',
  '3. **The question.** A hand slides the ring on. Voice-over: "Say yes to forever."',
  '',
  'Want me to adapt one for a 9:16 vertical cut?',
].join('\n');

const study: DemoStudio = {
  id: 'agents', route: '/studio/agents', label: 'Agents Studio', result: 'image',
  files: {
    // Agent avatars, in the order of the template/agent lists above.
    image: [
      `${P}/2783_premium-photorealistic-fashion-commercial-and-behind-the-sce.jpg`, // Caption Crafter
      `${P}/1507_15-second-hyper-realistic-cinematic-luxury-jewelry-commercia.jpg`, // Ad Script Writer
      'public/academy/07-ai-product-photography/templates/examples/perfume-bottle-studio.jpg', // Product Photographer
      `${P}/1521_luxury-diamond-ring-commercial-storyboard.jpg`, // Storyboard Director
      `${P}/2477_30-second-vertical-ai-ugc-product-commercial-for-premium-cof.jpg`, // UGC Creator
      `${P}/3275_glow-up-time.jpg`, // Brand Voice Coach
      `${P}/1507_15-second-hyper-realistic-cinematic-luxury-jewelry-commercia.jpg`,
      `${P}/1521_luxury-diamond-ring-commercial-storyboard.jpg`,
      `${P}/2781_30-second-photorealistic-smartphone-travel-vlog-of-a-japanes.jpg`,
    ],
  },
  setup: async (page) => {
    const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    await page.route('**/api/agents/templates/agents', (r) => r.fulfill(json(TEMPLATES)));
    await page.route('**/api/agents/user/agents', (r) => r.fulfill(json(MINE)));
    await page.route('**/api/agents/user/conversations', (r) => r.fulfill(json(CHATS)));
    await page.route('**/api/agents/featured/agents', (r) => r.fulfill(json(TEMPLATES)));

    // Chat with one agent: open it, send a message, get the reply (all mocked; nothing real runs).
    const AGENT = { ...TEMPLATES[1], description: 'Writes short, punchy ad scripts for video.', welcome_message: 'Hi! Tell me about your product and I will write a script.' };
    await page.route('**/api/agents/by-slug/ad-script-writer', (r) => r.fulfill(json(AGENT)));
    await page.route('**/api/agents/by-slug/ad-script-writer/chat', (r) => r.fulfill(json({ request_id: 'demo-agent-chat-1', status: 'processing' })));
    await page.route('**/api/api/v1/predictions/demo-agent-chat-1/result', (r) =>
      r.fulfill(json({
        is_complete: true,
        messages: [{ role: 'assistant', content: REPLY }],
      })),
    );
  },
  steps: [
    { do: 'wait', ms: 1800 },
    { do: 'click', target: { role: 'button', name: /^my chats$/i }, pause: 2200 },
    { do: 'click', target: { role: 'button', name: /^my agents$/i }, pause: 2200 },
    { do: 'click', target: { role: 'button', name: /^templates$/i }, pause: 1500 },
    // Open one agent (a deep link: card clicks navigate to the standalone /agents pages instead) and chat with it.
    { do: 'goto', path: '/studio/agents/ad-script-writer', pause: 2200 },
    { do: 'type', target: { selector: 'textarea' }, text: 'Write a 15-second script for a diamond ring launch ad.' },
    { do: 'click', target: { role: 'button', name: /^send$/i }, pause: 3500 },
  ],
  done: null,
  expectVisible: [/three 15-second script options/i],
};
export default study;
