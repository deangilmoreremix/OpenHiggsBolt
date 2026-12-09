// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
import QualityPanel, { qualitySummary, collectAssets } from '../QualityPanel'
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
