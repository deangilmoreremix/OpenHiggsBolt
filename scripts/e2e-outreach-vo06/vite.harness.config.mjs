// Builds export-harness.html (test tooling) with the studio's own aliases and plugins. Output: $HARNESS_OUT (default /tmp/claude-0/vo06c/h).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import studio from '../../apps/video-outreach/vite.config.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
export default {
  ...studio,
  root: here,
  base: './',
  build: { ...studio.build, outDir: process.env.HARNESS_OUT || '/tmp/claude-0/vo06c/h', emptyOutDir: true, rollupOptions: { ...studio.build.rollupOptions, input: { harness: path.resolve(here, 'export-harness.html') } } },
};
