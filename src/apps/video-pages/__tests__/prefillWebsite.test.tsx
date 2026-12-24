// @vitest-environment jsdom
// Task 07: a studio can open Video Pages on "Create from website" with an address already in the box. It only fills the box:
// nothing is read until the person presses "Read my website" (no request is made on open).
import { describe, it, expect, vi, afterEach } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
vi.mock('@puckeditor/core', () => ({ Render: () => null, Puck: () => null }))
vi.mock('@clerk/nextjs', () => ({ useUser: () => ({ user: null }) }))
vi.mock('../useCustomers', () => ({ useCustomers: () => ({ customers: [], activeId: '', loading: false }) }))
vi.mock('@puckeditor/core/no-external.css', () => ({}))
vi.mock('@/src/lib/landingPages/puck/designCss.js', () => ({}))
vi.mock('@/src/styles/landing-pages/studio-puck-theme.css', () => ({}))
vi.mock('@/src/lib/landingPages/puck/config.jsx', () => ({ puckConfig: {} }))
vi.mock('@/src/lib/landingPages/api.js', () => ({ createPage: vi.fn(), updatePage: vi.fn(), addContacts: vi.fn() }))
import Modal from '../LandingPagePickerModal'

const mount = (el: React.ReactElement) => { const h = document.createElement('div'); document.body.appendChild(h); act(() => { createRoot(h).render(el) }); return h }
const flush = async () => { await act(async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve() }) }

describe('Video Pages opened from SmartReports', () => {
  afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks() })
  it('opens on Create from website with the address in the box and reads nothing', async () => {
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock)
    mount(<Modal video={null} onClose={() => {}} website="https://acme.example/" />)
    await flush()
    const input = document.querySelector('[data-from-website] input[inputmode=url]') as HTMLInputElement
    expect(input).not.toBeNull(); expect(input.value).toBe('https://acme.example/')
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringMatching(/discover|scrape|profile/i), expect.anything())
    vi.unstubAllGlobals()
  })
  it('opens on the designs grid as before when no website is given', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }))); mount(<Modal video={null} onClose={() => {}} />); await flush()
    expect(document.querySelector('[data-from-website]')).toBeNull(); expect(document.querySelector('[data-from-website-button]')).not.toBeNull()
    vi.unstubAllGlobals()
  })
})
