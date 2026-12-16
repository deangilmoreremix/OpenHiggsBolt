import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const shell = readFileSync('components/StandaloneShell.js', 'utf8')

// Adding a missing key has one place: the "Welcome to SmartVideo GO" popup. Settings only manages a key that exists,
// and the two are never open together.
describe('one API key modal', () => {
  it('sends a missing-key auth event to the key popup, not to Settings', () => {
    const handler = shell.slice(shell.indexOf('const onAuthRequired'), shell.indexOf("window.addEventListener('muapi:auth-required'"))
    expect(handler).toMatch(/apiKeyRef\.current[\s\S]*setShowApiKeyPopup\(true\)[\s\S]*return;[\s\S]*setShowSettings\(true\)/)
  })

  it('opens the key popup, not Settings, from the header button when there is no key', () => {
    expect(shell).toMatch(/if \(apiKey\) setShowSettings\(true\); else setShowApiKeyPopup\(true\)/)
  })

  it('does not render Settings while the key popup is showing', () => {
    expect(shell).toContain('showSettings && !demoMode && !(showApiKeyPopup && !apiKey)')
  })
})
