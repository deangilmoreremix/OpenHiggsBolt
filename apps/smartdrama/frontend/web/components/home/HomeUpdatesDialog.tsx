'use client'

import { CloseOutlined, LeftOutlined } from '@ant-design/icons'
import Image from 'next/image'
import { useEffect, useId, useRef, useState } from 'react'
import type { UserNoticeDetail, UserNoticeListItem } from '~/types/business-api'
import { userNoticeDetail, userNoticeList } from '~/utils/businessApi'
import { isHomeCanvasLaunchAnnouncement } from '~/utils/homeAnnouncementBanners'
import { resolveMediaPlaybackUrl } from '~/utils/mediaFetch'
import { sanitizeDisplayHtml } from '~/utils/safeDisplayHtml'
import HomeCanvasTour from './HomeCanvasTour'
import './HomeUpdatesDialog.css'

const noticeTypeName = {
  system: 'System',
  activity: 'Events',
  update: 'Updates',
}

function NoticeDate({ value }: { value?: string | null }) {
  if (!value) return null
  return <time>{value.slice(0, 10)}</time>
}

function NoticeDetail({ item }: { item: UserNoticeDetail }) {
  const [videoFailed, setVideoFailed] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)
  const video = item.isVideo && !videoFailed ? resolveMediaPlaybackUrl(item.videoUrl ?? '') : ''
  const cover = !imageFailed ? resolveMediaPlaybackUrl(item.imageUrl ?? '') : ''
  const content = sanitizeDisplayHtml(item.content)
  const showTour = isHomeCanvasLaunchAnnouncement(item)
  return (
    <article className="home-updates-announcement">
      {video || cover ? (
        <div className="home-updates-media">
          {video ? (
            <video controls playsInline preload="metadata" poster={cover || undefined}
              src={video} aria-label={item.title} onError={() => setVideoFailed(true)} />
          ) : (
            <Image fill unoptimized sizes="(max-width: 740px) 100vw, 680px"
              src={cover} alt={item.title} onError={() => setImageFailed(true)} />
          )}
        </div>
      ) : null}
      <div className="home-updates-copy">
        <div className="home-updates-notice-meta">
          <span>{noticeTypeName[item.noticeType] ?? 'Announcement'}</span>
          <NoticeDate value={item.publishTime} />
        </div>
        <h2>{item.title}</h2>
        {item.description ? <p className="home-updates-summary">{item.description}</p> : null}
        {content ? <div className="home-updates-notice-content" dangerouslySetInnerHTML={{ __html: content }} /> : null}
      </div>
      {showTour ? <HomeCanvasTour /> : null}
    </article>
  )
}

export default function HomeUpdatesDialog({ onDismiss }: { onDismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [page, setPage] = useState(1)
  const [list, setList] = useState<Awaited<ReturnType<typeof userNoticeList>> | null>(null)
  const [listError, setListError] = useState(false)
  const [listRetry, setListRetry] = useState(0)
  const [selected, setSelected] = useState<UserNoticeListItem | null>(null)
  const [detail, setDetail] = useState<UserNoticeDetail | null>(null)
  const [detailError, setDetailError] = useState(false)
  const [detailRetry, setDetailRetry] = useState(0)

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void userNoticeList(page, controller.signal).then(result => {
      if (!controller.signal.aborted) setList(result)
    }).catch(() => {
      if (!controller.signal.aborted) setListError(true)
    })
    return () => controller.abort()
  }, [page, listRetry])

  const selectedId = selected?.id
  useEffect(() => {
    if (selectedId == null) return
    const controller = new AbortController()
    void userNoticeDetail(selectedId, controller.signal).then(result => {
      if (controller.signal.aborted) return
      if (String(result?.id) === String(selectedId)) setDetail(result)
      else setDetailError(true)
    }).catch(() => {
      if (!controller.signal.aborted) setDetailError(true)
    })
    return () => controller.abort()
  }, [selectedId, detailRetry])

  function openDetail(item: UserNoticeListItem) {
    setDetail(null)
    setDetailError(false)
    setSelected(item)
  }

  function changePage(next: number) {
    setList(null)
    setListError(false)
    setPage(next)
  }

  function close() {
    dialog.current?.close()
    onDismiss()
  }

  const showTour = detail != null && isHomeCanvasLaunchAnnouncement(detail)
  return (
    <dialog ref={dialog}
      className={showTour ? 'home-updates-dialog home-updates-dialog--tour' : 'home-updates-dialog'}
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); close() }}>
      <header className="home-updates-header">
        <div>
          {selected ? (
            <button type="button" aria-label="Back to announcements" className="home-updates-icon" onClick={() => {
              setSelected(null)
              setDetail(null)
            }}>
              <LeftOutlined aria-hidden />
            </button>
          ) : <span className="home-updates-mark">SmartDrama</span>}
          <h2 id={titleId}>{selected ? 'Announcement details' : 'Latest announcements'}</h2>
        </div>
        <button type="button" aria-label="Close dialog" className="home-updates-icon" onClick={close}>
          <CloseOutlined aria-hidden />
        </button>
      </header>

      <div className="home-updates-body">
        {selected ? (
          detail ? <NoticeDetail key={detail.id} item={detail} /> : (
            <div className="home-updates-copy" role="status">
              {detailError ? <>
                <p>Unable to read the announcement; it may have been removed.</p>
                <button type="button" className="home-updates-primary" onClick={() => {
                  setDetailError(false)
                  setDetailRetry(value => value + 1)
                }}>Retry</button>
              </> : <p>Loading announcement…</p>}
            </div>
          )
        ) : list?.rows.length ? (
          <ul className="home-updates-notice-list">
            {list.rows.map(item => (
              <li key={item.id}>
                <button type="button" onClick={() => openDetail(item)}>
                  <span className="home-updates-notice-meta">
                    {item.isTop ? <span>Pinned</span> : null}
                    <span>{noticeTypeName[item.noticeType] ?? 'Announcement'}</span>
                    <NoticeDate value={item.publishTime} />
                  </span>
                  <strong>{item.title}</strong>
                  {item.description ? <span>{item.description}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="home-updates-copy" role="status">
            {listError ? <>
              <p>Failed to load announcements.</p>
              <button type="button" className="home-updates-primary" onClick={() => {
                setListError(false)
                setListRetry(value => value + 1)
              }}>Retry</button>
            </> : <p>{list ? 'No announcements' : 'Loading announcements…'}</p>}
          </div>
        )}
      </div>

      <footer className="home-updates-footer">
        {!selected && (page > 1 || list?.hasMore) ? (
          <nav className="home-updates-pagination" aria-label="Announcement pages">
            <button type="button" disabled={page <= 1 || (!list && !listError)}
              onClick={() => changePage(page - 1)}>Previous</button>
            <span>Page {page}  </span>
            <button type="button" disabled={!list?.hasMore} onClick={() => changePage(page + 1)}>Next</button>
          </nav>
        ) : null}
        <button type="button" className="home-updates-primary" onClick={close}>Close</button>
      </footer>
    </dialog>
  )
}
