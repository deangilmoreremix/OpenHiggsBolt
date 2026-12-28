'use client'

/**
 * 剧集角色/道具设计弹窗（原 components/create/SeriesAssetDesignModal.vue）。
 * 原组件无外部调用点（与源项目一致，保留为独立组件）：
 * - props：open / assetType / projectId / episodeId
 * - emits：update:open → onOpenChange；success → onSuccess
 */

import {
CheckOutlined,
CloseOutlined,
LoadingOutlined,
UserAddOutlined
} from '@ant-design/icons'
import { Button,Input,Modal,Select,message } from 'antd'
import { useEffect,useRef,useState,type ChangeEvent } from 'react'
import starWhiteIconRaw from '~/assets/img/icon/star_white.svg'
import { assetUrl } from '~/utils/assetUrl'
import { uploadImageToOssWithToast } from '~/utils/ossUpload'
import {
ensureSeriesAssetDraft,
generateSeriesAssetImage,
uploadSeriesAssetManualImage,
validateSeriesAssetDesignForm,
type SeriesAssetDesignType,
type SeriesAssetDraftState,
type SeriesCharacterDesignForm,
type SeriesPropDesignForm
} from '~/utils/seriesAssetDesignFlow'
import './SeriesAssetDesignModal.css'
const starWhiteIconUrl = assetUrl(starWhiteIconRaw)

interface Props {
  open: boolean
  assetType: SeriesAssetDesignType
  projectId: number | null
  episodeId: number | null
  onOpenChange: (value: boolean) => void
  onSuccess?: () => void
}

const ageOptions = [
  { label: 'Child', value: 'Child' },
  { label: 'Teen', value: 'Teen' },
  { label: 'Young adult', value: 'Young adult' },
  { label: 'Middle-aged', value: 'Middle-aged' },
  { label: 'Elderly', value: 'Elderly' }
]

const genderOptions = [
  { label: 'Male', value: 'Male' },
  { label: 'Female', value: 'Female' },
  { label: 'Other', value: 'Other' }
]

const emptyCharacterForm = (): SeriesCharacterDesignForm => ({
  name: '',
  ageRange: 'Young adult',
  gender: 'Male',
  introduction: '',
  backgroundStory: ''
})

const emptyPropForm = (): SeriesPropDesignForm => ({
  name: '',
  summary: '',
  introduction: ''
})

