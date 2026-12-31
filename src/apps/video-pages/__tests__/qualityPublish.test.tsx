// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
import QualityPanel, { qualitySummary, collectAssets, mergeServerIssues } from '../QualityPanel'
import PublishPanel from '../PublishPanel'
import { TEMPLATES } from '@/src/lib/landingPages/templates.js'

const mount = (el: React.ReactElement) => { const host = document.createElement('div'); document.body.appendChild(host); const root = createRoot(host); act(() => { root.render(el) }); return { host, root } }
const flush = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 20)) }) }

describe('QualityPanel', () => {
  beforeEach(() => { document.body.innerHTML = '' })
  it('shows a critical issue for an empty page', async () => {
    const { host } = mount(<QualityPanel getData={() => ({ content: [], root: { props: {} } })} page={{}} templateId="" />)
    await flush()
    expect(host.querySelector('[data-severity=critical]')?.textContent).toContain('no sections')
    expect(host.querySelector('[data-testid=quality-summary]')?.textContent).toMatch(/to fix before publishing/)
  })
  it('passes a shipped template without blocking', async () => {
    const t: any = TEMPLATES[0]
    const { host } = mount(<QualityPanel getData={() => t.puckData} page={{ video_url: '' }} templateId={t.id} />)
    await flush()
    expect(host.querySelector('[data-severity=critical]')).toBeNull()
    expect(qualitySummary({ issues: [{ severity: 'warning', rule: 'x', message: 'm' }] }).canPublish).toBe(true)
    expect(qualitySummary({ issues: [{ severity: 'critical', rule: 'x', message: 'm' }] }).blocking).toBe(true)
  })
  it('collects https and http assets so insecure ones can be reported (VP-132)', () => {
    // Changed: this used to assert that the http video was dropped, which made the "not a secure link" report unreachable.
    expect(collectAssets({ a: { image: 'https://x.test/a.png', video: 'http://x.test/v.mp4' } }, {})).toEqual([{ url: 'https://x.test/a.png', type: 'image' }, { url: 'http://x.test/v.mp4', type: 'video' }])
    expect(collectAssets({ a: { image: 'ftp://x.test/a.png', b: 'javascript:alert(1)' } }, {})).toEqual([])
  })
  it('reports an http picture as not secure, with the fix hint', async () => {
    const { host } = mount(<QualityPanel getData={() => ({ content: [{ type: 'PageImage', props: { id: 'i', src: 'http://x.test/a.png', alt: 'a' } }], root: { props: {} } })} page={{}} templateId="" />)
    await flush()
    const li = host.querySelector('[data-testid=broken-assets]')
    expect(li?.textContent).toContain('Not a secure (https) link: http://x.test/a.png')
    expect(li?.textContent).toContain('How to fix')
  })
})

describe('QualityPanel with the server\'s PUBLISH_BLOCKED issues', () => {
  beforeEach(() => { document.body.innerHTML = '' })
  const okData = () => (TEMPLATES[0] as any).puckData
  it('shows the server issues as Must fix with a working Go to section link, and says the page stays unpublished', async () => {
    const onFix = vi.fn()
    const serverIssues: any[] = [{ severity: 'critical', rule: 'broken-token', message: 'A {{placeholder}} is not filled in.', componentId: 'hero-1' }]
    const { host } = mount(<QualityPanel getData={okData} page={{}} templateId="" serverIssues={serverIssues} onFix={onFix} />)
    await flush()
    expect(host.querySelector('[data-testid=server-blocked]')?.textContent).toMatch(/stays unpublished/)
    expect(host.querySelector('[data-severity=critical]')?.textContent).toContain('A {{placeholder}} is not filled in.')
    expect(host.querySelector('[data-testid=quality-summary]')?.textContent).toMatch(/1 problem to fix before publishing/)
    const go = Array.from(host.querySelectorAll('button')).find((b) => b.textContent === 'Go to section') as HTMLElement
    act(() => { go.click() })
    expect(onFix).toHaveBeenCalledWith('hero-1')
  })
  it('does not list an issue twice when the local check found it too, and Check again tells the parent', async () => {
    const onRecheck = vi.fn()
    const empty = { content: [], root: { props: {} } }
    const { host } = mount(<QualityPanel getData={() => empty} page={{}} templateId="" serverIssues={[{ severity: 'critical', rule: 'empty-page', message: 'This page has no sections.' }]} onRecheck={onRecheck} />)
    await flush()
    const local = mergeServerIssues({ issues: [{ severity: 'critical', rule: 'empty-page', message: 'This page has no sections.' }] }, [{ severity: 'critical', rule: 'empty-page', message: 'This page has no sections.' }])
    expect(local?.issues.length).toBe(1)
    act(() => { (Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.includes('Check again')) as HTMLElement).click() })
    expect(onRecheck).toHaveBeenCalled()
  })
  it('shows nothing extra when the server sent no issues', async () => {
    const { host } = mount(<QualityPanel getData={okData} page={{}} templateId="" serverIssues={[]} />)
    await flush()
    expect(host.querySelector('[data-testid=server-blocked]')).toBeNull()
  })
})

