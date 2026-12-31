// The public /outcomes page: pick a goal, see the studios for it, open each studio's guide or demo.
// Same design as the studio guide and demo pages; pure string functions, shared by the Next.js page and the tests.
import { esc, img, topBar, footer } from './renderGuide.js';
import { demoHref, demoLength, GUIDE_ID_FOR_DEMO } from './demoPages.js';
import { SITE_NAME, SITE_ORIGIN } from './studioGuides.core.js';
import { TAB_LABELS, TAB_DESCRIPTIONS } from '../../components/studioMenuGroups.js';

// Studio ids are the shell's tab ids. Every id in TAB_LABELS sits under at least one goal (checked by a test).
export const STUDIO_GOALS = [
  { id: 'product-video', title: 'Sell a product with video', promise: 'Ads, brand campaigns and product films from your own product shots.',
    studios: ['marketing', 'brand-studio', 'motion-director'] },
  { id: 'ai-character', title: 'Create a character that can talk and move', promise: 'Design a face once, then give it a voice and a performance.',
    studios: ['ai-influencer', 'image', 'lipsync', 'recast', 'motion-control'] },
  { id: 'direct-film', title: 'Direct a film from an idea', promise: 'Plan the scenes, set the camera, add effects and sound.',
    studios: ['storyboard', 'cinema', 'video', 'vfx-studio', 'microdrama', 'audio'] },
  { id: 'story-video', title: 'Turn a topic or story into a finished video', promise: 'Explainers, short dramas and product films built step by step, with you in charge of the script.',
    studios: ['zackd', 'microdrama', 'motion-director'] },
  { id: 'get-watched', title: 'Make content people watch', promise: 'Start from proven prompts, explain one idea well and earn the click.',
    studios: ['go-ai-viral', 'zackd', 'thumbnail-studio', 'smartsocial'] },
  { id: 'edit-repurpose', title: 'Edit and repurpose what you have', promise: 'Bring footage in, cut it into clips and clean up every frame.',
    studios: ['smartdownloader', 'clipping', 'smartchat', 'edit', 'layers'] },
  { id: 'fix-upscale', title: 'Fix, clean up and upscale', promise: 'Remove objects, backgrounds and watermarks, and make pictures bigger.',
    studios: ['edit', 'layers', 'image'] },
  { id: 'voice-personal', title: 'Talk to camera, at scale', promise: 'Lip sync, voiceover and a personal video for each contact.',
    studios: ['video-outreach', 'audio', 'lipsync'] },
  { id: 'outreach', title: 'Find leads and automate outreach', promise: 'Find local prospects, research them, and reach them with video and sequences.',
    studios: ['smartreports', 'agentsdr', 'video-outreach', 'smartwarmupai'] },
  { id: 'close-clients', title: 'Close clients', promise: 'Audit a prospect, show them what to fix, rehearse the call and follow up.',
    studios: ['smartreports', 'smartsales', 'video-outreach'] },
  { id: 'automate', title: 'Put the work on repeat', promise: 'Turn a process into an agent or a workflow, or reach for any model.',
    studios: ['design-agent', 'workflows', 'agents', 'muapi-studio', 'apps'] },
];

// Old anchors kept so earlier links still land on the right section.
const OLD_ANCHORS = { outreach: 'win-clients' };

// Why each outcome is reachable. Every line is checked against the guide data in src/data/askKb and docs/features: keep it that way.
// A step is [apps, what it does, what you carry to the next step]. Say when the person moves files; never imply an automatic handoff.
// Apps are studio tab ids, or one of the EXTRA_APPS windows that open from inside a studio.
export const EXTRA_APPS = { 'video-pages': 'Video Pages', 'social-publishing': 'Publish to social', recipes: 'Recipes' };

