import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer('angle');
Config.setConcurrency(2);
// Many OffthreadVideo segments per promo: keep the decoded-frame cache small so the compositor isn't OOM-killed.
Config.setOffthreadVideoCacheSizeInBytes(400 * 1024 * 1024);

// Use the pre-installed headless shell when present (no browser download needed).
import fs from 'node:fs';
if (fs.existsSync('/opt/pw-browsers/chromium_headless_shell')) {
  Config.setBrowserExecutable('/opt/pw-browsers/chromium_headless_shell');
}
