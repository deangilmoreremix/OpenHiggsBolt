// Studio walkthrough videos for the landing page "Studio demos" section.
//
// Each entry pairs a short screen-recorded walkthrough (public/demos/<id>.mp4 + <id>.jpg) with plain-language
// copy about what the studio does and what you do in it. The videos are produced by
// video/studio-demos (see docs/features/studio/studio-demo-videos.md); durations come from the generated
// studioDemoDurations.json so they never drift from the files.
import durations from './studioDemoDurations.json';
import tourData from './studioTour.json';

export const STUDIO_DEMO_CATEGORIES = ['Create', 'Edit & transform', 'Automate', 'Grow & publish'] as const;
export type StudioDemoCategory = (typeof STUDIO_DEMO_CATEGORIES)[number];

export type StudioDemo = {
  id: string;
  name: string;
  category: StudioDemoCategory;
  tagline: string;
  /** Two sentences on what the studio is for. */
  summary: string;
  /** What you do in it, in order. */
  steps: readonly [string, string, string];
  /** Where "Open studio" goes. */
  href: string;
  videoSrc: string;
  posterSrc: string;
  /** Length of the walkthrough in seconds (from the rendered file). */
  seconds: number;
};

type Draft = Omit<StudioDemo, 'videoSrc' | 'posterSrc' | 'seconds'>;

