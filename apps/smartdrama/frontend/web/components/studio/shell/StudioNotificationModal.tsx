'use client'

import { BellOutlined, CheckOutlined, DownOutlined, MailOutlined } from '@ant-design/icons'
import { Modal } from 'antd'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { StudioCanvasCollapse } from '@/components/studio/canvas/StudioCanvasCollapse'
import type { StudioNotificationClient, StudioNotificationView } from '@/utils/studio/studioNotificationClient'
import { markdownToAssistantConversationHtml } from '@/utils/htmlPlain'
import './studio-notifications.css'

function MessagePlaceholder({ icon, title }: { icon: ReactNode; title: string }) {
  return <div className="studio-notifications__empty" role="status">
    <span aria-hidden="true">{icon}</span>
    <strong>{title}</strong>
  </div>
}

function NotificationBody({ id, children }: { id: string; children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null)
  const [retained, setRetained] = useState(children)
  const open = children !== null

  // Keep the outgoing body mounted until the shared collapse finishes shrinking.
  if (open && retained !== children) setRetained(children)
  useEffect(() => {
    if (open || retained === null) return
    let current = true
    const animations = host.current?.getAnimations({ subtree: true }) ?? []
    void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (current) setRetained(null)
    })
    return () => { current = false }
  }, [open, retained])

  return <div ref={host}>
    <StudioCanvasCollapse id={id} open={open}>
      <div className="studio-notifications__body">{children ?? retained}</div>
    </StudioCanvasCollapse>
  </div>
}

export function StudioNotificationModal({ client, state }: { client: StudioNotificationClient; state: StudioNotificationView }) {
  const list = useRef<HTMLElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const bodyId = useId()
  const detail = state.detail?.id === state.selectedId ? state.detail : null
  const selectedRowVisible = state.rows.some(row => row.id === state.selectedId)
  const more = state.pageNum * state.pageSize < state.total
  const html = useMemo(() => detail?.contentFormat === 'MARKDOWN' ? markdownToAssistantConversationHtml(detail.content) : '', [detail])

  useEffect(() => {
    if (state.open && selectedRowVisible && detail && !state.detailLoading && !state.detailError) {
      void client.markDisplayed(detail.id)
    }
  }, [client, state.open, selectedRowVisible, detail, state.detailLoading, state.detailError])

  useEffect(() => {
    if (state.open && state.selectedId && !state.loading && !state.error && !selectedRowVisible) client.clearSelection()
  }, [client, state.open, state.selectedId, state.loading, state.error, selectedRowVisible])

  useEffect(() => {
    if (!state.open || !more || state.loading || state.error || state.updated || !list.current || !end.current) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) client.loadMore()
    }, { root: list.current, rootMargin: '0px 0px 60px' })
    observer.observe(end.current)
    return () => observer.disconnect()
  }, [client, more, state.open, state.loading, state.error, state.updated, state.pageNum, state.selectedId])

  useEffect(() => { list.current?.scrollTo({ top: 0 }) }, [state.open, state.unreadOnly])

  return (
    <Modal open={state.open} onCancel={client.close} footer={null} centered width={880}
      styles={{ container: { padding: 0 }, header: { margin: 0 }, body: { padding: 0 } }}
      className="studio-notification-modal" title={
        <div className="studio-notification-title">
          <strong>Notifications</strong><small>Official notices, product news and account messages</small>
        </div>
      }>
      <div className="studio-notifications">
        <aside className="studio-notifications__sidebar" aria-label="Filter messages">
          <div className="studio-notifications__channel">
            <MailOutlined aria-hidden="true" />
            <strong>Official notices</strong>
            {state.unreadCount > 0 && (
              <span className="app-notification-badge" role="img" aria-label={`${state.unreadCount} unread notifications`}>
                {state.unreadCount > 99 ? '99+' : state.unreadCount}
              </span>
            )}
          </div>
          <div className="studio-notifications__filters" role="group" aria-label="Read status filter">
            <button type="button" aria-pressed={!state.unreadOnly} onClick={() => client.setUnreadOnly(false)}>All</button>
            <button type="button" aria-pressed={state.unreadOnly} onClick={() => client.setUnreadOnly(true)}>Unread</button>
          </div>
          <button type="button" className="studio-notifications__read-all" disabled={!state.unreadCount || state.readAllBusy}
            onClick={() => void client.readAll()}>
            <CheckOutlined aria-hidden="true" /> Mark all read
          </button>
        </aside>

        <section ref={list} className="studio-notifications__list" aria-label="Message list" tabIndex={0} aria-busy={state.loading}>
          {state.rows.map(row => {
            const expanded = state.selectedId === row.id
            const loading = expanded && state.detailLoading
            const rowBodyId = `${bodyId}-${row.id}`
            return <article key={row.id} className="studio-notifications__card">
              <button type="button" className="studio-notifications__row" aria-expanded={expanded} aria-busy={loading}
                aria-controls={rowBodyId} onClick={() => expanded ? client.clearSelection() : void client.select(row.id)}>
                <span className="studio-notifications__row-title">
                  {!row.isRead && <i role="img" aria-label="Unread" />}
                  <strong>{row.title}</strong>
                </span>
                <span className="studio-notifications__disclosure">
                  {expanded ? 'Collapse' : 'Expand'} <DownOutlined aria-hidden="true" />
                </span>
                <time>{row.publishTime}</time>
                {(row.summary || loading) && <span className="studio-notifications__preview" aria-hidden={expanded && !loading}>
                  <span className="studio-notifications__summary">{loading ? 'Loading message…' : row.summary}</span>
                </span>}
              </button>
              <NotificationBody id={rowBodyId}>
                {expanded && (detail || state.detailError) ? <>
                  {detail?.contentFormat === 'MARKDOWN' ? (
                    <div className="studio-notifications__markdown" dangerouslySetInnerHTML={{ __html: html }} />
                  ) : detail ? <p className="studio-notifications__plain">{detail.content}</p> : null}
                  {state.detailError && <div role="alert" className="studio-notifications__error">{state.detailError}
                    <button type="button" onClick={() => {
                      if (detail) void client.markDisplayed(detail.id)
                      else void client.select(row.id)
                    }}>Retry</button>
                  </div>}
                </> : null}
              </NotificationBody>
            </article>
          })}
          {!state.rows.length && !state.loading && !state.error && (
            <MessagePlaceholder icon={<BellOutlined />} title={state.unreadOnly ? 'No unread notifications' : 'No notifications'} />
          )}
          {state.error && <div role="alert" className="studio-notifications__error">{state.error}
            <button type="button" onClick={client.retryList}>Retry</button>
          </div>}
          {state.loading && <p className="studio-notifications__loading" role="status">Loading messages…</p>}
          <div ref={end} className="studio-notifications__end" aria-hidden="true" />
        </section>
      </div>
    </Modal>
  )
}