export function SeriesAssetDesignModal({
  open,
  assetType,
  projectId,
  episodeId,
  onOpenChange,
  onSuccess
}: Props) {
  const modalTitle = assetType === 'character' ? 'Character design' : 'Prop design'

  const [characterForm, setCharacterForm] = useState<SeriesCharacterDesignForm>(emptyCharacterForm)
  const [propForm, setPropForm] = useState<SeriesPropDesignForm>(emptyPropForm)

  const draftRef = useRef<SeriesAssetDraftState | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [imageGenerating, setImageGenerating] = useState(false)
  const [generatingText, setGeneratingText] = useState('Generating image…')
  const [confirming, setConfirming] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const busy = imageGenerating || confirming || uploading
  const busyRef = useRef(busy)
  busyRef.current = busy

  /** 事件回调读取最新表单（异步流程期间用户可能继续编辑） */
  const characterFormRef = useRef(characterForm)
  characterFormRef.current = characterForm
  const propFormRef = useRef(propForm)
  propFormRef.current = propForm

  function activeForm(): SeriesCharacterDesignForm | SeriesPropDesignForm {
    return assetType === 'character' ? { ...characterFormRef.current } : { ...propFormRef.current }
  }

  function resetState() {
    setCharacterForm(emptyCharacterForm())
    setPropForm(emptyPropForm())
    draftRef.current = null
    setPreviewUrl(null)
    setImageGenerating(false)
    setGeneratingText('Generating image…')
    setConfirming(false)
    setUploading(false)
  }

  function ensureContext(): { projectId: number; episodeId: number } | null {
    const pid = Number(projectId)
    const eid = Number(episodeId)
    if (!Number.isFinite(pid) || pid <= 0) {
      message.warning('Missing project information')
      return null
    }
    if (!Number.isFinite(eid) || eid <= 0) {
      message.warning('Add at least one episode before adding assets')
      return null
    }
    return { projectId: pid, episodeId: eid }
  }

  // 原 watch([open, assetType, projectId])：关闭时重置
  useEffect(() => {
    if (!open) {
      resetState()
    }
     
  }, [open, assetType, projectId])

  function handleCancel() {
    if (busyRef.current) return
    onOpenChange(false)
  }

  function handleManualUpload() {
    if (busyRef.current) return
    const err = validateSeriesAssetDesignForm(assetType, activeForm())
    if (err) {
      message.warning(err)
      return
    }
    fileInputRef.current?.click()
  }

  async function onFilePicked(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    const ctx = ensureContext()
    if (!ctx) return

    setUploading(true)
    try {
      const url = await uploadImageToOssWithToast(file)
      if (!url) return
      draftRef.current = await uploadSeriesAssetManualImage({
        projectId: ctx.projectId,
        episodeId: ctx.episodeId,
        assetType,
        form: activeForm(),
        imageUrl: url,
        draft: draftRef.current
      })
      setPreviewUrl(url)
      message.success('Image uploaded')
    } catch (err: unknown) {
      const e2 = err as { msg?: string; message?: string }
      message.error(e2?.msg || e2?.message || 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  async function handleAutoGenerate() {
    if (busyRef.current) return
    const err = validateSeriesAssetDesignForm(assetType, activeForm())
    if (err) {
      message.warning(err)
      return
    }
    const ctx = ensureContext()
    if (!ctx) return

    setImageGenerating(true)
    setGeneratingText('Generating image…')
    try {
      draftRef.current = await generateSeriesAssetImage({
        projectId: ctx.projectId,
        episodeId: ctx.episodeId,
        assetType,
        form: activeForm(),
        draft: draftRef.current,
        onProgress: (p) => {
          if (p.message) setGeneratingText(p.message)
        }
      })
      setPreviewUrl(draftRef.current.imageUrl ?? null)
    } catch (e: unknown) {
      const e2 = e as { msg?: string; message?: string }
      message.error(e2?.msg || e2?.message || 'Generation failed')
    } finally {
      setImageGenerating(false)
    }
  }

  async function handleConfirm() {
    if (busyRef.current) return
    const err = validateSeriesAssetDesignForm(assetType, activeForm())
    if (err) {
      message.warning(err)
      return
    }
    const ctx = ensureContext()
    if (!ctx) return

    setConfirming(true)
    try {
      if (!draftRef.current) {
        draftRef.current = await ensureSeriesAssetDraft({
          projectId: ctx.projectId,
          episodeId: ctx.episodeId,
          assetType,
          form: activeForm()
        })
      } else {
        draftRef.current = await ensureSeriesAssetDraft({
          projectId: ctx.projectId,
          episodeId: ctx.episodeId,
          assetType,
          form: activeForm(),
          existing: draftRef.current
        })
      }
      message.success(assetType === 'character' ? 'Character saved' : 'Prop saved')
      onSuccess?.()
      onOpenChange(false)
    } catch (e: unknown) {
      const e2 = e as { msg?: string; message?: string }
      message.error(e2?.msg || e2?.message || 'Failed to save')
    } finally {
      setConfirming(false)
    }
  }

  return (
    <Modal
      open={open}
      width={1100}
      footer={null}
      title={null}
      closable={false}
      centered
      className="series-asset-design-modal"
      wrapClassName="create-flow-modal series-asset-design-modal-wrap"
      onCancel={handleCancel}
    >
      <div className="sad-shell">
        <header className="sad-header">
          <h2 className="sad-title">{modalTitle}</h2>
          <button
            type="button"
            className="sad-close"
            aria-label="Close"
            disabled={busy}
            onClick={handleCancel}
          >
            <CloseOutlined />
          </button>
        </header>

        <div className="sad-body">
          <section className="sad-media">
            <div className="sad-media__frame">
              {imageGenerating ? (
                <div className="sad-media__generating" role="status" aria-live="polite">
                  <LoadingOutlined spin className="sad-media__generating-icon" />
                  <p className="sad-media__generating-text">{generatingText}</p>
                </div>
              ) : previewUrl ? (
                <>
                  <img src={previewUrl} alt="" className="sad-media__preview" />
                  <div className="sad-media__overlay-actions">
                    <button
                      type="button"
                      className="sad-action-btn sad-action-btn--ghost sad-action-btn--compact"
                      disabled={busy}
                      onClick={handleManualUpload}
                    >
                      Upload again
                    </button>
                    <button
                      type="button"
                      className="sad-action-btn sad-action-btn--primary sad-action-btn--compact"
                      disabled={busy}
                      onClick={() => void handleAutoGenerate()}
                    >
                      Regenerate
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="sad-media__placeholder">
                    <UserAddOutlined className="sad-media__placeholder-icon" />
                  </div>
                  <div className="sad-media__actions">
                    <button
                      type="button"
                      className="sad-action-btn sad-action-btn--ghost"
                      disabled={busy}
                      onClick={handleManualUpload}
                    >
                      Manual upload
                    </button>
                    <button
                      type="button"
                      className="sad-action-btn sad-action-btn--primary"
                      disabled={busy}
                      onClick={() => void handleAutoGenerate()}
                    >
                      <img src={starWhiteIconUrl} alt="" className="sad-action-btn__star" />
                      Smart generate
                    </button>
                  </div>
                </>
              )}
            </div>
          </section>

          <section className="sad-form asset-form-modal">
            {assetType === 'character' ? (
              <>
                <div className="sad-field">
                  <label className="sad-label">Name</label>
                  <Input
                    value={characterForm.name}
                    onChange={(e) => setCharacterForm({ ...characterForm, name: e.target.value })}
                    maxLength={100}
                    placeholder="Enter the character name"
                    disabled={busy}
                  />
                </div>
                <div className="sad-field">
                  <label className="sad-label">Age</label>
                  <Select
                    value={characterForm.ageRange}
                    options={ageOptions}
                    placeholder="Select"
                    disabled={busy}
                    onChange={(v) => setCharacterForm({ ...characterForm, ageRange: v })}
                  />
                </div>
                <div className="sad-field">
                  <label className="sad-label">Gender</label>
                  <Select
                    value={characterForm.gender}
                    options={genderOptions}
                    placeholder="Select"
                    disabled={busy}
                    onChange={(v) => setCharacterForm({ ...characterForm, gender: v })}
                  />
                </div>
                <div className="sad-field">
                  <label className="sad-label">Character description</label>
                  <Input.TextArea
                    value={characterForm.introduction}
                    onChange={(e) =>
                      setCharacterForm({ ...characterForm, introduction: e.target.value })
                    }
                    rows={3}
                    maxLength={500}
                    placeholder="Enter a character description"
                    disabled={busy}
                  />
                </div>
                <div className="sad-field">
                  <label className="sad-label">Backstory</label>
                  <Input.TextArea
                    value={characterForm.backgroundStory}
                    onChange={(e) =>
                      setCharacterForm({ ...characterForm, backgroundStory: e.target.value })
                    }
                    rows={4}
                    maxLength={1000}
                    placeholder="Enter the backstory"
                    disabled={busy}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="sad-field">
                  <label className="sad-label">Name</label>
                  <Input
                    value={propForm.name}
                    onChange={(e) => setPropForm({ ...propForm, name: e.target.value })}
                    maxLength={100}
                    placeholder="Enter the prop name"
                    disabled={busy}
                  />
                </div>
                <div className="sad-field">
                  <label className="sad-label">Prop summary</label>
                  <Input.TextArea
                    value={propForm.summary}
                    onChange={(e) => setPropForm({ ...propForm, summary: e.target.value })}
                    rows={3}
                    maxLength={500}
                    placeholder="Enter a prop summary"
                    disabled={busy}
                  />
                </div>
                <div className="sad-field">
                  <label className="sad-label">Prop description</label>
                  <Input.TextArea
                    value={propForm.introduction}
                    onChange={(e) => setPropForm({ ...propForm, introduction: e.target.value })}
                    rows={5}
                    maxLength={1000}
                    placeholder="Enter a prop description"
                    disabled={busy}
                  />
                </div>
              </>
            )}
          </section>
        </div>

        <footer className="sad-footer">
          <Button className="sad-footer-btn sad-footer-btn--ghost" disabled={busy} onClick={handleCancel}>
            Cancel
          </Button>
          <Button
            type="primary"
            className="sad-footer-btn sad-footer-btn--ok"
            loading={confirming}
            disabled={busy && !confirming}
            icon={<CheckOutlined />}
            onClick={() => void handleConfirm()}
          >
            Confirm
          </Button>
        </footer>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="sad-file-input"
        onChange={(e) => void onFilePicked(e)}
      />
    </Modal>
  )
}

export default SeriesAssetDesignModal