export const OUTCOME_PATHS = {
  'product-video': {
    steps: [
      [['brand-studio'], 'Reads your website into an editable brand profile, then drafts campaign concepts and platform creatives.', 'Creatives and product images. Download the ones you want, or pick them later from your saved library.'],
      [['marketing'], 'Turns a product photo and your ad script into a short video ad, with an optional avatar.', 'A finished ad clip. You upload or pick the product image yourself; the brand profile is not filled in for you.'],
      [['motion-director'], 'Plans a storyboard with you for a longer product film, using your site’s real pages if you give the link.', 'An editable film you render to MP4 in your browser.'],
      [['social-publishing'], 'Writes the post and publishes the image or video to the accounts you connect.', 'Live posts with a status for each account.'],
    ],
    need: ['A SmartVideo account with SmartVideo GO access', 'Your own MuAPI key and credit for generating', 'Your own OpenAI key for Motion Director’s AI planning and for AI post writing', 'A website address, a product photo and an ad script', 'Connected social accounts, only if you publish from here'],
    get: ['A brand profile and campaign creatives', 'Video ad files', 'A product film as MP4, plus its project file', 'Posts on your own accounts'],
    limits: ['It will not promise that an ad sells, converts or gets views.', 'Generating spends your MuAPI credit, and results can need several tries.', 'Films are 5 to 90 seconds and Motion Director projects are saved in this browser.', 'Posts go out immediately; there is no scheduling.'],
  },
  'ai-character': {
    steps: [
      [['ai-influencer', 'image'], 'Design a face by clicking attributes in AI Influencer Studio, or generate and rework pictures in Image Studio.', 'A portrait. Download it, or pick it from your saved library in the next studio.'],
      [['lipsync'], 'Makes the portrait, or an existing video, speak an audio file you supply.', 'A talking video. It does not write or record the words: bring the audio yourself (Audio Studio can generate speech).'],
      [['motion-control'], 'Rebuilds a reference video with your character while keeping the original movement.', 'A performance clip. You upload the reference video and the character image.'],
      [['recast'], 'Swaps your character into another performance.', 'A body swap video you can download or post.'],
    ],
    need: ['A SmartVideo account and your own MuAPI key with credit', 'An audio file for lip sync (under 10MB)', 'A reference or source video you have the right to use', 'Permission from anyone whose face or voice you use'],
    get: ['Portrait images', 'Talking videos', 'Motion-transfer and body-swap videos'],
    limits: ['The same face is not guaranteed to look identical from one generation to the next.', 'Upload sizes and clip lengths are limited and depend on the model.', 'It does not decide what is allowed: disclosure rules and likeness rights are your responsibility.'],
  },
  'direct-film': {
    steps: [
      [['storyboard'], 'Turns your description into 3 to 12 shots with a drawn frame for each, which you can edit.', 'Shots. “▶ Animate” opens a frame in Video Studio and “Send to video studio” sends the board to Cinema Studio.'],
      [['cinema', 'video'], 'Cinema Studio shoots cinematic stills with a chosen camera and lens; Video Studio animates a prompt, image or frame into a clip.', 'Short clips, one per Generate. Cinema Studio makes images only.'],
      [['vfx-studio'], 'Adds a camera move or effect to a single image. Storyboard can send its prompt here with “Send to”.', 'Effect clips of 5 or 10 seconds.'],
      [['audio'], 'Generates music, sound effects or speech.', 'Audio files you save and add to your edit yourself.'],
      [['microdrama'], 'The shorter route: give it a story idea or script and it generates the clips and joins them into one short drama.', 'A finished video, plus subtitles if you go step by step.'],
    ],
    need: ['A SmartVideo account and your own MuAPI key with credit', 'An OpenAI key for a custom storyboard plan (without it you get a generic template)', 'A story idea, and your own editor to assemble the separate clips'],
    get: ['A storyboard with PDF, CSV and JSON exports', 'Stills, clips and effect shots', 'Audio tracks', 'A joined short drama from AI Micro Drama'],
    limits: ['Apart from AI Micro Drama, nothing here joins your clips and audio into one finished film.', 'Characters and settings can drift between shots.', 'Video generation spends credit, and some screens show no cost estimate.'],
  },
  'story-video': {
    steps: [
      [['zackd'], 'For explainers: type a topic, edit and approve the script, then make character sheets, keyframes and clips, with optional voice and music.', 'A 9:16 video assembled in your browser, with a caption file.'],
      [['microdrama'], 'For short drama: paste an idea or your own script and make it in one click, or step by step with editing at each stage.', 'A finished video, plus subtitles if you go step by step.'],
      [['motion-director'], 'For product films: describe the film and give your site link, then approve the storyboard it proposes.', 'An editable film you render to MP4.'],
    ],
    need: ['A topic, script or website address', 'A SmartVideo account and your own MuAPI key with credit', 'Your own OpenAI key for Motion Director’s AI planning', 'SmartVideo GO access for Motion Director'],
    get: ['A finished MP4', 'Captions or subtitles from Zack D and step-by-step Micro Drama', 'An editable film project from Motion Director'],
    limits: ['Each route is separate: a script in one does not move to another.', 'Zack D’s starter script is a fixed skeleton you rewrite, and its video is 9:16 only.', 'One-click dramas cannot be edited, and clips are 5 or 10 seconds.'],
  },
  'get-watched': {
    steps: [
      [['go-ai-viral', 'recipes'], 'Browse viral prompts in GO-Viral, or ready-made starting points in Recipes.', 'A prompt. “Open in…” or “Open in Studio” pre-fills a studio; you still generate there.'],
      [['zackd'], 'Turns one curiosity question into a vertical explainer: you edit the script, then it makes images, clips and optional voice.', 'A 9:16 video and caption file.'],
      [['thumbnail-studio'], 'Makes YouTube-style thumbnails from a description, in several sizes and styles.', 'Image files. You choose the one that matches your video.'],
      [['social-publishing'], 'Writes the title and text and publishes to your connected accounts.', 'Posts with a status for each account.'],
      [['smartsocial'], 'Plan, design and approve posts in SmartSocial, and keep them on a calendar.', 'Scheduled posts and a calendar you can review.'],
    ],
    need: ['A SmartVideo account and your own MuAPI key with credit', 'GO-Viral, which is sold separately, for its feed', 'An OpenAI key for AI post writing', 'Connected social accounts to publish'],
    get: ['Copied or pre-filled prompts', 'A vertical explainer video with captions', 'Thumbnail images', 'Published posts'],
    limits: ['It will not promise views, followers, clicks or income.', 'A prompt that did well for someone else may not do well for you.', 'The Zack D starter script is a fixed skeleton you need to rewrite, and the video is 9:16 only.'],
  },
  'edit-repurpose': {
    steps: [
      [['smartdownloader'], 'Brings in video or audio from a link you have permission to use.', 'An MP4 or MP3. Click “Add to Library” so other studios can pick it.'],
      [['clipping'], 'Finds highlights in a long video and cuts them in the shape you choose.', 'Short clips. Each clip can be opened in Caption Studio.'],
      [['smartchat'], 'Edit by describing the change in chat, then fine-tune on a timeline. It only works once the editor is hosted for this site.', 'An exported video. You bring your files into it yourself.'],
      [['edit', 'layers'], 'Edit Studio has single-purpose tools for images, video and audio; Layers Studio splits and retouches pictures.', 'Cleaned-up files to download.'],
      [['social-publishing'], 'Publishes a finished result to your connected accounts.', 'Posts with a status for each account.'],
    ],
    need: ['Footage you own or have permission to use', 'A SmartVideo account and your own MuAPI key with credit', 'Connected social accounts to publish'],
    get: ['Downloaded source files', 'Short clips and captions', 'Edited images, video and audio files', 'Separated PNG layers'],
    limits: ['Private, paid or protected links, playlists and live streams cannot be downloaded.', 'Clipping uploads are limited to 50 MB, and its choice of highlights needs your review.', 'SmartChat may show “not available yet”.'],
  },
  'fix-upscale': {
    steps: [
      [['edit'], 'Pick a single-purpose tool, such as Remove Object, Background Remover or Colorize, and upload your picture.', 'A result to download. “Use as input” chains it into the next tool.'],
      [['edit', 'layers'], 'Make a picture bigger with Image Upscale in Edit Studio, or upscale, expand and relight it in Layers Studio.', 'A larger or retouched image. You upload or pick it in Layers yourself.'],
      [['edit'], 'For video, the Watermark Remover card takes off watermarks, logos, captions and unwanted text.', 'A processed video to download.'],
      [['image'], 'If a picture needs more than a repair, rework it from a prompt with the original as a reference.', 'New versions to compare with the original.'],
    ],
    need: ['The original file (images up to 10MB and videos up to 50MB in Edit Studio)', 'A SmartVideo account and your own MuAPI key with credit', 'The right to edit the file and to remove any mark on it'],
    get: ['Cleaned-up images', 'Upscaled images', 'Processed video files'],
    limits: ['AI fills in detail by guessing; it cannot recover what was never captured.', 'The upscale tools here are for still images.', 'Layers Studio has no undo for AI results, so keep your original.'],
  },
  'voice-personal': {
    steps: [
      [['video-outreach'], 'Record yourself on camera or screen, or upload a video. This is the one video everyone gets.', 'Your base video, inside the same studio.'],
      [['video-outreach'], 'Clone your own voice or pick a stock voice, write a greeting such as “Hi {{firstname}}!” and add contacts.', 'A voiced greeting and a personal link for each contact.'],
      [['audio', 'lipsync'], 'For other clips: generate speech in Audio Studio, then make a portrait or video speak it in Lip Sync.', 'A talking video. You download the audio and upload or pick it yourself.'],
      [['video-pages'], 'Put a video on a landing page with personal links and a lead form.', 'A published page and links you send yourself.'],
    ],
    need: ['A recording with at least 10 seconds of speech to clone your voice', 'Video Outreach, which is sold separately', 'Your own MuAPI key with credit', 'A contact list you are allowed to email'],
    get: ['A recorded video', 'Personal links, thumbnails and email drafts per contact', 'Talking videos', 'Views and clicks to follow up on'],
    limits: ['The greeting is personal; the rest of the recording is the same for everyone.', 'Nothing is sent for you, and a campaign holds up to 500 contacts.', 'Only clone a voice or lip sync a face with that person’s consent.'],
  },
  outreach: {
    steps: [
      [['smartreports'], 'Market scan takes a town and a kind of business and lists local competitors and prospects. A free audit researches one website.', 'A prospect list and report files.'],
      [['agentsdr'], 'Holds leads you type in or import from CSV or XLSX, and drafts email and LinkedIn outreach for your approval.', 'Sequences and replies. You import the prospect list yourself.'],
      [['video-outreach'], 'Finds businesses with Lead Finder or takes your CSV, then makes a personal video link and email draft for each.', 'Drafts you send from your own mailbox.'],
      [['smartwarmupai'], 'A demo-data dashboard showing mailbox warmup and campaigns. It saves nothing to a real account and sends no email.', 'A look at how warmup works, not warmed mailboxes.'],
    ],
    need: ['SmartVideo full access for SmartReports', 'SmartAgentSDR and Video Outreach, each sold separately', 'Your own OpenRouter and data-provider keys for SmartAgentSDR', 'Your own mailbox and contacts you are allowed to email'],
    get: ['A prospect list', 'Personal video links and email drafts', 'Lead and conversation records'],
    limits: ['Public lead data is incomplete and may not include an email address.', 'These studios do not sync a lead list with each other; you export and import it.', 'It will not promise replies or meetings, and anti-spam and privacy law is your responsibility.'],
  },
  'close-clients': {
    steps: [
      [['smartreports'], 'Run the free audit on the prospect’s website, check the findings, then download the reports and edit the sales proposal.', 'A proposal and reports to show. It can add the business to your Video Outreach draft if the site publishes an email.'],
      [['smartsales'], 'Rehearse the call with AI customers and read your score.', 'A better-rehearsed pitch.'],
      [['video-outreach', 'video-pages'], 'Send a personal video or a page about the findings, then see who opened and watched.', 'A record of engagement to guide your follow-up. You write and send it yourself.'],
    ],
    need: ['The prospect’s website', 'SmartVideo full access for SmartReports', 'Video Outreach, sold separately', 'Your own OpenAI key for written summaries and Advanced AI calls'],
    get: ['Audit reports and an editable proposal', 'Coaching scores', 'Personal video links and viewing records'],
    limits: ['An audit is a snapshot and has no private analytics or Google reviews; read it before sending.', 'Practice scores do not predict a real call.', 'Nothing here closes a deal for you or promises income.'],
  },
  automate: {
    steps: [
      [['muapi-studio'], 'Try models from the catalog and compare what they make and cost before building on one.', 'A model and prompt you are happy with, which you note down yourself.'],
      [['design-agent'], 'Chat to plan a job, approve the plan, and it generates the assets.', 'Downloadable images, video and audio.'],
      [['workflows'], 'Saves a chain of generation steps with its inputs, so you can run it again with new values.', 'A reusable recipe and its outputs.'],
      [['agents'], 'Creates specialist chat assistants from your own instructions.', 'An agent you can come back to. It chats; it does not run your workflows on a schedule.'],
      [['apps'], 'Catalog of ready-made AI apps with demos, source links and reseller packages.', 'Links you use to deploy or sell an app yourself.'],
    ],
    need: ['A SmartVideo account with SmartVideo GO access', 'Your own MuAPI key and credit', 'A process you already know works by hand', 'A reseller package only if you want to buy the apps or training'],
    get: ['Generated assets', 'Saved workflows and agents', 'Demo, source and deployment links'],
    limits: ['Plan to start each run yourself: these studios\' guides describe no scheduler.', 'Run costs depend on the models and are charged to your MuAPI account.', 'Buying an app package does not guarantee customers or revenue.'],
  },
};

