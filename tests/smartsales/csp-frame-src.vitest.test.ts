/**
 * The SmartSales AI studio embeds its hosted workspace in an iframe. The site-wide Content-Security-Policy had no frame-src, so
 * default-src 'self' blocked the pod and the workspace area stayed blank white. This pins the fix: the pod's stable address is
 * allowed, nothing broader, and the pod address matches what the Next app is told to use.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const toml = readFileSync(join(__dirname, '../../netlify.toml'), 'utf8')
const POD = 'https://smartvideo-smartsales-ai-4b15d30-latest-8080.app.beam.cloud'

const siteWide = (() => {
  const m = toml.match(/for = "\/\*"\n  \[headers\.values\]\n(?:    #.*\n)*    Content-Security-Policy = "([^"]*)"/)
  if (!m) throw new Error('site-wide Content-Security-Policy not found in netlify.toml')
  return m[1]
})()
const directive = (name: string) => (siteWide.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? '')

describe('netlify.toml: the site-wide CSP lets the studio embed the SmartSales pod', () => {
  it('has a frame-src that allows self and the pod stable address', () => {
    const frame = directive('frame-src')
    expect(frame).toContain("'self'")
    expect(frame).toContain(POD)
  })

  it('allows only the pod and the SmartDrama examples player (youtube-nocookie) as external frames: no wildcard, no http, no per-version address', () => {
    const origins = directive('frame-src').split(/\s+/).slice(1).filter((o) => o !== "'self'")
    expect(origins).toEqual([POD, 'https://www.youtube-nocookie.com'])
    expect(directive('frame-src')).not.toMatch(/\*|http:\/\//)
    // a per-version address (a stub uuid) changes on every Beam deploy and would silently stop matching the real pod
    expect(directive('frame-src').split(/\s+/).filter((o) => o !== POD).join(' ')).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}.*smartsales|smartvideo-smartsales-ai-[0-9a-f]{8}-/)
  })

  it('keeps the existing protections (default-src self, no frame-ancestors loosening, connect-src unchanged for Clerk)', () => {
    expect(directive('default-src')).toBe("default-src 'self'")
    expect(directive('connect-src')).toContain('https://clerk.go.smartvid.app')
    expect(siteWide).not.toContain('frame-ancestors *')
  })
})
