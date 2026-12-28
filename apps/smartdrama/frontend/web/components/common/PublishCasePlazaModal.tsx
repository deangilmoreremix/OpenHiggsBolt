'use client'

/**
 * 发布至案例广场弹窗（原 components/common/PublishCasePlazaModal.vue）。
 * - props：open / projectId / initialCoverUrl? / initialProjectDesc? / okText?
 * - emits：update:open → onOpenChange；success → onSuccess（项目更新成功后抛出，由入口继续提审/发布）
 */

import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Button, Input, Modal, Switch, message } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import deleteWhiteIconRaw from '~/assets/img/home/delete-white.svg'
import { assetUrl } from '~/utils/assetUrl'
import { PreviewableImageThumb } from '~/components/common/PreviewableImageThumb'
import { userProjectUpdate } from '~/utils/businessApi'
import { canvasProjectDetail, canvasProjectUpdate } from '~/utils/business/canvas'
import { isProjectPublicLockError, projectPublicLockUserHint } from '~/utils/projectAudit'
import { uploadImageToOssWithToast } from '~/utils/ossUpload'
import {
  fetchUserProjectDetailOnce,
  invalidateUserProjectDetailCache
} from '~/utils/userProjectDetailOnce'
import './PublishCasePlazaModal.css'

const deleteWhiteIcon = assetUrl(deleteWhiteIconRaw)

const DESC_MAX = 500
const MODAL_WIDTH = 680

export interface PublishCasePlazaModalProps {
  open: boolean
  projectId: number | null
  /**
   * 自由画布项目。传入后走画布更新接口，不要求成片，并展示「公开画布」。
   * 画布项目不能写入流程项目的发布接口。
   */
  canvasProjectId?: string | null
  /** 打开时优先回显，避免多余 detail 请求 */
  initialCoverUrl?: string | null
  initialProjectDesc?: string | null
  okText?: string
  onOpenChange: (value: boolean) => void
  onSuccess?: (payload: { projectId: number; coverUrl: string; projectDesc: string; publicCanvas?: boolean }) => void
}

