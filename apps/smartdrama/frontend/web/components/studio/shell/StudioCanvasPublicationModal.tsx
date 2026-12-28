'use client'

import { useEffect, useRef, useState } from 'react'
import { Button, Input, Modal, Switch, message } from 'antd'
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons'
import type { CanvasProjectWorkspaceRuntime } from '@/hooks/studio/useCanvasProjectWorkspace'
import type { CanvasPublicationState } from '@/types/canvas-api'
import { useStudioUiStore } from '@/stores/studioUi'
import { ApiBusinessError, apiErrorMessage } from '@/utils/apiError'
import {
  canvasProjectUpdate,
  canvasPublicationPrepare,
  canvasPublicationScenesRead,
  canvasPublicationSubmit,
} from '@/utils/business/canvas'
import {
  canvasPublicationChange,
  canvasPublicationStatus,
  canvasPublicationVersions,
} from '@/utils/canvas/canvasPublicationApi'
import { canvasPublicationDraft } from '@/utils/canvas/canvasPublicationDraft'
import {
  canvasResourceDisplayUrl,
  createCanvasResourceAccess,
} from '@/utils/canvas/canvasPublicationFiles'
import { canvasOperationId } from '@/utils/canvas/canvasId'
import { canvasQuoteIdentity } from '@/utils/canvas/canvasQuote'
import {
  canvasPublicationMediaNodes,
  canvasPublicationSourceKey,
} from '@/utils/canvas/canvasPublicationMedia'
import {
  canvasPublicationSubmission,
  type CanvasPublicationPendingSubmission,
} from '@/utils/canvas/canvasPublicationSubmission'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { StudioWorkspaceModalProvider } from './StudioWorkspaceModalProvider'
import {
  StudioCanvasPublicationMediaPicker,
  type CanvasPublicationMediaSelection,
} from './StudioCanvasPublicationMediaPicker'
import { StudioPublicationHistory } from './StudioPublicationHistory'
import { PublicationSummary } from './StudioPublicationStatus'
import { PublicationFormFeedback } from '@/components/common/publication/PublicationFormFeedback'
import './studio-canvas-publication.css'

