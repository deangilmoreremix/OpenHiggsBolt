'use client'

import { StudioCanvasPopover } from '@/components/studio/canvas/StudioCanvasPopover'
import { useRef, useState, type ReactNode } from 'react'
import { STUDIO_DEPTH_DEMO } from '@/utils/studio/studioVideoDepth'
import { inspectMediaUrl } from '@/utils/mediaUrlPolicy'
import '../composer/studio-video-depth.css'

function DepthDemo({ sourceUrl }: { sourceUrl: string }) {
  const afterRef = useRef<HTMLVideoElement>(null)
  const [beforeReady, setBeforeReady] = useState(false)
  const [afterReady, setAfterReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const hasPair = Boolean(STUDIO_DEPTH_DEMO.before && STUDIO_DEPTH_DEMO.after)
  const beforeUrl = hasPair ? STUDIO_DEPTH_DEMO.before : sourceUrl
  const afterUrl = STUDIO_DEPTH_DEMO.after
  const comparing = hasPair && beforeReady && afterReady && !failed
  return (
    <div className={`studio-video-depth-demo${comparing ? ' is-comparing' : ''}`} aria-label="Depth motion capture demo">
      <video
        src={inspectMediaUrl(beforeUrl).allowed ? beforeUrl : ''}
        autoPlay muted loop playsInline preload="auto"
        onCanPlay={() => setBeforeReady(true)}
        onError={() => setFailed(true)}
        onTimeUpdate={(event) => {
          const after = afterRef.current
          if (after && afterReady && Math.abs(after.currentTime - event.currentTarget.currentTime) > 0.25) {
            after.currentTime = event.currentTarget.currentTime
          }
        }}
      />
      <span className="studio-video-depth-demo__label">{hasPair ? 'Original' : 'Current source video'}</span>
      {hasPair && !failed ? (
        <div className="studio-video-depth-demo__after">
          <video ref={afterRef} src={inspectMediaUrl(afterUrl).allowed ? afterUrl : ''}
            autoPlay muted loop playsInline preload="auto"
            onCanPlay={() => setAfterReady(true)} onError={() => setFailed(true)} />
          <span>Depth motion capture</span>
        </div>
      ) : null}
      {failed ? <p role="status">Demo video can't be played</p> : !hasPair ? <p>Before/after demo not configured</p> : null}
    </div>
  )
}

/** 子弹层锚定完整菜单项，由同一个画布 Popover 定位系统处理缩放和边界翻转。 */
export function StudioVideoDepthIntro({ open, sourceUrl, onClose, onConfirm, children }: {
  open: boolean
  sourceUrl: string
  onClose: () => void
  onConfirm: () => void
  children: ReactNode
}) {
  const confirming = useRef(false)
  return (
    <StudioCanvasPopover open={open} trigger={[]} placement="rightTop" arrow={false} destroyOnHidden
      getPopupContainer={(element) => element.closest('.studio-canvas') ?? document.body}
      classNames={{ root: 'studio-composer-popover studio-composer-popover--canvas studio-video-depth-popover' }}
      content={open ? (
        <section className="studio-video-depth-intro nodrag nowheel" role="dialog" aria-label="About depth motion capture"
          onPointerDown={(event) => event.stopPropagation()}
          onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Escape') onClose() }}>
          <DepthDemo sourceUrl={sourceUrl} />
          <div className="studio-video-depth-intro__body">
            <strong>Depth motion capture</strong>
            <p>Extracts video depth as reference for camera motion, character action and space, reducing interference from source detail.</p>
            <button type="button" autoFocus className="studio-video-depth__confirm" onClick={() => {
              if (confirming.current) return
              confirming.current = true
              onConfirm()
            }}>Got it</button>
          </div>
        </section>
      ) : null}>
      <span className="studio-video-depth-intro__trigger">{children}</span>
    </StudioCanvasPopover>
  )
}