// A studio with no screenshot of its own yet shows the Video Studio one.
const FALLBACK_IMAGE = '/studio-guides/shots/video.jpg';

/** The studio's own demo, not a side demo filed under it. */
const demoFor = (demos, id) => demos.find((d) => (GUIDE_ID_FOR_DEMO[d.id] || d.id) === id && d.id !== 'caption-studio' && d.id !== 'personalization');

/** One tile per studio: the guide if it has one, else its demo page, else the studio itself (sign-in). */
export function outcomeTiles(guides, demos) {
  return Object.fromEntries(Object.entries(TAB_LABELS).map(([id, name]) => {
    const guide = guides.find((g) => g.studioId === id);
    const demo = demoFor(demos, id);
    const guideHref = guide ? `/studios/${encodeURIComponent(guide.slug)}/` : '';
    // /banner.png is the guides' generic last-resort image, not a picture of the studio, so it is not used here.
    const own = guide && guide.thumbnail !== '/banner.png' ? guide.thumbnail : '';
    return [id, {
      id, name,
      description: TAB_DESCRIPTIONS[id],
      image: own || demo?.posterSrc || FALLBACK_IMAGE,
      href: guideHref || (demo ? demoHref(demo.id) : `/studio/${id}`),
      action: guide ? 'Read the guide' : demo ? 'Watch the demo' : 'Open the studio',
      demoHref: guide && demo ? demoHref(demo.id) : '',
      seconds: demo?.seconds || 0,
    }];
  }));
}

