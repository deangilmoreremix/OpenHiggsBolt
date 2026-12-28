'use client'

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Button, Form, Input, Modal, Select, message } from 'antd'
import { CheckCircleOutlined, PictureOutlined, ScanOutlined } from '@ant-design/icons'
import { ShimmerImage } from '~/components/common/ShimmerImage'
import { userAssetCustomCreate } from '~/utils/businessApi'
import { uploadImageToOssWithToast } from '~/utils/ossUpload'
import {
  getActiveStyleAnalysis, getStyleAnalysisStatus, submitStyleAnalysis,
  type ActiveStyleAnalysis, type StyleAnalysisResult
} from '~/utils/business/styleAnalysis'
import './style-analysis-wait.css'

const ANALYSIS_FIELDS = ['assetName', 'personalityDesc', 'promptText', 'remark'] as const
type ActiveLookup = 'idle' | 'checking' | 'error' | ActiveStyleAnalysis
type LocalCoverPreview = { src: string; uploadedUrl?: string }

export interface GlobalSettingStyleFormModalHandle {
  /** 原 openCreateStyleModal：重置表单并打开弹窗（锁定/提交中判断由调用方完成） */
  openCreateStyleModal: () => void
  /** 提交中禁止重复打开（原 creatingStyle 闸门） */
  isCreatingStyle: () => boolean
}

export interface GlobalSettingStyleFormModalProps {
  /** 提交时二次校验风格锁（弹窗打开期间锁可能生效） */
  styleLocked: boolean
  styleLockActionMessage: string
  /** 创建成功（弹窗已关、toast 已出）后由父级刷新列表并选中新风格 */
  onCreated: (createdId: number) => Promise<void>
}

/** GlobalSetting「新增风格」弹窗（自 GlobalSetting.vue 原样拆出：表单、封面上传、提交） */
export const GlobalSettingStyleFormModal = forwardRef<
  GlobalSettingStyleFormModalHandle,
  GlobalSettingStyleFormModalProps
