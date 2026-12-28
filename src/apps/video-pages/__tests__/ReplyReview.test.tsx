// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
const api = vi.hoisted(() => ({ listPageLeads: vi.fn(), fetchPageStats: vi.fn(), getFormSettings: vi.fn(), saveFormSettings: vi.fn(), testFormWebhooks: vi.fn(), fetchReplyUrl: vi.fn(), reviewReply: vi.fn() }))
vi.mock('@/src/lib/landingPages/api.js', () => api)
import LeadsTab, { leadsCsv } from '../LeadsTab'

afterEach(cleanup)
const PAGE = 'page123456'
const path = `${PAGE}/0b9d2a52-6f1e-4d6c-9a77-0c5f1f1e2d3a.webm`
const lead = (id: number, review?: string) => ({ id, contactId: null, who: `Visitor ${id}`, kind: 'lead-form', createdAt: '2026-01-01T00:00:00Z', answers: { 'VIDEO REPLY': path }, replyReview: review })

describe('video reply review in the Leads tab', () => {
  beforeEach(() => {
    Object.values(api).forEach((f) => f.mockReset())
    api.fetchPageStats.mockResolvedValue({ views: 1 }); api.getFormSettings.mockResolvedValue(null)
  })
  it('approves, then undoes, showing the badge each time', async () => {
    api.listPageLeads.mockResolvedValue([lead(1, 'pending')])
    api.reviewReply.mockImplementation(async (_p: string, id: number, review: string) => ({ leadId: id, review }))
    render(<LeadsTab pageId={PAGE} published />)
    const group = await screen.findByRole('group', { name: 'Review video reply from Visitor 1' })
    expect(within(group).getByTestId('reply-review-badge').textContent).toBe('Pending')
    fireEvent.click(within(group).getByRole('button', { name: 'Approve video reply from Visitor 1' }))
    await waitFor(() => expect(within(group).getByTestId('reply-review-badge').textContent).toBe('Approved'))
    expect(api.reviewReply).toHaveBeenCalledWith(PAGE, 1, 'approved')
    fireEvent.click(within(group).getByRole('button', { name: /Undo/ }))
    await waitFor(() => expect(within(group).getByTestId('reply-review-badge').textContent).toBe('Pending'))
    expect(api.reviewReply).toHaveBeenLastCalledWith(PAGE, 1, 'pending')
  })
  it('shows a rejected reply dimmed but still playable', async () => {
    api.listPageLeads.mockResolvedValue([lead(2, 'rejected')])
    api.fetchReplyUrl.mockResolvedValue('https://files.test/v.webm')
    const { container } = render(<LeadsTab pageId={PAGE} published />)
    expect((await screen.findByTestId('reply-review-badge')).textContent).toBe('Rejected')
    // only the player is dimmed: the badge and buttons keep full-contrast text
    expect(container.querySelector('[data-testid="reply-player"]')?.className).toContain('opacity-60')
    expect(container.querySelector('[data-review="rejected"]')?.className).not.toContain('opacity')
    expect(screen.getByTestId('reply-review-badge').closest('[class*="opacity"]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Play video reply from Visitor 2' }))
    const video = await screen.findByLabelText('Video reply from Visitor 2 (rejected)')
    await waitFor(() => expect(document.activeElement).toBe(video))   // focus moves to the video once it has loaded
  })
  it('disables the buttons while saving and shows a failure in an alert, keeping the old state', async () => {
    api.listPageLeads.mockResolvedValue([lead(3)])
    let fail: (e: Error) => void = () => {}
    api.reviewReply.mockImplementation(() => new Promise((_, rej) => { fail = rej }))
    render(<LeadsTab pageId={PAGE} published />)
    const approve = await screen.findByRole('button', { name: 'Approve video reply from Visitor 3' })
    fireEvent.click(approve)
    await waitFor(() => expect((approve as HTMLButtonElement).disabled).toBe(true))
    expect((screen.getByRole('button', { name: 'Reject video reply from Visitor 3' }) as HTMLButtonElement).disabled).toBe(true)
    fail(new Error('Reply review is not available yet'))
    expect((await screen.findByRole('alert')).textContent).toBe('Reply review is not available yet')
    expect(screen.getByTestId('reply-review-badge').textContent).toBe('Pending')
    expect((screen.getByRole('button', { name: 'Approve video reply from Visitor 3' }) as HTMLButtonElement).disabled).toBe(false)
  })
  it('adds a Reply review column to the CSV only once something was reviewed', () => {
    const none = leadsCsv([lead(1, 'pending')] as any, { source: true }).split('\r\n')[0]
    expect(none).not.toContain('Reply review')
    const [head, row] = leadsCsv([lead(1, 'approved')] as any, { source: true }).split('\r\n')
    expect(head).toContain('"Reply review"')
    expect(row).toContain('"Approved"')
  })
})
