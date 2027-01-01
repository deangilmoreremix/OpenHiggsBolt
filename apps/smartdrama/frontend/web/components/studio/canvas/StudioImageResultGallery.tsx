'use client'

/* eslint-disable @next/next/no-img-element -- Generated OSS images are runtime URLs. */
import { DownloadOutlined, FullscreenExitOutlined, PictureOutlined } from '@ant-design/icons'
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react'
import type { CanvasImageGalleryResult } from '@/utils/canvas/canvasImageGallery'

export function StudioImageResultGallery({
  results, mainResultId, title, collapsed, canEdit, selectingResultId,
  onCollapse, onExpand, onSelect, onSelectMain, onDownload, onPreview, onMainIntrinsicSize
}: {
  results: CanvasImageGalleryResult[]
  mainResultId?: string
  title: string
  collapsed: boolean
  canEdit: boolean
  selectingResultId: string | null
  onCollapse: () => void
  onExpand: () => void
  onSelect: () => void
  onSelectMain: (resultId: string) => void
  onDownload: (result: CanvasImageGalleryResult) => void
  onPreview: (result: CanvasImageGalleryResult) => void
  onMainIntrinsicSize?: (width: number, height: number) => void
}) {
  const mainIndex = Math.max(0, results.findIndex(result => result.resultId === mainResultId))
  const main = results[mainIndex]
  const mainImage = useRef<HTMLImageElement>(null)
  const toggleButton = useRef<HTMLButtonElement>(null)
  const restoreToggleFocus = useRef(false)
  const columns = Math.ceil(Math.sqrt(results.length))
  const rows = Math.ceil(results.length / columns)

  useEffect(() => {
    const image = mainImage.current
    if (image?.naturalWidth) onMainIntrinsicSize?.(image.naturalWidth, image.naturalHeight)
  }, [main?.resultUrl, onMainIntrinsicSize])

  useLayoutEffect(() => {
    if (!restoreToggleFocus.current) return
    restoreToggleFocus.current = false
    toggleButton.current?.focus({ preventScroll: true })
  }, [collapsed])

  if (!main) return null

  return (
    <div
      className={`studio-image-gallery studio-image-gallery--${collapsed ? 'collapsed' : 'expanded'}`}
      style={{ '--gallery-columns': columns, '--gallery-rows': rows } as CSSProperties}
      onClick={onSelect}
    >
      {results.map((result, index) => {
        const primary = result.resultId === main.resultId
        const covered = collapsed && !primary
        // Keep every result in the stack. Distribute the offsets within a compact footprint.
        const depth = primary ? 0 : index + (index < mainIndex ? 1 : 0)
        const spread = Math.min(depth, depth * 3 / Math.max(1, results.length - 1))
        return (
          <div
            className={`studio-image-gallery__tile${primary ? ' is-primary' : ''}`}
            key={result.resultId}
            aria-hidden={covered || undefined}
            style={{
              '--gallery-column': index % columns,
              '--gallery-row': Math.floor(index / columns),
              '--gallery-depth': depth,
              '--gallery-spread': spread
            } as CSSProperties}
          >
            <img
              ref={primary ? mainImage : undefined}
              data-studio-source-image={primary ? 'true' : undefined}
              src={result.resultUrl}
              alt={covered ? '' : collapsed ? `${title} main image` : `${title} image ${index + 1}${primary ? ', main' : ''}`}
              draggable={false}
              loading={primary || collapsed ? 'eager' : 'lazy'}
              decoding="async"
              onLoad={primary ? (event) => onMainIntrinsicSize?.(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight) : undefined}
              onDoubleClick={(event) => { event.stopPropagation(); onPreview(result) }}
            />
            {!collapsed && primary ? <span className="studio-image-gallery__primary-label">Main</span> : null}
            {!collapsed ? (
              <div className="studio-image-gallery__actions nodrag">
                <button type="button" aria-label={`Download image ${index + 1}`} onClick={(event) => { event.stopPropagation(); onDownload(result) }}><DownloadOutlined aria-hidden="true" /><span>Download</span></button>
                {primary ? (
                  <button ref={toggleButton} type="button" aria-label="Collapse results" onClick={(event) => {
                    event.stopPropagation()
                    restoreToggleFocus.current = event.detail === 0
                    onSelect()
                    onCollapse()
                  }}><FullscreenExitOutlined aria-hidden="true" /><span>Collapse</span></button>
                ) : canEdit ? (
                  <button type="button" aria-label={`Set image ${index + 1} as main`} disabled={selectingResultId !== null} onClick={(event) => { event.stopPropagation(); onSelect(); onSelectMain(result.resultId) }}>
                    {selectingResultId === result.resultId ? 'Setting…' : 'Set as main'}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        )
      })}
      {collapsed ? (
        <button ref={toggleButton} type="button" className="studio-image-gallery__count nodrag" aria-label={`Expand ${results.length} images`} onClick={(event) => {
          event.stopPropagation()
          restoreToggleFocus.current = event.detail === 0
          onSelect()
          onExpand()
        }}>
          <PictureOutlined aria-hidden="true" /> {results.length} imgs
        </button>
      ) : null}
    </div>
  )
}
