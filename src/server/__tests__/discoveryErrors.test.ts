import { describe, expect, it } from 'vitest'
import { classifyDiscoveryFailure, DISCOVERY_MESSAGES, isDiscoveryErrorCode, type DiscoveryErrorCode } from '../discoveryErrors'

const code = (input: Parameters<typeof classifyDiscoveryFailure>[0]) => classifyDiscoveryFailure(input).code

describe('classifyDiscoveryFailure', () => {
  it('a site whose robots.txt refuses us is its own code', () => {
    expect(code('robots.txt disallows crawling the homepage')).toBe('DISCOVERY_ROBOTS_BLOCKED')
    expect(classifyDiscoveryFailure('robots.txt disallows crawling the homepage').retryable).toBe(false)
  })
  it('a CAPTCHA, auth wall or detected challenge is a blocked site, by message or by blocked_reason', () => {
    expect(code('Site blocks automated access (CAPTCHA / auth wall)')).toBe('DISCOVERY_SITE_BLOCKED')
    expect(code({ error: 'anything', blockedReason: 'vendor-challenge-title' })).toBe('DISCOVERY_SITE_BLOCKED')
  })
  it('robots wins over a block reason (it is the more specific, permanent answer)', () => {
    expect(code({ error: 'robots.txt disallows crawling the homepage', blockedReason: 'x' })).toBe('DISCOVERY_ROBOTS_BLOCKED')
  })
  it('job not found, the worker being unreachable or refusing, timeouts and an unreachable site each map apart', () => {
    expect(code('BEAM_404')).toBe('DISCOVERY_JOB_LOST')
    expect(code('Job not found')).toBe('DISCOVERY_JOB_LOST')
    expect(code('BEAM_503')).toBe('DISCOVERY_UNAVAILABLE')
    expect(code('BEAM_UNREACHABLE: fetch failed')).toBe('DISCOVERY_UNAVAILABLE')
    expect(code('BEAM_NOT_CONFIGURED')).toBe('DISCOVERY_UNAVAILABLE')
    expect(code('BEAM_401')).toBe('DISCOVERY_UNAVAILABLE')
    expect(code('BEAM_TIMEOUT')).toBe('DISCOVERY_TIMEOUT')
    expect(code('Stopped at the time limit; the pages read so far are kept.')).toBe('DISCOVERY_TIMEOUT')
    expect(code('Homepage could not be fetched')).toBe('DISCOVERY_SITE_UNREACHABLE')
    expect(code('BEAM_400')).toBe('DISCOVERY_INVALID_URL')
  })
  it('anything unknown, empty or malformed is the generic failure, never an exception', () => {
    expect(code('some new worker message')).toBe('DISCOVERY_FAILED')
    expect(code('')).toBe('DISCOVERY_FAILED')
    expect(code(null)).toBe('DISCOVERY_FAILED')
    expect(code(undefined)).toBe('DISCOVERY_FAILED')
    expect(code({})).toBe('DISCOVERY_FAILED')
  })
  it('customer messages never name the provider, the platform, a status code or a stack trace', () => {
    for (const c of Object.keys(DISCOVERY_MESSAGES) as DiscoveryErrorCode[]) {
      const m = DISCOVERY_MESSAGES[c].message
      expect(m, c).not.toMatch(/scrapling|beam|netlify|worker|supabase|BEAM_|HTTP \d|\bat \S+\.(ts|js):\d+|Traceback|stack/i)
      expect(m.length, c).toBeGreaterThan(20)
      expect(isDiscoveryErrorCode(c)).toBe(true)
    }
  })
  it('the message is ours: raw worker text is never echoed back', () => {
    const f = classifyDiscoveryFailure('Traceback (most recent call last): File "crawler.py" Scrapling blew up')
    expect(f.message).not.toMatch(/Traceback|Scrapling|crawler\.py/)
  })
})
