// Choices, hover help and shared classes for the AI Micro Drama screen.
// Upstream's own choices (client/components/IdeaForm.js).
export const STYLES = [
  { id: 'Cinematic', label: 'Cinematic', description: 'Epic film quality' },
  { id: 'Realistic', label: 'Realistic', description: 'True-to-life' },
  { id: 'Anime', label: 'Anime', description: 'Japanese animation' },
  { id: 'Fantasy', label: 'Fantasy', description: 'Magical & fantastical' },
  { id: 'Documentary', label: 'Documentary', description: 'Journalistic style' },
];
export const IDEAS = ['A lone astronaut discovers an alien structure on Mars', 'A night-shift nurse finds a letter dated ten years from now', 'Two rival bakers share one oven'];
export const SECTION_LABEL = 'text-[11px] font-semibold text-white/30 uppercase tracking-wider';
export const FIELD = 'w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-white/30 outline-none focus:border-primary/45';
// Hover help for each control.
const TIPS = {
  mode: ['Mode', 'Idea to Video writes the story for you. Script to Video starts from your own scene script.'],
  style: ['Visual style', 'The look used for the characters, frames and clips.'],
  ratio: ['Video shape', '16:9 for widescreen, 9:16 for phones, 1:1 for square.'],
  length: ['Clip length', 'How long each shot lasts. Longer clips are likely to cost more credits.'],
  model: ['Video model', 'Which model animates the frames. Seedance 2 falls back to Kling 2.1 Master if it fails.'],
  ideas: ['Ideas', 'Fills the prompt with an example story idea.'],
  advanced: ['Advanced', 'Shows clip length, video model and extra requirements.'],
  prompt: ['Your story', 'Describe the story, or paste your scene script in Script to Video mode.'],
  title: ['Brief title', 'A short title or concept for your script. Optional.'],
  notes: ['Extra requirements', 'Mood, pacing, colours or character details. Optional.'],
  idea: ['Example idea', 'Puts this idea in the prompt. Nothing is generated until you press a button.'],
  steps: ['Step by step', 'Saves a project you can edit at each stage. Nothing is generated or charged until you say so.'],
};
export const tip = (key) => ({ 'data-help-name': TIPS[key][0], 'data-help-text': TIPS[key][1] });
export const RATIOS = ['16:9', '9:16', '1:1'].map((id) => ({ id, label: id }));
export const LENGTHS = [{ id: 5, label: '5s clips' }, { id: 10, label: '10s clips' }];
export const VIDEO_MODELS = [
  { id: 'seedance', label: 'Seedance 2', description: 'Falls back to Kling 2.1 Master if it fails' },
  { id: 'kling', label: 'Kling 2.1 Master', description: 'Kling only' },
];
// Upstream's own steps and progress ranges (client/components/PipelineProgress.js).
export const STAGES = [['Story', 5, 25], ['Characters', 20, 35], ['Storyboard', 30, 45], ['Portraits', 40, 55], ['Frames', 50, 75], ['Video', 65, 88], ['Done', 88, 100]];
export const MODES = [
  { id: 'idea2video', label: 'Idea to Video', description: 'Writes the story and scenes for you' },
  { id: 'script2video', label: 'Script to Video', description: 'Starts from your own scene script' },
];

// Voices the gateway accepts (apps/microdrama/STUDIO_API.md).
export const VOICES = ['English_expressive_narrator', 'English_radiant_girl', 'English_magnetic_voiced_man', 'English_compelling_lady1',
  'English_Trustworth_Man', 'English_CalmWoman', 'English_Gentle-voiced_man', 'English_Graceful_Lady', 'English_Diligent_Man', 'English_PlayfulGirl'];
export const CARD = 'relative rounded-lg overflow-hidden border border-white/10 bg-[#0a0a0a] shadow-xl flex flex-col';