describe('PublishPanel', () => {
  beforeEach(() => { document.body.innerHTML = '' })
  it('rejects reserved slugs and does not store them', () => {
    const onChange = vi.fn()
    const { host } = mount(<PublishPanel page={{ id: 'abc123', title: 'T' }} publish={{}} onChange={onChange} origin="https://smartvid.app" />)
    const input = host.querySelector('#pp-slug') as HTMLInputElement
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    act(() => { set.call(input, 'admin'); input.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(host.querySelector('#pp-slug-err')?.textContent).toBe('That name is reserved')
    expect(onChange).not.toHaveBeenCalled()
  })
  it('renders a QR svg and the personal-link note', async () => {
    const { host } = mount(<PublishPanel page={{ id: 'abc123', title: 'T' }} publish={{ slug: 'my-page' }} onChange={() => {}} origin="https://smartvid.app" />)
    await flush()
    expect(host.querySelector('[data-testid=qr] svg')).not.toBeNull()
    expect(host.textContent).toContain('Personal links get their own QR')
    expect(host.querySelector('[data-testid=schedule-chip]')?.textContent).toBe('Live')
    // Changed: the QR and embed used to carry /p/my-page, which returns 404 (custom links are not served yet).
    const embed = (host.querySelector('textarea[aria-label="Embed code"]') as HTMLTextAreaElement).value
    expect(embed).toContain('/p/abc123?embed=1'); expect(embed).not.toContain('my-page')
    expect(host.querySelector('[data-testid=page-path]')?.textContent).toBe('/p/abc123')
    expect(host.querySelector('[data-testid=slug-pending]')?.textContent).toMatch(/my-page.*goes live when custom links are switched on/)
  })
  it('offers a branded social card and a QR in the page accent colour, and none of it on a non-https address (VP-114)', async () => {
    const page = { id: 'abc123', title: 'Winter menu', config: { puck: { root: { props: { accent: '#b02a37', background: '#fff8f0', text: '#222222' } } }, businessProfile: { business: { name: { value: 'Luna Trattoria' } } } } }
    const { host } = mount(<PublishPanel page={page} publish={{}} onChange={() => {}} origin="https://smartvid.app" />)
    await flush()
    const card = host.querySelector('[data-testid=share-card]')!.innerHTML
    for (const w of ['Winter menu', 'Luna Trattoria', 'smartvid.app/p/abc123', '#b02a37']) expect(card).toContain(w)
    expect(card).toContain('stroke="#b02a37"')
    const labels = Array.from(host.querySelectorAll('[data-testid=share-assets] button')).map((b) => b.textContent)
    expect(labels).toEqual(expect.arrayContaining(['Social card (PNG)', 'Social card (SVG)', 'Branded QR (SVG)', 'Branded QR (PNG)']))
    document.body.innerHTML = ''
    const http = mount(<PublishPanel page={page} publish={{}} onChange={() => {}} origin="http://localhost:3000" />)
    await flush()
    expect(http.host.querySelector('[data-testid=share-card]')).toBeNull()
    expect(http.host.querySelector('[data-testid=share-assets]')?.textContent).toMatch(/https/i)
  })
  it('explains instead of going blank on a non-https address (QR and embed)', async () => {
    const { host } = mount(<PublishPanel page={{ id: 'abc123', title: 'T' }} publish={{}} onChange={() => {}} origin="http://localhost:3111" />)
    await flush()
    expect(host.querySelector('[data-testid=qr]')).toBeNull()
    expect(host.querySelector('[data-testid=qr-needs-https]')?.textContent).toBe('Needs a secure (https) link; available on your live site.')
    expect(host.querySelector('[data-testid=embed-needs-https]')?.textContent).toContain('Needs a secure (https) link')
  })
  const typeInto = (el: HTMLInputElement, v: string) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!; act(() => { set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }) }
  it('shows a message and marks the end time invalid when it is before the start (VP-112)', () => {
    const onChange = vi.fn()
    const { host } = mount(<PublishPanel page={{ id: 'abc123', title: 'T' }} publish={{ publishAt: '2026-12-24T09:00:00.000Z', timeZone: 'UTC' }} onChange={onChange} origin="https://smartvid.app" />)
    const end = host.querySelector('#pp-end') as HTMLInputElement
    typeInto(end, '2026-12-23T09:00')
    expect(end.value).toBe('2026-12-23T09:00')
    expect(end.getAttribute('aria-invalid')).toBe('true'); expect(end.getAttribute('aria-describedby')).toBe('pp-when-err')
    expect(host.querySelector('#pp-when-err')?.textContent).toMatch(/must be after the go-live time/)
    expect(onChange).not.toHaveBeenCalled()
    typeInto(end, '2026-12-25T09:00')
    expect(end.getAttribute('aria-invalid')).toBeNull(); expect(host.querySelector('#pp-when-err')?.textContent).toBe('')
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ expiresAt: '2026-12-25T09:00:00.000Z' }))
  })
  it('refuses an http expiry redirect link with a message instead of dropping it silently (VP-113)', () => {
    const onChange = vi.fn()
    const { host } = mount(<PublishPanel page={{ id: 'abc123', title: 'T' }} publish={{}} onChange={onChange} origin="https://smartvid.app" />)
    const f = host.querySelector('#pp-exu') as HTMLInputElement
    typeInto(f, 'http://example.com/offer')
    act(() => { f.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
    expect(f.value).toBe('http://example.com/offer')
    expect(f.getAttribute('aria-invalid')).toBe('true'); expect(f.getAttribute('aria-describedby')).toBe('pp-expiredUrl-err')
    expect(host.querySelector('#pp-expiredUrl-err')?.textContent).toMatch(/Only https links are allowed/)
    expect(onChange).not.toHaveBeenCalled()
    typeInto(f, 'https://example.com/offer')
    act(() => { f.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
    expect(f.getAttribute('aria-invalid')).toBeNull()
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ expiredUrl: 'https://example.com/offer' }))
  })
})

