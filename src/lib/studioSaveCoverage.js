// Where each studio tab's finished results go. tests/studioSaveCoverage.vitest.test.ts fails when a tab in
// components/StandaloneShell.js TABS is not accounted for, so a new studio has to say where its results are kept.
//
// 1. Tabs in PERSISTENT_STUDIO_TABS report through the shell's onGenerationComplete, which calls
//    saveCompletedToAccount (the Library tab lists them).
// 2. Other tabs save to the Library themselves (SAVES_TO_LIBRARY: the file that calls saveCompletedToAccount) or keep
//    their results in storage of their own (SAVES_ELSEWHERE).
// The Library itself is not a tab: it is a view opened from a header button in the shell (/studio/library).
// 3. Tabs that make no image, video or audio file are listed in NO_MEDIA_OUTPUT.

export const SAVES_TO_LIBRARY = {
  'muapi-studio': 'src/apps/go-ai-studio/GoAiStudio.tsx',
  'vfx-studio': 'src/apps/vfx-studio/pages/VFXGenerate.tsx',
  'thumbnail-studio': 'src/apps/thumbnail-studio/ThumbnailStudio.tsx',
  'design-agent': 'src/apps/design-agent/DesignAgent.tsx',
};

export const SAVES_ELSEWHERE = {
  'motion-director': 'its own project library (motion-director LibraryPanel); renders are exported in the browser, so there is no link to list',
  'video-outreach': 'public.smartvideo_generations through apps/video-outreach/src/lib/generationHistory.js',
  storyboard: 'public.smartvideo_generations through apps/video-outreach/src/lib/generationHistory.js (the studio runs in the video-outreach bundle)',
};

export const NO_MEDIA_OUTPUT = {
  'brand-studio': 'a Brand DNA, kept in the brand tables',
  'go-ai-viral': 'a feed of prompts that opens the other studios',
  smartwarmupai: 'email accounts and campaigns',
  smartchat: 'edit projects, kept by the SmartChat editor itself (its own project store), not as media links',
  agentsdr: 'leads and outreach',
  smartsocial: 'posts and a calendar kept in the SmartSocial workspace',
  smartreports: 'audit and market reports, kept in the SmartReports service; its PDF, Word, PowerPoint and Excel files are downloads, not media links',
  smartsales: 'practice sessions, scores and recordings, kept in the customer\'s own browser (IndexedDB), not as media links',
  apps: 'the reseller program and app listings',
  'smartdownloader': 'downloads to the user\'s own device',
};
