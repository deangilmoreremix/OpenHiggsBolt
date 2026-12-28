'use client'

/* eslint-disable @next/next/no-img-element -- Studio 需预览 blob/data URL，静态 image loader 不适用。 */
import { useMemo, useRef, useState } from 'react'
import { Button, Modal, message } from 'antd'
import { CloudUploadOutlined, FolderOpenOutlined, PictureOutlined } from '@ant-design/icons'
import { HomeSegmented } from '@/components/home/theme/HomeSegmented'
import './studio-library-modals.css'
import { PersonalVoiceLibrary } from '@/components/steps/PersonalVoiceLibrary'
import { CaptureVideoFrameModal } from '@/components/steps/CaptureVideoFrameModal'
import type { StudioCanvasNode, StudioComposerRef, StudioSavedAsset } from '@/types/studio'
import { createTrackedObjectUrl } from '@/utils/objectUrl'
import { useCanvasProjectRuntime } from '@/components/studio/free/CanvasProjectRuntimeContext'

type LibraryTab = 'image' | 'audio' | 'video' | 'frame' | 'likeness' | 'personalVoice'

const LIBRARY_TAB_ITEMS: Array<{ value: LibraryTab; label: string }> = [
  { value: 'image', label: 'Image' },
  { value: 'video', label: 'Video' },
  { value: 'audio', label: 'Audio / voice-over' },
  { value: 'personalVoice', label: 'My voices' },
  { value: 'frame', label: 'Captured frames' },
  { value: 'likeness', label: 'Real person likeness' }
]

