import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { smartdramaUrl } from './lib/smartdramaUrl.js'

/** @type {import('next').NextConfig} */

// Pin the app root to this config's own directory. Without it Next.js infers
// the workspace root from the first lockfile it finds and wrongly picks the
// parent monorepo (this worktree has its own pnpm-lock.yaml).
const rootDir = fileURLToPath(new URL('.', import.meta.url))

// Serverless Chromium (src/server/browserDiscovery.ts) decompresses its browser
// from @sparticuz/chromium/bin at launch. Nothing require()s those files, so
// the file tracer leaves them out of the server bundle, and on Netlify every
// capture failed with 'The input directory ".../@sparticuz/chromium/bin" does
// not exist'. List them explicitly for Motion Director's capture route. Both
// spellings: the hoisted symlink and pnpm's real path, which is where the
// package resolves from inside the bundle.
const CHROMIUM_BIN = [
  './node_modules/@sparticuz/chromium/bin/**',
  './node_modules/.pnpm/@sparticuz+chromium@*/node_modules/@sparticuz/chromium/bin/**',
]

// Version of the ONNX Runtime files scripts/copy-smartsales-ort.mjs serves from /smartsales-ort/<version>/ (see src/lib/smartsales/browserAI/workers.ts).
const smartsalesOrtVersion = (() => {
  try { return JSON.parse(readFileSync(new URL('./node_modules/onnxruntime-web/package.json', import.meta.url), 'utf8')).version || ''; } catch { return ''; }
})();

