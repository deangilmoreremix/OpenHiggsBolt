'use client'

import { StudioChromeSlot } from './StudioChromeSlot'
import { StudioChromeIcon } from '../theme/StudioChromeIcon'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Dropdown, Input, Modal, message } from 'antd'
import type { MenuProps } from 'antd'
import {
  DeleteOutlined,
  DownOutlined,
  HomeOutlined,
  SaveOutlined,
  UnorderedListOutlined,
  WarningOutlined
} from '@ant-design/icons'
import agentIconRaw from '~/assets/img/home/agent-icon.svg'
import { useRouter } from 'next/navigation'
import { useStudioUiStore } from '@/stores/studioUi'
import { useCreationStore } from '@/stores/creation'
import { CREATE_FLOW_STEP_ORDER } from '@/utils/createFlowRoutes'
import { useStudioFlowRuntime } from '@/components/studio/flow/StudioFlowRuntimeProvider'
import { buildStudioStepsFlowHref } from '@/utils/studio/studioFlowNavigation'
import { StudioFlowDeliveryMenu } from '@/components/studio/flow/StudioFlowDeliveryMenu'
import { filterStudioFlowCanvasVisibleNodes } from '@/utils/studio/studioFlowCanvasProjection'
import {
  hasStudioFlowPreviewStepSelected,
  isStudioFlowDeliveryReady
} from '@/utils/studio/studioFlowDelivery'
import { userProjectDelete, userProjectUpdate } from '@/utils/business/project'
import { canvasProjectUpdate } from '@/utils/business/canvas'
import type { CanvasProjectWorkspaceRuntime } from '@/hooks/studio/useCanvasProjectWorkspace'
import { isProjectPublicLockError, projectPublicLockUserHint } from '@/utils/projectAudit'
import { assetUrl } from '@/utils/assetUrl'
import AidHoverLogo from '@/components/atoms/AidHoverLogo'
import { PublicProjectReadonlyBadge } from '@/components/create/project-preview/PublicProjectReadonlyBadge'
import { buildPublicProjectPreviewFlowHref } from '@/utils/publicProjectPreviewNavigation'
import '@/components/home/composer/home-composer-flow.css'
import { CanvasProjectPanel } from '@/components/canvas/CanvasProjectPanel'
import { deleteCanvasProjectAfterCancellingQueuedTasks } from '@/utils/canvas/canvasProjectDeletion'
import { apiErrorMessage } from '@/utils/apiError'
import { StudioCanvasPublishShare } from './StudioCanvasPublishShare'
import { StudioUserMenu } from './StudioUserMenu'

const agentIconUrl = assetUrl(agentIconRaw)
const dropdownClassNames = { root: 'studio-canvas-menu-overlay studio-canvas-menu-overlay--canvas' }