const tile = (t) => `<div class="sg-tile"><a href="${esc(t.href)}" style="display:block;text-decoration:none">${img(t.image, `${t.name} screenshot`)}<div><strong>${esc(t.name)}</strong><p>${esc(t.description)}</p><span class="count">${t.action} →</span></div></a>${t.demoHref ? `<div style="padding-top:0"><a class="count" href="${esc(t.demoHref)}" aria-label="Watch the ${esc(t.name)} demo" style="margin:0">▶ Watch ${demoLength(t.seconds)} demo</a></div>` : ''}</div>`;

const list = (title, items) => `<div class="sg-card"><h3>${title}</h3><ul class="sg-ul">${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`;

/** Name, public page and demo video (if it has one) of each app a step can use. */
export function stepApps(tiles, guides, demos = []) {
  const watch = (id) => {
    const demo = demoFor(demos, id);
    return demo?.seconds ? { href: `${demoHref(demo.id)}#demo-video`, length: demoLength(demo.seconds) } : null;
  };
  const extras = Object.entries(EXTRA_APPS).map(([id, name]) => [id, { name, href: `/studios/${encodeURIComponent(guides.find((g) => g.studioId === id).slug)}/` }]);
  return Object.fromEntries([...Object.entries(tiles), ...extras].map(([id, app]) => [id, { ...app, watch: watch(id) }]));
}

