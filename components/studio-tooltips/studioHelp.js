// Hover-help copy for the OpenHiggsBolt studios. One flat map: normalized control label -> { name, summary, what?, shortcut? }.
// `summary` shows on hover; `what` appears after the card has been open ~1s. Look entries up through resolveStudioHelp(), so labels
// like "Generate (Ctrl+Enter)", "↻ Regenerate" or "Advanced…" still match. Controls can also opt in with data-help="<key>".
// Labels below are the ones these studios actually render (from packages/studio/src/messages/en and the studio components).

const h = (name, summary, what, shortcut) => ({ name, summary, what, shortcut });

export const STUDIO_HELP = {
  // ── Shared controls ─────────────────────────────────────────────────────────
  'model': h('Model', 'Picks the AI model.', 'Different models trade speed, cost and style. The credit cost updates when you switch.'),
  'aspect ratio': h('Aspect Ratio', 'Frame shape of the result.', '16:9 suits YouTube, 9:16 suits Reels, TikTok and Shorts, and 1:1 suits feed posts.'),
  'resolution': h('Resolution', 'Output sharpness.', 'Higher resolution looks better but costs more credits and takes longer.'),
  'duration': h('Duration', 'Clip length in seconds.', 'Longer clips cost more credits and take longer to generate.'),
  'quality': h('Quality', 'Speed versus detail.', 'Standard is faster and cheaper. High takes longer and renders finer detail.'),
  'seed': h('Seed', 'Fixes the randomness.', 'Reuse a seed to reproduce a result. Leave it blank for a different result each time.'),
  'prompt': h('Prompt', 'Describe what you want.', 'Subject, setting, lighting and style give the best results.'),
  'reference images': h('Reference Images', 'Guide the look with images.', 'Upload images to steer style, character or composition.'),
  'effect': h('Effect', 'Apply a preset look or motion.', 'Pick an effect to apply to the result.'),
  'effect type': h('Effect Type', 'Choose which effect to apply.'),
  'draw': h('Draw', 'Sketch to guide the AI.', 'Draw on the image to show exactly where something should change.'),
  'generate': h('Generate', 'Run the job.', 'The credit cost is shown before you commit.'),
  'download': h('Download', 'Save the result to your device.'),
  'save': h('Save', 'Keep this in your library.'),
  'copy link': h('Copy Link', 'Copy a shareable link.'),
  'undo': h('Undo', 'Step back one change.', undefined, 'Ctrl+Z'),
  'redo': h('Redo', 'Step forward one change.', undefined, 'Ctrl+Shift+Z'),
  'upload files': h('Upload files', 'Add your own images or clips.'),
  'regenerate': h('Regenerate', 'Run it again for a new result.', 'Uses the same prompt and settings.'),

  // ── Image Studio ────────────────────────────────────────────────────────────
  'text to image': h('Text to Image', 'Turn a description into a new image.'),
  'image to image': h('Image to Image', 'Rework an uploaded image.', 'Restyle or change an image while keeping its structure.'),
  'swap face': h('Swap Face', 'Put a chosen face on another image.'),

  // ── Video Studio ────────────────────────────────────────────────────────────
  'text to video': h('Text to Video', 'Describe a scene and get a clip.'),
  'image to video': h('Image to Video', 'Bring a still image to life.'),
  'animate image': h('Animate image', 'Bring a still image to life.'),
  'from prompt': h('From prompt', 'Create the video from a written description.'),
  'video tools': h('Video Tools', 'Post tools for clips you already have.'),
  'start & end frames': h('Start & end frames', 'Set the first and last frame.', 'The AI fills in the motion between them.'),
  'use references': h('Use references', 'Guide style or characters with images.'),
  'edit video': h('Edit video', 'Change a clip with text instructions.'),
  'extend video': h('Extend video', 'Add more seconds to an existing clip.'),
  'transfer motion': h('Transfer motion', 'Copy movement from one video onto your character.'),

  // ── Audio Studio ────────────────────────────────────────────────────────────
  'upload audio track': h('Upload audio track', 'Use your own audio.'),
  'audio model': h('Audio Model', 'Choose the music or voice engine.'),
  'lyrics / prompt': h('Lyrics / Prompt', 'Words to sing, or a style description.'),
  'generate track': h('Generate Track', 'Create the audio.'),
  'play': h('Play', 'Preview the audio.'),
  'mute': h('Mute', 'Silence the preview.'),
  'download audio': h('Download Audio', 'Save the audio file.'),

  // ── AI Clipping ─────────────────────────────────────────────────────────────
  'upload source video': h('Upload source video', 'The long video to pull highlights from.'),
  'max highlights': h('Max Highlights', 'Upper limit of clips to pull out.'),
  'coordinates only': h('Coordinates Only', 'Return timestamps without cutting the video.'),
  'highlights timeline': h('Highlights Timeline', 'Where the highlights occur in the video.'),
  'clips gallery mode': h('Clips Gallery Mode', 'Browse the clips as thumbnails.'),
  'timeline seek mode': h('Timeline Seek Mode', 'Jump through the video on the timeline.'),

  // ── Vibe Motion / Motion Control / Body Swap ────────────────────────────────
  'remix': h('Remix', 'Make a variation of the source clip.'),
  'cancel edit mode': h('Cancel Edit Mode', 'Leave editing without changes.'),
  'reference video': h('Reference Video', 'The movement to copy.'),
  'character image': h('Character Image', 'Who performs the movement.'),
  'motion transfer': h('Motion Transfer', 'Copy the movement onto your character.'),
  'objects swap': h('Objects Swap', 'Swap objects in the video.'),
  'high bitrate': h('High Bitrate', 'Larger file, cleaner picture.'),
  'generate audio': h('Generate Audio', 'Add matching sound.'),
  'generate motion': h('Generate Motion', 'Create the motion video.'),
  'orientation': h('Orientation', 'Match the camera direction of the source.'),
  'swap body': h('Swap Body', 'Replace the person in the video.'),

  // ── Lip Sync ────────────────────────────────────────────────────────────────
  'portrait image': h('Portrait Image', 'The still photo to make talk.'),
  'sync lip': h('Sync Lip', 'Run the lip sync.'),

  // ── Cinema Studio ───────────────────────────────────────────────────────────
  'camera': h('Camera', 'The camera body that sets the look.', 'Sensor and grain character.'),
  'lens': h('Lens', 'Lens character.', 'Wide, anamorphic and more.'),
  'focal length': h('Focal length', 'Wider shows more.', 'Longer focal lengths compress the scene and isolate the subject.'),
  'aperture': h('Aperture', 'Depth of field.', 'A low f-number gives a blurrier background.'),
  'reference': h('Reference', 'Match the framing or look of an image.'),
  'shoot': h('Shoot', 'Generate the shot.'),
  'copy prompt': h('Copy prompt', 'Copy the final prompt text.'),
  'fullscreen preview': h('Fullscreen Preview', 'View the result full size.'),

  // ── Zack D Studio ───────────────────────────────────────────────────────────
  'final cut': h('Final cut', 'Assemble the finished video.'),
  'keep clip audio': h('Keep clip audio', 'Preserve the original sound.'),
  'download video': h('Download video', 'Save the finished video.'),
  'captions (.srt)': h('Captions (.srt)', 'Export a subtitle file.'),
  'burn captions': h('Burn captions', 'Permanently embed the subtitles in the video.'),

  // ── Marketing Studio ────────────────────────────────────────────────────────
  'video format presets': h('Video Format Presets', 'Ready-made video setups.'),
  'avatar presets': h('Avatar Presets', 'Ready-made presenter setups.'),
  'select avatar': h('Select Avatar', 'Pick the presenter.'),
  'launch': h('Launch', 'Create the ad.'),

  // ── Layers Studio ───────────────────────────────────────────────────────────
  'layer decomposition': h('Layer Decomposition', 'Split an image into editable layers.'),
  'upscale': h('Upscale', 'Increase resolution and detail.'),
  'color grading': h('Color Grading', 'Adjust the color and mood.'),
  'remove background': h('Remove Background', 'Cut the subject out on a transparent background.'),
  'expand image': h('Expand Image', 'Grow the canvas.', 'The new area is filled to match the original.'),
  'edit text': h('Edit text', 'Change text inside the image.'),
  'enhancer': h('Enhancer', 'Sharpen and clean the image.'),
  'relight': h('Relight', 'Change the direction of the light.'),
  'angles': h('Angles', 'Re-view the subject from another angle.'),
  'lasso edit': h('Lasso Edit', 'Draw around an area and edit only that.'),
  'regional edit': h('Regional Edit', 'Select a region and edit only that.'),
  'marker': h('Marker', 'Mark up the image.'),
  'eraser': h('Eraser', 'Erase part of a stroke or mask.'),
  'shapes': h('Shapes', 'Add a shape to the canvas.'),
  'undo stroke': h('Undo Stroke', 'Step back one brush stroke.'),
  'redo stroke': h('Redo Stroke', 'Step forward one brush stroke.'),
  'reset zoom & pan': h('Reset Zoom & Pan', 'Return the canvas to fit the view.'),

  // ── Agents, workflows, apps ─────────────────────────────────────────────────
  'templates': h('Templates', 'Start from a ready-made setup.'),
  'my agents': h('My Agents', 'The agents you created.'),
  'my chats': h('My Chats', 'Your saved conversations.'),
  'create agent': h('Create Agent', 'Make a new agent.'),
  'system prompt': h('System Prompt', 'Standing instructions the agent always follows.'),
  'welcome message': h('Welcome Message', 'The first thing people see in the chat.'),
  'diy app builder': h('DIY App Builder', 'Build your own app.'),
  'apps + training': h('Apps + Training', 'Learn and install apps.'),
  'get all apps': h('Get All Apps', 'Unlock every app.'),
  'try live demo': h('Try Live Demo', 'Preview before you use it.'),

  // ── AI Influencer Studio ────────────────────────────────────────────────────
  'character type': h('Character Type', 'The kind of character to create.'),
  'gender': h('Gender', 'The character\'s gender.'),
  'shuffle': h('Shuffle', 'Randomize the traits for ideas.'),
  'generate character': h('Generate Character', 'Create the character.'),

  // ── Labels as the studios actually render them (from the coverage audit) ────
  'library': h('Saved', 'Your saved uploads and generations.', 'Shared by every studio, so anything you made elsewhere can be reused here.'),
  'saved': h('Saved', 'Your saved uploads and generations.', 'Shared by every studio, so anything you made elsewhere can be reused here.'),
  'add up to 10 images': h('Add images', 'Upload up to 10 reference images.'),
  'recipes': h('Recipes', 'Browse ready-made prompt recipes.'),
  'upload image file': h('Upload image', 'Upload an image file.'),
  'upload audio file': h('Upload audio', 'Upload an audio file.'),
  'upload video file': h('Upload video', 'Choose the video to use.'),
  'upload product': h('Upload Product', 'Add your product image.'),
  'upload avatar': h('Upload Avatar', 'Add the presenter image.'),
  'upload references': h('Upload References', 'Add reference images.'),
  'create workflow': h('Create Workflow', 'Start a new workflow.'),
  'my workflows': h('My Workflows', 'Your saved workflows.'),
  'community': h('Community', 'Browse what the community shared.'),
  'retry': h('Retry', 'Try the failed request again.'),

  'advanced': h('Advanced', 'Extra settings for fine control.', 'The defaults work for most jobs.'),
  'generate thumbnail': h('Generate Thumbnail', 'Create the thumbnail.'),
  'new project': h('New Project', 'Start a new project.'),
  'new page': h('New page', 'Create a new page.'),
  'send message': h('Send message', 'Send your message.'),
  'upload reference media': h('Upload reference media', 'Add reference media to your message.'),
  'write script': h('Write script', 'Write the script for the video.'),
  'generate storyboard': h('Generate Storyboard', 'Create the storyboard from your story.'),
  'brief \u2192 scenes': h('Brief \u2192 scenes', 'Turn your brief into scenes.'),
  'shot editor': h('Shot Editor', 'Edit the individual shots.'),
  'try the demo project': h('Try the demo project', 'Load the demo project.'),
  'newest first': h('Newest first', 'Show the newest prompts first.'),
  'oldest first': h('Oldest first', 'Show the oldest prompts first.'),
  'all categories': h('Categories', 'Filter prompts by category.'),
  'all models': h('Models', 'Filter prompts by model.'),
  'feed': h('Feed', 'Browse the prompt feed.'),
  'video prompts': h('Video Prompts', 'Browse prompts for video.'),
  'academy': h('Academy', 'Open the Academy lessons.'),
  'topic': h('Topic', 'What the video is about.'),
  'look': h('Look', 'Pick the visual style of the video.'),
  'voice': h('Voice', 'Pick the voice for the video.'),

  'reset': h('Reset', 'Set every trait back to its default.'),
  'add image': h('Add image', 'Upload the image to use.'),

  // ── Option lists and card grids (data-help on the list container or on each option) ──
  'category filter': h('Category', 'Show only this kind of item.'),
  'edit tool': h('Tool', 'Open this tool in its own playground.'),
  'layers tool': h('Tool', 'Open this tool.'),
  'builder tab': h('Builder tab', 'Group traits by area.', 'Face, body or style traits.'),
  'trait option': h('Trait', 'Click to choose this trait.'),
  'show more tags': h('Show more', 'Show or hide the rest of the selected tags.'),
  'thumbnail view': h('View', 'Switch between creating, your thumbnails and the community.'),
  'thumbnail mode': h('Mode', 'Switch between generating a new image and editing one.'),
  'thumbnail template': h('Template', 'Start from a template.'),
  'thumbnail style': h('Style', 'Pick the look of the thumbnail.'),
  'thumbnail size': h('Size', 'Pick the thumbnail size, for example YouTube HD.'),
  'vfx effect': h('Effect', 'Pick this effect for your image.'),
  'vfx effect group': h('Effect group', 'Switch between groups of effects.'),

  'batch count': h('Batch count', 'How many images to make at once.', 'From 1 to 4.'),
  'pointer tool': h('Pointer tool', 'Select and move things on the canvas.'),
  'run selection edit': h('Run Selection Edit', 'Apply your edit to the selected area.'),
  'run text edit': h('Run Text Edit', 'Apply the text change.'),
  'enhance image': h('Enhance Image', 'Sharpen and clean the image.'),
  'apply perspective angle': h('Apply Perspective Angle', 'Re-render the image from the new angle.'),
  'back to tools': h('Back to Tools', 'Return to the tools menu.'),
  'close panel': h('Close Panel', 'Close this panel.'),
  'ai enhance prompt': h('AI enhance prompt', 'Let AI expand your prompt.'),
  'image url': h('Image URL', 'Paste a link to the image instead of uploading.'),
  'vfx subject': h('Subject', 'Describe the subject in the image.', 'Optional.'),
  'quick add scene': h('Quick add', 'Type a scene to add it to the storyboard.'),
  'attach image / video / audio': h('Attach', 'Add an image, video or audio file.'),

  // ── Text fields (matched by their placeholder) ──────────────────────────────
  'speech style': h('Speech style', 'Describe how the voice should sound.'),
  'ad script': h('Ad script', 'Write what the presenter says.', 'Use @image1 for the product and @image2 for the avatar.'),
  'highlights prompt': h('Highlights prompt', 'Describe which highlights to extract.'),
  'layers prompt': h('Edit prompt', 'Describe how to edit the image or split it into layers.'),
  'story': h('Story', 'Describe the story beat by beat.', 'One line per scene works best.'),
  'search': h('Search', 'Filter the list by what you type.'),
  'character name': h('Character name', 'Name the character so scenes can refer to it.'),
  'character traits': h('Character traits', 'Short visual details about the character.', 'For example: red coat, scar.'),
  'reference image': h('Reference image', 'Upload an image of the character, or paste a link to one.'),
  'extra details': h('Extra details', 'Add anything else you want in the result.', 'For example: neon cyberpunk lighting, dramatic shadows.'),

  // ── Brand Studio ────────────────────────────────────────────────────────────
  'brand mode': h('Brand', 'Analyze a website into Brand DNA.', 'Paste a URL and Brand Studio extracts colors, fonts, voice and imagery style you can edit and reuse.'),
  'campaign mode': h('Campaign', 'Plan on-brand campaign concepts.', 'Needs a brand. Pick a goal and get four concepts, then generate platform assets.'),
  'photo mode': h('Photo', 'Product photoshoots in your brand style.', 'Place a product photo into 30 studio-grade scenes.'),
  'animate mode': h('Animate', 'Turn a still into a short clip.', 'Pick a campaign asset, photoshoot or image and describe the motion.'),
  'brand picker': h('Brand', 'Choose which brand to work on.', 'Switching brand keeps you in the current mode. "New brand" starts a fresh website analysis.'),
  'brand website url': h('Website URL', 'The site Brand Studio will analyze.', 'Press Enter or Analyze. It reads the page, extracts the Brand DNA and saves it as a new brand.'),
  'analyze brand': h('Analyze', 'Extract Brand DNA from the website.', 'Scrapes the page, analyzes the identity and saves the brand so you can edit it.'),
  'campaign goal': h('Campaign goal', 'What the campaign should achieve.', 'The goal steers the four concepts, for example a launch, a sale or brand awareness.'),
  'creative direction': h('Creative direction', 'Optional notes for the concepts.', 'Tone, themes, offers or anything to avoid. Leave blank to let the Brand DNA lead.'),
  'generate concepts': h('Generate 4 concepts', 'Draft four on-brand campaign ideas.', 'Uses the brand\'s DNA, your goal and your direction.'),
  'campaign concept': h('Concept', 'Choose the idea to build assets from.', 'The selected concept drives the headline, body and call to action of every asset.'),
  'campaign platform': h('Platform', 'Toggle where this campaign will run.', 'Each selected platform gets its own correctly sized asset. Recommended platforms start ticked.'),
  'generate assets': h('Generate assets', 'Create an asset for each selected platform.', 'Open any asset afterwards to edit text, position and image.'),
  'open asset': h('Open asset', 'Edit this campaign asset.', 'Change copy, layout, colors and the background image.'),
  'save brand dna': h('Save Brand DNA', 'Save your edits to this brand.', 'Campaigns and photoshoots use the saved version.'),
  'brand dna field': h('Brand DNA field', 'Part of this brand\'s identity.', 'Edit it to steer every campaign, asset and photoshoot made for the brand.'),
  'brand colors': h('Brand colors', 'The palette used for assets.', 'Pick with the swatch or type a hex value, then add it.'),
  'brand logo url': h('Logo URL', 'Link to the brand logo image.', 'Used on assets when a logo is shown.'),
  'add item': h('Add', 'Add this to the list.', 'You can also press Enter.'),
  'remove item': h('Remove', 'Remove this from the list.'),
  'new campaign': h('New campaign', 'Start a campaign for this brand.'),
  'brand photoshoot': h('Photo Studio', 'Shoot your product in this brand\'s style.'),
  'product photo': h('Product photo', 'Upload the product to place in scenes.', 'PNG, JPG or WebP. A clean, well-lit shot works best.'),
  'product image url': h('Product image URL', 'Paste a link to the product image instead of uploading.'),
  'site image': h('Site image', 'Use an image found on the brand\'s website.', 'Click to use it as the product photo.'),
  'photo category': h('Category', 'The kind of scene to shoot.', 'Each category has five styles.'),
  'photo style': h('Style', 'The look of the photoshoot.', 'Sets lighting, setting and default aspect ratio.'),
  'photo direction': h('Extra direction', 'Optional notes for the shoot.', 'Mention props, colors or mood to add to the chosen style.'),
  'shoot': h('Shoot', 'Generate the photoshoot.', 'Costs MuAPI credit. The result is saved with this brand.'),
  'animate photoshoot': h('Animate', 'Turn this image into a short clip.'),
  'animate source': h('Source', 'What to animate.', 'A campaign asset, a photoshoot or an image you upload or link.'),
  'animate pick': h('Pick source', 'Select this image to animate.'),
  'motion prompt': h('Motion prompt', 'Describe how things should move.', 'For example: slow push-in, product rotates, soft light sweep.'),
  'animate image url': h('Image URL', 'Paste a link to the image to animate.'),
  'animate upload': h('Upload image', 'Upload the image to animate.'),
  'animate run': h('Animate', 'Generate the motion clip.', 'Costs MuAPI credit. Longer, higher resolution clips cost more.'),
  'asset back': h('Back', 'Return to the campaign.'),
  'asset swap': h('Swap image', 'Generate a different background image.', 'Keeps your text and layout.'),
  'asset clean': h('Clean background', 'Regenerate the image without text or clutter.', 'Gives your own text a clean surface.'),
  'asset upload': h('Upload', 'Use your own image as the background.'),
  'asset animate': h('Animate', 'Turn this asset into a short clip.'),
  'asset save': h('Save', 'Save your edits to this asset.'),
  'asset block': h('Text block', 'Choose which text to edit.', 'Headline, body or call to action.'),
  'asset text': h('Text', 'The copy shown in this block.'),
  'asset position': h('Position', 'Where this block sits on the asset.'),
  'asset size': h('Text size', 'How large this block\'s text is.'),
  'asset align': h('Alignment', 'Left, center or right text.'),
  'asset color': h('Colour', 'Pick a colour or type a hex value.'),
  'asset background none': h('No background', 'Remove the box behind this text.'),
  'asset font': h('Font', 'Font family for this block.', 'Any installed or web font name, for example Inter.'),
};

