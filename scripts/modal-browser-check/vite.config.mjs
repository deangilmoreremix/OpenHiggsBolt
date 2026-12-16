import { fileURLToPath } from 'node:url'
const R = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '')
const S = fileURLToPath(new URL('./shims.tsx', import.meta.url))
// Shims first (first match wins), then the same aliases vitest.config.ts and the export harness use.
export default { root: fileURLToPath(new URL('.', import.meta.url)), esbuild: { jsx: 'automatic' }, resolve: { extensions: ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'], alias: [
  { find: /^next\/navigation$/, replacement: S }, { find: /^@\/components\/SocialPublishProvider$/, replacement: S }, { find: /^@\/lib\/authConfig$/, replacement: S }, { find: /^studio\/src\/muapi$/, replacement: S },
  // kokoro.worker.js names the nested npm layout (kokoro-js/node_modules/...); under pnpm the same file is the hoisted package's.
  { find: /^(?:\.\.\/)+node_modules\/kokoro-js\/node_modules\/@huggingface\/transformers\/(.*)$/, replacement: `${R}/node_modules/@huggingface/transformers/$1` },
  { find: /^@vo\/(.*)$/, replacement: `${R}/apps/video-outreach/src/$1` }, { find: /^@cinegen\/(.*)$/, replacement: `${R}/apps/video-outreach/src/cinegen/$1` },
  { find: /^@\/api\/(.*)$/, replacement: `${R}/src/shared/api/$1` }, { find: /^@\/components\/(.*)$/, replacement: `${R}/components/$1` },
  { find: /^@\/shared\/(.*)$/, replacement: `${R}/src/shared/$1` }, { find: /^@\/lib\/(.*)$/, replacement: `${R}/src/lib/$1` },
  { find: /^@\/types\/(.*)$/, replacement: `${R}/src/types/$1` }, { find: /^@\/stores\/(.*)$/, replacement: `${R}/src/stores/$1` },
  { find: /^@\/apps\/(.*)$/, replacement: `${R}/src/apps/$1` }, { find: /^@\/app\/(.*)$/, replacement: `${R}/app/$1` },
  { find: /^@\/packages\/studio\/(.*)$/, replacement: `${R}/packages/studio/$1` }, { find: /^@\/src\/(.*)$/, replacement: `${R}/src/$1` }, { find: /^@\/(.*)$/, replacement: `${R}/src/$1` },
  { find: /^studio\/(.*)$/, replacement: `${R}/packages/studio/$1` }, { find: /^workflow-builder\/(.*)$/, replacement: `${R}/packages/workflow-builder/$1` },
  { find: /^ai-agent\/(.*)$/, replacement: `${R}/packages/Open-Poe-AI/packages/agents/$1` },
] }, worker: { format: 'es' }, server: { fs: { strict: false } }, define: { 'process.env': {} }, build: { chunkSizeWarningLimit: 99999, outDir: 'dist', emptyOutDir: true, minify: false } }
