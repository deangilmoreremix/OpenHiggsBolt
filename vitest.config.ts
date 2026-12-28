import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Resolve aliases from this config file's location so the suite runs on any
// machine/CI checkout (previously hardcoded to a contributor's home path).
const repoRoot = fileURLToPath(new URL('.', import.meta.url));

// The thumbnail designer's drawing tests render real pixels with @napi-rs/canvas. It is deliberately not a declared
// dependency (the lockfiles cannot be regenerated without the linked workspace packages), so those tests run only
// where it is installed: `npm i --no-save @napi-rs/canvas`.
const hasNodeCanvas = (() => { try { createRequire(import.meta.url).resolve('@napi-rs/canvas'); return true } catch { return false } })();
const NODE_CANVAS_TESTS = [
  'components/social-publishing/thumbnail/designer/personalized/__tests__/personalized.test.ts',
  'components/social-publishing/thumbnail/designer/personalized/__tests__/framePick.test.ts',
  'components/social-publishing/thumbnail/designer/personalized/__tests__/exportGif.test.ts',
  'components/social-publishing/thumbnail/designer/personalized/__tests__/brandCompile.test.ts',
  'components/social-publishing/thumbnail/designer/personalized/__tests__/textEffects.test.ts',
  'components/social-publishing/thumbnail/designer/__tests__/imageLayerLook.test.ts',
  'components/social-publishing/thumbnail/designer/__tests__/qrFontPlay.test.ts',
  'components/social-publishing/thumbnail/designer/__tests__/screenshotAnnotations.test.ts',
  'components/social-publishing/thumbnail/designer/__tests__/softBlur.test.ts',
];

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: {
    // One copy of React for the tests, even when apps/video-outreach has its own node_modules copy (a mismatched react/react-dom pair breaks hooks).
    dedupe: ['react', 'react-dom'],
    extensions: ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'],
    alias: [
      // The studio sub-app's sources (apps/video-outreach), shared with the personalization modal's Animation library.
      { find: /^@vo\/(.*)$/, replacement: '/apps/video-outreach/src/$1' },
      { find: /^@cinegen\/(.*)$/, replacement: '/apps/video-outreach/src/cinegen/$1' },
      { find: /^@\/api\/(.*)$/, replacement: '/src/shared/api/$1' },
      { find: /^@\/components\/(.*)$/, replacement: '/components/$1' },
      { find: /^@\/shared\/(.*)$/, replacement: '/src/shared/$1' },
      { find: /^@\/lib\/(.*)$/, replacement: '/src/lib/$1' },
      { find: /^@\/types\/(.*)$/, replacement: '/src/types/$1' },
      { find: /^@\/stores\/(.*)$/, replacement: '/src/stores/$1' },
      { find: /^@\/apps\/(.*)$/, replacement: '/src/apps/$1' },
      { find: /^@\/app\/(.*)$/, replacement: '/app/$1' },
      { find: /^@\/packages\/studio\/(.*)$/, replacement: `${repoRoot}packages/studio/$1` },
      { find: /^@\/src\/(.*)$/, replacement: `${repoRoot}src/$1` },
      { find: /^@\/(.*)$/, replacement: '/src/$1' },
      { find: /^studio\/(.*)$/, replacement: `${repoRoot}packages/studio/$1` },
      { find: /^workflow-builder\/(.*)$/, replacement: `${repoRoot}packages/workflow-builder/$1` },
      { find: /^ai-agent\/(.*)$/, replacement: `${repoRoot}packages/Open-Poe-AI/packages/agents/$1` },
    ],
  },
  test: {
    ssr: false,
    // Repo-wide test timeout. The Personalization modal's cold render costs
    // ~1.5-4s per open under jsdom, and CPU contention between test files
    // sharing a worker widens that. Per-file `vi.setConfig({ testTimeout })`
    // does not propagate reliably across files in a shared worker, so the
    // timeout is set at the config level instead. Individual tests may still
    // opt into a longer timeout with an explicit third argument.
    testTimeout: 30000,
    include: [
      'src/**/*.test.{js,jsx,ts,tsx}',
      'components/**/*.test.{js,jsx,ts,tsx}',
      'packages/**/*.test.{js,jsx,ts,tsx}',
      'src/apps/**/__tests__/*.{js,jsx,ts,tsx}',
      // Video Outreach local writer (SmolLM2 in the browser): prompts, facts check, worker protocol and panel.
      'apps/video-outreach/src/**/__tests__/{local,LocalWriter,aiWriter}*.test.js',
      'tests/**/*.test.{js,jsx,ts,tsx}',
      'netlify/functions/__tests__/**/*.test.{js,mjs,ts}',
      'app/api/reseller/**/*.test.{js,jsx,ts,tsx}',
      'tests/**/*.vitest.test.{js,jsx,ts,tsx}',
    ],
    exclude: [
      ...(hasNodeCanvas ? [] : NODE_CANVAS_TESTS),
      '**/node_modules/**',
      'vendor/postmill/**',
      'services/postmill/**',
      '**/e2e/**',
      '**/*.spec.ts',
      '.kilo/**',
      'packages/*/dist/**',
      'packages/**/dist/**',
      'tests/authConfig.test.ts',
      // node:test runner files with their own script (`npm run test:muapi`);
      // vitest collects them via the tests/**/*.test.js glob but cannot run
      // their node:test suites ("No test suite found").
      'tests/muapi-key-route.test.js',
      'tests/muapiKeyCrypto.test.js',
      // Upstream-synced node:test suites; run with `npm run test:local-ai`.
      'tests/historyDom.test.js',
      'tests/localInferenceDownload.test.js',
      'tests/localInferenceWindows.test.js',
      'tests/stageLocalAiBinary.test.js',
      'tests/wan2gpCatalog.test.js',
      'tests/wan2gpLocal.test.js',
      'tests/wan2gpMcp.test.js',
      'tests/wan2gpOutput.test.js',
    ],
    setupFiles: ['vitest.setup.ts'],
  },
});
