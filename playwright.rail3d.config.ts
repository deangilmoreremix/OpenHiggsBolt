import { defineConfig, devices } from '@playwright/test';

/**
 * Standalone config for the 3D carousel hit-test spec. It needs no web server, network or sign-in,
 * so it does not use playwright.shared.ts (whose base config starts `next dev` for a local target).
 * Set PW_CHROMIUM_PATH to use a preinstalled Chromium instead of Playwright's own download.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: /personalization-3d-carousel-hit-test\.spec\.ts/,
  timeout: 30_000,
  retries: 0,
  reporter: 'list',
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
      },
    },
  ],
});