export function StudioAssetLibraryModal({
  open,
  onOpenChange,
  nodes,
  assets,
  projectId,
  episodeId,
  onSelect,
  variant = 'free',
  allowedTabs
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  nodes: StudioCanvasNode[]
  assets: StudioSavedAsset[]
  projectId: number
  episodeId?: number | null
  onSelect: (ref: StudioComposerRef) => void
  variant?: 'free' | 'flow'
  allowedTabs?: LibraryTab[]
}) {
  const canvasRuntime = useCanvasProjectRuntime()
  const [selectedTab, setTab] = useState<LibraryTab>('image')
  const [captureOpen, setCaptureOpen] = useState(false)
  const [savedOnly, setSavedOnly] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const tabItems = LIBRARY_TAB_ITEMS.filter(item => item.value === 'personalVoice'
    ? Boolean(canvasRuntime) && (!allowedTabs?.length || allowedTabs.includes('audio'))
    : !allowedTabs?.length || allowedTabs.includes(item.value))
  const tab = tabItems.some((item) => item.value === selectedTab) ? selectedTab : tabItems[0].value
  const mediaKind = tab === 'audio' ? 'audio' : tab === 'video' ? 'video' : 'image'
  const candidates = useMemo(() => {
    const savedCandidates = assets.filter((asset) => asset.mediaKind === mediaKind || asset.kind === mediaKind)
    const nodeCandidates = nodes.filter((node) => node.data.mediaUrl && node.data.mediaKind === mediaKind).map((node) => ({
      id: node.id,
      title: node.data.title,
      mediaUrl: node.data.mediaUrl!,
      mediaKind: node.data.mediaKind,
      kind: node.data.kind,
      sourceNodeId: node.id,
      createdAt: node.data.createdAt
    }))
    const all = savedOnly ? savedCandidates : [...savedCandidates, ...nodeCandidates]
    return [...new Map(all.map((item) => [`${item.sourceNodeId}:${item.mediaUrl}`, item])).values()]
  }, [assets, mediaKind, nodes, savedOnly])

  const addRef = (ref: StudioComposerRef) => {
    onSelect(ref)
    onOpenChange(false)
  }
  return (
    <>
      <Modal
        open={open}
        title={
          <span className="studio-asset-library-modal__title">
            <strong>Project library</strong>
            <small>{variant === 'flow' ? 'Work assets' : 'Canvas assets'}</small>
          </span>
        }
        footer={null}
        width="min(960px, calc(100vw - 32px))"
        centered
        className="studio-asset-library-modal--canvas studio-dialog-viewport"
        onCancel={() => onOpenChange(false)}
      >
        <div className="studio-asset-library-modal__tab-scroll">
          <HomeSegmented
            value={tab}
            options={tabItems}
            onChange={setTab}
            ariaLabel="Asset type"
            className="flow-segmented studio-asset-library-modal__tabs"
          />
        </div>
        <input
          ref={fileRef}
          hidden
          type="file"
          accept={tab === 'audio' ? 'audio/*' : tab === 'video' ? 'video/*' : 'image/*'}
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (!file) return
            event.target.value = ''
            void (async () => {
              try {
                const resource = canvasRuntime
                  ? await canvasRuntime.uploadResource(file, mediaKind === 'audio' ? 'AUDIO' : mediaKind === 'video' ? 'VIDEO' : 'IMAGE')
                  : null
                addRef({
                  id: `upload:${file.name}:${file.lastModified}`,
                  kind: tab === 'likeness' ? 'likeness' : 'upload',
                  ...(resource ? { assetId: String(resource.resourceId) } : {}),
                  title: file.name,
                  mediaKind,
                  previewUrl: resource?.resourceUrl || createTrackedObjectUrl(file)
                })
              } catch (error: unknown) {
                message.error((error as Error)?.message || 'Asset upload failed')
              }
            })()
          }}
        />
        <div className="studio-asset-library-modal__content">
          {tab === 'personalVoice' ? (open && <PersonalVoiceLibrary onSelect={voice => addRef({
            id: 'personal-audio:' + voice.id,
            kind: 'asset',
            personalAudioAssetId: String(voice.id),
            mediaKind: 'audio',
            title: voice.assetTitle,
            previewUrl: voice.audioUrl
          })} />) : tab === 'likeness' && !candidates.length ? (
            <div className="studio-asset-library-modal__empty">Upload a clear front photo as a likeness reference</div>
          ) : tab === 'frame' ? (
            <div className="studio-asset-library-modal__empty">Capture frames from canvas or project videos as image references</div>
          ) : candidates.length ? (
            <div className="studio-asset-library-modal__grid">
            {candidates.map((item) => (
              <button key={`${item.sourceNodeId}:${item.id}`} type="button" onClick={() => {
                const canvasSource = canvasRuntime && nodes.some((node) => node.id === item.sourceNodeId)
                addRef({
                  id: canvasSource ? `node:${item.sourceNodeId}` : `asset:${item.id}`,
                  kind: canvasSource ? 'node' : 'asset',
                  ...(canvasSource ? { nodeId: item.sourceNodeId } : { assetId: item.id }),
                  title: item.title,
                  mediaKind,
                  previewUrl: item.mediaUrl
                })
              }}>
                {mediaKind === 'image'
                  ? <img src={item.mediaUrl} alt="" />
                  : mediaKind === 'video'
                    ? <video src={item.mediaUrl} muted preload="metadata" />
                    : <i>♫</i>}
                <span>{item.title}</span>
              </button>
            ))}
            </div>
          ) : <div className="studio-asset-library-modal__empty">No assets available in this project</div>}
        </div>
        {tab !== 'personalVoice' && <footer className="studio-asset-library-modal__actions">
          <Button className={savedOnly ? 'is-active' : ''} icon={<FolderOpenOutlined />} onClick={() => setSavedOnly((value) => !value)}>Project assets / past results</Button>
          {tab === 'frame' ? (
            <Button icon={<PictureOutlined />} onClick={() => setCaptureOpen(true)}>Capture video frame</Button>
          ) : (
            <Button icon={<CloudUploadOutlined />} onClick={() => fileRef.current?.click()}>Local upload</Button>
          )}
        </footer>}
      </Modal>
      <CaptureVideoFrameModal
        open={captureOpen}
        projectId={projectId}
        episodeId={episodeId}
        onOpenChange={setCaptureOpen}
        onCaptured={(frame) => {
          addRef({
            id: `frame:${frame.sourceVideoId ?? 'upload'}:${frame.capturedAtMs}`,
            kind: 'frame',
            title: frame.name,
            mediaKind: 'image',
            previewUrl: frame.url
          })
          setCaptureOpen(false)
        }}
      />
    </>
  )
}
