import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer('angle');
Config.setConcurrency(2);

// Use the pre-installed headless shell when present (no browser download needed).
import fs from 'node:fs';
if (fs.existsSync('/opt/pw-browsers/chromium_headless_shell')) {
  Config.setBrowserExecutable('/opt/pw-browsers/chromium_headless_shell');
}
