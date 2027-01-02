'use client'

import { useEffect, useRef, useState } from 'react'
import { Button, Modal, message } from 'antd'
import { UploadOutlined, FolderOutlined, FileTextOutlined, CloseOutlined } from '@ant-design/icons'
import ModalTitleWatermark from '~/components/ModalTitleWatermark'
import ImportScriptModal from './ImportScriptModal'
import { useCreationStore } from '~/stores/creation'
import { userAssetRpsFormList, userProjectList } from '~/utils/businessApi'
import type { UserAssetApiType } from '~/types/business-api'
import { assetUrl } from '~/utils/assetUrl'
import { useStackedModalZIndex } from '~/hooks/useStackedModalZIndex'
import { invokeImportModalCallback } from '~/utils/importModalCallback'
import { runNestedAssetLibraryImport } from '~/utils/nestedAssetLibraryImport'
import PreviewableImageThumb from '~/components/common/PreviewableImageThumb'
import noDataRaw from '@/assets/img/icon/no_data.svg'
import emptyIconRaw from '@/assets/img/icon/empty_icon.svg'
import dialogSelectNorRaw from '@/assets/img/icon/dialog-select-nor.svg'
import dialogSelectSelRaw from '@/assets/img/icon/dialog-select-sel.svg'
import './ImportSceneImageModal.css'

const noDataIconUrl = assetUrl(noDataRaw)
const emptyIconUrl = assetUrl(emptyIconRaw)
const dialogSelectNorIcon = assetUrl(dialogSelectNorRaw)
const dialogSelectSelIcon = assetUrl(dialogSelectSelRaw)

export interface ImportSceneImageModalProps {
  open: boolean
  assetType?: UserAssetApiType
  title?: string
  onOpenChange: (open: boolean) => void
  onImport: (
    asset: File | string | Record<string, any>
  ) => void | boolean | Promise<void | boolean>
}

const titleMap: Record<string, string> = {
  scene: 'Import scene',
  character: 'Import character',
  prop: 'Import prop'
}

const countLabelMap: Record<string, string> = {
  scene: 'Scenes',
  character: 'Characters',
  prop: 'Props'
}

function pickThumb(form: any): string {
  const imgs = Array.isArray(form?.images) ? form.images : []
  const inUse = imgs.find((x: any) => Number(x?.isUse) === 1)
  const latest = imgs[0]
  return inUse?.imageUrl || latest?.imageUrl || form?.imageUrl || ''
}