const SHORTCUT = /\s*\((?:ctrl|cmd|alt|shift|⌘|⌥|⇧)[^)]*\)\s*$/i;

/**
 * Normalize a control label into a STUDIO_HELP key: shortcut suffix "(Ctrl+S)", count badge "(18)", and any leading / trailing
 * icon, emoji or punctuation ("↻ Regenerate", "Generate ✨", "Advanced…") are dropped; case is folded.
 */
export function helpKey(label) {
  return String(label || '')
    .replace(/\s+/g, ' ').trim()
    .replace(SHORTCUT, '')
    .replace(/\s*\(\d+\)$/, '')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .toLowerCase();
}

/** Candidate labels derived from a control id: "v-duration-btn" -> ["duration", "v duration", "v duration btn"]. */
export function idLabels(id) {
  const raw = String(id || '').toLowerCase();
  const base = raw.replace(/-(btn|button|toggle|trigger|pill)$/, '');
  if (!base) return [];
  const full = base.replace(/-/g, ' ');
  const bare = base.replace(/^[a-z]{1,3}-/, '').replace(/-/g, ' ');
  return [...new Set([bare, full, raw.replace(/-/g, ' ')])];
}

// Descriptive title/aria sentences the studios use, mapped to the entry they describe.
export const ALIASES = {
  'select model': 'model',
  'choose model': 'model',
  'change aspect ratio': 'aspect ratio',
  'ar': 'aspect ratio',
  'run layer decomposition': 'layer decomposition',
  'apply relight': 'relight',
  'prompt textarea': 'prompt',
  'aspect': 'aspect ratio',
  'aspect_ratio': 'aspect ratio',
  'effects': 'effect',
};

