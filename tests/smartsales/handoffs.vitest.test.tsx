// @vitest-environment jsdom
/**
 * Sales preparation -> personalized video creation. For each hand-off: the payload is built from the briefing the discovery studios already
 * saved (no new discovery call), it keeps the discovered/assumed provenance, the target route exists in the app, and the RECEIVING component
 * consumes it (Spoken personalization, the Puck page editor's hero, the modal's wording suggestions, Thumbnail Studio's prompt,
 * Video Outreach's script card, the teleprompter store).
 */
import fs from 'node:fs'
import path from 'node:path'
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'

const access = { requireEntitlement: vi.fn(), hasSmartSalesAI: true, isSuperUser: false, openUpgradeModal: vi.fn() }
vi.mock('@/access/SmartVideoAccessProvider', () => ({ useSmartVideoAccess: () => access }))

import { briefingFromLead, briefingFromProfile } from '@/src/lib/smartsales/briefing'
import {
  HANDOFF_TARGETS, applyPageCopyToPuck, clearSalesHandoff, imageTextFrom, pageCopyFrom, peekSalesHandoff, pitchFor, sanitizeHandoff, saveSalesHandoff,
  thumbnailPromptFrom, videoScriptFrom,
} from '@/src/lib/smartsales/handoffs'
import { defaultConfig, TEMPLATES } from '@/src/lib/landingPages/templates.js'
import { readHandoff, clearHandoff, clearHandoffCache } from '@/src/shared/crossStudio'
import { PracticeBriefingPanel } from '@/src/components/SmartSales/PracticeBriefingPanel'
import { CopySuggestionsPanel } from '@/src/shared/personalization/guided/CopySuggestionsPanel'
import { peekPitch } from '@/src/lib/smartsalesHandoff.js'
import { transferScriptToTeleprompter, TELEPROMPTER_KEY } from '@/src/lib/smartsales/teleprompterTransfer'

const lead = { id: 'lead_9', business: { name: 'Bright Smile Dental', category: 'Dentist', city: 'Austin', region: 'TX', website: 'https://bright.example', videoOpportunity: { hasPromoVideo: false, signals: [] } } }
const profile = { name: 'Bright Smile Dental', category: 'Dentist', services: [{ name: 'Implants' }], offers: [{ text: '20% off whitening' }] }
const briefing = () => briefingFromProfile(profile, { businessId: 'lead_9', website: 'https://bright.example', videoTitle: 'Your smile, on video' })!