export function StudioTopbar({
  onSave,
  readOnly = false,
  canvasRuntime = null
}: {
  onSave: () => void | Promise<void>
  readOnly?: boolean
  canvasRuntime?: CanvasProjectWorkspaceRuntime | null
}) {
  const router = useRouter()
  const flowRuntime = useStudioFlowRuntime()
  const title = useStudioUiStore((state) => state.title)
  const setTitle = useStudioUiStore((state) => state.setTitle)
  const studioMode = useStudioUiStore((state) => state.studioMode)
  const setRightCollapsed = useStudioUiStore((state) => state.setRightCollapsed)
  const nodes = useStudioUiStore((state) => state.nodes)
  const visibleFlowNodes = studioMode === 'flow' ? filterStudioFlowCanvasVisibleNodes(nodes) : nodes
  const selectedNodeIds = useStudioUiStore((state) => state.selectedNodeIds)
  const currentExportStatus = useCreationStore((state) => state.currentExportStatus)
  const currentFinalVideoUrl = useCreationStore((state) => state.currentFinalVideoUrl)
  const currentPendingVideoUrl = useCreationStore((state) => state.currentPendingVideoUrl)
  const workTitle = useCreationStore((state) => state.workTitle)
  const projectId = useCreationStore((state) => state.currentProjectId)
  const canvasProjectId = canvasRuntime?.project ? String(canvasRuntime.project.projectId) : ''
  const titleReadOnly = canvasRuntime?.project
    ? canvasRuntime.role !== 'OWNER'
    : readOnly
  const titleValue = studioMode === 'flow' ? workTitle : title
  const titleMeasureRef = useRef<HTMLSpanElement | null>(null)
  const avatarTriggerRef = useRef<HTMLButtonElement | null>(null)
  const [titleInputWidthPx, setTitleInputWidthPx] = useState(160)
  const [collaborationOpen, setCollaborationOpen] = useState(false)
  const workTitleSaveBaselineRef = useRef((workTitle || '').trim() || 'Untitled work')
  const canvasTitleSaveBaselineRef = useRef('')
  const titleFocusedRef = useRef(false)
  const trimmedTitle = titleValue?.trim()
  const titleMeasureText = trimmedTitle && trimmedTitle.length > 0 ? trimmedTitle : 'Work title'

  const syncTitleInputWidth = useCallback(() => {
    window.setTimeout(() => {
      const el = titleMeasureRef.current
      if (!el) return
      setTitleInputWidthPx(Math.min(Math.max(el.offsetWidth + 28, 96), 560))
    }, 0)
  }, [])

  useEffect(() => {
    syncTitleInputWidth()
  }, [syncTitleInputWidth, titleValue])

  useEffect(() => {
    if (titleFocusedRef.current) return
    workTitleSaveBaselineRef.current = (workTitle || '').trim() || 'Untitled work'
  }, [projectId, workTitle])

  useEffect(() => {
    const projectName = canvasRuntime?.project?.projectName?.trim()
    if (projectName) canvasTitleSaveBaselineRef.current = projectName
  }, [canvasRuntime?.project?.projectName])
  const deliveryReady = studioMode === 'flow' && isStudioFlowDeliveryReady(nodes, {
    exportStatus: currentExportStatus,
    finalVideoUrl: currentFinalVideoUrl,
    pendingVideoUrl: currentPendingVideoUrl
  })
  const hasExportedVideo =
    currentExportStatus === 2 ||
    Boolean(String(currentFinalVideoUrl || '').trim()) ||
    Boolean(String(currentPendingVideoUrl || '').trim())
  const deliveryHighlighted = deliveryReady && (
    hasStudioFlowPreviewStepSelected(nodes, selectedNodeIds) || hasExportedVideo
  )
  const dirtyRevision = useStudioUiStore((state) => state.dirtyRevision)
  const tasks = useStudioUiStore((state) => state.tasks)
  const running = tasks.filter((task) => task.status === 'running' || task.status === 'waiting').length
  const failed = nodes.filter((node) => node.data.status === 'failed').length

  const saveFromUi = useCallback(async () => {
    try {
      await onSave()
      return true
    } catch (error: unknown) {
      const state = useStudioUiStore.getState()
      message.error(state.saveError || apiErrorMessage(error, 'Canvas save failed, please try again later'))
      return false
    }
  }, [onSave])

  const deleteWork = () => {
    if (studioMode === 'free' && canvasRuntime?.project) {
      if (canvasRuntime.role !== 'OWNER') {
        message.warning('Only the canvas owner can delete the project')
        return
      }
      Modal.confirm({
        title: 'Delete free canvas',
        content: `Delete "${canvasRuntime.project.projectName}"? Cancelable queued tasks stop first; this cannot be undone.`,
        okText: 'Delete',
        cancelText: 'Cancel',
        okType: 'danger',
        className: 'create-flow-modal',
        async onOk() {
          try {
            const current = canvasRuntime.project
            if (!current) throw new Error('Canvas project switched, delete again')
            const result = await deleteCanvasProjectAfterCancellingQueuedTasks(
              String(current.projectId),
              String(current.workspace.workspaceId)
            )
            message.success(result.cancelledTaskCount > 0
              ? `Stopped ${result.cancelledTaskCount} queued tasks and deleted the project`
              : 'Deleted')
            router.push('/works?tab=canvas&from=studio')
          } catch (error: unknown) {
            message.error(apiErrorMessage(error, 'Failed to delete free canvas'))
          }
        }
      })
      return
    }
    if (!projectId) {
      message.warning('The preview work can\'t be deleted')
      return
    }
    Modal.confirm({
      title: 'Delete work',
      content: `Delete "${title}"?`,
      okText: 'Delete',
      cancelText: 'Cancel',
      okType: 'danger',
      className: 'create-flow-modal',
      async onOk() {
        try {
          await userProjectDelete(projectId)
          message.success('Deleted')
          router.push('/works?from=studio')
        } catch (error: unknown) {
          message.error(apiErrorMessage(error, 'Failed to delete work'))
        }
      }
    })
  }

  const projectMenu: MenuProps = {
    className: 'studio-toolbar-more-menu studio-toolbar-more-menu--canvas',
    selectable: false,
    items: [
      {
        key: 'home',
        label: 'Back to home',
        icon: <HomeOutlined />,
        onClick: () => router.push('/')
      },
      {
        key: 'works',
        label: 'My works',
        icon: <UnorderedListOutlined />,
        onClick: () => router.push(studioMode === 'free' ? '/works?tab=canvas&from=studio' : '/works?from=studio')
      },
      { type: 'divider' },
      {
        key: 'delete',
        label: 'Delete work',
        icon: <DeleteOutlined />,
        danger: true,
        disabled: studioMode === 'free'
          ? !canvasProjectId || canvasRuntime?.role !== 'OWNER'
          : readOnly || !projectId,
        onClick: deleteWork
      }
    ]
  }

  const switchToSteps = () => {
    const proceed = async () => {
      const creation = useCreationStore.getState()
      const index = Math.min(Math.max(creation.currentStepIndex, 0), CREATE_FLOW_STEP_ORDER.length - 1)
      const requestedPreviewStep = typeof window === 'undefined'
        ? ''
        : new URLSearchParams(window.location.search).get('previewStep') || ''
      const targetStep = CREATE_FLOW_STEP_ORDER.find((step) => step === requestedPreviewStep)
        ?? CREATE_FLOW_STEP_ORDER[index]
      if (readOnly) {
        const previewProjectId = flowRuntime?.projectId ?? creation.currentProjectId
        if (previewProjectId) {
          router.push(buildPublicProjectPreviewFlowHref(previewProjectId, targetStep))
        }
        return
      }
      if (flowRuntime && !await flowRuntime.flushDirtyEditors()) {
        Modal.error({
          title: 'Script not saved',
          content: 'Script auto save failed or conflicts; resolve before switching to step workflow.',
          okText: 'Got it',
          className: 'create-flow-modal'
        })
        return
      }
      if (!await saveFromUi()) return
      if (useStudioUiStore.getState().saveStatus === 'error') {
        Modal.error({
          title: 'Failed to save canvas layout',
          content: useStudioUiStore.getState().saveError || 'Retry before switching to step workflow.',
          okText: 'Got it',
          className: 'create-flow-modal'
        })
        return
      }
      const from = typeof window === 'undefined'
        ? undefined
        : new URLSearchParams(window.location.search).get('from') || undefined
      router.push(buildStudioStepsFlowHref({
        step: CREATE_FLOW_STEP_ORDER[index],
        projectId: creation.currentProjectId,
        episodeId: creation.currentEpisodeId,
        from: from || 'studio'
      }))
    }
    if (!dirtyRevision) {
      void proceed().catch((error: unknown) => {
        message.error(apiErrorMessage(error, 'Failed to switch to step workflow, try later'))
      })
      return
    }
    Modal.confirm({
      title: 'Save canvas layout and return to step workflow?',
      content: 'Workflow data is already saved on the server; only node positions, links and canvas-only content are saved here.',
      okText: 'Save and return',
      cancelText: 'Stay on canvas',
      className: 'create-flow-modal',
      onOk: proceed
    })
  }

  const handleTitleChange = (value: string) => {
    if (titleReadOnly) return
    if (studioMode === 'flow') {
      useCreationStore.getState().setWorkTitle(value)
      setTitle(`SmartDrama · ${(value.trim() || 'Untitled work')}`)
      syncTitleInputWidth()
      return
    }
    setTitle(value, !canvasRuntime?.project)
    syncTitleInputWidth()
  }

  const handleTitleBlur = async () => {
    if (titleReadOnly) return
    if (studioMode === 'free') {
      const trimmed = (useStudioUiStore.getState().title || '').trim() || 'Untitled canvas'
      setTitle(trimmed, !canvasRuntime?.project)
      if (!canvasRuntime?.project || canvasRuntime.role !== 'OWNER') {
        void saveFromUi()
        return
      }
      if (trimmed === canvasTitleSaveBaselineRef.current) return
      try {
        const updated = await canvasProjectUpdate({ projectId: String(canvasRuntime.project.projectId), projectName: trimmed })
        canvasTitleSaveBaselineRef.current = updated.projectName
        await canvasRuntime.refreshProject()
      } catch (error: unknown) {
        message.error(apiErrorMessage(error, 'Failed to save canvas name'))
        setTitle(canvasTitleSaveBaselineRef.current || canvasRuntime.project.projectName, false)
      }
      return
    }
    const store = useCreationStore.getState()
    const trimmed = (store.workTitle || '').trim() || 'Untitled work'
    store.setWorkTitle(trimmed)
    setTitle(`SmartDrama · ${trimmed}`)
    if (trimmed === workTitleSaveBaselineRef.current) {
      syncTitleInputWidth()
      return
    }
    if (!projectId) {
      workTitleSaveBaselineRef.current = trimmed
      store.updateFormData({
        globalSetting: { ...store.formData.globalSetting, title: trimmed }
      })
      syncTitleInputWidth()
      return
    }
    try {
      await userProjectUpdate({ id: projectId, projectName: trimmed })
      workTitleSaveBaselineRef.current = trimmed
      const storeNow = useCreationStore.getState()
      storeNow.updateFormData({
        globalSetting: { ...storeNow.formData.globalSetting, title: trimmed }
      })
    } catch (error: unknown) {
      if (isProjectPublicLockError(error)) {
        message.error(projectPublicLockUserHint())
        useCreationStore.getState().setWorkTitle(workTitleSaveBaselineRef.current)
        setTitle(`SmartDrama · ${workTitleSaveBaselineRef.current}`)
        return
      }
      const err = error as { msg?: string; message?: string }
      message.error(err?.msg || err?.message || 'Failed to save title')
      useCreationStore.getState().setWorkTitle(workTitleSaveBaselineRef.current)
      setTitle(`SmartDrama · ${workTitleSaveBaselineRef.current}`)
    } finally {
      syncTitleInputWidth()
    }
  }

  return (
    <header className="studio-topbar">
      <div className="studio-topbar__left">
        <div className="studio-topbar__project">
          <Dropdown menu={projectMenu} trigger={['click']} placement="bottomLeft" classNames={dropdownClassNames}>
            <button type="button" className="studio-topbar__aid-trigger" aria-label="Work menu">
              <AidHoverLogo className="studio-topbar__aid-logo" alt="SmartDrama" />
              {studioMode === 'free' ? <DownOutlined className="studio-topbar__project-chevron" aria-hidden /> : null}
            </button>
          </Dropdown>
          {studioMode === 'free' ? <span className="studio-topbar__project-divider" aria-hidden /> : null}
          <div className="studio-topbar__title-wrap" style={{ width: `${titleInputWidthPx}px` }}>
            <span ref={titleMeasureRef} className="studio-title-input-measure" aria-hidden="true">
              {titleMeasureText}
            </span>
            <Input
              className="studio-title-input"
              value={titleValue}
              aria-label="Studio work name"
              readOnly={titleReadOnly}
              maxLength={100}
              title={titleReadOnly ? 'This account can\'t rename the canvas' : 'Click to rename the work'}
              placeholder="Work title"
              onFocus={() => { titleFocusedRef.current = true }}
              onChange={(event) => handleTitleChange(event.target.value)}
              onBlur={() => {
                titleFocusedRef.current = false
                void handleTitleBlur()
              }}
            />
          </div>
        </div>
      </div>
      {studioMode === 'flow' ? (
        <div className="studio-topbar__center">
          <span className="studio-topbar__mode-tag">Workflow creation</span>
        </div>
      ) : null}
      {studioMode === 'free' ? <StudioChromeSlot /> : null}
      <div className="studio-topbar__right">
        {readOnly && !canvasRuntime ? <PublicProjectReadonlyBadge /> : null}
        {studioMode === 'free' && canvasRuntime?.project ? (
          <CanvasProjectPanel
            runtime={canvasRuntime}
            open={collaborationOpen}
            showTrigger={false}
            onOpenChange={setCollaborationOpen}
            returnFocusRef={avatarTriggerRef}
          />
        ) : null}
        {studioMode === 'flow' ? (
          <>
            <span className="studio-topbar__stats">{visibleFlowNodes.length} nodes · {running} In progress</span>
            {failed ? <span className="studio-diagnostic-banner"><WarningOutlined /> {failed}  nodes pending</span> : null}
            <Button
              icon={<StudioChromeIcon name="save" fallback={<SaveOutlined />} />}
              disabled={readOnly || Boolean(canvasRuntime?.project && !canvasRuntime.canMutate)}
              onClick={() => void saveFromUi()}
            >Save</Button>
          </>
        ) : (
          <StudioCanvasPublishShare canvasRuntime={canvasRuntime} />
        )}
        {studioMode === 'flow' ? (
          <span className={deliveryHighlighted ? 'studio-topbar__delivery studio-topbar__delivery--active' : 'studio-topbar__delivery'}>
            <StudioFlowDeliveryMenu compact disabled={readOnly || !deliveryReady} />
          </span>
        ) : null}
        {studioMode === 'flow' ? <Button onClick={switchToSteps}>Switch to step workflow</Button> : null}
        {studioMode === 'flow' ? (
          <button
            type="button"
            className="studio-topbar__ai-create home-composer-flow is-flowing"
            data-studio-guide="conversation"
            aria-label="Open AI creation"
            disabled={readOnly}
            onClick={() => setRightCollapsed(false)}
          >
            <StudioChromeIcon name="sparkle" fallback={<img src={agentIconUrl} alt="" className="studio-topbar__ai-create-icon" />} />
            AI creation
          </button>
        ) : null}
        {studioMode === 'free' ? (
          <StudioUserMenu
            canvasRuntime={canvasRuntime}
            triggerRef={avatarTriggerRef}
            onOpenCollaboration={() => setCollaborationOpen(true)}
          />
        ) : null}
      </div>
    </header>
  )
}