export function ImportSceneImageModal({
  open,
  assetType = 'scene',
  title = 'Import scene',
  onOpenChange,
  onImport
}: ImportSceneImageModalProps) {
  const [activeSubTab, setActiveSubTab] = useState<'current' | 'history'>('current')
  const [selectedAsset, setSelectedAsset] = useState<any>(null)
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(null)
  const [showAssetLibraryModal, setShowAssetLibraryModal] = useState(false)
  const [scenesList, setScenesList] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const modalZIndex = useStackedModalZIndex(open)
  const assetLibraryZIndex = modalZIndex + 100

  const countLabel = countLabelMap[assetType] || 'Assets'

  async function loadCurrentAssets(): Promise<any[]> {
    const creationStore = useCreationStore.getState()
    const projectId = creationStore.currentProjectId
    if (!projectId) {
      return []
    }
    const payload: Record<string, any> = {
      projectId,
      assetType
    }
    if (creationStore.currentEpisodeId != null && creationStore.currentEpisodeId >= 0) {
      payload.episodeId = creationStore.currentEpisodeId
    }
    const rows = await userAssetRpsFormList(payload as any)
    return rows
      .map((row: any, index: number) => {
        const thumbnail = pickThumb(row)
        return {
          id: `current-${row.id}-${index}`,
          name: row.name || `${countLabel.replace(/s$/, '')} ${index + 1}`,
          thumbnail,
          url: thumbnail,
          rpsFormId: row.id,
          rpsImageId: row.currentImageId,
          type: assetType
        }
      })
      .filter((x: any) => !!x.thumbnail)
  }

  async function loadHistoryAssets(): Promise<any[]> {
    const { rows: projects } = await userProjectList({ pageNum: 1, pageSize: 50 })
    const currentProjectId = Number(useCreationStore.getState().currentProjectId || 0)
    const historyProjects = (projects || []).filter((p) => Number(p.id) !== currentProjectId)
    if (!historyProjects.length) {
      return []
    }
    const formBatches = await Promise.all(
      historyProjects.map(async (p) => {
        try {
          const forms = await userAssetRpsFormList({
            projectId: Number(p.id),
            assetType
          } as any)
          return forms.map((f: any, index: number) => {
            const thumbnail = pickThumb(f)
            return {
              id: `history-${p.id}-${f.id}-${index}`,
              name: f.name || `${countLabel.replace(/s$/, '')} ${index + 1}`,
              thumbnail,
              url: thumbnail,
              projectName: p.projectName || `Project ${p.id}`,
              rpsFormId: f.id,
              rpsImageId: f.currentImageId,
              type: assetType
            }
          })
        } catch {
          return []
        }
      })
    )
    return formBatches.flat().filter((x: any) => !!x.thumbnail)
  }

  async function loadScenesByTab(tab: 'current' | 'history') {
    setLoading(true)
    try {
      const list = tab === 'current' ? await loadCurrentAssets() : await loadHistoryAssets()
      setScenesList(list)
    } catch (e: any) {
      setScenesList([])
      message.error(e?.msg || e?.message || `Failed to load ${titleMap[assetType] || 'assets'}`)
    } finally {
      setLoading(false)
    }
  }

  const selectScene = (scene: any) => {
    setSelectedSceneId(scene.id)
    setSelectedAsset({ ...scene, type: assetType })
    message.success(`${titleMap[assetType] || 'Asset'} selected`)
  }

  async function importAsset(asset: File | string | Record<string, any>): Promise<boolean> {
    const result = await invokeImportModalCallback(onImport, asset)
    if (result.error) {
      const cause = result.error as { msg?: string; message?: string }
      message.error(cause?.msg || cause?.message || 'Import failed, please retry')
    }
    return result.accepted
  }

  const handleSelectLocalFile = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = async (e: Event) => {
      const t = e.target as HTMLInputElement
      const file = t.files?.[0]
      if (file) {
        if (!(await importAsset(file))) return
        onOpenChange(false)
        setSelectedAsset(null)
        setSelectedSceneId(null)
        setShowAssetLibraryModal(false)
        message.success('Imported')
      }
    }
    input.click()
  }

  const handleOpenAssetLibrary = () => {
    setShowAssetLibraryModal(true)
  }

  const handleDirectImport = async (asset: any) => {
    const imageUrl = String(asset?.url || asset?.thumbnail || '').trim()
    if (!imageUrl) {
      message.warning('No usable image URL obtained')
      return false
    }
    const accepted = await runNestedAssetLibraryImport({
      closeAssetLibrary: () => setShowAssetLibraryModal(false),
      importAsset: (payload) => importAsset(payload),
      closeOwner: () => {
        onOpenChange(false)
        setSelectedAsset(null)
        setSelectedSceneId(null)
      },
      payload: { ...asset, url: imageUrl, thumbnail: imageUrl }
    })
    return accepted
  }

  const handleConfirm = async () => {
    if (!selectedAsset) {
      message.warning('Choose images or scenes to import')
      return
    }

    let payload: File | string | Record<string, any> | null = null
    if (selectedAsset.type === 'local') {
      payload = selectedAsset.file
    } else if (selectedAsset.type === 'library') {
      payload = selectedAsset.url
        ? { url: selectedAsset.url, name: selectedAsset.name || 'Imported image' }
        : { ...selectedAsset }
    } else if (
      selectedAsset.type === 'scene' ||
      selectedAsset.type === 'character' ||
      selectedAsset.type === 'prop'
    ) {
      payload = selectedAsset
    }

    if (!payload || !(await importAsset(payload))) return

    setShowAssetLibraryModal(false)
    onOpenChange(false)
    setSelectedAsset(null)
    setSelectedSceneId(null)
    message.success('Imported')
  }

  const handleCancel = () => {
    setShowAssetLibraryModal(false)
    onOpenChange(false)
    setSelectedAsset(null)
    setSelectedSceneId(null)
  }

  useEffect(() => {
    if (!open) {
      // The asset library is a separate portal and cannot remain open after its owner closes.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShowAssetLibraryModal(false)
      return
    }
    setSelectedAsset(null)
    setSelectedSceneId(null)
    void loadScenesByTab(activeSubTab)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const tabMountedRef = useRef(false)
  useEffect(() => {
    // 原 watch(activeSubTab) 非 immediate：跳过首次执行
    if (!tabMountedRef.current) {
      tabMountedRef.current = true
      return
    }
    if (!open) return
    setSelectedAsset(null)
    setSelectedSceneId(null)
    void loadScenesByTab(activeSubTab)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSubTab])

  return (
    <>
    <Modal
      open={open}
      width={1100}
      footer={null}
      title={null}
      closable={false}
      centered
      zIndex={modalZIndex}
      className="import-scene-image-modal"
      wrapClassName="create-flow-modal import-scene-image-modal-wrap"
      onCancel={handleCancel}
    >
      <div className="import-scene-shell">
        <header className="import-scene-header">
          <ModalTitleWatermark title={title} watermark="IMPORT" />
          <button type="button" className="import-scene-close" aria-label="Close" onClick={handleCancel}>
            <CloseOutlined />
          </button>
        </header>

        <div className="import-body">
          <div className="import-tab-bar">
            <div></div>
            <div className="import-tab-bar__inner">
              <button
                type="button"
                className={`import-tab${activeSubTab === 'current' ? ' import-tab--active' : ''}`}
                onClick={() => setActiveSubTab('current')}
              >
                This work's assets
              </button>
              <button
                type="button"
                className={`import-tab${activeSubTab === 'history' ? ' import-tab--active' : ''}`}
                onClick={() => setActiveSubTab('history')}
              >
                Past work assets
              </button>
            </div>
            <span className="import-tab-bar__count">
              {countLabel}: {scenesList.length} items
            </span>
          </div>

          <div className="import-content">
            {loading ? (
              <div className="import-empty">
                <img src={noDataIconUrl} alt="" />
                <p className="import-empty__text">Loading...</p>
              </div>
            ) : scenesList.length > 0 ? (
              <div className="import-scenes-row" role="listbox" aria-label="Images to import">
                {scenesList.map((scene) => {
                  const selected = selectedSceneId === scene.id
                  return (
                    <article
                      key={scene.id}
                      className={`import-scene-card${selected ? ' import-scene-card--selected' : ''}`}
                      role="option"
                      aria-selected={selected}
                      tabIndex={0}
                      onClick={() => selectScene(scene)}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter' && event.key !== ' ') return
                        event.preventDefault()
                        selectScene(scene)
                      }}
                    >
                      <div className="import-scene-card__thumb">
                        {scene.thumbnail ? (
                          <PreviewableImageThumb
                            src={scene.thumbnail}
                            alt={scene.name}
                            title={scene.name}
                            objectFit="contain"
                          />
                        ) : (
                          <div className="import-scene-card__placeholder">
                            <FileTextOutlined />
                          </div>
                        )}
                      </div>
                      <div className="import-scene-card__label">
                        <span className="import-scene-card__name">{scene.name}</span>
                      </div>
                      <button
                        type="button"
                        className="import-scene-card__select"
                        aria-label={selected ? `Selected ${scene.name}` : `Select ${scene.name}`}
                        aria-pressed={selected}
                        onClick={(event) => {
                          event.stopPropagation()
                          selectScene(scene)
                        }}
                      >
                        <img
                          src={selected ? dialogSelectSelIcon : dialogSelectNorIcon}
                          alt=""
                          aria-hidden="true"
                        />
                      </button>
                    </article>
                  )
                })}
              </div>
            ) : (
              <div className="import-empty">
                <img src={emptyIconUrl} alt="" />
                <p className="import-empty__text">No assets to import</p>
              </div>
            )}
          </div>
        </div>

        <div className="import-footer">
          <div className="import-footer__left">
            <Button className="import-btn-dashed" icon={<UploadOutlined />} onClick={handleSelectLocalFile}>
              Choose local file
            </Button>
            <Button className="import-btn-dashed" icon={<FolderOutlined />} onClick={handleOpenAssetLibrary}>
              Import from library
            </Button>
          </div>
          <div className="import-footer__right">
            <Button className="import-btn-cancel" size="large" onClick={handleCancel}>
              <div className="text-gradient">Cancel</div>
            </Button>
            <Button
              type="primary"
              size="large"
              className="import-btn-ok"
              disabled={!selectedAsset}
              onClick={() => void handleConfirm()}
            >
              OK
            </Button>
          </div>
        </div>
      </div>
    </Modal>
    <ImportScriptModal
      open={showAssetLibraryModal}
      onOpenChange={setShowAssetLibraryModal}
      title="Import image"
      acceptAssetType="image"
      zIndex={assetLibraryZIndex}
      onImport={handleDirectImport}
    />
    </>
  )
}

export default ImportSceneImageModal