let fetchSpy: ReturnType<typeof vi.fn>
beforeEach(() => { localStorage.clear(); clearHandoff(); clearHandoffCache(); fetchSpy = vi.fn(async () => { throw new Error('no network expected') }); vi.stubGlobal('fetch', fetchSpy) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('payloads', () => {
  it('video script uses personalization variables, has no placeholders, and no claim about the business', () => {
    const h = videoScriptFrom(briefing())
    expect(h.script).toContain('{{first_name}}')
    expect(h.script).toContain('{{business_name}}')
    expect(h.script).not.toMatch(/\[your name\]|\[day\]|\[pause\]/)
    expect(h.script).not.toContain('Bright Smile Dental') // the name is a variable, never baked in
    expect(h.script).not.toMatch(/20% off|Implants/) // discovered facts are not restated as spoken claims
    expect(h.provenance.discovered.join(' ')).toContain('Implants')
    expect(h.provenance.assumed.length).toBeGreaterThan(0)
    expect(h.provenance.assumed.every((a) => /^Many /.test(a))).toBe(true) // industry guesses are worded as guesses
  })
  it('page copy has the page tokens with fallbacks and a generic sub-headline', () => {
    const h = pageCopyFrom(briefing())
    expect(h.headline).toContain('Your smile, on video')
    expect(h.headline).toContain('{{firstname|there}}')
    expect(h.eyebrow).toContain('{{company|you}}')
    expect(h.subhead).not.toContain('Bright Smile')
    expect(h.ctaLabel).toBe('Book a 20-minute call')
  })
  it('image wording and thumbnail prompt come from the same briefing', () => {
    const b = briefing()
    const t = imageTextFrom(b)
    expect(t.headline).toBe('Your smile, on video')
    expect(t.cta).toBe('Watch now')
    expect(thumbnailPromptFrom(b)).toContain('Bright Smile Dental')
    expect(thumbnailPromptFrom(b)).toContain('Your smile, on video')
  })
  it('a briefing from a Lead Finder listing works too (no website profile needed) and never asks the network', () => {
    const b = briefingFromLead(lead)!
    expect(videoScriptFrom(b).script).toContain('{{first_name}}')
    expect(pageCopyFrom(b).headline).toContain('{{firstname|there}}')
    expect(fetchSpy).not.toHaveBeenCalled()
  })
  it('is deterministic for the same briefing', () => {
    const b = briefing()
    expect(videoScriptFrom(b).script).toBe(videoScriptFrom(b).script)
    expect(pitchFor(b).hook).toBe(pitchFor(b).hook)
  })
})

describe('slots', () => {
  it('save, peek, clear; replace; sanitize hostile input', () => {
    const a = videoScriptFrom(briefing())
    expect(saveSalesHandoff(a)?.kind).toBe('video-script')
    expect(peekSalesHandoff('video-script')?.script).toBe(a.script)
    expect(peekSalesHandoff('page-copy')).toBeNull()
    clearSalesHandoff('video-script')
    expect(peekSalesHandoff('video-script')).toBeNull()
    localStorage.setItem('smartsales.handoff.video-script.v1', JSON.stringify({ v: 1, kind: 'page-copy', businessName: 'x', script: 'y' }))
    expect(peekSalesHandoff('video-script')).toBeNull() // wrong kind
    localStorage.setItem('smartsales.handoff.video-script.v1', '{not json')
    expect(peekSalesHandoff('video-script')).toBeNull()
    const long = sanitizeHandoff('video-script', { v: 1, kind: 'video-script', businessName: 'B', script: 'x'.repeat(5000), provenance: { discovered: ['a'], assumed: 7 } })
    expect(long && 'script' in long && long.script.length).toBe(1200)
    expect(long?.provenance).toEqual({ discovered: ['a'], assumed: [] })
  })
})

describe('targets exist in the app', () => {
  const shell = fs.readFileSync(path.resolve(__dirname, '../../components/StandaloneShell.js'), 'utf8')
  const tabs = new Set([...shell.matchAll(/\{ id: '([a-z-]+)', label:/g)].map((m) => m[1]))
  const slugs = new Set([...shell.matchAll(/(?:^|[\s,{])'?([a-z-]+)'?: '[a-z-]+'/g)].map((m) => m[1]))
  it.each(Object.entries(HANDOFF_TARGETS))('%s -> %s is a studio the shell serves', (_k, t) => {
    const slug = t.route.replace('/studio/', '')
    expect(t.route.startsWith('/studio/')).toBe(true)
    expect(tabs.has(slug) || slugs.has(slug), `${slug} is neither a shell tab nor a studio slug`).toBe(true)
  })
  it('the Video Outreach route used by the teleprompter transfer is a real studio', () => {
    expect(tabs.has('video-outreach')).toBe(true)
  })
})

describe('receivers', () => {
  it('Puck page editor: the hero block of every Puck template takes the copy; nothing else changes; the template is not mutated', () => {
    const copy = pageCopyFrom(briefing())
    let tested = 0
    for (const t of TEMPLATES as Array<{ id: string; puck?: boolean }>) {
      if (!t.puck) continue
      const cfg = defaultConfig(t.id)
      const before = JSON.stringify(cfg.puck)
      const r = applyPageCopyToPuck(cfg.puck, copy)
      expect(JSON.stringify(cfg.puck)).toBe(before)
      const hero = r.data.content.find((b: { props?: { headline?: unknown } }) => typeof b.props?.headline === 'string')
      if (!hero) continue
      tested++
      expect(hero.props.headline).toBe(copy.headline)
      expect(r.applied).toContain('headline')
      expect(r.data.content.length).toBe(cfg.puck.content.length)
    }
    expect(tested).toBeGreaterThan(0)
  })
  it('applyPageCopyToPuck leaves data without a headline block alone', () => {
    const copy = pageCopyFrom(briefing())
    expect(applyPageCopyToPuck({ content: [{ type: 'Text', props: { body: 'x' } }] }, copy).applied).toEqual([])
    expect(applyPageCopyToPuck(null, copy).applied).toEqual([])
  })
  it('the Video Pages picker modal consumes the page-copy slot (source wiring)', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../src/apps/video-pages/LandingPagePickerModal.tsx'), 'utf8')
    expect(src).toContain("peekSalesHandoff('page-copy')")
    expect(src).toContain('applyPageCopyToPuck')
    expect(src).toContain("clearSalesHandoff('page-copy')")
    expect(src).toContain('data-smartsales-copy-note')
  })
  it('the modal wording suggestions offer the pitch wording and fill the right field when clicked', () => {
    saveSalesHandoff(imageTextFrom(briefing()))
    const onPick = vi.fn()
    render(<CopySuggestionsPanel client={{ businessName: 'Bright Smile Dental' }} onPick={onPick} />)
    fireEvent.click(screen.getByTestId('copy-suggest-toggle'))
    expect(screen.getByTestId('copy-sales-pitch').textContent).toContain('SmartSales AI pitch for Bright Smile Dental')
    expect(onPick).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('copy-pick-sales-headline'))
    expect(onPick).toHaveBeenCalledWith('ctaHeadline', 'Your smile, on video', 'headline')
    expect(peekSalesHandoff('image-text')).not.toBeNull() // two more to use
    fireEvent.click(screen.getByTestId('copy-pick-sales-tagline'))
    fireEvent.click(screen.getByTestId('copy-pick-sales-cta'))
    expect(onPick).toHaveBeenCalledWith('callToAction', 'Watch now', 'cta')
    expect(peekSalesHandoff('image-text')).toBeNull() // all used: cleared
  })
  it('without a hand-off the wording panel shows no pitch group', () => {
    render(<CopySuggestionsPanel client={{ businessName: 'Bright Smile Dental' }} onPick={vi.fn()} />)
    fireEvent.click(screen.getByTestId('copy-suggest-toggle'))
    expect(screen.queryByTestId('copy-sales-pitch')).toBeNull()
  })
  it('Thumbnail Studio reads the existing cross-studio payload as its prompt', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../src/apps/thumbnail-studio/ThumbnailStudio.tsx'), 'utf8')
    expect(src).toContain('readStoryboardHandoff("thumbnail-studio")')
    expect(src).toContain('handoff.combinedPrompt')
  })
  it('Video Outreach reads the approved-pitch slot the teleprompter transfer also writes', () => {
    const res = transferScriptToTeleprompter('Line one\nLine two', { businessName: 'Bright Smile Dental' })
    expect(res.ok).toBe(true)
    expect(JSON.parse(localStorage.getItem(TELEPROMPTER_KEY) || '{}').script).toBe('Line one\nLine two')
    expect(peekPitch()?.businessName).toBe('Bright Smile Dental')
    const vo = fs.readFileSync(path.resolve(__dirname, '../../apps/video-outreach/src/components/OutreachStudio.js'), 'utf8')
    expect(vo).toContain('Use pitch from SmartSales AI')
    expect(vo).toContain('takePitch()')
  })
})

describe('the briefing panel hand-off buttons', () => {
  const renderPanel = () => render(<PracticeBriefingPanel briefing={briefing()} onDismiss={() => {}} onPracticeObjection={() => {}} />)
  it('each button saves its slot, says where to go, and sends nothing anywhere', () => {
    renderPanel()
    const status = () => screen.getByTestId('handoff-status')
    fireEvent.click(document.querySelector('[data-action="handoff-video-script"]')!)
    expect(peekSalesHandoff('video-script')?.businessName).toBe('Bright Smile Dental')
    expect(status().textContent).toMatch(/Spoken personalization/)
    expect(screen.getByTestId('handoff-open').getAttribute('href')).toBe(HANDOFF_TARGETS['video-script'].route)

    fireEvent.click(document.querySelector('[data-action="handoff-image-text"]')!)
    expect(peekSalesHandoff('image-text')?.cta).toBe('Watch now')
    expect(screen.getByTestId('handoff-open').getAttribute('href')).toBe('/studio/image')

    const opened = vi.fn()
    window.addEventListener('video-pages:open', opened)
    fireEvent.click(document.querySelector('[data-action="handoff-page-copy"]')!)
    expect(peekSalesHandoff('page-copy')?.headline).toContain('Your smile, on video')
    expect(opened).toHaveBeenCalledTimes(1) // the existing Video Pages picker is asked to open
    window.removeEventListener('video-pages:open', opened)

    fireEvent.click(document.querySelector('[data-action="handoff-thumbnail"]')!)
    const th = readHandoff('thumbnail-studio')
    expect(th?.from).toBe('smartsales')
    expect(th?.combinedPrompt).toContain('Bright Smile Dental')
    expect(screen.getByTestId('handoff-open').getAttribute('href')).toBe('/studio/thumbnail-studio')
    expect(fetchSpy).not.toHaveBeenCalled()
  })
  it('states plainly that nothing is sent and no new search runs', () => {
    renderPanel()
    expect(screen.getByTestId('video-handoffs').textContent).toMatch(/no new search/i)
    expect(screen.getByTestId('video-handoffs').textContent).toMatch(/nothing is sent/i)
  })
})
