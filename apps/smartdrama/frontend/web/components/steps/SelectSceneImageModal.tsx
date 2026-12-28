'use client'

import { useEffect, useRef, useState } from 'react'
import { Button, Modal, message } from 'antd'
import { UploadOutlined, FolderOutlined, CloseOutlined } from '@ant-design/icons'
import HorizontalScrollTabBar, {
  type HorizontalScrollTabBarHandle
} from '~/components/common/HorizontalScrollTabBar'
import ModalTitleWatermark from '~/components/ModalTitleWatermark'
import { ShimmerImage } from '~/components/common/ShimmerImage'
import { noDataIconUrl as noDataIconRaw } from '~/utils/emptyImageIcon'
import ImportScriptModal from './ImportScriptModal'
import { uploadImageToOssWithToast } from '~/utils/ossUpload'
import { assetUrl } from '~/utils/assetUrl'
import { useStackedModalZIndex } from '~/hooks/useStackedModalZIndex'
import './SelectSceneImageModal.css'

const noDataIconUrl = assetUrl(noDataIconRaw)

export interface SelectSceneImageModalProps {
  open: boolean
  scenes: Array<{ name: string; images?: any[] }>
  /** 当前正在编辑的场景索引 */
  editingSceneIndex: number
  /** 是否多选（默认单选） */
  multiple?: boolean
  title?: string
  onOpenChange: (open: boolean) => void
  onSelect?: (sceneIndex: number, imageIndex: number, image: any) => void
  onSelectMultiple?: (payload: { sceneIndex: number; images: any[] }) => void
}