describe('PublishPanel: claimed link names and server refusals', () => {
  beforeEach(() => { document.body.innerHTML = '' })
  const typeInto = (el: HTMLInputElement, v: string) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!; act(() => { set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }) }
  it('uses the claimed link name for the share path, embed code and QR, and drops the pending note', async () => {
    const { host } = mount(<PublishPanel page={{ id: 'abc123', title: 'T', slug: 'my-page' }} publish={{ slug: 'my-page' }} onChange={() => {}} origin="https://smartvid.app" />)
    await flush()
    expect(host.querySelector('[data-testid=page-path]')?.textContent).toBe('/p/my-page')
    const embed = (host.querySelector('textarea[aria-label="Embed code"]') as HTMLTextAreaElement).value
    expect(embed).toContain('https://smartvid.app/p/my-page?embed=1'); expect(embed).not.toContain('abc123')
    expect(host.querySelector('[data-testid=qr] svg')).not.toBeNull()
    expect(host.querySelector('[data-testid=slug-claimed]')?.textContent).toContain('/p/my-page')
    expect(host.querySelector('[data-testid=slug-pending]')).toBeNull()
    expect(host.textContent).not.toContain('goes live when custom links are switched on')
    expect(host.querySelector('[data-testid=meta-preview]')?.textContent).toContain('https://smartvid.app/p/my-page')
  })
  it('keeps the old claimed link until the new name is saved, and says to save', () => {
    const { host } = mount(<PublishPanel page={{ id: 'abc123', title: 'T', slug: 'old-name' }} publish={{ slug: 'new-name' }} onChange={() => {}} origin="https://smartvid.app" dirty />)
    expect(host.querySelector('[data-testid=page-path]')?.textContent).toBe('/p/old-name')
    expect(host.querySelector('[data-testid=slug-unsaved]')?.textContent).toBe('Link name /p/new-name. Save the page to claim this link name. Until then, the link shown above is the one to share.')
    expect(host.querySelector('[data-testid=slug-claimed]')).toBeNull()
  })
  it('without a claimed name (custom links not switched on) it keeps the id link and the pending note', () => {
    const { host } = mount(<PublishPanel page={{ id: 'abc123', title: 'T' }} publish={{ slug: 'my-page' }} onChange={() => {}} origin="https://smartvid.app" />)
    expect(host.querySelector('[data-testid=page-path]')?.textContent).toBe('/p/abc123')
    expect(host.querySelector('[data-testid=slug-pending]')?.textContent).toMatch(/my-page.*goes live when custom links are switched on/)
  })
  it('shows SLUG_TAKEN, SLUG_RESERVED and BAD_SLUG messages next to the link name field and clears them on edit', () => {
    for (const msg of ['That link name is already taken. Try another one.', 'That name is reserved', 'Use only letters, numbers and single hyphens']) {
      document.body.innerHTML = ''
      const onClearError = vi.fn()
      const { host } = mount(<PublishPanel page={{ id: 'abc123', title: 'T' }} publish={{ slug: 'pizza-town' }} onChange={() => {}} origin="https://smartvid.app" serverErrors={{ slug: msg }} onClearError={onClearError} />)
      const input = host.querySelector('#pp-slug') as HTMLInputElement
      expect(host.querySelector('#pp-slug-err')?.textContent).toBe(msg)
      expect(input.getAttribute('aria-invalid')).toBe('true'); expect(input.getAttribute('aria-describedby')).toBe('pp-slug-err')
      expect(host.querySelector('[data-testid=slug-pending]')).toBeNull(); expect(host.querySelector('[data-testid=slug-claimed]')).toBeNull()
      typeInto(input, 'pizza-town-2')
      expect(onClearError).toHaveBeenCalledWith('slug')
    }
  })
  it('shows BAD_SCHEDULE next to the schedule fields and clears it when a time changes', () => {
    const onClearError = vi.fn()
    const msg = 'The end time must be after the time the page goes live.'
    const { host } = mount(<PublishPanel page={{ id: 'abc123', title: 'T' }} publish={{ timeZone: 'UTC' }} onChange={() => {}} origin="https://smartvid.app" serverErrors={{ schedule: msg }} onClearError={onClearError} />)
    expect(host.querySelector('#pp-when-err')?.textContent).toBe(msg)
    expect((host.querySelector('#pp-end') as HTMLElement).getAttribute('aria-invalid')).toBe('true')
    typeInto(host.querySelector('#pp-end') as HTMLInputElement, '2026-12-25T09:00')
    expect(onClearError).toHaveBeenCalledWith('schedule')
  })
  it('shows BAD_EXPIRY_URL next to the redirect link field and clears it when the field changes', () => {
    const onClearError = vi.fn()
    const msg = 'The link shown after the page ends must be a secure (https) link.'
    const { host } = mount(<PublishPanel page={{ id: 'abc123', title: 'T' }} publish={{}} onChange={() => {}} origin="https://smartvid.app" serverErrors={{ expiredUrl: msg }} onClearError={onClearError} />)
    expect(host.querySelector('#pp-expiredUrl-err')?.textContent).toBe(msg)
    const f = host.querySelector('#pp-exu') as HTMLInputElement
    expect(f.getAttribute('aria-invalid')).toBe('true')
    typeInto(f, 'https://example.com/x')
    expect(onClearError).toHaveBeenCalledWith('expiredUrl')
  })
})

describe('PublishPanel text boxes', () => {
  beforeEach(() => { document.body.innerHTML = '' })
  it('keeps spaces while they are typed', async () => {
    const Host = () => { const [p, setP] = React.useState<any>({}); return <PublishPanel page={{ id: 'p1', config: {} }} publish={p} onChange={setP} origin="https://app.test" /> }
    const { host } = mount(<Host />)
    await flush()
    for (const id of ['pp-seo', 'pp-desc', 'pp-ogt', 'pp-ogd', 'pp-exm']) {
      const el = host.querySelector(`#${id}`) as HTMLInputElement
      const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!
      for (const ch of 'Two words here ') act(() => { set.call(el, el.value + ch); el.dispatchEvent(new Event('input', { bubbles: true })) })
      expect(el.value).toBe('Two words here ')
    }
    expect((host.querySelector('#pp-seo') as HTMLInputElement).value).toBe('Two words here ')
  })
})