>(function GlobalSettingStyleFormModal({ styleLocked, styleLockActionMessage, onCreated }, ref) {
  const styleLockedRef = useRef(styleLocked)
  styleLockedRef.current = styleLocked
  const styleLockActionMessageRef = useRef(styleLockActionMessage)
  styleLockActionMessageRef.current = styleLockActionMessage

  const [styleFormOpen, setStyleFormOpen] = useState(false)
  const [creatingStyle, setCreatingStyle] = useState(false)
  const creatingStyleRef = useRef(false)
  const [styleCoverUploading, setStyleCoverUploading] = useState(false)
  const styleCoverUploadingRef = useRef(false)
  const session = useRef(0)
  const activeAnalysis = useRef(false)
  const analysisRequestId = useRef('')
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisError, setAnalysisError] = useState('')
  const [analysisComplete, setAnalysisComplete] = useState(false)
  const [manualMode, setManualMode] = useState(false)
  const [activeLookup, setActiveLookup] = useState<ActiveLookup>('idle')
  const activeLookupRef = useRef<ActiveLookup>('idle')
  const editedFields = useRef(new Set<keyof StyleAnalysisResult>())
  const waitingForAnalysis = typeof activeLookup === 'object'
  const coverDisabled = styleCoverUploading || analyzing || activeLookup === 'checking' || creatingStyle
  const [localCoverPreview, setLocalCoverPreview] = useState<LocalCoverPreview | null>(null)
  const localCoverPreviewRef = useRef<LocalCoverPreview | null>(null)
  useEffect(() => () => {
    session.current++
    const preview = localCoverPreviewRef.current
    if (preview) URL.revokeObjectURL(preview.src)
  }, [])

  const styleCoverInputRef = useRef<HTMLInputElement | null>(null)
  const [styleForm, setStyleForm] = useState({
    assetType: 'style',
    assetName: '',
    personalityDesc: '',
    promptText: '',
    imageUrl: '',
    remark: ''
  })
  const styleFormRef = useRef(styleForm)
  styleFormRef.current = styleForm

  const styleTypeSelectOptions = useMemo(() => [{ value: 'style', label: 'Style' }], [])

  function patchStyleForm(patch: Partial<typeof styleForm>) {
    const next = { ...styleFormRef.current, ...patch }
    styleFormRef.current = next
    setStyleForm(next)
  }

  function replaceLocalCoverPreview(preview: LocalCoverPreview | null) {
    const previous = localCoverPreviewRef.current
    if (previous && previous.src !== preview?.src) URL.revokeObjectURL(previous.src)
    localCoverPreviewRef.current = preview
    setLocalCoverPreview(preview)
  }

  function resetAnalysis() {
    session.current++
    activeAnalysis.current = false
    analysisRequestId.current = ''
    setAnalyzing(false)
    setAnalysisError('')
    setAnalysisComplete(false)
    updateActiveLookup('idle')
  }

  function isCoverBusy() {
    return styleCoverUploadingRef.current || activeAnalysis.current || activeLookupRef.current === 'checking' || creatingStyleRef.current
  }

  function updateActiveLookup(lookup: ActiveLookup) {
    activeLookupRef.current = lookup
    setActiveLookup(lookup)
  }

  async function checkActiveStyleAnalysis(conflictMessage?: string) {
    if (isCoverBusy()) return
    const generation = session.current
    updateActiveLookup('checking')
    try {
      const task = await getActiveStyleAnalysis()
      if (generation !== session.current) return
      updateActiveLookup('idle')
      if (task?.taskId) {
        const imageUrl = task.imageUrl ?? ''
        patchStyleForm({ imageUrl })
        void analyzeStyle(imageUrl, task.taskId)
      } else if (conflictMessage) setAnalysisError(conflictMessage)
    } catch {
      if (generation === session.current) updateActiveLookup('error')
    }
  }

  function resumeStyleAnalysis() {
    const task = activeLookupRef.current
    if (typeof task !== 'object' || activeAnalysis.current || creatingStyleRef.current) return
    const imageUrl = task.imageUrl ?? ''
    patchStyleForm({ imageUrl })
    updateActiveLookup('idle')
    void analyzeStyle(imageUrl, task.taskId)
  }

  function editStyleField(key: keyof StyleAnalysisResult, value: string) {
    if (creatingStyleRef.current) return
    editedFields.current.add(key)
    patchStyleForm({ [key]: value })
  }

  async function analyzeStyle(imageUrl: string, existingTaskId?: string) {
    if (activeAnalysis.current || creatingStyleRef.current || (!imageUrl && !existingTaskId)) return
    const generation = session.current
    const current = () => generation === session.current
    activeAnalysis.current = true
    setAnalyzing(true)
    setAnalysisError('')
    setAnalysisComplete(false)
    let taskId = existingTaskId
    let conflict = false
    try {
      if (!taskId) {
        analysisRequestId.current ||= globalThis.crypto?.randomUUID?.() ?? (Date.now() + '-' + Math.random().toString(36).slice(2))
      }
      let analysis = taskId
        ? await getStyleAnalysisStatus(taskId)
        : await submitStyleAnalysis(imageUrl, analysisRequestId.current)
      if (!current()) return
      taskId = analysis.taskId || taskId
      const deadline = Date.now() + 90_000
      while (analysis.status === 'PENDING' && taskId && current() && Date.now() < deadline) {
        await new Promise((resolve) => window.setTimeout(resolve, 1800))
        if (!current()) return
        analysis = await getStyleAnalysisStatus(taskId)
      }
      if (!current()) return
      if (analysis.status === 'PENDING' && taskId) {
        updateActiveLookup({ taskId, imageUrl })
        return
      }
      analysisRequestId.current = ''
      if (analysis.status !== 'SUCCEEDED' || !analysis.result) {
        setAnalysisError(analysis.message || 'Style analysis failed; retry or fill in manually.')
        return
      }
      const patch: Partial<StyleAnalysisResult> = {}
      for (const key of ANALYSIS_FIELDS) {
        if (!editedFields.current.has(key)) patch[key] = analysis.result[key]
      }
      patchStyleForm(patch)
      setAnalysisComplete(true)
    } catch (error) {
      if (current()) {
        const detail = error as { code?: number; msg?: string; message?: string; response?: { status?: number } }
        const status = Number(detail?.code ?? detail?.response?.status)
        if (taskId && (status === 404 || status === 410)) {
          analysisRequestId.current = ''
          setAnalysisError('The previous analysis ended; re-analyze the reference or fill in manually.')
        } else if (taskId) {
          updateActiveLookup({ taskId, imageUrl })
          setAnalysisError('Progress unavailable; query again or fill in manually.')
        } else if (status === 409) {
          analysisRequestId.current = ''
          conflict = true
        } else {
          setAnalysisError(detail?.msg || detail?.message || 'Style analysis failed; retry or fill in manually.')
        }
      }
    } finally {
      if (current()) {
        activeAnalysis.current = false
        setAnalyzing(false)
        if (conflict) void checkActiveStyleAnalysis('An existing task just ended; you can re-analyze this image.')
      }
    }
  }

  function openCreateStyleModal() {
    resetAnalysis()
    replaceLocalCoverPreview(null)
    setManualMode(false)
    editedFields.current.clear()
    styleCoverUploadingRef.current = false
    setStyleCoverUploading(false)
    const next = {
      assetType: 'style',
      assetName: '',
      personalityDesc: '',
      promptText: '',
      imageUrl: '',
      remark: ''
    }
    styleFormRef.current = next
    setStyleForm(next)
    setStyleFormOpen(true)
    void checkActiveStyleAnalysis()
  }

  useImperativeHandle(ref, () => ({
    openCreateStyleModal,
    isCreatingStyle: () => creatingStyleRef.current
  }))

  function closeStyleFormModal() {
    resetAnalysis()
    replaceLocalCoverPreview(null)
    setStyleFormOpen(false)
    styleCoverUploadingRef.current = false
    setStyleCoverUploading(false)
    if (styleCoverInputRef.current) styleCoverInputRef.current.value = ''
  }

  function triggerStyleCoverUpload() {
    if (isCoverBusy()) return
    styleCoverInputRef.current?.click()
  }

  function clearStyleCover() {
    if (isCoverBusy()) return
    resetAnalysis()
    replaceLocalCoverPreview(null)
    const patch: Partial<typeof styleForm> = { imageUrl: '' }
    for (const key of ANALYSIS_FIELDS) {
      if (!editedFields.current.has(key)) patch[key] = ''
    }
    patchStyleForm(patch)
    if (styleCoverInputRef.current) styleCoverInputRef.current.value = ''
  }

  async function onStyleCoverFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const file = input.files?.[0]
    input.value = ''
    if (!file || isCoverBusy()) return

    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      message.warning('Upload a JPG or PNG image')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      message.warning('Image must be 10MB or smaller')
      return
    }

    resetAnalysis()
    const generation = session.current
    styleCoverUploadingRef.current = true
    setStyleCoverUploading(true)
    const previewSrc = URL.createObjectURL(file)
    replaceLocalCoverPreview({ src: previewSrc })
    let uploadedUrl: string | null = null
    try {
      uploadedUrl = await uploadImageToOssWithToast(file, undefined, { showLoading: false })
      if (uploadedUrl && generation === session.current) {
        if (localCoverPreviewRef.current?.src === previewSrc) {
          replaceLocalCoverPreview({ src: previewSrc, uploadedUrl })
        }
        const patch: Partial<typeof styleForm> = { imageUrl: uploadedUrl }
        for (const key of ANALYSIS_FIELDS) {
          if (!editedFields.current.has(key)) patch[key] = ''
        }
        patchStyleForm(patch)
        if (!manualMode) void analyzeStyle(uploadedUrl)
      }
    } finally {
      if (generation === session.current) {
        if (!uploadedUrl) replaceLocalCoverPreview(null)
        styleCoverUploadingRef.current = false
        setStyleCoverUploading(false)
      }
    }
  }

  function validateStyleForm(): string | null {
    if (!styleFormRef.current.assetName.trim()) return 'Enter an asset name'
    if (!styleFormRef.current.promptText.trim()) return 'Enter a style prompt'
    return null
  }

  async function submitStyleForm() {
    if (creatingStyleRef.current || styleCoverUploadingRef.current) return
    if (styleLockedRef.current) {
      message.warning(styleLockActionMessageRef.current)
      closeStyleFormModal()
      return
    }
    const errText = validateStyleForm()
    if (errText) {
      message.warning(errText)
      return
    }
    creatingStyleRef.current = true
    setCreatingStyle(true)
    try {
      const payload = {
        assetType: 'style',
        assetName: styleFormRef.current.assetName.trim(),
        personalityDesc: styleFormRef.current.personalityDesc.trim() || undefined,
        promptText: styleFormRef.current.promptText.trim() || undefined,
        imageUrl: styleFormRef.current.imageUrl.trim() || undefined,
        remark: styleFormRef.current.remark.trim() || undefined
      }
      const created = await userAssetCustomCreate(payload)
      closeStyleFormModal()
      message.success('Style added')

      await onCreated(created.id)
    } catch (e: unknown) {
      const err = e as { msg?: string; message?: string }
      message.error(err?.msg || err?.message || 'Failed to add style')
    } finally {
      creatingStyleRef.current = false
      setCreatingStyle(false)
    }
  }

  const localPreviewSrc = localCoverPreview &&
    (!localCoverPreview.uploadedUrl || localCoverPreview.uploadedUrl === styleForm.imageUrl)
    ? localCoverPreview.src
    : ''
  const coverSrc = localPreviewSrc || styleForm.imageUrl
  const busyLabel = styleCoverUploading ? 'Uploading reference' : analyzing ? 'Extracting style features'
    : activeLookup === 'checking' ? 'Checking analysis task' : ''
  const referenceState = busyLabel || waitingForAnalysis
    ? 'busy'
    : analysisError || activeLookup === 'error'
      ? 'error'
      : analysisComplete
        ? 'ready'
        : 'idle'
  const statusTitle = busyLabel || (waitingForAnalysis
    ? analysisError ? 'Progress unavailable' : 'Still analyzing'
    : activeLookup === 'error' ? 'Unable to check the analysis task'
      : analysisError ? 'Reference analysis incomplete' : analysisComplete ? 'Style suggestions filled in' : manualMode ? 'Fill style manually' : 'Upload style reference')
  const statusDescription = busyLabel
    ? 'Analysis fills blank fields; you can also enter name and prompt directly.'
    : waitingForAnalysis || activeLookup === 'error'
      ? 'Query progress again, or fill in manually and save.'
      : analysisComplete
        ? 'Adjust name, features and prompt before saving.'
        : manualMode
          ? 'Upload a JPG or PNG cover, then enter name and prompt.'
          : 'JPG or PNG, up to 10MB. Color, lighting and material are extracted after upload.'

  return (
    <Modal
      open={styleFormOpen}
      footer={null}
      centered
      width={760}
      className="style-analysis-modal"
      wrapClassName="create-flow-modal style-analysis-modal-wrap"
      onCancel={() => { if (!creatingStyleRef.current) closeStyleFormModal() }}
      title={<div className="style-analysis-heading"><strong>New style</strong><small>Distill color, lighting and texture from a reference</small></div>}
    >
      <div className="asset-form-modal">
        <Form layout="vertical" disabled={creatingStyle} className="asset-form-modal__grid">
          <Form.Item className="asset-form-item asset-form-item--full asset-form-item--upload">
            <div className="style-reference" data-state={referenceState}>
              <input
                ref={styleCoverInputRef}
                type="file"
                accept="image/jpeg,image/png"
                hidden
                disabled={coverDisabled}
                onChange={onStyleCoverFileChange}
              />
              <button
                type="button"
                className="style-reference__cover"
                aria-label={coverSrc ? 'Change style image' : 'Upload style image'}
                disabled={coverDisabled}
                onClick={triggerStyleCoverUpload}
              >
                {localPreviewSrc ? (
                  <img
                    className="style-reference__preview style-reference__image"
                    src={localPreviewSrc}
                    alt="Style image"
                    onError={() => {
                      if (localCoverPreviewRef.current?.src === localPreviewSrc) replaceLocalCoverPreview(null)
                    }}
                  />
                ) : coverSrc ? (
                  <ShimmerImage
                    src={coverSrc}
                    alt="Style image"
                    wrapperClass="style-reference__preview"
                    imgClass="style-reference__image"
                    objectFit="cover"
                    revealDirection="fade"
                    loadTimeoutMs={8000}
                    errorSlot={<span className="style-reference__placeholder">Reference can't be previewed</span>}
                  />
                ) : (
                  <span className="style-reference__placeholder">
                    <PictureOutlined aria-hidden />
                    <span>{styleCoverUploading ? 'Uploading…' : 'Upload image'}</span>
                  </span>
                )}
                {analyzing && coverSrc ? <span className="style-reference__scan" aria-hidden /> : null}
              </button>
              <div className="style-reference__meta">
                <div role="status" className="style-reference__status">
                  <span className="style-reference__label">
                    {analysisComplete ? <CheckCircleOutlined aria-hidden /> : <ScanOutlined aria-hidden />}
                    Reference analysis
                  </span>
                  <strong>{statusTitle}</strong>
                  <p>{statusDescription}</p>
                  {busyLabel ? <div className="style-reference__activity" aria-hidden><span /></div> : null}
                </div>
                <div className="style-reference__actions">
                  {waitingForAnalysis && <button type="button" className="style-reference__action is-primary" onClick={resumeStyleAnalysis}>Check progress</button>}
                  {activeLookup === 'error' && <button type="button" className="style-reference__action is-primary" onClick={() => void checkActiveStyleAnalysis()}>Retry query</button>}
                  {analysisError && activeLookup === 'idle' && styleForm.imageUrl && <button type="button" className="style-reference__action is-primary" disabled={creatingStyle} onClick={() => void analyzeStyle(styleForm.imageUrl)}>Re-analyze</button>}
                  {!manualMode && !styleCoverUploading && (analyzing || activeLookup !== 'idle' || analysisError) && (
                    <button type="button" className="style-reference__action" disabled={creatingStyle} onClick={() => { resetAnalysis(); setManualMode(true) }}>Fill manually</button>
                  )}
                  {styleForm.imageUrl && !coverDisabled && <button type="button" className="style-reference__action" onClick={clearStyleCover}>Remove image</button>}
                </div>
              </div>
            </div>
          </Form.Item>
          <Form.Item label="Asset type" required className="asset-form-item asset-form-item--half">
            <Select
              value={styleForm.assetType}
              disabled
              placeholder="Type"
              options={styleTypeSelectOptions}
            />
          </Form.Item>
          <Form.Item label="Asset name" required className="asset-form-item asset-form-item--half">
            <Input
              value={styleForm.assetName}
              maxLength={100}
              placeholder="Enter"
              onChange={(e) => editStyleField('assetName', e.target.value)}
            />
          </Form.Item>
          <Form.Item label="Feature description" className="asset-form-item asset-form-item--full">
            <Input.TextArea
              value={styleForm.personalityDesc}
              rows={3}
              maxLength={500}
              placeholder="Enter"
              onChange={(e) => editStyleField('personalityDesc', e.target.value)}
            />
          </Form.Item>
          <Form.Item label="Prompt" required className="asset-form-item asset-form-item--full">
            <Input.TextArea
              value={styleForm.promptText}
              maxLength={4000}
              rows={3}
              placeholder="Enter the style prompt used for generation"
              onChange={(e) => editStyleField('promptText', e.target.value)}
            />
          </Form.Item>
          <Form.Item label="Notes" className="asset-form-item asset-form-item--full">
            <Input
              value={styleForm.remark}
              maxLength={500}
              placeholder="Enter"
              onChange={(e) => editStyleField('remark', e.target.value)}
            />
          </Form.Item>
        </Form>

        <div className="asset-form-modal__footer">
          <Button disabled={creatingStyle} onClick={closeStyleFormModal}>
            <div className="text-gradient">Cancel</div>
          </Button>
          <Button type="primary" disabled={styleCoverUploading} loading={creatingStyle} onClick={submitStyleForm}>
            Save style
          </Button>
        </div>
      </div>
    </Modal>
  )
})

export default GlobalSettingStyleFormModal
