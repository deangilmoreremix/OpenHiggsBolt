// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react'

const api = {
  listVideoReplies: vi.fn(),
  setVideoReplyStatus: vi.fn(async () => ({})),
  signVideoReply: vi.fn(async () => 'https://signed.example/v?token=abc'),
  deleteVideoReply: vi.fn(async () => ({ ok: true })),
}
vi.mock('@/src/lib/landingPages/api.js', () => api)
const { default: VideoRepliesPanel, filterReplies, fmtDuration, fmtSize } = await import('../VideoRepliesPanel')

const rows = () => [
  { id: 'id-new-0001', page_id: 'page00001', contact_id: 'contact01', mime: 'video/webm', duration_s: 31.5, size_bytes: 3_500_000, status: 'new', name: 'Ann', email: 'a@gmail.com', created_at: '2026-12-10T10:00:00Z', consent_at: 'x' },
  { id: 'id-old-0002', page_id: 'page00001', contact_id: null, mime: 'video/mp4', duration_s: 8, size_bytes: 400_000, status: 'archived', name: null, email: null, created_at: '2026-12-09T10:00:00Z', consent_at: 'x' },
]

beforeEach(() => { Object.values(api).forEach((f) => f.mockClear()); api.listVideoReplies.mockResolvedValue(rows()) })
afterEach(cleanup)

describe('formatting and filters (pure)', () => {
  it('filters and formats', () => {
    expect(filterReplies(rows() as any, 'open')).toHaveLength(1)
    expect(filterReplies(rows() as any, 'all')).toHaveLength(2)
    expect(filterReplies(rows() as any, 'archived')[0].id).toBe('id-old-0002')
    expect(fmtDuration(65)).toBe('1:05'); expect(fmtSize(900)).toBe('1 KB'); expect(fmtSize(3_500_000)).toBe('3.3 MB')
  })
})

describe('video replies panel', () => {
  it('lists non-archived replies first, shows who and how long, and has a filter', async () => {
    const onLoaded = vi.fn()
    render(<VideoRepliesPanel pageId="page00001" onLoaded={onLoaded} contactName={(id) => (id ? 'Ann Lee' : '')} />)
    expect(await screen.findByText(/Ann · a@gmail.com · Ann Lee/)).toBeTruthy()
    expect(screen.getByText(/0:32 · 3.3 MB/)).toBeTruthy()
    expect(document.querySelectorAll('[data-reply]')).toHaveLength(1)
    expect(onLoaded).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ id: 'id-new-0001' })]))
    fireEvent.change(screen.getByLabelText('Show video replies'), { target: { value: 'all' } })
    expect(document.querySelectorAll('[data-reply]')).toHaveLength(2)
  })

  it('asks for a signed link only when Play is pressed, then marks the reply seen', async () => {
    render(<VideoRepliesPanel pageId="page00001" />)
    await screen.findByText(/Ann/)
    expect(api.signVideoReply).not.toHaveBeenCalled()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Play' })) })
    await waitFor(() => expect(api.signVideoReply).toHaveBeenCalledWith('page00001', 'id-new-0001'))
    expect(document.querySelector('video')?.getAttribute('src')).toBe('https://signed.example/v?token=abc')
    await waitFor(() => expect(api.setVideoReplyStatus).toHaveBeenCalledWith('page00001', 'id-new-0001', 'seen'))
    await waitFor(() => expect(document.querySelector('[data-status]')?.getAttribute('data-status')).toBe('seen'))
  })

  it('delete needs a confirmation and removes the row; cancelling keeps everything', async () => {
    const confirmFn = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true)
    render(<VideoRepliesPanel pageId="page00001" confirmFn={confirmFn} />)
    await screen.findByText(/Ann/)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Delete' })) })
    expect(api.deleteVideoReply).not.toHaveBeenCalled()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Delete' })) })
    await waitFor(() => expect(api.deleteVideoReply).toHaveBeenCalledWith('page00001', 'id-new-0001'))
    await waitFor(() => expect(screen.getByText(/Nothing to show for this filter|No video replies yet/)).toBeTruthy())
  })

  it('shows the error and keeps the reply when a delete fails', async () => {
    api.deleteVideoReply.mockRejectedValueOnce(new Error('Could not delete the video file, so the reply was kept.'))
    render(<VideoRepliesPanel pageId="page00001" confirmFn={() => true} />)
    await screen.findByText(/Ann/)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Delete' })) })
    expect(await screen.findByText(/reply was kept/)).toBeTruthy()
    expect(document.querySelectorAll('[data-reply]')).toHaveLength(1)
  })

  it('says the feature is not available yet when the list cannot be loaded', async () => {
    api.listVideoReplies.mockRejectedValueOnce(Object.assign(new Error('Video replies are not available yet'), { status: 503 }))
    render(<VideoRepliesPanel pageId="page00001" />)
    expect(await screen.findByText('Video replies are not available yet.')).toBeTruthy()
  })
})
