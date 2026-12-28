// @vitest-environment node
// Host-side deployment configuration of SmartSocial (Postmill): reads files only, no network, no keys.
// docs/postmill/HOST_APP_CONFIGURATION.md lists every variable; this keeps .env.example, netlify.toml and middleware.js in step with the code.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = join(__dirname, '..')
const read = (p: string) => readFileSync(join(root, p), 'utf8')
const toml = read('netlify.toml')
const envExample = read('.env.example')
const middleware = read('middleware.js')

const sources = [
  'netlify/functions/postmill-session.mjs',
  ...readdirSync(join(root, 'src/lib/postmill')).filter((f) => /\.ts$/.test(f)).map((f) => `src/lib/postmill/${f}`),
  ...readdirSync(join(root, 'app/api/postmill')).map((d) => `app/api/postmill/${d}/route.ts`),
  'src/shared/personalization/postmillBridgeConfig.ts',
  'services/postmill/host-core/src/config.ts',
  'services/postmill/host-core/src/spendLedger.ts',
  'services/postmill/host-core/src/signing.ts',
  'services/postmill/host-core/src/server.ts',
]
const used = new Set<string>()
for (const f of sources) for (const m of read(f).matchAll(/\b((?:NEXT_PUBLIC_)?POSTMILL_[A-Z0-9_]+[A-Z0-9])\b/g)) used.add(m[1])
// Code constants or Postmill-service-only names, not environment variables of the host.
const NOT_ENV = new Set(['POSTMILL_AGENT_ACTOR_PRIVATE_KEY', 'POSTMILL_SCHEMA', 'POSTMILL_BRIDGE_APP_ID', 'POSTMILL_BRIDGE_TOKEN_ENDPOINT', 'POSTMILL_SESSION_ENDPOINT', 'POSTMILL_GO'])

describe('postmill host configuration', () => {
  it('documents every Postmill variable the host code reads in .env.example', () => {
    const missing = [...used]
      .filter((n) => !NOT_ENV.has(n) && !/^POSTMILL_(ERROR_LINES|GENERIC_ERROR|STARTING_NOTE|NOT_RESPONDING_NOTE|START_WAIT_LIMIT_MS|TO_HOST|SPEND_)$/.test(n) && !/^POSTMILL_[A-Z_]+_(NOTE|LINES)$/.test(n))
      .filter((n) => !new RegExp(`^${n}=`, 'm').test(envExample))
    expect(missing).toEqual([])
  })

  it('keeps .env.example free of values (names only)', () => {
    const filled = envExample.split('\n').filter((l) => /^(NEXT_PUBLIC_)?POSTMILL_[A-Z0-9_]+=.+/.test(l) && !/^POSTMILL_HOST_APP=go$/.test(l))
    expect(filled).toEqual([])
  })

  it('lists only PUBLIC Postmill values in SECRETS_SCAN_OMIT_KEYS', () => {
    const omit = /SECRETS_SCAN_OMIT_KEYS = "([^"]+)"/.exec(toml)![1].split(',')
    expect(omit).toContain('NEXT_PUBLIC_POSTMILL_BRIDGE_PUBLIC_KEY')
    for (const k of omit.filter((x) => /POSTMILL/.test(x))) expect(k).not.toMatch(/PRIVATE|SIGNING|SECRET|SERVICE_ROLE/)
  })

  it('allows framing Postmill by one exact https origin taken from POSTMILL_URL, never a wildcard', () => {
    expect(middleware).toMatch(/const POSTMILL_FRAME[\s\S]*new URL\(process\.env\.POSTMILL_URL/)
    expect(middleware).toMatch(/u\.protocol === 'https:' \? ` \$\{u\.origin\}` : ''/)
    expect(/"frame-src [^"]*"/.exec(middleware)![0]).not.toMatch(/social\.|postmill/i) // only the variable, no hard-coded or wildcard Postmill host
    expect(envExample).not.toMatch(/^[A-Z_]*POSTMILL_[A-Z_]*ORIGINS=.*\*/m)
  })

  it('has no Postmill route that publishes: they only sign tokens and approvals', () => {
    for (const f of sources.filter((s) => s.startsWith('app/api/postmill/') || s === 'netlify/functions/postmill-session.mjs')) {
      const code = read(f).split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n')
      expect(code).not.toMatch(/publishOne|publishToYouTube|publishToInstagram|schedulePost|\/publish/)
    }
  })
})