// 格式化日期
const formatDate = (dateString: string) => {
  if (!dateString) return ''
  const date = new Date(dateString)
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function SelectSceneImageModal({
  open,
  scenes,
  editingSceneIndex,
  multiple = false,
  title = 'Import scene',
  onOpenChange,
  onSelect,
  onSelectMultiple
}: SelectSceneImageModalProps) {
  const sceneTabBarRef = useRef<HorizontalScrollTabBarHandle | null>(null)

  function refreshSceneTabBar() {
    sceneTabBarRef.current?.refresh()
  }

  function scrollActiveSceneTabIntoView() {
    requestAnimationFrame(() => {
      sceneTabBarRef.current?.scrollItemIntoView('.import-tab--active')
      sceneTabBarRef.current?.refresh()
    })
  }

  const [currentSceneIndex, setCurrentSceneIndex] = useState(editingSceneIndex)
  const [selectedImageIndex, setSelectedImageIndex] = useState<number | null>(null)
  const [selectedImageIndexSet, setSelectedImageIndexSet] = useState<Set<number>>(new Set())
  const isMulti = !!multiple
  const [showAssetLibraryModal, setShowAssetLibraryModal] = useState(false)
  const [extraImagesBySceneIndex, setExtraImagesBySceneIndex] = useState<Record<number, any[]>>({})
  const modalZIndex = useStackedModalZIndex(open)
  const assetLibraryZIndex = modalZIndex + 100

  const currentSceneImages = [
    ...(scenes[currentSceneIndex]?.images || []),
    ...(extraImagesBySceneIndex[currentSceneIndex] || [])
  ]

  // 切换场景
  const switchScene = (index: number) => {
    setCurrentSceneIndex(index)
    setSelectedImageIndex(null) // 切换场景时清空选择
    setSelectedImageIndexSet(new Set())
    scrollActiveSceneTabIntoView()
  }

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => {
        refreshSceneTabBar()
        scrollActiveSceneTabIntoView()
      })
    }
     
  }, [open, scenes.length])

  // 选择图片
  const selectImage = (index: number) => {
    if (isMulti) {
      setSelectedImageIndexSet((prev) => {
        const next = new Set(prev)
        if (next.has(index)) next.delete(index)
        else next.add(index)
        return next
      })
      return
    }
    setSelectedImageIndex(index)
  }

  // 取消
  const handleCancel = () => {
    setShowAssetLibraryModal(false)
    onOpenChange(false)
    setSelectedImageIndex(null)
    setSelectedImageIndexSet(new Set())
  }

  // 确认选择
  const handleConfirm = () => {
    if (isMulti) {
      if (selectedImageIndexSet.size === 0) {
        message.warning('Choose images to import')
        return
      }
      const indices = Array.from(selectedImageIndexSet).sort((a, b) => a - b)
      const images = indices.map((i) => currentSceneImages[i]).filter(Boolean)
      if (!images.length) {
        message.error('Selected image does not exist')
        return
      }
      onSelectMultiple?.({ sceneIndex: currentSceneIndex, images })
      onOpenChange(false)
      setSelectedImageIndexSet(new Set())
      return
    }

    if (selectedImageIndex === null) {
      message.warning('Choose scene images to add')
      return
    }

    const image = currentSceneImages[selectedImageIndex]
    if (!image) {
      message.error('Selected scene image does not exist')
      return
    }

    // 发送选择事件：场景索引、图片索引、图片数据
    onSelect?.(currentSceneIndex, selectedImageIndex, image)
    onOpenChange(false)
    setSelectedImageIndex(null)
    message.success('Scene image selected')
  }

  const handleUploadLocalImage = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = async (e: Event) => {
      const target = e.target as HTMLInputElement
      const file = target.files?.[0]
      if (!file) return

      const url = await uploadImageToOssWithToast(file)
      if (!url) return

      const now = new Date().toISOString()
      setExtraImagesBySceneIndex((prev) => {
        const list = prev[currentSceneIndex] || []
        const total = (scenes[currentSceneIndex]?.images?.length || 0) + list.length
        return {
          ...prev,
          [currentSceneIndex]: [
            ...list,
            {
              id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              url,
              thumbnail: url,
              title: file.name.replace(/\.[^/.]+$/, '') || `Scene image ${total + 1}`,
              source: 'Local upload',
              importDate: now
            }
          ]
        }
      })
      message.success('Local image added')
    }
    input.click()
  }

  const handleAssetLibraryImport = (asset: any) => {
    const imageUrl = asset?.url || asset?.thumbnail
    if (!imageUrl) {
      message.warning('No usable image URL obtained')
      return false
    }

    const now = new Date().toISOString()
    setExtraImagesBySceneIndex((prev) => {
      const list = prev[currentSceneIndex] || []
      const total = (scenes[currentSceneIndex]?.images?.length || 0) + list.length
      return {
        ...prev,
        [currentSceneIndex]: [
          ...list,
          {
            id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            url: imageUrl,
            thumbnail: imageUrl,
            title: asset?.name || `Scene image ${total + 1}`,
            source: 'Import from library',
            importDate: now
          }
        ]
      }
    })
    setShowAssetLibraryModal(false)
    message.success('Image added from library')
    return true
  }

  useEffect(() => {
    if (open) return
    // Nested asset-library portals must close with the reference picker that owns them.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShowAssetLibraryModal(false)
  }, [open])

  return (
    <Modal
      open={open}
      width={1200}
      footer={null}
      title={null}
      closable={false}
      centered
      zIndex={modalZIndex}
      className="select-scene-image-modal"
      wrapClassName="create-flow-modal select-scene-image-modal-wrap"
      onCancel={handleCancel}
    >
      <div className="select-scene-shell">
        {/* 头部：标题和场景切换器 */}
        <header className="modal-header">
          <div className="header-top">
            <ModalTitleWatermark title={title} watermark="IMPORT" />
            <button type="button" className="select-scene-close" aria-label="Close" onClick={handleCancel}>
              <CloseOutlined />
            </button>
          </div>
          {/* 场景切换器：显示所有场景，当前场景高亮 */}
          <div className="header-tabs">
            <div className="import-tab-bar__inner">
              <HorizontalScrollTabBar
                ref={sceneTabBarRef}
                trackClass="import-tab-inner"
                suffix={<div className="scene-count">Scenes: {scenes.length} items</div>}
              >
                {scenes.map((scene, index) => (
                  <button
                    key={index}
                    type="button"
                    className={`import-tab${currentSceneIndex === index ? ' import-tab--active' : ''}`}
                    onClick={() => switchScene(index)}
                  >
                    <span className="scene-tab-name">{scene.name || `Untitled ${index + 1}`}</span>
                  </button>
                ))}
              </HorizontalScrollTabBar>
            </div>
          </div>
        </header>

        {/* 内容区域：显示当前选中场景的场景图列表 */}
        <div className="select-scene-body">
          <div className="import-container">
            <div className="content-area">
              {currentSceneImages.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon-wrapper">
                    <img src={noDataIconUrl} alt="" className="empty-image-icon empty-image-icon--xl" />
                  </div>
                  <p className="empty-text">This scene has no images</p>
                </div>
              ) : (
                <div className="images-grid">
                  {currentSceneImages.map((img, index) => (
                    <div
                      key={img.id || index}
                      className={`image-card${
                        (isMulti ? selectedImageIndexSet.has(index) : selectedImageIndex === index)
                          ? ' selected'
                          : ''
                      }`}
                      onClick={() => selectImage(index)}
                    >
                      <div className="image-wrapper">
                        {img.url ? (
                          <ShimmerImage
                            src={img.url}
                            imgClass="scene-image"
                            wrapperClass="scene-image-shimmer"
                            objectFit="cover"
                            revealDirection="fade"
                          />
                        ) : (
                          <div className="image-placeholder">
                            <img
                              src={noDataIconUrl}
                              alt=""
                              className="empty-image-icon empty-image-icon--md"
                            />
                            <p>No images</p>
                          </div>
                        )}
                      </div>
                      <div className="image-info">
                        <p className="image-title">{img.title || `Scene image ${index + 1}`}</p>
                        <div className="image-meta">
                          {img.source && <span className="image-source">{img.source}</span>}
                          {img.importDate && (
                            <span className="image-date">{formatDate(img.importDate)}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 底部操作栏 */}
        <footer className="modal-footer">
          <div className="footer-left">
            <Button icon={<UploadOutlined />} onClick={handleUploadLocalImage}>
              Choose local file
            </Button>
            <Button icon={<FolderOutlined />} onClick={() => setShowAssetLibraryModal(true)}>
              Import from library
            </Button>
          </div>
          <div className="footer-right">
            <Button onClick={handleCancel}>Cancel</Button>
            <Button
              type="primary"
              onClick={handleConfirm}
              disabled={isMulti ? selectedImageIndexSet.size === 0 : selectedImageIndex === null}
            >
              {isMulti ? 'Import image' : 'Select this scene image'}
            </Button>
          </div>
        </footer>
      </div>

      <ImportScriptModal
        open={showAssetLibraryModal}
        onOpenChange={setShowAssetLibraryModal}
        title="Import image"
        acceptAssetType="image"
        zIndex={assetLibraryZIndex}
        onImport={handleAssetLibraryImport}
      />
    </Modal>
  )
}

export default SelectSceneImageModal
