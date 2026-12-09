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
  it('collects only https assets', () => {
    expect(collectAssets({ a: { image: 'https://x.test/a.png', video: 'http://x.test/v.mp4' } }, {})).toEqual([{ url: 'https://x.test/a.png', type: 'image' }])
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
    expect((host.querySelector('textarea[aria-label="Embed code"]') as HTMLTextAreaElement).value).toContain('/p/my-page?embed=1')
  })
})