const DRAFTS: readonly Draft[] = [
  // ── Create ─────────────────────────────────────────────────────────────────
  {
    id: 'image', name: 'Image Studio', category: 'Create', href: '/studio/image',
    tagline: 'From a sentence to a finished image',
    summary: 'Describe a scene, pick a model and aspect ratio, and get images back in seconds. Add reference images when you want a specific look, character or product.',
    steps: ['Type what you want to see', 'Choose a model, ratio and how many to make', 'Generate, then download or reuse the result'],
  },
  {
    id: 'cinema', name: 'Cinema Studio', category: 'Create', href: '/studio/cinema',
    tagline: 'Cinematic frames, shot in seconds',
    summary: 'Compose a film still the way a cinematographer would: describe the scene, then set the camera, lens and look. Ideal for key art, mood boards and storyboard frames.',
    steps: ['Describe the scene', 'Set the camera and lens', 'Shoot the frame'],
  },
  {
    id: 'ai-influencer', name: 'AI Influencer Studio', category: 'Create', href: '/studio/ai-influencer',
    tagline: 'Design a character in a few clicks',
    summary: 'Build a consistent virtual character by choosing attributes instead of writing prompts. Shuffle for ideas, add your own detail, and generate the character you will reuse across content.',
    steps: ['Pick the look with attribute chips, or shuffle', 'Add any extra detail', 'Generate your character'],
  },
  {
    id: 'video', name: 'Video Studio', category: 'Create', href: '/studio/video',
    tagline: 'Turn a prompt into motion',
    summary: 'Generate video from text or from an image with the leading video models side by side. Choose length, ratio and quality, then render clips you can edit, caption or publish.',
    steps: ['Describe the shot', 'Pick a model, length and ratio', 'Generate the clip'],
  },
  {
    id: 'layers', name: 'Layers Studio', category: 'Create', href: '/studio/layers',
    tagline: 'Split any image into editable layers',
    summary: 'Break a flat image into separate layers, such as subject, foreground and background, then move, restyle or replace each one. Upscale, remove backgrounds and expand the canvas without leaving the editor.',
    steps: ['Open an image', 'Describe how to split or edit it', 'Edit each layer and download'],
  },
  {
    id: 'thumbnail-studio', name: 'Thumbnail Studio', category: 'Create', href: '/studio/thumbnail-studio',
    tagline: 'Click-worthy thumbnails in seconds',
    summary: 'Start from a proven template and style, add your idea, and generate 16:9 thumbnails built to get clicks. Everything you make is saved so you can come back to it.',
    steps: ['Choose a template and style', 'Add your idea', 'Generate and pick your favorite'],
  },
  {
    id: 'vfx-studio', name: 'VFX Studio', category: 'Create', href: '/studio/vfx-studio',
    tagline: 'Cinematic effects on any photo',
    summary: 'Pick a visual effect, drop in a photo, and get a short effects clip, with no compositing skills needed. Browse the effect library by look and preview each one first.',
    steps: ['Pick an effect', 'Upload your photo and describe the subject', 'Generate the effects clip'],
  },
  {
    id: 'audio', name: 'Audio Studio', category: 'Create', href: '/studio/audio',
    tagline: 'Original music from a description',
    summary: 'Write the style and the lyrics, and generate a full track you can play and save. Use it for soundtracks, jingles and background music.',
    steps: ['Describe the style', 'Add lyrics or a prompt', 'Generate and play the track'],
  },
  {
    id: 'zackd', name: 'Zack D Studio', category: 'Create', href: '/studio/zackd',
    tagline: 'Explainer videos, start to finish',
    summary: 'A guided pipeline for short explainer videos: topic, script, characters, keyframes, animated clips and a final cut. Start from a finished template or build your own step by step.',
    steps: ['Start from a topic or a template', 'Approve the script and scenes', 'Animate the clips and render the final cut'],
  },
  {
    id: 'storyboard', name: 'Storyboard', category: 'Create', href: '/studio/storyboard',
    tagline: 'From brief to storyboard video',
    summary: 'Turn a story brief into numbered scenes, refine each shot, then generate a storyboard video. Import a script or add your characters to keep every scene consistent.',
    steps: ['Write the brief', 'Review and edit the scenes', 'Generate the storyboard'],
  },

  {
    id: 'microdrama', name: 'AI Micro Drama', category: 'Create', href: '/studio/microdrama',
    tagline: 'From one idea to a film or series',
    summary: 'SmartDrama turns an idea or script into a film or series: script, characters and scenes, storyboard, video, voices and preview, or work freely on a canvas. It runs on your own MuAPI key and uses paid credits.',
    steps: ['Start a film or series and pick a style', 'Write or import your script', 'Work through assets, storyboard and video'],
  },

  // ── Edit & transform ───────────────────────────────────────────────────────
  {
    id: 'edit', name: 'Edit Studio', category: 'Edit & transform', href: '/studio/edit',
    tagline: 'Pro edits in a single step',
    summary: 'A set of focused tools for fixing and changing media: edit an image with words, upscale, remove backgrounds or watermarks, swap faces and more. Pick a tool, add your file, and run it.',
    steps: ['Pick an edit tool', 'Add your image or video and say what to change', 'Run it and download the result'],
  },
  {
    id: 'lipsync', name: 'Lip Sync', category: 'Edit & transform', href: '/studio/lipsync',
    tagline: 'Make any portrait speak',
    summary: 'Pair a portrait or a video with an audio track and get a natural talking result. Works for spokespeople, characters and brand mascots.',
    steps: ['Add a portrait image or a video', 'Add the voice audio', 'Sync the lips'],
  },
  {
    id: 'recast', name: 'Body Swap', category: 'Edit & transform', href: '/studio/recast',
    tagline: 'Swap the performer, keep the performance',
    summary: 'Replace the person in a video with your own character while keeping the original movement, timing and scene. Useful for brand characters and consistent talent.',
    steps: ['Add the source video', 'Add your character image', 'Swap the body'],
  },
  {
    id: 'motion-control', name: 'Motion Control', category: 'Edit & transform', href: '/studio/motion-control',
    tagline: 'Transfer real motion to your character',
    summary: 'Take the movement from a reference video and apply it to your own character or object. Choose whether to transfer the motion or swap objects, and add scene details.',
    steps: ['Add the reference motion video', 'Add your character image', 'Generate the motion'],
  },
  {
    id: 'clipping', name: 'AI Clipping', category: 'Edit & transform', href: '/studio/clipping',
    tagline: 'Long video in, share-ready clips out',
    summary: 'Upload a long video and get its best moments cut into short clips automatically. Preview each clip, add captions, or share it straight to social.',
    steps: ['Upload your long video', 'Choose how many highlights', 'Generate and review the clips'],
  },
  {
    id: 'caption-studio', name: 'Caption Studio', category: 'Edit & transform', href: '/studio/clipping',
    tagline: 'Free captions in your style',
    summary: 'Add captions to a video with transcription that runs on your device: it writes out the speech, lets you fix any word, and applies a caption look.',
    steps: ['Open captions on a clip', 'Choose a language and review the words', 'Pick a caption style and render'],
  },
  {
    id: 'motion-director', name: 'Motion Director', category: 'Edit & transform', href: '/studio/motion-director',
    tagline: 'Direct a motion film, edit every shot',
    summary: 'Describe a motion video and get a storyboard of shots you can approve, then build the film. Open it in the workbench to adjust every shot, transition, caption and sound on a timeline.',
    steps: ['Describe your video', 'Review the storyboard and approve it', 'Open the film in the workbench'],
  },
  {
    id: 'smartdownloader', name: 'SmartDownloader', category: 'Edit & transform', href: '/studio/smartdownloader',
    tagline: 'Bring in video from a link, then work with its words',
    summary: 'Paste a link to a video you have the right to use and download it, then turn what was said into a transcript with every speaker labeled. Search it, summarize it, translate it or ask questions about it with AI.',
    steps: ['Paste a link and download the video or audio', 'Open the transcript and search what was said', 'Name the speakers, then add an AI provider for summaries'],
  },

  {
    id: 'smartchat', name: 'SmartChat', category: 'Edit & transform', href: '/studio/smartchat',
    tagline: 'Describe the edit, then fine-tune it',
    summary: 'A video editor you talk to: say what you want and the agent edits the timeline, then adjust it by hand. It is not hosted for this site yet, so the tab says it is not available; this demo records the editor locally with scripted sample replies.',
    steps: ['Add your clip and say what you want', 'The agent edits the timeline', 'Play it back and adjust by hand'],
  },

  // ── Automate ───────────────────────────────────────────────────────────────
  {
    id: 'workflows', name: 'Workflows', category: 'Automate', href: '/studio/workflows',
    tagline: 'Chain models into one pipeline',
    summary: 'Run multi-step creative pipelines from ready-made templates, or build your own by connecting models. Fill in a few inputs and the whole sequence runs for you.',
    steps: ['Pick a workflow template', 'Fill in the inputs', 'Run it and collect every output'],
  },
  {
    id: 'agents', name: 'Agents', category: 'Automate', href: '/studio/agents',
    tagline: 'AI specialists for every task',
    summary: 'Browse ready-made agents or create your own, then chat with one to get work done. Your agents and conversations stay together in one place.',
    steps: ['Browse the agent templates and your own agents', 'Open an agent and send it a message', 'Get its reply in the same conversation'],
  },
  {
    id: 'design-agent', name: 'Design Agent', category: 'Automate', href: '/studio/design-agent',
    tagline: 'A design partner that creates for you',
    summary: 'Chat with an agent that plans a design, asks for approval, then produces the assets. Attach references and get a finished set back in the same conversation.',
    steps: ['Describe the design you need', 'Review the agent plan', 'Get the generated assets'],
  },
  {
    id: 'skills', name: 'Skills', category: 'Automate', href: '/studio/skills',
    tagline: 'One-click recipes for pro results',
    summary: 'Ready-made multi-step recipes for common jobs, such as a social pack from one product name. Choose a recipe, fill in one field, and every step runs automatically.',
    steps: ['Filter recipes by goal', 'Open a recipe and add your product', 'Run it and open the results'],
  },
  {
    id: 'muapi-studio', name: 'Studio', category: 'Automate', href: '/studio/go-ai-studio',
    tagline: 'Every model, one workspace',
    summary: 'A model-first workspace across image, video, audio, avatar and 3D. Pick any model, set its parameters, generate in batches and compare results with a running cost.',
    steps: ['Pick a model', 'Write the prompt and set parameters', 'Generate a batch and compare'],
  },

  // ── Grow & publish ─────────────────────────────────────────────────────────
  {
    id: 'smartreports', name: 'SmartReports', category: 'Grow & publish', href: '/studio/smartreports',
    tagline: 'Local business audits you can export',
    summary: 'Audit a local business and get a graded report with strengths, gaps and next steps, then download it as PDF, Word, PowerPoint or Excel. It is included with SmartVideo full access, and the business in this demo is made up.',
    steps: ['Open an audit of a business', 'Read the grade, gaps and next steps', 'Download it as a client-ready file'],
  },
  {
    id: 'brand-studio', name: 'Brand Studio', category: 'Grow & publish', href: '/brand-studio',
    tagline: 'Your brand, turned into campaigns',
    summary: 'Paste your website and Brand Studio reads your brand, then helps you plan campaigns and generate on-brand assets for them. Keep every brand and campaign in one place.',
    steps: ['Paste your website', 'Review your brand profile and start a campaign', 'Generate the campaign assets'],
  },
  {
    id: 'marketing', name: 'Marketing Studio', category: 'Grow & publish', href: '/studio/marketing',
    tagline: 'Ad-ready videos from a product shot',
    summary: 'Turn a product photo and a short script into a finished ad video. Add an avatar or reference images and reference them in your script.',
    steps: ['Upload your product image', 'Write the ad script', 'Launch and get the ad video'],
  },
  {
    id: 'personalization', name: 'Personalization', category: 'Grow & publish', href: '/studio/lipsync',
    tagline: 'One video, personalized for every client',
    summary: 'Take any demo video and brand it for a specific business: find their logo and photos from their website, fill in their details, and preview the personalized version before you send it.',
    steps: ['Find the business from its website', 'Choose the video and review the details', 'Preview and approve the personalized video'],
  },
  {
    id: 'video-pages', name: 'Video Pages', category: 'Grow & publish', href: '/studio/video-pages',
    tagline: 'Turn a video into a landing page',
    summary: 'Wrap a video in a branded landing page with a call to action and lead form, then publish it with a shareable link. Pick a design, edit any word, and track views and leads.',
    steps: ['Pick a page design', 'Edit the page in the visual editor', 'Publish and share the link'],
  },
  {
    id: 'social-publishing', name: 'Social Publishing', category: 'Grow & publish', href: '/studio/video',
    tagline: 'Publish everywhere from one place',
    summary: 'Post a finished video to your connected channels without leaving the studio. Write the title and description, choose the destination and review before it goes out.',
    steps: ['Choose your destination', 'Write the title and description', 'Review and publish'],
  },
  {
    id: 'go-ai-viral', name: 'GO-Viral', category: 'Grow & publish', href: '/studio/go-ai-viral',
    tagline: 'Proven viral prompts, ready to run',
    summary: 'A searchable library of prompts behind videos that already work. Filter by category and model, copy any prompt, or open it directly in the studio that can run it.',
    steps: ['Search or filter the library', 'Open a prompt to see the details', 'Copy it or open it in a studio'],
  },
  {
    id: 'apps', name: 'SmartVideo GO AI Apps', category: 'Grow & publish', href: '/studio/apps',
    tagline: 'Ready-made AI apps, launch fast',
    summary: 'A collection of finished AI apps you can preview, organized by category. Search the catalog to find the one that fits your business.',
    steps: ['Browse the application collection', 'Search or filter by category', 'Preview an app before you choose'],
  },
  {
    id: 'smartwarmupai', name: 'SmartWarmupAI', category: 'Grow & publish', href: '/studio/smartwarmupai',
    tagline: 'Warm up inboxes on autopilot',
    summary: 'Keep email deliverability healthy by warming up your mailboxes automatically. See analytics, deliverability and every campaign from one dashboard.',
    steps: ['Open the dashboard', 'Check analytics and deliverability', 'Review your campaigns'],
  },
  {
    id: 'video-outreach', name: 'Video Outreach', category: 'Grow & publish', href: '/studio/video-outreach',
    tagline: 'One video, personalized per person',
    summary: 'Record one video and send it to a whole list, each person getting their own greeting, landing page and link. Add contacts, generate the campaign and share from your own mailbox.',
    steps: ['Record your video', 'Add your contacts', 'Generate the campaign and share'],
  },
  {
    id: 'agentsdr', name: 'SmartAgentSDR', category: 'Grow & publish', href: '/studio/agentsdr',
    tagline: 'An AI sales rep for your pipeline',
    summary: 'One workspace for leads, companies and outreach across email and LinkedIn. AI drafts the replies and you approve them, with every conversation tracked on a pipeline board.',
    steps: ['Browse your leads and companies', 'Run email and LinkedIn campaigns', 'Approve AI replies and track the pipeline'],
  },
  {
    id: 'smartsales', name: 'SmartSales AI', category: 'Grow & publish', href: '/studio/smartsales',
    tagline: 'Rehearse the call, then get graded',
    summary: 'Practise sales calls out loud against an AI customer, then read a scored coaching report. Free Practice runs in your browser at no cost. The Library has 56 sales scenarios, including the SmartVideo Sales Playbook with 14 priced offers, and Academy and Progress help you improve.',
    steps: ['Pick an industry, a customer or a SmartVideo offer, and a difficulty', 'Start the call and talk or type your replies', 'End the call and read your coaching report'],
  },
];

