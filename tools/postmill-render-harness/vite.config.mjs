// Harness-only config (the repo's vite.config.mjs proxies /api to the paid MuAPI host; this one has no proxy).
// Aliases mirror vitest.config.ts so the real renderer's imports resolve exactly as they do in the tests.
import { defineConfig } from 'vite'
import { resolve } from 'node:path'
const root = resolve(import.meta.dirname, '..', '..')
export default defineConfig({
  root,
  base: '/',
  server: { fs: { strict: false } },
  // Next-style code reads process.env; the browser harness has none (no keys, so nothing paid can be configured).
  define: { 'process.env': '({})' },
  resolve: {
    extensions: ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'],
    alias: [
      { find: /^@vo\/(.*)$/, replacement: `${root}/apps/video-outreach/src/$1` },
      { find: /^@cinegen\/(.*)$/, replacement: `${root}/apps/video-outreach/src/cinegen/$1` },
      { find: /^@\/api\/(.*)$/, replacement: `${root}/src/shared/api/$1` },
      { find: /^@\/components\/(.*)$/, replacement: `${root}/components/$1` },
      { find: /^@\/shared\/(.*)$/, replacement: `${root}/src/shared/$1` },
      { find: /^@\/lib\/(.*)$/, replacement: `${root}/src/lib/$1` },
      { find: /^@\/types\/(.*)$/, replacement: `${root}/src/types/$1` },
      { find: /^@\/stores\/(.*)$/, replacement: `${root}/src/stores/$1` },
      { find: /^@\/apps\/(.*)$/, replacement: `${root}/src/apps/$1` },
      { find: /^@\/app\/(.*)$/, replacement: `${root}/app/$1` },
      { find: /^@\/packages\/studio\/(.*)$/, replacement: `${root}/packages/studio/$1` },
      { find: /^@\/src\/(.*)$/, replacement: `${root}/src/$1` },
      { find: /^@\/(.*)$/, replacement: `${root}/src/$1` },
      { find: /^studio\/(.*)$/, replacement: `${root}/packages/studio/$1` },
      { find: /^workflow-builder\/(.*)$/, replacement: `${root}/packages/workflow-builder/$1` },
      { find: /^ai-agent\/(.*)$/, replacement: `${root}/packages/Open-Poe-AI/packages/agents/$1` },
    ],
  },
})
