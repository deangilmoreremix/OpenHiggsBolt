// How the LANDING page header groups the studios. Ordered the way a user makes a video:
// plan it, make the images, make the video and its sound, finish (edit and publish), then automate.
// Only existing studio tabs belong here (the ids in StandaloneShell's TABS; the signed-in header itself is unchanged). Modals and
// buttons (Video Pages, Social Publishing, Recipes) are not tabs and are not listed.
// Each studio appears in exactly one group. Studios that need an upgrade stay visible,
// but always sit at the end of their group.

// Studios that are still in the shell's TABS (so old links and the MCP/help data keep working)
// Motion Studio is replaced by Motion Director (Vibe Motion is retired and has no tab).
export const HIDDEN_FROM_MENU = ['motion-studio'];

export const TAB_GROUPS = [
  {
    id: 'plan',
    label: 'Plan',
    hint: 'Decide what to make, in your brand',
    items: ['brand-studio', 'storyboard', 'design-agent', 'go-ai-viral'],
  },
  {
    id: 'images',
    label: 'Images',
    hint: 'Make the pictures and characters',
    items: ['image', 'ai-influencer', 'layers'],
  },
  {
    id: 'video',
    label: 'Video & Audio',
    hint: 'Make the video, then the sound',
    sections: [
      { label: 'Generate', items: ['video', 'cinema', 'vfx-studio'] },
      { label: 'Ready-made formats', items: ['marketing', 'zackd', 'microdrama', 'motion-director'] },
      { label: 'Performance', items: ['motion-control', 'recast', 'lipsync'] },
      { label: 'Sound', items: ['audio'] },
    ],
  },
  {
    id: 'finish',
    label: 'Finish',
    hint: 'Cut, polish and get it seen',
    sections: [
      { label: 'Edit', items: ['smartdownloader', 'clipping', 'edit', 'smartchat'] },
      { label: 'Publish', items: ['thumbnail-studio', 'smartwarmupai', 'video-outreach'] },
      { label: 'Marketing & Outreach', items: ['smartreports', 'agentsdr', 'smartsales'] },
    ],
  },
  {
    id: 'automate',
    label: 'Automate',
    hint: 'Repeat the work at scale',
    items: ['workflows', 'agents', 'muapi-studio', 'apps'],
  },
];

// One line under each studio in the menu.
export const TAB_DESCRIPTIONS = {
  'brand-studio': 'Paste a website, get a Brand DNA, build campaigns on it',
  storyboard: 'Plan a short video: brief, characters, scenes, shots',
  'design-agent': 'Chat to plan the work, then generate the assets',
  'go-ai-viral': 'A feed of viral prompts you can open in a studio',
  image: 'Prompts, models, ratios, batches, effects, face swap',
  'ai-influencer': 'Design a character by clicking attributes',
  layers: 'Split a picture into layers and edit each one',
  video: 'Text to video, animate an image, extend and edit',
  cinema: 'Pick the camera, lens and aperture, then shoot',
  'vfx-studio': 'Camera moves, effects and transformations from one image',
  marketing: 'A product photo and a script become a video ad',
  zackd: 'One curiosity question becomes a vertical explainer',
  microdrama: 'One story idea becomes a short drama',
  'motion-director': 'Turn a product into an editable cinematic film',
  'motion-control': 'Your character performs a reference video\'s moves',
  recast: 'Swap a different character into any performance',
  lipsync: 'Make a portrait or video speak any audio',
  audio: 'Music, remix, extend, sound effects and speech',
  'smartdownloader': 'Bring in video you have the right to use from a link',
  clipping: 'One long video in, short shareable clips out',
  edit: 'A shelf of single-purpose editing tools',
  smartchat: 'Describe the edit in chat, then fine-tune it on a timeline',
  'thumbnail-studio': 'Templates, styles and sizes built for click-through',
  smartwarmupai: 'Cold email accounts, warmup and campaigns',
  agentsdr: 'AI sales development: leads, enrichment, email and LinkedIn outreach, AI CRM',
  smartreports: 'Audit a local business, scan a market, and export the report as Word, PowerPoint, Excel or video',
  smartsales: 'Practise sales calls with AI customers, get scored coaching and learn in the academy',
  'video-outreach': 'One video, personalized per person, sent from your mailbox',
  workflows: 'A whole production pipeline as one reusable recipe',
  agents: 'Build and chat with AI specialists',
  'muapi-studio': 'A generator for any model in the catalog',
  apps: 'The reseller program and ready-made AI apps',
};

// Studios that need an upgrade, or come as a bonus. Shown with a small badge, never hidden.
export const TAB_BADGES = {
  'go-ai-viral': 'Upgrade',
  'video-outreach': 'Upgrade',
  apps: 'Reseller',
  agentsdr: 'Upgrade',
  smartwarmupai: 'Upgrade',
  smartsales: 'Bonus',
  smartreports: 'Bonus',
  smartchat: 'Bonus',
  smartdownloader: 'Bonus',
  'muapi-studio': 'Bonus',
};

export const groupItemIds = (group) =>
  group.sections ? group.sections.flatMap((s) => s.items) : group.items;

export const groupIdForTab = (tabId) =>
  TAB_GROUPS.find((g) => groupItemIds(g).includes(tabId))?.id ?? null;

// Display names used by the menu (the signed-in tab bar keeps its own labels).
export const TAB_LABELS = {
  'brand-studio': 'Brand Studio',
  storyboard: 'Storyboard',
  'design-agent': 'Design Agent',
  'go-ai-viral': 'GO-Viral',
  image: 'Image Studio',
  'ai-influencer': 'AI Influencer Studio',
  layers: 'Layers Studio',
  video: 'Video Studio',
  cinema: 'Cinema Studio',
  'vfx-studio': 'VFX Studio',
  marketing: 'Marketing Studio',
  zackd: 'Zack D Studio',
  microdrama: 'AI Micro Drama',
  'motion-director': 'Motion Director',
  'motion-control': 'Motion Control',
  recast: 'Body Swap',
  lipsync: 'Lip Sync',
  audio: 'Audio Studio',
  'smartdownloader': 'SmartDownloader',
  clipping: 'AI Clipping',
  edit: 'Edit Studio',
  smartchat: 'SmartChat',
  'thumbnail-studio': 'Thumbnail Studio',
  smartwarmupai: 'SmartWarmupAI',
  agentsdr: 'SmartAgentSDR',
  smartreports: 'SmartReports',
  smartsales: 'SmartSales AI',
  'video-outreach': 'Video Outreach',
  workflows: 'Workflows',
  agents: 'Agents',
  'muapi-studio': 'GO AI Studio',
  apps: 'AI Apps',
};

// The landing page's studio deep dives use a few different ids than the app's tabs.
const DEEP_DIVE_ID = { 'smartdownloader': 'media', 'video-outreach': 'outreach' };

// Where a landing visitor goes: the studio's deep-dive video on the landing page (no sign-in needed).
export const landingHrefFor = (tabId) => `#deep-dive-${DEEP_DIVE_ID[tabId] || tabId}`;