export function PublishCasePlazaModal({
  open,
  projectId,
  canvasProjectId = '',
  initialCoverUrl = '',
  initialProjectDesc = '',
  okText = 'Publish',
  onOpenChange,
  onSuccess
}: PublishCasePlazaModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const hydrateSeqRef = useRef(0)
  const [coverUrl, setCoverUrl] = useState('')
  const [projectDesc, setProjectDesc] = useState('')
  const [allowPreview, setAllowPreview] = useState(false)
  const [allowCopy, setAllowCopy] = useState(false)
  const [publicCanvas, setPublicCanvas] = useState(false)
  const [isMovieProject, setIsMovieProject] = useState(false)
  const [hydrating, setHydrating] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const busy = hydrating || uploading || submitting
  const busyRef = useRef(busy)
  busyRef.current = busy

  /** 提交时读最新表单值（textarea 输入是受控异步） */
  const coverUrlRef = useRef(coverUrl)
  coverUrlRef.current = coverUrl
  const projectDescRef = useRef(projectDesc)
  projectDescRef.current = projectDesc

  function resetForm() {
    hydrateSeqRef.current += 1
    setCoverUrl('')
    setProjectDesc('')
    setAllowPreview(false)
    setAllowCopy(false)
    setPublicCanvas(false)
    setIsMovieProject(false)
    setHydrating(false)
    setUploading(false)
    setSubmitting(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function hydrateForm() {
    const hydrateSeq = hydrateSeqRef.current + 1
    hydrateSeqRef.current = hydrateSeq
    const canvasId = String(canvasProjectId || '').trim()
    const pid = Number(projectId)
    if (!canvasId && (!Number.isFinite(pid) || pid <= 0)) {
      message.error('Missing project information')
      onOpenChange(false)
      return
    }

    // 打开时先清空，避免 modal 实例复用时残留上一作品表单
    setCoverUrl('')
    setProjectDesc('')
    setAllowPreview(false)
    setAllowCopy(false)
    setPublicCanvas(false)
    setIsMovieProject(false)

    const initialCover = String(initialCoverUrl || '').trim()
    const initialDesc = String(initialProjectDesc || '').trim()

    // 入口字段仅用于乐观回显；仍须读取详情中的发布权限和项目类型。
    if (initialCover) {
      setCoverUrl(initialCover)
    }
    if (initialDesc) {
      setProjectDesc(initialDesc.slice(0, DESC_MAX))
    }

    setHydrating(true)
    try {
      if (canvasId) {
        const detail = await canvasProjectDetail(canvasId)
        if (hydrateSeq !== hydrateSeqRef.current) return
        const detailCover = String(detail.coverUrl || '').trim()
        const detailDesc = String(detail.projectDesc || '').trim().slice(0, DESC_MAX)
        if (detailCover) setCoverUrl(detailCover)
        setProjectDesc(detailDesc)
        setPublicCanvas(String(detail.isPublic || '') === '1')
        return
      }
      const detail = await fetchUserProjectDetailOnce(pid)
      if (hydrateSeq !== hydrateSeqRef.current) return
      const detailCover = String(detail.coverUrl || '').trim()
      const detailDesc = String(detail.projectDesc || '')
        .trim()
        .slice(0, DESC_MAX)
      // 已拉取当前 project 的 detail 时，以服务端为准（含空描述），避免 store/initial 跨作品残留盖住真相
      if (detailCover) {
        setCoverUrl(detailCover)
      }
      setProjectDesc(detailDesc)
      const detailAllowPreview = detail.allowPreview === true
      const detailIsMovie = detail.projectType === 'movie'
      setIsMovieProject(detailIsMovie)
      setAllowPreview(detailAllowPreview)
      setAllowCopy(detailIsMovie && detailAllowPreview && detail.allowCopy === true)
    } catch (e: unknown) {
      if (hydrateSeq !== hydrateSeqRef.current) return
      const err = e as { msg?: string; message?: string }
      // 发布权限必须以详情接口为准，加载失败时不允许带默认值覆盖已有设置。
      message.error(err?.msg || err?.message || 'Failed to load project information')
      onOpenChange(false)
    } finally {
      if (hydrateSeq === hydrateSeqRef.current) setHydrating(false)
    }
  }

  // 原 watch([open, projectId])
  useEffect(() => {
    if (!open) {
      resetForm()
      return
    }
    void hydrateForm()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, projectId, canvasProjectId])

  function triggerPickCover() {
    if (busyRef.current) return
    fileInputRef.current?.click()
  }

  function clearCover() {
    if (busyRef.current) return
    setCoverUrl('')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function onFilePicked(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    input.value = ''
    if (!file || busyRef.current) return

    if (!file.type.startsWith('image/')) {
      message.error('Only image files can be uploaded')
      return
    }

    setUploading(true)
    try {
      const url = await uploadImageToOssWithToast(file)
      if (!url) return
      setCoverUrl(url)
    } finally {
      setUploading(false)
    }
  }

  function handleCancel() {
    if (busyRef.current) return
    onOpenChange(false)
  }

  async function handleConfirm(e?: { preventDefault?: () => void }) {
    e?.preventDefault?.()
    if (busyRef.current) return

    const canvasId = String(canvasProjectId || '').trim()
    const pid = Number(projectId)
    if (!canvasId && (!Number.isFinite(pid) || pid <= 0)) {
      message.error('Missing project information')
      return
    }

    const nextCover = coverUrlRef.current.trim()
    const nextDesc = projectDescRef.current.trim()
    if (!nextCover) {
      message.warning('Upload a cover image')
      return
    }
    if (!nextDesc) {
      message.warning('Enter a description')
      return
    }
    if (nextDesc.length > DESC_MAX) {
      message.warning(`Description can be at most ${DESC_MAX} characters`)
      return
    }

    busyRef.current = true
    setSubmitting(true)
    try {
      if (canvasId) {
        await canvasProjectUpdate({
          projectId: canvasId,
          coverUrl: nextCover,
          projectDesc: nextDesc,
          publicCanvas
        })
        onOpenChange(false)
        message.success(publicCanvas ? 'Canvas is now public' : 'Publication info saved; the canvas is not public')
        onSuccess?.({ projectId: Number(canvasId) || 0, coverUrl: nextCover, projectDesc: nextDesc, publicCanvas })
        return
      }
      await userProjectUpdate({
        id: pid,
        coverUrl: nextCover,
        projectDesc: nextDesc,
        allowPreview,
        allowCopy: isMovieProject && allowPreview && allowCopy
      })
      invalidateUserProjectDetailCache(pid)
      onOpenChange(false)
      onSuccess?.({ projectId: pid, coverUrl: nextCover, projectDesc: nextDesc })
    } catch (err: unknown) {
      if (isProjectPublicLockError(err)) {
        message.error(projectPublicLockUserHint())
        return
      }
      const e2 = err as { msg?: string; message?: string }
      message.error(e2?.msg || e2?.message || 'Failed to update project')
    } finally {
      busyRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Publish to showcase"
      width={MODAL_WIDTH}
      centered
      destroyOnHidden
      mask={{ closable: !busy }}
      closable={!busy}
      wrapClassName="create-flow-modal publish-case-plaza-modal-wrap"
      className="publish-case-plaza-modal"
      onCancel={handleCancel}
      footer={
        <div className="publish-case-plaza__footer">
          <Button className="publish-case-plaza__btn-cancel" disabled={busy} onClick={handleCancel}>
            <span className="text-gradient">Cancel</span>
          </Button>
          <Button
            type="primary"
            className="publish-case-plaza__btn-ok"
            loading={submitting}
            disabled={busy && !submitting}
            onClick={(e) => void handleConfirm(e)}
          >
            {okText}
          </Button>
        </div>
      }
    >
      {hydrating ? (
        <div className="publish-case-plaza__loading">Loading…</div>
      ) : (
        <div className="publish-case-plaza">
          <p className="publish-case-plaza__tip">
            Upload a cover and write an introduction; it will appear in the showcase after publishing.
          </p>

          <div className="publish-case-plaza__field">
            <label className="publish-case-plaza__label">
              Cover<span className="publish-case-plaza__required">*</span>
            </label>
            <div className="publish-case-plaza__cover">
              {/* 已有封面：预览；悬停显示删除，删后可重新上传 */}
              {coverUrl ? (
                <div className="publish-case-plaza__cover-preview">
                  <PreviewableImageThumb
                    src={coverUrl}
                    alt="Cover"
                    title="Cover"
                    objectFit="cover"
                  />
                  <button
                    type="button"
                    className="publish-case-plaza__cover-delete"
                    disabled={busy}
                    aria-label="Remove cover"
                    title="Remove cover"
                    onClick={(e) => {
                      e.stopPropagation()
                      clearCover()
                    }}
                  >
                    <img src={deleteWhiteIcon} alt="" width={14} height={14} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="publish-case-plaza__cover-btn"
                  disabled={busy}
                  aria-label="Upload cover"
                  onClick={triggerPickCover}
                >
                  <span className="publish-case-plaza__cover-empty">
                    <PlusOutlined />
                    <span>{uploading ? 'Uploading…' : 'Upload cover'}</span>
                  </span>
                </button>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              tabIndex={-1}
              aria-hidden="true"
              className="publish-case-plaza__file"
              onChange={(e) => void onFilePicked(e)}
            />
          </div>

          <div className="publish-case-plaza__field">
            <label className="publish-case-plaza__label" htmlFor="publish-case-plaza-desc">
              Description<span className="publish-case-plaza__required">*</span>
            </label>
            <Input.TextArea
              id="publish-case-plaza-desc"
              value={projectDesc}
              onChange={(e) => setProjectDesc(e.target.value)}
              rows={6}
              maxLength={500}
              showCount
              disabled={busy}
              placeholder="Introduce your work (up to 500 characters)"
            />
          </div>

          <div className="publish-case-plaza__permission-panel">
            {canvasProjectId ? (
              <div className="publish-case-plaza__permission-row">
                <div>
                  <div className="publish-case-plaza__permission-title">Public canvas</div>
                  <div className="publish-case-plaza__permission-desc">When on, other creators can view this canvas.</div>
                </div>
                <Switch
                  checked={publicCanvas}
                  disabled={busy}
                  aria-label="Public canvas"
                  onChange={setPublicCanvas}
                />
              </div>
            ) : (
              <>
                <div className="publish-case-plaza__permission-row">
                  <div>
                    <div className="publish-case-plaza__permission-title">Allow previewing the project workflow</div>
                    <div className="publish-case-plaza__permission-desc">Visitors can read the approved workflow snapshot; later draft edits do not change that version.</div>
                  </div>
                  <Switch
                    checked={allowPreview}
                    disabled={busy}
                    onChange={(checked) => {
                      setAllowPreview(checked)
                      if (!checked) setAllowCopy(false)
                    }}
                  />
                </div>
                <div className="publish-case-plaza__permission-row">
                  <div>
                    <div className="publish-case-plaza__permission-title">Allow copying the film project</div>
                    <div className="publish-case-plaza__permission-desc">
                      {isMovieProject
                        ? 'Copies the preview timeline only, not the final video; the copier must compose and export it.'
                        : 'Series projects cannot be copied.'}
                    </div>
                  </div>
                  <Switch
                    checked={allowCopy}
                    disabled={busy || !allowPreview || !isMovieProject}
                    onChange={setAllowCopy}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}

export default PublishCasePlazaModal
