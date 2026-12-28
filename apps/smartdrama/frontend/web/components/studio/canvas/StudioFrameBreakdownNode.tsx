'use client'

import {
  AppstoreOutlined,
  CloudUploadOutlined,
  SelectOutlined,
  LoadingOutlined,
  PlayCircleOutlined,
  SoundOutlined,
  SwapOutlined,
  ThunderboltOutlined,
  VideoCameraAddOutlined
} from '@ant-design/icons'
import { message } from 'antd'
import { useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { useCanvasProjectRuntime } from '@/components/studio/free/CanvasProjectRuntimeContext'
import { useStudioUiStore } from '@/stores/studioUi'
import type { StudioNodeData } from '@/types/studio'
import { resolveMediaPlaybackUrl } from '@/utils/mediaFetch'
import { createTrackedObjectUrl, revokeObjectUrl } from '@/utils/objectUrl'
import { uploadVideoToOssWithToast } from '@/utils/ossUpload'
import {
  isStudioFrameBreakdownVideoCandidate,
  normalizeStudioFrameBreakdownDimensions,
  STUDIO_FRAME_BREAKDOWN_DIMENSIONS,
  toggleStudioFrameBreakdownDimension
} from '@/utils/studio/studioFrameBreakdown'
import { StudioCanvasDropdownPopover, type StudioCanvasDropdownItem } from './StudioCanvasDropdownMenu'
import { StudioCanvasTooltip } from './StudioCanvasTooltip'
import { StudioChromeIcon } from '../theme/StudioChromeIcon'

const DIMENSION_ICONS: Record<string, ReactNode> = {
  storyboard: <AppstoreOutlined />,
  motion: <ThunderboltOutlined />,
  music: <SoundOutlined />
}

export function StudioFrameBreakdownNode({
  nodeId,
  data
}: {
  nodeId: string
  data: StudioNodeData
}) {
  const canvasRuntime = useCanvasProjectRuntime()
  const inputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<number | null>(null)
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null)
  const nodeData = useStudioUiStore((state) => state.nodes.find((node) => node.id === nodeId)?.data) ?? data
  const sourceNode = useStudioUiStore((state) => {
    const sourceNodeId = state.nodes.find((node) => node.id === nodeId)?.data.frameBreakdown?.sourceNodeId
    return sourceNodeId ? state.nodes.find((node) => node.id === sourceNodeId) : undefined
  })
  const hasCanvasVideos = useStudioUiStore((state) => state.nodes.some(
    (candidate) => isStudioFrameBreakdownVideoCandidate(nodeId, candidate)
  ))
  const beginReferencePick = useStudioUiStore((state) => state.beginReferencePick)
  const setFrameBreakdownSource = useStudioUiStore((state) => state.setFrameBreakdownSource)
  const updateNodeData = useStudioUiStore((state) => state.updateNodeData)
  const readOnly = Boolean(canvasRuntime && !canvasRuntime.canEdit)
  const dimensions = normalizeStudioFrameBreakdownDimensions(nodeData.frameBreakdown?.dimensions)
  const mediaUrl = pendingPreviewUrl || sourceNode?.data.mediaUrl || nodeData.mediaUrl || ''
  const sourceTitle = sourceNode?.data.title || nodeData.frameBreakdown?.sourceTitle || 'Local video'
  const uploading = uploadProgress !== null

  const menuItems = useMemo<StudioCanvasDropdownItem[]>(() => [
    {
      key: 'upload',
      label: 'Upload video',
      icon: <CloudUploadOutlined />,
      disabled: readOnly || uploading,
      disabledHint: readOnly ? 'Canvas is read-only' : undefined
    },
    {
      key: 'canvas',
      label: 'Pick from canvas',
      icon: <StudioChromeIcon name="reference" fallback={<SelectOutlined />} />,
      disabled: readOnly || !hasCanvasVideos || uploading,
      disabledHint: readOnly
        ? 'Canvas is read-only'
        : !hasCanvasVideos
          ? 'No usable video node on the canvas'
          : undefined
    }
  ], [hasCanvasVideos, readOnly, uploading])

  const selectSourceAction = (key: string) => {
    if (key === 'upload') {
      inputRef.current?.click()
      return
    }
    if (key === 'canvas') beginReferencePick(nodeId)
  }

  const sourceMenu = (trigger: ReactNode) => (
    <StudioCanvasDropdownPopover
      items={menuItems}
      onSelect={selectSourceAction}
      trigger={trigger}
      placement="bottom"
      open={menuOpen}
      onOpenChange={setMenuOpen}
      ariaLabel="Choose the breakdown video source"
    />
  )

  const uploadVideo = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || uploading || readOnly) return
    if (!file.type.startsWith('video/')) {
      message.error('Choose a video file')
      return
    }

    const previewUrl = createTrackedObjectUrl(file)
    setPendingPreviewUrl(previewUrl)
    setUploadProgress(0)
    try {
      const resource = canvasRuntime
        ? await canvasRuntime.uploadResource(file, 'VIDEO')
        : null
      const remoteUrl = resource?.resourceUrl || (
        canvasRuntime ? null : await uploadVideoToOssWithToast(file, setUploadProgress)
      )
      if (!remoteUrl) throw new Error('Video upload returned no valid URL')
      const resourceId = resource?.resourceId ? String(resource.resourceId) : undefined
      setFrameBreakdownSource(nodeId, {
        title: file.name,
        mediaUrl: remoteUrl,
        resourceIds: resourceId ? [resourceId] : [],
        primaryResourceId: resourceId
      })
      message.success('Video added; choose breakdown dimensions')
    } catch (error: unknown) {
      const detail = error as { msg?: string; message?: string }
      message.error(detail.msg || detail.message || 'Video upload failed')
    } finally {
      revokeObjectUrl(previewUrl)
      setPendingPreviewUrl(null)
      setUploadProgress(null)
    }
  }

  const toggleDimension = (dimension: (typeof STUDIO_FRAME_BREAKDOWN_DIMENSIONS)[number]['id']) => {
    const nextDimensions = toggleStudioFrameBreakdownDimension(dimensions, dimension)
    if (nextDimensions.length === dimensions.length && nextDimensions.every((item, index) => item === dimensions[index])) return
    updateNodeData(nodeId, {
      frameBreakdown: {
        ...nodeData.frameBreakdown,
        dimensions: nextDimensions
      }
    }, true)
  }

  const playPreview = () => {
    if (!videoRef.current || uploading) return
    void videoRef.current.play().catch(() => undefined)
  }

  const stopPreview = () => {
    const video = videoRef.current
    if (!video) return
    video.pause()
    try {
      video.currentTime = 0
    } catch {
      // 元数据尚未加载时浏览器可能拒绝设置 currentTime。
    }
  }

  return (
    <section className="studio-frame-breakdown nowheel" aria-label="Breakdown settings">
      <header className="studio-frame-breakdown__header">
        <span className="studio-frame-breakdown__mark"><VideoCameraAddOutlined /></span>
        <div>
          <strong>Shot-by-shot breakdown</strong>
          <small>Reverse-engineer the film's structure</small>
        </div>
        <span className="studio-frame-breakdown__badge">Analysis bench</span>
      </header>

      <div className="studio-frame-breakdown__section-label">
        <span>Video asset</span>
        {mediaUrl ? <StudioCanvasTooltip title={sourceTitle}><small>{sourceTitle}</small></StudioCanvasTooltip> : null}
      </div>

      {mediaUrl ? (
        <div
          className={`studio-frame-breakdown__media${uploading ? ' is-uploading' : ''}`}
          onMouseEnter={playPreview}
          onMouseLeave={stopPreview}
        >
          <video
            ref={videoRef}
            src={resolveMediaPlaybackUrl(mediaUrl)}
            muted
            loop
            playsInline
            preload="metadata"
            aria-label={`${sourceTitle} preview`}
          />
          <span className="studio-frame-breakdown__play-hint"><PlayCircleOutlined /> Hover to preview</span>
          {sourceMenu(
            <button
              type="button"
              className="studio-frame-breakdown__replace nodrag"
              aria-label="Replace video"
              disabled={readOnly || uploading}
            >
              {uploading ? <LoadingOutlined spin /> : <SwapOutlined />}
            </button>
          )}
          {uploading ? (
            <span className="studio-frame-breakdown__upload-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={uploadProgress ?? 0}>
              <i style={{ width: `${Math.max(3, uploadProgress ?? 0)}%` }} />
            </span>
          ) : null}
        </div>
      ) : sourceMenu(
        <button type="button" className="studio-frame-breakdown__empty nodrag" disabled={readOnly}>
          <VideoCameraAddOutlined />
          <strong>Add video</strong>
          <span>Upload a video or pick from this canvas</span>
        </button>
      )}

      <div className="studio-frame-breakdown__section-label studio-frame-breakdown__section-label--dimensions">
        <span>Dimensions</span>
        <small>Keep at least one</small>
      </div>
      <div className="studio-frame-breakdown__dimensions" role="group" aria-label="Dimensions">
        {STUDIO_FRAME_BREAKDOWN_DIMENSIONS.map((item) => {
          const active = dimensions.includes(item.id)
          return (
            <StudioCanvasTooltip key={item.id} title={item.description}>
            <button
              type="button"
              className={`nodrag${active ? ' is-active' : ''}`}
              aria-pressed={active}
              disabled={readOnly}
              onClick={() => toggleDimension(item.id)}
            >
              {DIMENSION_ICONS[item.id]}
              <span>{item.label}</span>
            </button>
            </StudioCanvasTooltip>
          )
        })}
      </div>

      <button
        type="button"
        className="studio-frame-breakdown__start nodrag"
        disabled={!mediaUrl || uploading || readOnly}
        onClick={() => message.info('Settings saved; breakdown starts once the analysis service is connected')}
      >
        <PlayCircleOutlined />
        <span>{mediaUrl ? 'Start breakdown' : 'Add a video to start'}</span>
      </button>

      <input
        ref={inputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/*"
        hidden
        onChange={(event) => { void uploadVideo(event) }}
      />
    </section>
  )
}
