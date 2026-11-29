import { describe, it, expect } from 'vitest'
import { isDemoAccessAllowed } from '../src/access/demoAccess'

const ok = { nodeEnv: 'development', flag: 'true', cookie: '__e2e_auth_bypass=1', hostname: 'localhost' }

describe('demo access', () => {
  it('is on only for the full local development opt-in', () => {
    expect(isDemoAccessAllowed(ok)).toBe(true)
    expect(isDemoAccessAllowed({ ...ok, cookie: 'a=b; __e2e_auth_bypass=1; c=d' })).toBe(true)
  })
  it.each(['production', 'test', undefined])('is off for NODE_ENV=%s', (nodeEnv) => {
    expect(isDemoAccessAllowed({ ...ok, nodeEnv })).toBe(false)
  })
  it.each([undefined, '', 'false', 'TRUE', '1'])('is off for flag %s', (flag) => {
    expect(isDemoAccessAllowed({ ...ok, flag })).toBe(false)
  })
  it.each([undefined, '', '__e2e_auth_bypass=0', 'x__e2e_auth_bypass=1'])('is off for cookie %s', (cookie) => {
    expect(isDemoAccessAllowed({ ...ok, cookie })).toBe(false)
  })
  it.each(['go.smartvid.app', 'smartvid.app', 'localhost.evil.com', undefined])('is off for host %s', (hostname) => {
    expect(isDemoAccessAllowed({ ...ok, hostname })).toBe(false)
  })
  it('is off for missing input', () => {
    expect(isDemoAccessAllowed(undefined as never)).toBe(false)
  })
})