// "Select / Change / Show ..." prefixes and a trailing "options" are dropped, so "Show advanced options" finds "Advanced".
const VERB = /^(?:select|change|choose|pick|show|hide|open|toggle|set)\s+(?:the\s+|a\s+|an\s+|your\s+)?/;

// Buttons that show their current value instead of a name ("16:9", "5s", "480p", "3 Highlights"): matched by shape, not by label.
const VALUE_PATTERNS = [
  [/^\d{1,2}:\d{1,2}$/, 'aspect ratio'],
  [/^\d+(\.\d+)?s$/, 'duration'],
  [/^\d{3,4}p$/, 'resolution'],
  [/^\d(\.\d)?k$/, 'resolution'],
  [/^\d+ highlights?$/, 'max highlights'],
  [/^orientation:/, 'orientation'],
  [/^upload reference video/, 'reference video'],
  [/^upload character (or performer )?image/, 'character image'],
  [/^upload video file/, 'upload video file'],
];

// Text fields that are labelled only by their placeholder, matched by prefix (the text is long and sometimes truncated).
const PLACEHOLDERS = [
  [/^describe the (image|video) you want/, 'prompt'],
  [/^describe your cinema scene/, 'prompt'],
  [/^describe the motion graphic/, 'prompt'],
  [/^optional \u2014 describe/, 'prompt'],
  [/^describe speech style/, 'speech style'],
  [/^describe your ad script/, 'ad script'],
  [/^describe prompt \/ highlights/, 'highlights prompt'],
  [/^describe how to edit image or split layers/, 'layers prompt'],
  [/^describe the story beat by beat/, 'story'],
  [/^optional: describe the subject/, 'vfx subject'],
  [/^a dramatic gaming thumbnail/, 'prompt'],
  [/^quick-add a scene/, 'quick add scene'],
  [/^describe your motion video/, 'prompt'],
  [/^search /, 'search'],
  [/^name \(e\.g\./, 'character name'],
  [/^traits \(/, 'character traits'],
  [/^reference image \(upload or paste/, 'reference image'],
  [/^add extra details/, 'extra details'],
  [/^paste your website url/, 'brand website url'],
  [/^optional creative direction/, 'creative direction'],
  [/^extra direction \(optional\)/, 'photo direction'],
  [/^or paste a product image url/, 'product image url'],
  [/^describe the motion/, 'motion prompt'],
  [/^or paste an image url/, 'animate image url'],
  [/^https:\/\/\u2026\/logo/, 'brand logo url'],
];

const lookup = (key) => STUDIO_HELP[key] || STUDIO_HELP[ALIASES[key]] || null;

/** Help entry for a control label, or null. */
export function resolveStudioHelp(label) {
  const key = helpKey(label);
  const direct = lookup(key);
  if (direct) return direct;
  const shaped = [...VALUE_PATTERNS, ...PLACEHOLDERS].find(([re]) => re.test(key));
  if (shaped) return lookup(shaped[1]);
  const stripped = key.replace(VERB, '').replace(/\s+options?$/, '');
  return stripped !== key ? lookup(stripped) : null;
}
