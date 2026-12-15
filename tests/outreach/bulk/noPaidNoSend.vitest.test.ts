// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInsightsGlue } from '../../../apps/video-outreach/src/components/outreach/BulkAndPages.js'

// Guard for the bulk run, personal pages and visit events: no code path sends an email or starts paid generation, and no page is published.
const SRC = resolve(__dirname, '../../../apps/video-outreach/src')
const FILES = [
  'lib/outreach/hostBridge.js', 'lib/outreach/personalPage.js', 'lib/outreach/bulkDriver.js', 'lib/outreach/bulkSteps.js', 'lib/outreach/bulkCampaign.js',
  'lib/outreach/prospectPage.js', 'lib/outreach/engagement.js', 'components/outreach/PersonalPages.js', 'components/outreach/BulkAndPages.js', 'components/outreach/CampaignInsights.js',
]
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
const FORBIDDEN: [string, RegExp][] = [
  ['fetch call', /\bfetch\s*\(/], ['XMLHttpRequest', /XMLHttpRequest/], ['sendBeacon', /sendBeacon/], ['WebSocket', /WebSocket/], ['EventSource', /EventSource/],
  ['mailto link', /mailto:/i], ['send call', /\b(send|sendMail|sendEmail|sendMessage|sendNow|autoSend|smtp)\s*\(/i], ['window.open', /window\.open\s*\(/], ['form submit', /\.submit\s*\(/],
  ['publish call', /\b(setPagePublished|updatePage|publishCampaignPage|publishVideo)\b|published\s*:\s*true/],
  ['paid generation', /\b(muapiGenerate|writeWithAI|translateTexts|generateAudio|cloneVoice|persistAudio|renderLipsync|lipsync|generateVideo|generateImage|textToSpeech)\b/i],
]
// What these files may import: pure outreach modules only (no network clients, mailers, AI writers, voice or video generators).
const FORBIDDEN_IMPORTS = /from\s+['"][^'"]*(client|email|\/api|server|send|mail|netlify|supabase|aiWriter|muapi|audioGen|lipsync|voice|generate|publish)[^'"]*['"]/i

describe('no email, no paid generation, no publishing in the bulk and personal page code', () => {
  it.each(FILES)('%s', (file) => {
    const code = strip(readFileSync(resolve(SRC, file), 'utf8'))
    for (const [name, re] of FORBIDDEN) expect(code, `${file}: ${name}`).not.toMatch(re)
    expect(code, `${file}: imports`).not.toMatch(FORBIDDEN_IMPORTS)
  })
  it('the guard really catches a sender, a generator and a publisher (self-test)', () => {
    const bad = strip("await fetch('/api/send'); sendEmail(x); await muapiGenerate(); await setPagePublished(id, true); import a from './aiWriter.js'")
    expect(FORBIDDEN.filter(([, re]) => re.test(bad)).length).toBeGreaterThanOrEqual(3); expect(bad).toMatch(FORBIDDEN_IMPORTS)
  })
  it('the studio only hands the bulk run a thumbnail drawer, never a voice, writer or video generator', () => {
    const studio = readFileSync(resolve(SRC, 'components/OutreachStudio.js'), 'utf8')
    const call = studio.match(/createInsightsGlue\(\{[^}]*\}\)/)![0]
    expect(call).toMatch(/thumbnail: makeThumbnailFor/); expect(call).not.toMatch(/generate|muapi|voice|lipsync|aiWriter|send|mail/i)
    const fn = studio.slice(studio.indexOf('async function makeThumbnailFor'), studio.indexOf('async function downloadThumbnail'))
    expect(fn).not.toMatch(/muapi|generateAudio|cloneVoice|writeWithAI|lipsync|send|publish/i)
  })
})

describe('a whole bulk run with every network door shut', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it('prepares, makes thumbnails and draft pages without any fetch, beacon, mailto or window.open', async () => {
    const net = vi.fn(() => { throw new Error('network is not allowed in a bulk run') })
    vi.stubGlobal('fetch', net); vi.stubGlobal('XMLHttpRequest', net); const open = vi.spyOn(window, 'open').mockImplementation(net as any)
    const beacon = vi.fn(); (navigator as any).sendBeacon = beacon
    const host = vi.fn(async () => ({ pageId: 'abcdefgh12', contactId: 'ct1234567', url: 'https://x.example/p/abcdefgh12?c=ct1234567', published: false }))
    const win: any = { __ovCreatePersonalPage: host }; win.parent = win
    const draft: any = {
      name: 'C', cta: {}, video: { url: 'https://cdn.example/v.mp4' }, campaign: { id: 'camp1', url: 'https://w.example/watch/abcdefgh', links: [{ contactId: 'a', link: 'https://w/a' }] },
      contacts: [{ id: 'a', firstName: 'Ann', company: 'Ann Co', website: 'https://ann.example', email: 'ann@ann.example' }], research: { a: { identity: 'ann.example', approved: { businessName: 'Ann Co' }, overrides: {} } },
    }
    const thumbnail = vi.fn(async (l: any) => ({ ...l, thumbnailUrl: 'https://t/x.jpg' }))
    const m = new Map<string, string>()
    const glue = createInsightsGlue({ getDraft: () => draft, persist: vi.fn(), rerender: vi.fn(), research: { runner: { profileOf: () => null } }, review: { factsStatusOf: () => 'approved' }, userId: () => 'u', win, storage: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) } } as any, thumbnail })
    glue.bulk().setOption('pages', true)
    await glue.bulk().actions.start(30)
    expect(glue.bulk().snapshot.counts).toMatchObject({ done: 1, failed: 0 })
    expect(thumbnail).toHaveBeenCalledOnce(); expect(draft.contacts[0].page.status).toBe('draft')
    expect(net).not.toHaveBeenCalled(); expect(open).not.toHaveBeenCalled(); expect(beacon).not.toHaveBeenCalled()
    // the only outward call is the host's page tool, and it receives no email address
    expect(JSON.stringify(host.mock.calls)).not.toContain('ann@ann.example')
  })
})
