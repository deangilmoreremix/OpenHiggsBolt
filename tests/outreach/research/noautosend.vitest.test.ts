import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// No-auto-send guard: the personalization modules (website analysis, script preparation, message drafts, follow-up text, export) and their
// screen may only produce text to COPY or DOWNLOAD. They must never import or call anything that sends or fetches.
const SRC = resolve(__dirname, '../../../apps/video-outreach/src')
const FILES = [
  'lib/outreach/research/itemShape.js', 'lib/outreach/research/facts.js', 'lib/outreach/research/siteObservations.js', 'lib/outreach/research/siteOpportunities.js',
  'lib/outreach/research/scriptPrep.js', 'lib/outreach/research/selectedItem.js', 'lib/outreach/research/categories.js', 'lib/outreach/research/messagePack.js', 'lib/outreach/research/exportItems.js', 'lib/outreach/research/approvedVars.js', 'lib/outreach/followUpText.js',
  'components/outreach/WebsiteInsights.js',
]
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
const FORBIDDEN: [string, RegExp][] = [
  ['fetch call', /\bfetch\s*\(/], ['XMLHttpRequest', /XMLHttpRequest/], ['sendBeacon', /sendBeacon/], ['WebSocket', /WebSocket/], ['EventSource', /EventSource/],
  ['mailto link', /mailto:/i], ['send call', /\b(send|sendMail|sendEmail|sendMessage|sendNow|autoSend|smtp)\s*\(/i], ['mail endpoint', /\/(api\/)?(send|mail|email|smtp|outreach\/campaigns)\b/i],
  ['window.open', /window\.open\s*\(/], ['form submit', /\.submit\s*\(/],
]
const FORBIDDEN_IMPORTS = /from\s+['"][^'"]*(client|email|api|server|send|mail|netlify|supabase|aiWriter|muapi)[^'"]*['"]/i

describe('no auto-send guard', () => {
  it.each(FILES)('%s never sends or fetches', (file) => {
    const code = strip(readFileSync(resolve(SRC, file), 'utf8'))
    for (const [name, re] of FORBIDDEN) expect(code, `${file}: ${name}`).not.toMatch(re)
    expect(code, `${file}: imports`).not.toMatch(FORBIDDEN_IMPORTS)
  })
  it('every import in these files stays inside the pure personalization modules', () => {
    const allowed = /^(\.\.?\/)+(lib\/outreach\/)?(research\/|review\/)?(approvedVars|approvals|itemShape|facts|siteObservations|siteOpportunities|scriptPrep|messagePack|exportItems|profile|personalize|state|selectedItem|categories|followUp|followUpText)\.js$/
    for (const file of FILES) {
      const code = strip(readFileSync(resolve(SRC, file), 'utf8'))
      for (const m of code.matchAll(/from\s+'([^']+)'/g)) expect(m[1], `${file} imports ${m[1]}`).toMatch(new RegExp(`${allowed.source}|landingPages\\/enhance\\/(calendarHosts|checkoutHosts)\\.js$`))
    }
  })
  it('the guard really catches a sender (self-test)', () => {
    const bad = strip("await fetch('/api/send', { method: 'POST' }); sendEmail(x); window.open('mailto:a@b.c')")
    expect(FORBIDDEN.filter(([, re]) => re.test(bad)).length).toBeGreaterThanOrEqual(3)
  })
})
