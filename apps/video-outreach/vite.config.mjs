import { defineConfig } from 'vite';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = (...names) => { for (const n of names) if (process.env[n]) return process.env[n]; return ''; };

// Builds the remix-new-editor Video Outreach studio as a self-contained browser bundle (public/video-outreach-app/),
// mounted by src/apps/video-outreach/VideoOutreachStudio.tsx. Run: npm run build:video-outreach
// The remix studio is lime (#d9ff00); OpenHiggsBolt is cyan. Recolour at build time so the copied sources stay diffable.
const RECOLOUR = [
  [/#d9ff00/gi, '#22d3ee'], [/#c4e600/gi, '#06b6d4'], [/#e5ff4d/gi, '#67e8f9'], [/#b8e600/gi, '#06b6d4'], [/#d4ff00/gi, '#22d3ee'],
  [/217,\s*255,\s*0\b/g, '34, 211, 238'], [/196,\s*230,\s*0\b/g, '6, 182, 212'],
];
const recolour = () => ({
  name: 'openhiggsbolt-recolour',
  enforce: 'pre',
  // Tailwind emits the theme colours itself, so the built css/js is recoloured too.
  generateBundle(_, bundle) {
    for (const file of Object.values(bundle)) {
      const key = file.type === 'chunk' ? 'code' : typeof file.source === 'string' ? 'source' : null;
      if (!key || !/\.(js|css)$/.test(file.fileName)) continue;
      let out = file[key];
      for (const [from, to] of RECOLOUR) out = out.replace(from, to);
      file[key] = out;
    }
  },
  transform(code, id) {
    if (!id.includes('/apps/video-outreach/src/') || !/\.(js|jsx|ts|tsx|css)$/.test(id)) return null;
    let out = code;
    for (const [from, to] of RECOLOUR) out = out.replace(from, to);
    return out === code ? null : { code: out, map: null };
  },
});

export default defineConfig({
  plugins: [recolour(), tailwindcss()],
  // The recorder (src/features/recorder, .tsx) is written for the automatic JSX runtime and has files with no React import (some have only
  // `import type React`). This config is not run through @vitejs/plugin-react and apps/video-outreach has no tsconfig, so without this esbuild
  // emits bare React.createElement and the full-screen recorder throws "React is not defined". Files that import React are unaffected.
  esbuild: { jsx: 'automatic' },
  css: { postcss: { plugins: [] } }, // do not pick up the host app's Tailwind 3 PostCSS config
  root: here,
  base: '/video-outreach-app/',
  publicDir: false,
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(env('VITE_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL')),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(env('VITE_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY')),
    'import.meta.env.VITE_CLERK_PUBLISHABLE_KEY': JSON.stringify(env('VITE_CLERK_PUBLISHABLE_KEY', 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY')),
  },
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: [
      // The installed tasks-vision (0.10.x) keeps its wasm loader in wasm/; the studio asks for the 1.x layout.
      { find: /^@mediapipe\/tasks-vision\/(vision_wasm_internal\.(?:js|wasm))(\?url)?$/, replacement: path.resolve(here, '../../node_modules/@mediapipe/tasks-vision/wasm/$1$2') },
      // kokoro.worker.js reaches into remix's node_modules layout; point it at the host's copy of the same onnxruntime files.
      { find: /^.*kokoro-js\/node_modules\/@huggingface\/transformers\/dist\/(ort-wasm-simd-threaded\.jsep\.(?:mjs|wasm))(\?url)?$/, replacement: path.resolve(here, '../../node_modules/@huggingface/transformers/dist/$1$2') },
      { find: '@cinegen', replacement: path.resolve(here, 'src/cinegen') },
      { find: '@ohb', replacement: path.resolve(here, 'src/features/personalization') },
    ],
  },
  worker: { format: 'es' },
  build: {
    outDir: path.resolve(here, '../../public/video-outreach-app'),
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
    rollupOptions: {
      // The studio, plus the two sandboxed pages the personalization modal's Animation library draws and exports with. They are
      // loaded in sandboxed iframes (opaque origin) and set their own CSP; see netlify.toml.
      input: {
        main: path.resolve(here, 'index.html'),
        storyboard: path.resolve(here, 'storyboard.html'),
        exportRunner: path.resolve(here, 'export-runner.html'),
        codePreview: path.resolve(here, 'code-preview.html'),
      },
      output: { entryFileNames: 'assets/[name]-[hash].js', chunkFileNames: 'chunks/[name]-[hash].js', assetFileNames: 'assets/[name]-[hash][extname]' },
    },
  },
});
