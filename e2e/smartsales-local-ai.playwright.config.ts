import { defineConfig } from '@playwright/test';

/**
 * Standalone config for the SmartSales local-AI browser checks (no app server, no Clerk, no global setup):
 *   npx playwright test --config=e2e/smartsales-local-ai.playwright.config.ts
 * The spec serves its own esbuild-bundled harness and downloads real models from huggingface.co.
 */
export default defineConfig({
  testDir: '.',
  testMatch: 'smartsales-local-ai.spec.ts',
  timeout: 15 * 60_000,
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
  outputDir: '../test-results/smartsales-local-ai',
});
