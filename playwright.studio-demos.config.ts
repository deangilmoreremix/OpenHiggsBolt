import { defineConfig, devices } from '@playwright/test';
import { base } from './playwright.shared';

// Local-only recording config for per-studio demo videos. Uses the dev auth
// bypass cookie and mocked MuAPI, so it needs no Clerk session and spends no credit.
export default defineConfig({
  ...base,
  testDir: './e2e/marketing-demos/studios',
  testMatch: /\.demo\.spec\.ts$/,
  timeout: 240_000,
  retries: 0,
  // The demo server needs specific env flags (see docs/e2e-auth-bypass.md), so never auto-start a
  // differently configured one: start it yourself and let a dead server fail fast.
  webServer: undefined,
  projects: [
    {
      name: 'studio-demos',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1920, height: 1080 },
        deviceScaleFactor: 1,
        video: { mode: 'on', size: { width: 1920, height: 1080 } },
      },
      outputDir: 'playwright/marketing-artifacts/studio-demos',
    },
  ],
});
