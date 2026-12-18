// @vitest-environment jsdom
// The opt-in "approve and publish" path of the Social Publish modal (components/SocialPublishModal.tsx), behind the
// NEXT_PUBLIC_POSTMILL_APPROVAL_FLOW / localStorage postmill_approval_flow flag. Flag OFF (default) is the existing path, untouched;
// flag ON shows the exact post and publishes only after a (server-signed) approval, through the Postmill host.
// The server, MuAPI and Clerk are fakes here: nothing is live.
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import React from 'react'

const mocks = vi.hoisted(() => ({
  pub: vi.fn(), poll: vi.fn(), upload: vi.fn(), list: vi.fn(), thumb: vi.fn(),
  approvePublish: vi.fn(), publishApproved: vi.fn(), createHost: vi.fn(),
}))
vi.mock('@/lib/muapi', () => {
  const p = (platform: string) => (key: string, payload: any) => mocks.pub(platform, key, payload)
  return {
    listExternalSocialAccounts: (...a: unknown[]) => mocks.list(...a),
    connectSocialAccount: vi.fn(),
    disconnectExternalSocialAccount: vi.fn(),
    publishToYouTube: p('youtube'), publishToInstagram: p('instagram'), publishToTikTok: p('tiktok'),
    publishToFacebook: p('facebook'), publishToLinkedIn: p('linkedin'), publishToPinterest: p('pinterest'),
    publishToThreads: p('threads'), publishToX: p('x'),
    pollSocialResult: (...a: unknown[]) => mocks.poll(...a),
    uploadPublishMedia: (...a: unknown[]) => mocks.upload(...a),
    setYouTubeThumbnail: (...a: unknown[]) => mocks.thumb(...a),
  }
})
// The Postmill host: a fake server-side approval client and a fake MuAPI publish service. Nothing real is called.
vi.mock('@/lib/postmill/postmillHost', async () => {
  const { buildPublishContent } = await import('../services/postmill/host-core/src/content')
  return {
    APPROVALS_ENDPOINT: '/fake',
    currentClerkUserId: () => 'user_1',
    createApprovalClient: () => ({
      approvePublish: async (content: any, extra: any) => {
        mocks.approvePublish(content, extra)
        const built: any = buildPublishContent(content, 'user_1')
        const platforms = [...new Set(built.content.destinations.map((d: any) => d.platform))]
        return { ok: true, summary: built.summary, approval: { postId: content.postId, platforms, contentHash: built.contentHash, approvedBy: 'user_1', approvedAt: 'a', expiresAt: 'b', action: 'publish_now', signature: 'sig' } }
      },
    }),
    createPostmillHost: (opts: any) => { mocks.createHost(opts); return { publishApproved: mocks.publishApproved } },
  }
})

import SocialPublishModal from '@/components/SocialPublishModal'

const KEY = 'muapi-test-key'
const emptyCopy = { master: '', platforms: {}, variants: [] } as any

function Harness({ dests }: { dests?: any[] }) {
  const [step, setStep] = React.useState(3)
  const [writeCopy, setWrite] = React.useState<any>({ ...emptyCopy, master: 'Hello world #ai', title: 'Launch day' })
  const [social, setSocial] = React.useState<any>({ ...emptyCopy })
  const [thumb, setThumb] = React.useState<any>({})
  const [d, setDests] = React.useState<any[]>(dests ?? [
    { id: 'youtube:1', platform: 'youtube', accountId: '1', accountName: 'My channel', enabled: true, settings: {} },
    { id: 'x:2', platform: 'x', accountId: '2', accountName: '@me', enabled: true, settings: {} },
  ])
  const [results, setResults] = React.useState<any[]>([])
  return (
    <SocialPublishModal
      open onClose={() => {}} apiKey={KEY} currentStep={step} setCurrentStep={setStep}
      asset={{ type: 'video', url: 'https://cdn.muapi.ai/v.mp4' }}
      writeCopy={writeCopy} socialCopy={social} thumbnail={thumb} destinations={d} publishResults={results}
      updateWriteCopy={setWrite} updateSocialCopy={setSocial} updateThumbnail={(t: any) => setThumb((x: any) => ({ ...x, ...t }))}
      updateDestinations={setDests} updatePublishResults={setResults}
    />
  )
}

const okResult = (platform: string, accountId: string, extra: any = {}) => ({ platform, accountId, status: 'published', attempted: true, idempotencyKey: 'k', attempts: 1, url: `https://example.com/${platform}`, ...extra })

beforeEach(() => {
  Object.values(mocks).forEach((m) => (m as any).mockReset())
  mocks.pub.mockImplementation(async (platform: string) => ({ request_id: `req-${platform}` }))
  mocks.poll.mockResolvedValue({ status: 'completed', output: { url: 'https://example.com/post/1' } })
  mocks.list.mockResolvedValue([])
  mocks.publishApproved.mockImplementation(async (content: any) => ({
    postId: content.postId, summary: {}, partialFailure: false, estimatedCostUsd: 0,
    results: content.destinations.filter((x: any) => x.enabled).map((x: any) => okResult(x.platform, x.accountId)),
  }))
  window.localStorage.removeItem('postmill_approval_flow')
})
afterEach(() => { cleanup(); window.localStorage.removeItem('postmill_approval_flow') })

