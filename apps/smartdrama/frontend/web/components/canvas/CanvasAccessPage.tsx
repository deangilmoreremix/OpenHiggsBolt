'use client'

import { ArrowRightOutlined, LockOutlined } from '@ant-design/icons'
import { Button, Input, Result, Spin, message } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useUserStore } from '@/stores/user'
import { openLoginModal } from '@/stores/loginModal'
import { canvasApplicationApply, canvasShareDetail } from '@/utils/business/canvas'
import type { CanvasApplication, CanvasShareDetail } from '@/types/canvas-api'
import { StudioFreeThemeProvider } from '@/components/studio/theme/StudioFreeThemeProvider'
import { StudioFreeThemeSwitch } from '@/components/studio/theme/StudioFreeThemeSwitch'
import {
  CANVAS_PROJECT_PAGE_REL,
  CANVAS_PROJECT_PAGE_TARGET,
  canvasProjectHref
} from '@/utils/canvas/canvasProjectNavigation'
import { CanvasReadonlySnapshot } from './CanvasReadonlySnapshot'
import './canvas-access-page.css'

const INVITE_TOKEN_KEY = 'aid-canvas-invite-token'
const SHARE_TOKEN_KEY = 'aid-canvas-share-token'

function readFragmentToken(storageKey: string): string {
  const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const fromHash = String(fragment.get('token') || '').trim()
  if (fromHash) sessionStorage.setItem(storageKey, fromHash)
  if (window.location.hash) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
  return fromHash || String(sessionStorage.getItem(storageKey) || '').trim()
}

function errorText(error: unknown, fallback: string) {
  const detail = error as { msg?: string; message?: string }
  return detail?.msg || detail?.message || fallback
}

export function CanvasInviteAccessPage() {
  return <StudioFreeThemeProvider enabled syncWithSiteTheme><CanvasInviteAccessContent /></StudioFreeThemeProvider>
}

function CanvasInviteAccessContent() {
  const router = useRouter()
  const token = useUserStore((state) => state.token)
  const [inviteToken, setInviteToken] = useState('')
  const [messageText, setMessageText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [application, setApplication] = useState<CanvasApplication | null>(null)

  // Fragment 凭证只能在浏览器挂载后读取，并需立即从地址栏移除。
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setInviteToken(readFragmentToken(INVITE_TOKEN_KEY)), [])

  async function apply() {
    if (!token) {
      openLoginModal()
      return
    }
    if (!inviteToken || submitting) return
    setSubmitting(true)
    try {
      const result = await canvasApplicationApply({ inviteToken, message: messageText.trim() || undefined })
      setApplication(result)
      sessionStorage.removeItem(INVITE_TOKEN_KEY)
      message.success(result.status === 'APPROVED' ? 'You joined this canvas' : 'Request submitted')
    } catch (error: unknown) {
      message.error(errorText(error, 'Failed to submit join request'))
    } finally {
      setSubmitting(false)
    }
  }

  if (!inviteToken && !application) {
    return <CanvasAccessShell><Result status="warning" title="Invite link unavailable" subTitle="The link lacks an invite token, or the browser cleared it." extra={<Button onClick={() => router.push('/')}>Back to home</Button>} /></CanvasAccessShell>
  }
  if (application) {
    const approved = application.status === 'APPROVED'
    return (
      <CanvasAccessShell>
        <Result
          status={approved ? 'success' : 'info'}
          title={approved ? 'Joined the free canvas' : 'Join request submitted'}
          subTitle={approved ? 'You can now open the project and collaborate.' : 'Once the owner approves, the canvas appears under "My works > Canvas".'}
          extra={approved ? <Button type="primary" href={canvasProjectHref(String(application.projectId))} target={CANVAS_PROJECT_PAGE_TARGET} rel={CANVAS_PROJECT_PAGE_REL}>Open canvas</Button> : <Button onClick={() => router.push('/works?tab=canvas')}>View my canvases</Button>}
        />
      </CanvasAccessShell>
    )
  }
  return (
    <CanvasAccessShell>
      <div className="canvas-access-card">
        <span className="canvas-access-card__icon"><LockOutlined /></span>
        <h1>Join free canvas</h1>
        <p>An invite does not grant access directly; the project owner must approve your request.</p>
        <Input.TextArea value={messageText} maxLength={500} showCount autoSize={{ minRows: 3, maxRows: 6 }} placeholder="Message to the project owner (optional)" onChange={(event) => setMessageText(event.target.value)} />
        <Button type="primary" size="large" block loading={submitting} onClick={() => void apply()}>{token ? 'Submit join request' : 'Sign in to apply'} <ArrowRightOutlined /></Button>
      </div>
    </CanvasAccessShell>
  )
}

export function CanvasShareAccessPage() {
  return <StudioFreeThemeProvider enabled syncWithSiteTheme><CanvasShareAccessContent /></StudioFreeThemeProvider>
}

function CanvasShareAccessContent() {
  const token = useUserStore((state) => state.token)
  const [shareToken, setShareToken] = useState('')
  const [loading, setLoading] = useState(false)
  const [detail, setDetail] = useState<CanvasShareDetail | null>(null)
  const [error, setError] = useState('')
  const [retryRevision, setRetryRevision] = useState(0)

  // Fragment 凭证只能在浏览器挂载后读取，并需立即从地址栏移除。
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setShareToken(readFragmentToken(SHARE_TOKEN_KEY)), [])

  useEffect(() => {
    if (!shareToken || !token) return
    let active = true
    // 分享详情请求是该 effect 同步的外部系统，加载态与请求生命周期保持一致。
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true)
    setError('')
    void canvasShareDetail(shareToken)
      .then((result) => {
        if (!active) return
        setDetail(result)
        sessionStorage.removeItem(SHARE_TOKEN_KEY)
      })
      .catch((requestError: unknown) => {
        if (active) setError(errorText(requestError, 'Share link expired or inaccessible'))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [retryRevision, shareToken, token])

  const content = useMemo(() => {
    if (!shareToken) return <Result status="warning" title="Share link unavailable" subTitle="The link lacks a share token, or the browser cleared it." />
    if (!token) return <div className="canvas-access-card"><span className="canvas-access-card__icon"><LockOutlined /></span><h1>Sign in to view canvas</h1><p>This link is a read-only snapshot and grants no editing rights.</p><Button type="primary" size="large" block onClick={() => openLoginModal()}>Sign in and view</Button></div>
    if (loading) return <div className="canvas-access-loading"><Spin size="large" /><span>Loading canvas snapshot…</span></div>
    if (error) return <Result status="warning" title="Share link unavailable" subTitle={error} extra={<Button onClick={() => setRetryRevision((value) => value + 1)}>Reload</Button>} />
    if (detail) return <CanvasReadonlySnapshot detail={detail} />
    return null
  }, [detail, error, loading, shareToken, token])

  return detail ? content : <CanvasAccessShell>{content}</CanvasAccessShell>
}

function CanvasAccessShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="canvas-access-page">
      <div className="canvas-access-page__brand">AI·D <span>STUDIO</span></div>
      <StudioFreeThemeSwitch className="canvas-access-page__theme" />
      {children}
    </main>
  )
}