// One watch button per app in the step that has a demo video.
function watchLinks(ids, apps) {
  const links = ids.filter((id) => apps[id].watch).map((id) => `<a data-watch href="${esc(apps[id].watch.href)}" aria-label="Watch the ${esc(apps[id].name)} demo, ${apps[id].watch.length}" style="display:inline-block;margin:6px 6px 0 0;padding:1px 10px;border:1px solid var(--line);border-radius:999px;color:var(--accent);font-size:13px;font-weight:700;text-decoration:none">▶ Watch ${ids.length > 1 ? `${esc(apps[id].name)} · ` : ''}${apps[id].watch.length}</a>`).join('');
  return links ? `<br>${links}` : '';
}

function path(p, apps) {
  const names = (ids) => ids.map((id) => `<a href="${esc(apps[id].href)}" style="color:var(--accent)">${esc(apps[id].name)}</a>`).join(' + ');
  const steps = p.steps.map(([ids, does, hands]) => `<li><strong>${names(ids)}</strong><br>${esc(does)}<br><span style="color:var(--mute)">You get: ${esc(hands)}</span>${watchLinks(ids, apps)}</li>`).join('');
  return `<h3>How you get there</h3><ol class="sg-steps">${steps}</ol>
    <div class="sg-grid" style="margin:16px 0 28px">${list('What you need', p.need)}${list('What you walk away with', p.get)}${list("What it won't do", p.limits)}</div>`;
}

