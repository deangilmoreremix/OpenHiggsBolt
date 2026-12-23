import { defineConfig } from '@playwright/test'

// Free AI panel and Email kit in headless Chromium (e2e/freeai-local.spec.ts). The spec bundles its own harness; no webServer.
export default defineConfig({ testDir: './e2e', testMatch: ['freeai-local.spec.ts'], timeout: 600_000, workers: 1, retries: 0, reporter: [['list']] })