type Props = {
  open: boolean
  runtime: CanvasProjectWorkspaceRuntime
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

export default function StudioCanvasPublicationModal(props: Props) {
  const scope = useStudioUiStore((state) => state.scopeKey)
  return (
    <StudioWorkspaceModalProvider>
      {props.open && props.runtime.project && (
        <PublicationForm
          key={`${props.runtime.project.projectId}:${scope}`}
          {...props}
        />
      )}
    </StudioWorkspaceModalProvider>
  )
}

function PublicationForm({ runtime, onOpenChange, onSuccess }: Props) {
  const project = runtime.project!
  const [restored] = useState(() =>
    canvasPublicationSubmission.read(project.ownerUserId, project.projectId),
  )
  const [draft] = useState(() =>
    canvasPublicationDraft.read(project.ownerUserId, project.projectId),
  )
  const [video, setVideo] = useState<CanvasPublicationMediaSelection | null>(
    restored ? { resource: restored.video } : draft?.video || null,
  )
  const [cover, setCover] = useState<CanvasPublicationMediaSelection | null>(
    restored ? { resource: restored.cover } : draft?.cover || null,
  )
  const [description, setDescription] = useState(
    restored?.request.projectDesc ??
      draft?.description ??
      (project.projectDesc || '').slice(0, 500),
  )
  const [projectName, setProjectName] = useState(
    restored?.request.projectName ?? draft?.projectName ?? project.projectName,
  )
  const [publicCanvas, setPublicCanvas] = useState(
    restored ? true : (draft?.publicCanvas ?? false),
  )
  const [allowCopy, setAllowCopy] = useState(
    restored?.request.allowCopy ?? draft?.allowCopy ?? false,
  )
  const [confirmation, confirmationContext] = Modal.useModal()
  const [feedback, feedbackContext] = message.useMessage()
  const [state, setState] = useState<CanvasPublicationState | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [picker, setPicker] = useState<'VIDEO' | 'IMAGE' | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] =
    useState<CanvasPublicationPendingSubmission | null>(restored)
  const [versions, setVersions] = useState<Awaited<
    ReturnType<typeof canvasPublicationVersions>
  > | null>(null)
  const [versionsLoading, setVersionsLoading] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const versionsLock = useRef(false)
  const lock = useRef(false)
  const sequence = useRef(0)
  const active = useRef(true)
  const identity = useRef(canvasQuoteIdentity()).current
  const scope = useRef(useStudioUiStore.getState().scopeKey).current
  const current = () =>
    active.current &&
    canvasQuoteIdentity() === identity &&
    useStudioUiStore.getState().scopeKey === scope

  function reportError(text: string) {
    setError(text)
    void feedback.error({ key: 'canvas-publication-error', content: text, duration: 6 })
  }

  async function load() {
    const seq = ++sequence.current
    try {
      const prepared = await canvasPublicationStatus(project.projectId)
      if (!current() || seq !== sequence.current) return
      setState(prepared)
    } catch (error) {
      if (current() && seq === sequence.current) {
        setState(null)
        setError(apiErrorMessage(error, 'Failed to load publication info, retry'))
      }
    } finally {
      if (current() && seq === sequence.current) setLoading(false)
    }
  }

  useEffect(() => {
    active.current = true
    void load()
    return () => {
      active.current = false
    }
    // The form is keyed by project and scope; edits must not be reset by background refreshes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const access = createCanvasResourceAccess()
    let cancelled = false
    void access
      .prepare(
        [video?.resource, cover?.resource].filter((resource) => !!resource),
      )
      .then((resources) => {
        if (cancelled || !current()) return
        const byId = new Map(
          resources.map((resource) => [resource.resourceId, resource]),
        )
        setVideo((previous) =>
          previous && byId.has(previous.resource.resourceId)
            ? { ...previous, resource: byId.get(previous.resource.resourceId)! }
            : previous,
        )
        setCover((previous) =>
          previous && byId.has(previous.resource.resourceId)
            ? { ...previous, resource: byId.get(previous.resource.resourceId)! }
            : previous,
        )
      })
      .catch((error) => {
        if (!cancelled && current())
          setError(apiErrorMessage(error, 'Failed to read publication media preview'))
      })
    return () => {
      cancelled = true
      access.dispose()
    }
    // Display URLs belong to this selection and must not retrigger their own loading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    video?.resource.resourceId,
    video?.resource.resourceUrl,
    cover?.resource.resourceId,
    cover?.resource.resourceUrl,
  ])

  function validateSource(
    selection: CanvasPublicationMediaSelection,
    type: 'VIDEO' | 'IMAGE',
  ) {
    if (!selection.nodeId) return
    const node = canvasPublicationMediaNodes(
      useStudioUiStore.getState().nodes,
      type,
    ).find((node) => node.id === selection.nodeId)
    if (!node || canvasPublicationSourceKey(node) !== selection.sourceKey)
      throw new Error(
        `The chosen ${type === 'VIDEO' ? 'video' : 'cover'} changed or was deleted, choose again`,
      )
  }

  async function submit() {
    if (lock.current || loading || picker) return
    if (!current()) {
      reportError('Canvas or sign-in changed, reopen the publish panel')
      return
    }
    if (runtime.role !== 'OWNER') {
      reportError('Only the canvas owner can publish')
      return
    }
    if (projectName.trim().length > 100 || description.trim().length > 500) {
      reportError('Name up to 100 characters, description up to 500')
      return
    }
    if (!pending && publicCanvas && (!video || !cover || !description.trim())) {
      reportError(
        !video
          ? 'Choose a work video'
          : !cover
            ? 'Choose a cover'
            : 'Enter a description',
      )
      return
    }
    lock.current = true
    setSubmitting(true)
    setError('')
    let sending: CanvasPublicationPendingSubmission | null = pending
    try {
      if (!sending && !publicCanvas) {
        if (video) validateSource(video, 'VIDEO')
        if (cover) validateSource(cover, 'IMAGE')
        await runtime.saveNow()
        if (!current()) return
        await canvasProjectUpdate({
          projectId: project.projectId,
          projectDesc: description.trim(),
          ...(cover ? { coverUrl: cover.resource.resourceUrl } : {}),
        })
        if (!current()) return
        if (video) validateSource(video, 'VIDEO')
        if (cover) validateSource(cover, 'IMAGE')
        canvasPublicationDraft.write(project.ownerUserId, project.projectId, {
          projectName,
          description,
          publicCanvas: false,
          allowCopy,
          video,
          cover,
        })
        message.success('Canvas saved; publish form draft saved in this browser')
        onOpenChange(false)
        onSuccess?.()
        return
      }
      if (!sending) {
        validateSource(video!, 'VIDEO')
        validateSource(cover!, 'IMAGE')
        await runtime.saveNow()
        if (!current()) return
        const { nodes, directorScenes } = useStudioUiStore.getState()
        if (nodes.some(({ data }) => !data.canvasTransient && data.kind === 'director'
          && (!data.directorSceneId || !Object.hasOwn(directorScenes, data.directorSceneId)))) {
          throw new Error('The canvas has unrecovered 3D previz scenes; restore or remove the nodes before publishing')
        }
        const prepared = await canvasPublicationPrepare(project.projectId)
        if (!current()) return
        setState(prepared)
        if (!prepared.storageReady)
          throw new Error('Work storage not ready, try later')
        if (prepared.pendingId)
          throw new Error('A version is pending review; wait before submitting')
        const scenes = await canvasPublicationScenesRead(project.projectId)
        if (!current()) return
        validateSource(video!, 'VIDEO')
        validateSource(cover!, 'IMAGE')
        sending = {
          request: {
            projectId: project.projectId,
            operationId: canvasOperationId('publication'),
            expectedRevision: prepared.draftRevision,
            expectedSceneVersion: scenes.sceneVersion,
            projectName: projectName.trim(),
            projectDesc: description.trim(),
            videoResourceId: video!.resource.resourceId,
            coverResourceId: cover!.resource.resourceId,
            publicCanvas: true,
            allowCopy,
          },
          video: video!.resource,
          cover: cover!.resource,
        }
        canvasPublicationSubmission.write(project.ownerUserId, sending)
        setPending(sending)
      }
      if (pending) {
        const latest = await canvasPublicationStatus(project.projectId)
        if (!current()) return
        setState(latest)
      }
      const result = await canvasPublicationSubmit(sending.request)
      if (!current()) return
      if (!result.publicationId) throw new Error('Incomplete submission result, retry to verify')
      canvasPublicationSubmission.clear(project.ownerUserId, project.projectId)
      try {
        canvasPublicationDraft.write(project.ownerUserId, project.projectId, {
          projectName: sending.request.projectName ?? project.projectName,
          description: sending.request.projectDesc,
          publicCanvas: true,
          allowCopy: sending.request.allowCopy,
          video: { resource: sending.video },
          cover: { resource: sending.cover },
        })
      } catch {
        // Browser storage failure must not turn an accepted submission into an apparent failure.
      }
      setPending(null)
      message.success('Submitted for review; public once approved')
      onOpenChange(false)
      onSuccess?.()
    } catch (error) {
      if (!current()) return
      if (sending && error instanceof ApiBusinessError) {
        canvasPublicationSubmission.clear(
          project.ownerUserId,
          project.projectId,
        )
        setPending(null)
        void load()
      }
      reportError(
        apiErrorMessage(
          error,
          sending ? 'Result unconfirmed, retry to verify the original request' : 'Submission failed, retry',
        ),
      )
    } finally {
      lock.current = false
      if (current()) setSubmitting(false)
    }
  }

  async function change(action: 'WITHDRAW' | 'DISABLE_COPY' | 'CANCEL_REVIEW') {
    if (!state || lock.current || !current() || runtime.role !== 'OWNER') return
    lock.current = true
    setSubmitting(true)
    setError('')
    try {
      const next = await canvasPublicationChange(
        project.projectId,
        state.stateVersion,
        action,
      )
      if (current()) {
        setState(next)
        onSuccess?.()
        message.success(
          action === 'WITHDRAW'
            ? 'Work withdrawn; project and media no longer public'
            : action === 'DISABLE_COPY'
              ? 'Copy permission turned off'
              : 'Pending version canceled',
        )
      }
    } catch (e) {
      if (current()) {
        setError(apiErrorMessage(e, 'Failed to update publication status'))
        try {
          const latest = await canvasPublicationStatus(project.projectId)
          if (current()) setState(latest)
        } catch {}
      }
    } finally {
      lock.current = false
      if (current()) setSubmitting(false)
    }
  }
  const confirmChange = (
    action: 'WITHDRAW' | 'DISABLE_COPY' | 'CANCEL_REVIEW',
  ) =>
    confirmation.confirm({
      title:
        action === 'WITHDRAW'
          ? 'Withdraw the public work?'
          : action === 'DISABLE_COPY'
            ? 'Turn off copying?'
            : 'Cancel the pending version?',
      content:
        action === 'WITHDRAW'
          ? 'Video, cover and full project stop being public; finished copies are kept.'
          : 'Your working draft is kept; finished copies are unaffected.',
      onOk: () => change(action),
    })
  async function loadVersions() {
    if (versionsLock.current || !current()) return
    versionsLock.current = true
    setVersions(null)
    setHistoryError('')
    setVersionsLoading(true)
    try {
      const items = await canvasPublicationVersions(project.projectId)
      if (current()) setVersions(items)
    } catch (error) {
      if (current()) setHistoryError(apiErrorMessage(error, 'Failed to read publication history'))
    } finally {
      versionsLock.current = false
      if (current()) setVersionsLoading(false)
    }
  }
  const blocked = !pending && ((publicCanvas && !!state?.pendingId) || !state)
  const disabled = loading || submitting || !!pending
  const mediaField = (
    type: 'VIDEO' | 'IMAGE',
    selection: CanvasPublicationMediaSelection | null,
  ) => {
    const label = type === 'VIDEO' ? 'Video' : 'Cover'
    return (
      <div className="studio-publication__field">
        <span className="studio-publication__label">
          Work{label}
          {publicCanvas && <span aria-hidden> *</span>}
        </span>
        {selection ? (
          <div className="studio-publication__preview">
            {type === 'VIDEO' ? (
              <video
                src={canvasResourceDisplayUrl(selection.resource)}
                controls
                preload="metadata"
                playsInline
                aria-label="Work video preview"
              />
            ) : (
              <img
                src={canvasResourceDisplayUrl(selection.resource)}
                alt="Cover"
              />
            )}
            <div className="studio-publication__media-actions">
              <StudioCanvasTooltip title={`Change ${label}`}>
                <Button
                  type="text"
                  className="studio-publication__media-action"
                  aria-label={`Change ${label}`}
                  icon={<EditOutlined />}
                  disabled={disabled}
                  onClick={() => setPicker(type)}
                />
              </StudioCanvasTooltip>
              <StudioCanvasTooltip title={`Remove ${label}`}>
                <Button
                  type="text"
                  className="studio-publication__media-action"
                  aria-label={`Remove ${label}`}
                  icon={<DeleteOutlined />}
                  disabled={disabled}
                  onClick={() =>
                    type === 'VIDEO' ? setVideo(null) : setCover(null)
                  }
                />
              </StudioCanvasTooltip>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="studio-publication__add"
            disabled={disabled}
            onClick={() => setPicker(type)}
          >
            <PlusOutlined aria-hidden />
            <span>Upload work{label}</span>
          </button>
        )}
      </div>
    )
  }

  return (
    <>
      {confirmationContext}
      {feedbackContext}
      <Modal
        open
        title={historyOpen ? 'Publication history' : <div className="studio-publication__title"><span>Publish to showcase</span><Button type="text" size="small" disabled={submitting} onClick={() => { setHistoryOpen(true); void loadVersions() }}>Publication history</Button></div>}
        width={680}
        centered
        className="studio-publication-modal"
        wrapClassName="studio-publication-modal-wrap"
        mask={{ closable: !submitting && !picker }}
        closable={!submitting && !picker}
        keyboard={!submitting && !picker}
        onCancel={() => onOpenChange(false)}
        footer={<>
          {!historyOpen && <PublicationFormFeedback error={error} pending={!!pending && !submitting} />}
          <div className="studio-publication__footer">
            {historyOpen ? (
              <Button onClick={() => { setHistoryOpen(false); void load() }}>Back to publish</Button>
            ) : (
              <>
                <Button
                  disabled={submitting || !!picker}
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                <StudioCanvasTooltip
                  title={
                    blocked
                      ? state?.pendingId
                        ? 'A work is already under review'
                        : 'Reload publication info first'
                      : undefined
                  }
                >
                  <Button
                    type="primary"
                    aria-label={
                      pending
                        ? 'Retry verifying submission'
                        : publicCanvas
                          ? 'Submit for review'
                          : 'Save publish draft'
                    }
                    aria-busy={submitting}
                    loading={submitting}
                    disabled={loading || blocked || !!picker}
                    onClick={() => void submit()}
                  >
                    {pending
                      ? 'Retry verifying submission'
                      : publicCanvas
                        ? 'Submit for review'
                        : 'Save publish draft'}
                  </Button>
                </StudioCanvasTooltip>
              </>
            )}
          </div>
        </>}
      >
        {historyOpen ? <StudioPublicationHistory versions={versions} loading={versionsLoading} error={historyError} onRetry={() => void loadVersions()} /> : null}
        <div className="studio-publication" hidden={historyOpen} aria-busy={loading || submitting}>
          <p className="studio-publication__hint">
            Pick video and cover and write an introduction. Publishing shows the work, full canvas and referenced files with their original content and metadata; make sure you have the rights.
          </p>
          {loading ? (
            <p role="status">Loading publication info…</p>
          ) : (
            <>
              {state && (
                <div className="studio-publication__notice">
                  <PublicationSummary state={state} />
                  {state.isPublic || state.pendingId ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                    {state.isPublic && (
                      <Button
                        disabled={disabled}
                        onClick={() => confirmChange('WITHDRAW')}
                      >
                        Withdraw
                      </Button>
                    )}
                    {state.isPublic && state.allowCopy && (
                      <Button
                        disabled={disabled}
                        onClick={() => confirmChange('DISABLE_COPY')}
                      >
                        Disable copy
                      </Button>
                    )}
                    {state.pendingId && (
                      <Button
                        disabled={disabled}
                        onClick={() => confirmChange('CANCEL_REVIEW')}
                      >
                        Cancel review
                      </Button>
                    )}
                  </div> : null}
                </div>
              )}
              <div className="studio-publication__field">
                <label
                  htmlFor="studio-publication-name"
                  className="studio-publication__label"
                >
                  Publication name
                </label>
                <Input
                  id="studio-publication-name"
                  value={projectName}
                  maxLength={100}
                  disabled={disabled}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder={project.projectName}
                />
              </div>
              {state?.pendingId && !pending && (
                <p role="status" className="studio-publication__notice">
                  Under review; public once approved.
                </p>
              )}
              <div className="studio-publication__media-grid">
                {mediaField('VIDEO', video)}
                {mediaField('IMAGE', cover)}
              </div>
              <div className="studio-publication__field">
                <label
                  className="studio-publication__label"
                  htmlFor="studio-publication-desc"
                >
                  Description{publicCanvas && <span aria-hidden> *</span>}
                </label>
                <Input.TextArea
                  id="studio-publication-desc"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  classNames={{ root: 'studio-publication__description' }}
                  styles={{
                    root: {
                      background: 'var(--studio-ui-field)',
                      color: 'var(--studio-ui-text)',
                    },
                    textarea: {
                      color: 'var(--studio-ui-text)',
                      background: 'transparent',
                    },
                    count: { color: 'var(--studio-ui-muted)' },
                  }}
                  disabled={disabled}
                  maxLength={500}
                  rows={4}
                  showCount
                  placeholder="Introduce your work (up to 500 characters)"
                />
              </div>
              <div className="studio-publication__permission">
                <div>
                  <strong>Make work and canvas public</strong>
                  <p className="studio-publication__hint">
                    When off, only the draft is saved and the old public version stays; use "Withdraw" to stop.
                  </p>
                </div>
                <Switch
                  checked={publicCanvas}
                  disabled={disabled}
                  onChange={setPublicCanvas}
                  aria-label="Make work and canvas public"
                />
              </div>
              <div className="studio-publication__permission">
                <div>
                  <strong>Allow copying canvas</strong>
                  <p className="studio-publication__hint">
                    After approval, others can copy this version and keep creating.
                  </p>
                </div>
                <Switch
                  checked={allowCopy}
                  disabled={disabled}
                  onChange={setAllowCopy}
                  aria-label="Allow copying canvas"
                />
              </div>
            </>
          )}
          {!loading && !state && (
            <Button
              onClick={() => {
                setLoading(true)
                setError('')
                void load()
              }}
            >
              Reload
            </Button>
          )}
        </div>
      </Modal>
      {picker && (
        <StudioCanvasPublicationMediaPicker
          key={picker}
          type={picker}
          runtime={runtime}
          video={video?.resource}
          onClose={() => setPicker(null)}
          onSelect={(selection) => {
            if (picker === 'VIDEO') setVideo(selection)
            else setCover(selection)
            setError('')
            setPicker(null)
          }}
        />
      )}
    </>
  )
}