describe('Social Publish modal: approval flow', () => {
  it('flag OFF (default): the existing path publishes, no dialog, no approval, no Postmill host', async () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: /^Publish \(2\)/ }))
    await waitFor(() => expect(mocks.pub).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('dialog', { name: /publish now/i })).toBeNull()
    expect(mocks.approvePublish).not.toHaveBeenCalled()
    expect(mocks.publishApproved).not.toHaveBeenCalled()
  })

  it('flag ON: shows exactly what goes out and publishes nothing until approved', async () => {
    window.localStorage.setItem('postmill_approval_flow', '1')
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: /^Publish \(2\)/ }))
    const buttons = await screen.findAllByRole('button', { name: /Publish now to YouTube and X/ })
    expect(buttons.length).toBeGreaterThan(0)
    const dialog = document.querySelector('[aria-labelledby="postmill-approval-title"]') as HTMLElement
    expect(dialog.textContent).toContain('https://cdn.muapi.ai/v.mp4')
    expect(dialog.textContent).toMatch(/Launch day|Hello world/)
    expect(mocks.pub).not.toHaveBeenCalled()
    expect(mocks.publishApproved).not.toHaveBeenCalled()
    expect(mocks.approvePublish).not.toHaveBeenCalled()
  })

  it('flag ON: Cancel sends nothing, ever', async () => {
    window.localStorage.setItem('postmill_approval_flow', '1')
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: /^Publish \(2\)/ }))
    await screen.findAllByRole('button', { name: /Publish now to YouTube and X/ })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /Publish now to YouTube and X/ })).toBeNull())
    expect(mocks.approvePublish).not.toHaveBeenCalled()
    expect(mocks.publishApproved).not.toHaveBeenCalled()
    expect(mocks.pub).not.toHaveBeenCalled()
  })

  it('flag ON: approving publishes once through the approved path, never the legacy one', async () => {
    window.localStorage.setItem('postmill_approval_flow', '1')
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: /^Publish \(2\)/ }))
    const dialogButton = (await screen.findAllByRole('button', { name: /Publish now to YouTube and X/ })).find((b) => b.getAttribute('data-action') === 'approve-publish')!
    fireEvent.click(dialogButton)
    await screen.findByText('Published successfully')
    expect(mocks.approvePublish).toHaveBeenCalledTimes(1)
    const sent = mocks.approvePublish.mock.calls[0][0]
    expect(sent.destinations.map((x: any) => `${x.platform}:${x.accountId}`)).toEqual(['youtube:1', 'x:2'])
    expect(sent.copy).toMatchObject({ master: 'Hello world #ai', title: 'Launch day' })
    expect(JSON.stringify(sent)).not.toMatch(/schedule|calendar|publishAt/i)
    expect(mocks.publishApproved).toHaveBeenCalledTimes(1)
    expect(mocks.publishApproved.mock.calls[0][1]).toMatchObject({ approvedBy: 'user_1', action: 'publish_now' })
    expect(mocks.createHost.mock.calls[0][0].userId).toBe('user_1')
    expect(mocks.createHost.mock.calls[0][0].getApiKey()).toBe(KEY)
    expect(mocks.pub).not.toHaveBeenCalled()
  })

  it('flag ON: an unconfirmed (uncertain) post is a failure that says do not publish it again', async () => {
    window.localStorage.setItem('postmill_approval_flow', '1')
    mocks.publishApproved.mockResolvedValue({
      postId: 'p', summary: {}, partialFailure: false, estimatedCostUsd: 0,
      results: [okResult('youtube', '1'), { ...okResult('x', '2'), status: 'uncertain', url: undefined, requestId: 'req-x' }],
    })
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: /^Publish \(2\)/ }))
    const dialogButton = (await screen.findAllByRole('button', { name: /Publish now to YouTube and X/ })).find((b) => b.getAttribute('data-action') === 'approve-publish')!
    fireEvent.click(dialogButton)
    await screen.findByText(/Do not publish it again/)
    expect(mocks.pub).not.toHaveBeenCalled()
  })

  it('flag ON: per-destination Retry also goes through the approval dialog, not around it', async () => {
    window.localStorage.setItem('postmill_approval_flow', '1')
    mocks.publishApproved.mockResolvedValueOnce({
      postId: 'p', summary: {}, partialFailure: true, estimatedCostUsd: 0,
      results: [okResult('youtube', '1'), { ...okResult('x', '2'), status: 'failed', url: undefined, error: 'rejected: too long' }],
    })
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: /^Publish \(2\)/ }))
    fireEvent.click((await screen.findAllByRole('button', { name: /Publish now to YouTube and X/ })).find((b) => b.getAttribute('data-action') === 'approve-publish')!)
    fireEvent.click(await screen.findByRole('button', { name: /Retry/ }))
    // Only the failed destination is asked about, and nothing is sent before the person approves again.
    await screen.findByRole('button', { name: /Publish now to X$/ })
    expect(mocks.publishApproved).toHaveBeenCalledTimes(1)
    expect(mocks.pub).not.toHaveBeenCalled()
  })
})
