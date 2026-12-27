import { defineConfig } from '@playwright/test';

// SmartSales AI production-build checks (e2e/smartsales-production.spec.ts). The spec starts `next start` itself, so there is no webServer here.
//   SMARTSALES_E2E_HARNESS=1 npx next build && npx playwright test -c playwright.smartsales-prod.config.ts
export default defineConfig({
  testDir: './e2e',
  testMatch: ['smartsales-production.spec.ts', 'smartsales-speech.spec.ts', 'smartsales-scenarios.spec.ts', 'smartsales-playbooks.spec.ts', 'smartsales-no-demo.spec.ts', 'smartsales-gaps.spec.ts'],
  timeout: 600_000,
  workers: 1,
  retries: 0,
  reporter: [['list']],
});
