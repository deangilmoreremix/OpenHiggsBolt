// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
const api = vi.hoisted(() => ({ listPageLeads: vi.fn(), fetchPageStats: vi.fn(), getFormSettings: vi.fn(), saveFormSettings: vi.fn(), testFormWebhooks: vi.fn(), testOwnerEmailAlert: vi.fn(), fetchDeliveryLog: vi.fn() }))
vi.mock('@/src/lib/landingPages/api.js', () => api)
import LeadsTab from '../LeadsTab'

afterEach(cleanup)
const settings = { webhookEnabled: false, webhook: '', webhook2: '', webhook3: '', emailEnabled: false, emailAddress: '', emailAddress2: '', emailAddress3: '', espProvider: '', espListId: '', emailOwner: false }

describe('Email me new leads (delivery settings)', () => {
  beforeEach(() => {
    api.fetchPageStats.mockResolvedValue({ views: 1 })
    api.listPageLeads.mockResolvedValue([])
    api.getFormSettings.mockResolvedValue(settings)
    api.saveFormSettings.mockImplementation(async (_id: string, s: any) => s)
    api.fetchDeliveryLog.mockResolvedValue([
      { id: 'd1', channel: 'email', host: 'your e-mail', ok: false, status: null, attempts: 1, error: 'your account has no verified e-mail address', at: '2026-01-01T00:00:00Z' },
      { id: 'd2', channel: 'webhook', host: 'hooks.example.com', ok: true, status: 200, attempts: 1, error: null, at: '2026-01-01T00:00:00Z' },
    ])
  })

  it('is off by default, saves when switched on, has no recipient box, and shows failures from the log', async () => {
    const { container } = render(<LeadsTab pageId="p1" published config={{}} />)
    fireEvent.click(await screen.findByText('Where leads go'))
    const box = await waitFor(() => { const el = container.querySelector('input[data-key="emailOwner"]') as HTMLInputElement | null; if (!el) throw new Error('no box'); return el })
    expect(box.checked).toBe(false)
    expect(container.querySelector('input[data-key="emailAddress"]')).toBeNull()
    fireEvent.click(box)
    fireEvent.click(screen.getByText('Save'))
    await waitFor(() => expect(api.saveFormSettings).toHaveBeenCalled())
    expect(api.saveFormSettings.mock.calls[0][1].emailOwner).toBe(true)
    expect(await screen.findByText(/E-mail alert .*your account has no verified e-mail address/)).toBeTruthy()
    expect(screen.getByText(/Webhook hooks.example.com/)).toBeTruthy()
  })

  it('reports a failed test e-mail with its reason', async () => {
    api.testOwnerEmailAlert.mockResolvedValue({ ok: false, error: 'e-mail sending is not set up on this server' })
    render(<LeadsTab pageId="p1" published config={{}} />)
    fireEvent.click(await screen.findByText('Where leads go'))
    fireEvent.click(await screen.findByText('Send test e-mail'))
    expect(await screen.findByText(/Test e-mail not sent: e-mail sending is not set up on this server/)).toBeTruthy()
  })
})
