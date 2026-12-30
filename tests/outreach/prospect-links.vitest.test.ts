import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import nextConfig from '../../next.config.mjs'

describe('Video Outreach on this site', () => {
  it('sends prospect page links to the app that has the player', async () => {
    const rules = await nextConfig.redirects!()
    for (const path of ['/watch/:id', '/embed/:id', '/v/:business/:slug']) {
      expect(rules.find((r) => r.source === path)?.destination).toBe(`https://smartvid.app${path}`)
    }
  })
  it('lets the studio files load a voice clip (blob:) and pages frame a prospect page', () => {
    const csp = readFileSync('netlify.toml', 'utf8').split('\n').filter((l) => l.includes("default-src 'self';") && l.includes('frame-src'))
    expect(csp.length).toBeGreaterThan(0)
    for (const line of csp) expect(line).toMatch(/connect-src [^;]*blob:/)
    expect(readFileSync('middleware.js', 'utf8')).toMatch(/frame-src 'self' https:\/\/smartvid\.app/)
  })
  it('does not take the campaign routes away from Next.js', () => {
    expect(readFileSync('netlify/functions/personalization-api.mts', 'utf8')).not.toContain("'/api/outreach/*'")
  })
})