const secondsFor = (id: string): number => (durations as Record<string, number>)[id] ?? 0;

export const STUDIO_DEMOS: readonly StudioDemo[] = DRAFTS.map((d) => ({
  ...d,
  videoSrc: `/demos/${d.id}.mp4`,
  posterSrc: `/demos/${d.id}.jpg`,
  seconds: secondsFor(d.id),
}));

export const formatDemoLength = (seconds: number): string => {
  const s = Math.round(seconds);
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `0:${String(s).padStart(2, '0')}`;
};

/**
 * One video with every studio: a short highlight of each, in four chapters (one per category).
 * Built by video/studio-demos (scripts/build-tour.mjs + the "tour" composition); chapter start times
 * come from the generated studioTour.json so they always match the file.
 */
export const STUDIO_TOUR = {
  videoSrc: '/demos/tour.mp4',
  posterSrc: '/demos/tour.jpg',
  seconds: tourData.seconds,
  studios: tourData.studios,
  chapters: tourData.chapters as readonly { title: string; count: number; startSec: number }[],
} as const;

/**
 * Studio ids the shell and the assistant use -> demo id, where they differ from the demo's own id. (Studios not
 * listed use the same id.) Studios with no short demo, such as Video Outreach, simply return undefined.
 */
const STUDIO_TO_DEMO: Readonly<Record<string, string>> = {};

/** The short demo for the studio the visitor is on (by shell/assistant id), or undefined when it has none. */
export const demoForStudio = (studioId: string | null | undefined): StudioDemo | undefined => {
  if (!studioId) return undefined;
  const id = STUDIO_TO_DEMO[studioId] ?? studioId;
  return STUDIO_DEMOS.find((d) => d.id === id);
};
