import { defineConfig } from '@playwright/test'

// Smart Speech live specs (opt-in, SMART_SPEECH_LIVE=1): real Chromium, no webServer (start `next dev` yourself and pass SS_BASE).
export default defineConfig({ testDir: './e2e', testMatch: ['smart-speech-*.spec.ts'], timeout: 1_800_000, workers: 1, retries: 0, reporter: [['list']] })
