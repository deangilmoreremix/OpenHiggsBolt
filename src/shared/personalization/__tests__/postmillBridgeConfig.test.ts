import { describe, it, expect } from 'vitest'
import { buildBridgeVerifierConfig, bridgeConfigFromEnv, POSTMILL_BRIDGE_APP_ID } from '../postmillBridgeConfig'

const PEM = '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAabc=\n-----END PUBLIC KEY-----'

describe('buildBridgeVerifierConfig', () => {
  it('builds an EdDSA verifier for the exact origins given', () => {
    const c = buildBridgeVerifierConfig('go', PEM.replace(/\n/g, '\\n'), 'https://social.smartvid.app, https://other.example')!
    expect(c.apps.go).toEqual({ origins: ['https://social.smartvid.app', 'https://other.example'], key: { alg: 'EdDSA', publicKey: PEM } })
    expect(c.apps.smartvid).toBeUndefined()
  })
  it('fails closed: no key, a non-public key, or no valid origin means no bridge', () => {
    expect(buildBridgeVerifierConfig('go', undefined, 'https://a.example')).toBeNull()
    expect(buildBridgeVerifierConfig('go', '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----', 'https://a.example')).toBeNull()
    expect(buildBridgeVerifierConfig('go', PEM, undefined)).toBeNull()
    expect(buildBridgeVerifierConfig('go', PEM, '*, null, https://a.example/path, ftp://a.example, https://*.example')).toBeNull()
  })
  it('http is accepted for loopback only when explicitly allowed (never in a production build)', () => {
    expect(buildBridgeVerifierConfig('go', PEM, 'http://localhost:4200')).toBeNull()
    expect(buildBridgeVerifierConfig('go', PEM, 'http://localhost:4200', { allowLoopbackHttp: true })?.apps.go?.origins).toEqual(['http://localhost:4200'])
    expect(buildBridgeVerifierConfig('go', PEM, 'http://evil.example', { allowLoopbackHttp: true })).toBeNull()
  })
  it('this build is not configured by default, and is the go app', () => {
    expect(POSTMILL_BRIDGE_APP_ID).toBe('go')
    expect(bridgeConfigFromEnv()).toBeNull()
  })
})