export function renderOutcomesHtml(tiles, guideCount, guideGroups = [], guides = [], demos = []) {
  const apps = stepApps(tiles, guides, demos);
  return `<div class="sg" data-guide="outcomes">${topBar()}<main class="sg-wrap">
  <nav class="sg-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span aria-current="page">Outcomes</span></nav>
  <section class="sg-hero" style="grid-template-columns:1fr"><div>
    <span class="sg-eyebrow">Outcomes</span>
    <h1>Pick your outcome. <em>See how you get there.</em></h1>
    <p class="sg-lead">Start from what you want to get done, see the steps that get you there, what you need, what you walk away with and what it will not do.</p>
    <div class="sg-cta"><a class="sg-btn primary" href="/studios/">Browse all studio guides</a><a class="sg-btn ghost" href="/demos/">Watch studio demos</a></div>
  </div></section>
  <nav class="sg-toc" aria-label="Outcomes"><strong>Outcomes</strong><ul>${STUDIO_GOALS.map((x) => `<li><a href="#${x.id}">${esc(x.title)}</a></li>`).join('')}</ul></nav>
  ${STUDIO_GOALS.map((x) => `${OLD_ANCHORS[x.id] ? `<span id="${OLD_ANCHORS[x.id]}"></span>` : ''}<section class="sg-cat" id="${x.id}" aria-labelledby="${x.id}-h"><h2 id="${x.id}-h">${esc(x.title)}</h2><p class="sg-sub">${esc(x.promise)}</p>
    ${path(OUTCOME_PATHS[x.id], apps)}<h3>Studios for this outcome</h3><div class="sg-rel">${x.studios.map((id) => tile(tiles[id])).join('')}</div></section>`).join('')}
  </main>${footer(guideCount, guideGroups)}</div>`;
}

export function outcomesHead(tiles, origin = SITE_ORIGIN) {
  const url = `${origin}/outcomes/`;
  const listed = [...new Set(STUDIO_GOALS.flatMap((x) => x.studios))].map((id) => tiles[id]);
  return {
    title: `Pick your outcome: find the right AI studio | ${SITE_NAME}`,
    description: `Pick what you want to get done, such as selling a product with video, directing a film or finding clients, and open the right ${SITE_NAME} studio.`,
    canonical: url,
    image: `${origin}${FALLBACK_IMAGE}`,
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Pick your outcome', url,
        mainEntity: { '@type': 'ItemList', itemListElement: listed.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: `${origin}${t.href}` })) } },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: 'Outcomes', item: url }] },
    ],
  };
}
