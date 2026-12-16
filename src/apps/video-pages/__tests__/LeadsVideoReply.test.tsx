// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React, { useState } from 'react'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
const api = vi.hoisted(() => ({ listPageLeads: vi.fn(), listVideoReplies: vi.fn(), fetchPageStats: vi.fn(), getFormSettings: vi.fn(), saveFormSettings: vi.fn(), testFormWebhooks: vi.fn() }))
vi.mock('@/src/lib/landingPages/api.js', () => api)
import LeadsTab from '../LeadsTab'
import QualificationPanel from '../QualificationPanel'

afterEach(cleanup)

const lead = (id: string, who: string, contactId: string | null, answers: Record<string, string>) => ({ id, contactId, who, kind: 'lead-form', createdAt: '2026-01-01T00:00:00Z', answers })
const rule = { id: 'v', key: 'video_reply', op: 'equals', value: 'yes', points: 25, reason: 'Sent a video reply' }

describe('video reply scoring in the Leads tab', () => {
  beforeEach(() => {
    api.fetchPageStats.mockResolvedValue({ views: 10 })
    api.getFormSettings.mockResolvedValue(null)
    api.listPageLeads.mockResolvedValue([
      lead('1', 'Dana', 'contact01', { EMAIL: 'dana@acme.io' }),
      lead('2', 'Eli', null, { EMAIL: 'Eli@Acme.io' }),
      lead('3', 'Fay', null, { EMAIL: 'fay@acme.io' }),
    ])
    api.listVideoReplies.mockResolvedValue([
      { id: 'a', page_id: 'p1', contact_id: 'contact01', email: null, status: 'new', mime: 'video/webm', duration_s: 10, size_bytes: 10, created_at: '2026-01-02T00:00:00Z', name: null, consent_at: 'x' },
      { id: 'b', page_id: 'p1', contact_id: null, email: 'eli@acme.io', status: 'new', mime: 'video/webm', duration_s: 10, size_bytes: 10, created_at: '2026-01-02T00:00:00Z', name: null, consent_at: 'x' },
    ])
  })

  it('gives the owner\'s video_reply rule to leads matched by personal link or e-mail, and only those', async () => {
    render(<LeadsTab pageId="p1" published config={{ qualification: { rules: [rule] } }} />)
    await waitFor(() => expect(screen.getAllByText('Video reply').length).toBe(2))
    expect(screen.getAllByText('25 · Low match')).toHaveLength(2)
    expect(screen.getAllByText('0 · Low match')).toHaveLength(1)
    const chips = screen.getAllByText('Video reply')
    expect(chips.map((c) => c.closest('tr')?.textContent || '').join(' ')).toMatch(/Dana.*Eli|Eli.*Dana/)
    expect(screen.getByText('Fay').closest('tr')?.textContent).not.toMatch(/Video reply/)
  })

  it('does not change the answers a lead actually gave (no video_reply column)', async () => {
    render(<LeadsTab pageId="p1" published config={{ qualification: { rules: [rule] } }} />)
    await screen.findAllByText('Video reply')
    expect(screen.queryByText('video_reply')).toBeNull()
  })

  it('the Form and scoring panel can add the one-click rule, once', () => {
    function Host() {
      const [form, setForm] = useState<any>({ fields: [], rules: [] })
      return <QualificationPanel form={form} onChange={setForm} />
    }
    render(<Host />)
    const add = screen.getByRole('button', { name: /Points for a video reply/ }) as HTMLButtonElement
    fireEvent.click(add)
    expect((screen.getByLabelText('Rule 1 question') as HTMLSelectElement).value).toBe('video_reply')
    expect((screen.getByLabelText('Rule 1 value') as HTMLInputElement).value).toBe('yes')
    expect((screen.getByLabelText('Rule 1 points') as HTMLInputElement).value).toBe('15')
    expect((screen.getByRole('button', { name: /Points for a video reply/ }) as HTMLButtonElement).disabled).toBe(true)
  })
})