const nextConfig = {
  // Test-only: lets e2e/smartsales-production.spec.ts build the /demos/e2e-smartsales harness page. Unset in every real build (Netlify
  // included), so the value is '' and the page is a 404 whose harness code is not bundled. See app/demos/e2e-smartsales/page.tsx.
  env: { SMARTSALES_E2E_HARNESS: process.env.SMARTSALES_E2E_HARNESS === '1' ? '1' : '', NEXT_PUBLIC_SMARTSALES_ORT_VERSION: smartsalesOrtVersion },
  experimental: {
    cacheComponents: false,
  },
  turbopack: {
    root: rootDir,
    resolveAlias: {
      // Same reason as the webpack alias below: never resolve onnxruntime-node's native binaries.
      'onnxruntime-node': { browser: './scripts/empty-module.js', default: './scripts/empty-module.js' },
      // The Piper voice worker (src/shared/personalization/localAI/speech) bundles an Emscripten runtime whose Node-only branch requires these.
      // It never runs in the browser; the worker only has to compile.
      fs: { browser: './scripts/empty-module.js' },
      path: { browser: './scripts/empty-module.js' },
      crypto: { browser: './scripts/empty-module.js' },
      '@': ['./src', './'],
      '@/components': ['./components', './src/components', './src/shared/components'],
      '@/components/*': ['./components/*', './src/components/*', './src/shared/components/*'],
      '@/api': ['./src/shared/api'],
      '@/api/*': ['./src/shared/api/*'],
      '@/types': ['./src/types', './src/shared/types'],
      '@/types/*': ['./src/types/*', './src/shared/types/*'],
      '@/stores': ['./src/stores'],
      '@/stores/*': ['./src/stores/*'],
    },
  },
  transpilePackages: [
    'studio',
    'ai-agent',
    'workflow-builder',
    'design-agent',
    // Remotion ships untranspiled ESM; the Personalization Modal preview
    // (Player + composition) is imported by client components, so the packages
    // must go through the Next.js compiler.
    // `@remotion/web-renderer` is deliberately NOT listed and NOT externalized:
    // it is dynamically imported from a client component only, so it is code
    // split out of the main bundle by the client boundary instead.
    'remotion',
    '@remotion/player',
  ],
  serverExternalPackages: [
    'electron',
    'app-builder-bin',
    '@typescript-eslint',
    'figlet',
    '7zip-bin',
    'es-abstract',
    'playwright',
    'got-scraping',
    'get-stream',
    '@crawlee/cheerio',
    // Site audit (app/api/bizintel/site-audit): loaded from node_modules at runtime, not bundled (html-validate uses import.meta).
    'html-validate',
    'jsdom',
    'axe-core',
    '@mozilla/readability',
    'rss-parser',
    'compromise',
  ],
  // Same root as turbopack.root: tracing must resolve against this worktree,
  // not the parent monorepo whose lockfile Next.js otherwise prefers.
  outputFileTracingRoot: rootDir,
  outputFileTracingIncludes: {
    '/api/motion-studio/capture': CHROMIUM_BIN,
  },
  outputFileTracingExcludes: {
    '*': [
      'node_modules/playwright/**',
      'node_modules/@playwright/**',
      'node_modules/electron/**',
      'node_modules/electron-builder/**',
      'node_modules/app-builder-bin/**',
      'node_modules/7zip-bin/**',
      'node_modules/**/*.map',
      // --- Function bundle size control (Netlify 250 MB limit) ---
      //
      // The traced server bundle used to be ~773 MB, which is far over the
      // Netlify function size limit. The function then fails to boot and every
      // SSR route answers 502. The two dominant contributors were a webpack
      // filesystem cache and Next.js' own build-time toolchain; neither is
      // reachable from the production server, so both are excluded here.
      //
      // 1. Webpack filesystem cache. Remotion writes its bundler cache to
      //    node_modules/.cache/webpack/remotion-production-<version>/ while
      //    `next build` prerenders the studio compositions. The three .pack
      //    files are 622 MB of build cache and have zero runtime value; the
      //    file tracer picks them up only because they sit inside node_modules.
      'node_modules/.cache/**',
      // 2. Next.js' build toolchain. These are dependencies of the `next`
      //    package, so the file tracer pulls them in, but the production
      //    server never requires them: `next/dist/server/**` has no
      //    require() of webpack/esbuild/rspack/typescript/postcss outside
      //    next/dist/{build,compiled,dev}/** (Next uses its own inlined
      //    copies of webpack, postcss and styled-jsx at runtime). Removing
      //    them from a packaged bundle and booting it was verified to leave
      //    every SSR route working.
      'node_modules/webpack/**',
      'node_modules/esbuild/**',
      'node_modules/@esbuild/**',
      'node_modules/@rspack/**',
      'node_modules/typescript/**',
      'node_modules/postcss/**',
      'node_modules/lightningcss/**',
      'node_modules/caniuse-lite/**',
      'node_modules/terser/**',
      // 3. onnxruntime-node (~80 MB of native binaries). The webpack config
      //    below aliases 'onnxruntime-node$' to `false` for every compile, so
      //    no server chunk ever requires it, yet the file tracer still pulls
      //    its bin/napi-v3 binaries into 14+ page bundles via
      //    @huggingface/transformers. Background removal and local AI only run
      //    in the browser (onnxruntime-web). Without this the traced bundle
      //    measured ~284 MB, over Netlify's 250 MB limit, and the deploy
      //    failed uploading ___netlify-server-handler ("request body too
      //    large").
      'node_modules/onnxruntime-node/**',
      'node_modules/.pnpm/onnxruntime-node@*/**',
      // NOT excluded on purpose: playwright-core, chromium-bidi, @sparticuz/
      // chromium and @crawlee/* ARE imported at runtime by the
      // app/api/personalization/discover-assets route (src/server/
      // browserDiscovery.ts and src/server/crawleeProvider.ts). They add only
      // ~8 MB to the bundle, and the separate netlify/functions/browser-probe.js
      // and netlify/functions/personalization-browser-discovery.js functions
      // resolve them from the repository's node_modules, not from this
      // traced bundle.
    ],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  // On-device background removal (@bg0/browser → @huggingface/transformers) imports `onnxruntime-node` for Node
  // use. The app only runs it in the browser (a Web Worker uses onnxruntime-web), but webpack still resolves the
  // import and then fails trying to parse onnxruntime-node's native `.node` binaries ("Module parse failed:
  // Unexpected character" on bin/napi-v3/*/onnxruntime_binding.node) — which broke every Netlify build after the
  // BG0 merge. Aliasing it to nothing is the documented Transformers.js + Next.js setup; nothing server-side
  // uses onnxruntime-node.
  webpack: (config, { isServer }) => {
    config.resolve.alias = { ...config.resolve.alias, 'onnxruntime-node$': false };
    // Same reason as the turbopack aliases above: the Piper worker's Emscripten runtime names Node modules in a branch the browser never takes.
    if (!isServer) config.resolve.fallback = { ...config.resolve.fallback, fs: false, path: false, crypto: false };
    if (isServer) {
      // Background removal only ever runs in the browser. The server (SSR) pass still walks the dynamic import,
      // which pulled @huggingface/transformers' whole Node build (and sharp) into the server compile: extra
      // memory, "Module not found" noise from sharp's optional native packages, and a bigger function bundle.
      // Nothing on the server executes it, so resolve it to nothing there.
      config.resolve.alias['@bg0/browser$'] = false;
    }
    return config;
  },
  // The SmartDownloader studio used to live at /studio/media-hub; keep old links and bookmarks working.
  // The public landing page (/p/<slug>) holds offers that start and end on published dates: it is decided per request, so no browser or CDN may keep a copy.
  // (The route is also force-dynamic, and the page re-checks the dates in the browser; this is the belt to those braces.)
  async headers() {
    return [{ source: '/p/:slug*', headers: [
      { key: 'Cache-Control', value: 'private, no-cache, no-store, max-age=0, must-revalidate' },
      { key: 'CDN-Cache-Control', value: 'no-store' },
      { key: 'Netlify-CDN-Cache-Control', value: 'no-store' },
    ] },
    // The pinned HeadTTS runtime (transformers 4.3.1 + ONNX Runtime wasm): the folder name carries the version, so the files never change under it.
    { source: '/vendor/headtts/transformers-4.3.1/:file*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] }]
  },
  async redirects() {
    // Direct visits to the built-in AI Micro Drama tab go to the standalone app when it is set.
    const smartdrama = smartdramaUrl();
    return [
      ...(smartdrama
        ? ['microdrama', 'microdrama-studio'].map((slug) => ({ source: `/studio/${slug}`, destination: smartdrama, permanent: false }))
        : []),
      { source: '/studio/media-hub', destination: '/studio/smartdownloader', permanent: true },
      // GO AI Studio used to live at /studio/muapi-studio.
      { source: '/studio/muapi-studio', destination: '/studio/go-ai-studio', permanent: true },
      // Published-video pages (Video Outreach prospect links) are played by the Smart Video app, which reads the same
      // published videos. This app has no player, so links made or already shared from here are sent there (query kept).
      { source: '/watch/:id', destination: 'https://smartvid.app/watch/:id', permanent: false },
      { source: '/embed/:id', destination: 'https://smartvid.app/embed/:id', permanent: false },
      { source: '/v/:business/:slug', destination: 'https://smartvid.app/v/:business/:slug', permanent: false },
    ];
  },
  // SmartWarmupAI studio: client-side routes of the embedded dashboard (public/smartwarmupai-app) serve its own index.html, and Help
  // pages (public/smartwarmupai-help/**/index.html) resolve their directory URLs. Real files always win (afterFiles).
  async rewrites() {
    return {
      afterFiles: [
        { source: '/smartwarmupai-app/:path*', destination: '/smartwarmupai-app/index.html' },
        { source: '/smartwarmupai-help', destination: '/smartwarmupai-help/index.html' },
        { source: '/smartwarmupai-help/:path*', destination: '/smartwarmupai-help/:path*/index.html' },
        // Smartvid Downloader Help (apps/smartvid/brand/build-help.mjs writes public/smartviddownloader-help/<page>/index.html).
        { source: '/smartviddownloader-help', destination: '/smartviddownloader-help/index.html' },
        { source: '/smartviddownloader-help/:slug', destination: '/smartviddownloader-help/:slug/index.html' },
        // Public SmartWarmupAI feature pages (generated by scripts/build-warmup-pages.mjs): directory URLs resolve to their index.html.
        { source: '/email-warmup', destination: '/email-warmup/index.html' },
        { source: '/email-warmup/:slug', destination: '/email-warmup/:slug/index.html' },
      ],
    };
  },
  allowedDevOrigins: [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://192.168.1.103:3000',
    // Add any additional origins you use during development
    // e.g., 'http://localhost:3001', 'http://127.0.0.1:3001'
  ],
};

export default nextConfig;
