/**
 * The Storyboard studio calls OpenAI straight from the browser (frame images and the planning text), so its page needs
 * https://api.openai.com in connect-src. The site-wide Content-Security-Policy in netlify.toml does not allow that origin, so the
 * page has its own rule. It must stay the site-wide policy plus that one origin, and nothing else may gain the origin by accident.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const toml = readFileSync(resolve(__dirname, '../../netlify.toml'), 'utf8')
const cspFor = (path: string) => {
  const escaped = path.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
  const m = toml.match(new RegExp(`for = "${escaped}"\\n  \\[headers\\.values\\]\\n(?:    #.*\\n)*    Content-Security-Policy = "([^"]*)"`))
  return m?.[1] ?? null
}
const connectSrc = (csp: string) => csp.match(/connect-src ([^;]*);/)?.[1].split(' ') ?? []

describe('netlify.toml: Content-Security-Policy for the Storyboard page', () => {
  const site = cspFor('/*')
  const page = cspFor('/video-outreach-app/storyboard.html')

  it('has a rule for the page and one for the whole site', () => {
    expect(site).toBeTruthy()
    expect(page).toBeTruthy()
  })

  it('lets the page reach OpenAI, and the rest of the site stays without it', () => {
    expect(connectSrc(page!)).toContain('https://api.openai.com')
    expect(connectSrc(site!)).not.toContain('https://api.openai.com')
  })

  it('is the site-wide policy plus that one origin (no other drift)', () => {
    expect(page!.replace(' https://api.openai.com', '')).toBe(site)
  })

  it('still allows what the studio already needed (MuAPI, Supabase, Clerk)', () => {
    const hosts = connectSrc(page!)
    for (const h of ['https://*.muapi.ai', 'https://*.supabase.co', 'https://clerk.go.smartvid.app']) expect(hosts).toContain(h)
  })
})
