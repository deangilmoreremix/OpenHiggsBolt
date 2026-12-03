// How the signed-in header groups the studio tabs. Ordered the way a user makes a video:
// plan it, make the images, make the video, add audio, edit, publish, then automate.
// Only existing studio tabs belong here (the ids in StandaloneShell's TABS). Modals and
// buttons (Video Pages, Social Publishing, Recipes) are not tabs and are not listed.
// Each studio appears in exactly one group. Studios that need an upgrade stay visible,
// but always sit at the end of their group.

// Studios that are still in the shell's TABS (so old links and the MCP/help data keep working)
// but are deliberately not in the header menu: Vibe Motion duplicates Motion Control, and
// Motion Studio is replaced by Motion Director.
export const HIDDEN_FROM_MENU = ['vibe-motion', 'motion-studio'];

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
    label: 'Video',
    hint: 'Turn ideas or images into video',
    sections: [
      { label: 'Generate', items: ['video', 'cinema', 'vfx-studio'] },
      { label: 'Ready-made formats', items: ['marketing', 'zackd', 'motion-director'] },
      { label: 'Performance', items: ['motion-control', 'recast', 'lipsync'] },
    ],
  },
  {
    id: 'audio',
    label: 'Audio',
    hint: 'Music, voice and sound',
    items: ['audio'],
  },
  {
    id: 'edit',
    label: 'Edit',
    hint: 'Bring in, cut and finish',
    items: ['media-hub', 'clipping', 'edit'],
  },
  {
    id: 'publish',
    label: 'Publish',
    hint: 'Get it seen',
    items: ['thumbnail-studio', 'smartwarmupai', 'video-outreach'],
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
  'motion-director': 'Turn a product into an editable cinematic film',
  'motion-control': 'Your character performs a reference video\'s moves',
  recast: 'Swap a different character into any performance',
  lipsync: 'Make a portrait or video speak any audio',
  audio: 'Music, remix, extend, sound effects and speech',
  'media-hub': 'Bring in video you have the right to use from a link',
  clipping: 'One long video in, short shareable clips out',
  edit: 'A shelf of single-purpose editing tools',
  'thumbnail-studio': 'Templates, styles and sizes built for click-through',
  smartwarmupai: 'Cold email accounts, warmup and campaigns',
  'video-outreach': 'One video, personalized per person, sent from your mailbox',
  workflows: 'A whole production pipeline as one reusable recipe',
  agents: 'Build and chat with AI specialists',
  'muapi-studio': 'A generator for any model in the catalog',
  apps: 'The reseller program and ready-made AI apps',
};

// Studios that need an upgrade or add-on. Shown with a small badge, never hidden.
export const TAB_BADGES = {
  'go-ai-viral': 'Upgrade',
  'video-outreach': 'Add-on',
  apps: 'Reseller',
};

export const groupItemIds = (group) =>
  group.sections ? group.sections.flatMap((s) => s.items) : group.items;

export const groupIdForTab = (tabId) =>
  TAB_GROUPS.find((g) => groupItemIds(g).includes(tabId))?.id ?? null;
