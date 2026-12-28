import { message } from 'antd'
import {
captureCreationLiveGenScope,
matchesCreationLiveGenScope
} from '~/composables/useCreationLiveGenScopeGuard'
import {
runStoryboardImageUpscaleTask
} from '~/composables/useStoryboardImageUpscaleTask'
import {
runStoryboardMultiViewGridImageTask
} from '~/composables/useStoryboardMultiViewGridImageTask'
import { modalGenSessionScopeFromScopeKey } from '~/utils/modalGenSessionScope'
import type { MultiAngleGeneratePayload } from '~/utils/multiAngleCameraPrompt'
import {
clearModalImageGenSession
} from '~/utils/storyboardImageModalGenSession'
import { activeStoryboardImageModalOverlayFollowIds } from '~/utils/storyboardImageModalOwnedFollow'
import { formatTaskSseJoinedLiveText } from '~/utils/taskSseProgressText'
import type {
EditStoryboardImageModalCtx
} from './types'
import type { StoryboardModalCanvasOverlayApi } from './useStoryboardModalCanvasOverlay'

const activeCanvasOverlayFollowStoryboardIds = activeStoryboardImageModalOverlayFollowIds

type CanvasActionCore = Pick<
  StoryboardModalCanvasOverlayApi,
  | 'beginCanvasTaskOverlay'
  | 'endCanvasTaskOverlay'
  | 'clearUpscaleOverlay'
  | 'clearModalCanvasOverlayLoadingUi'
>

export function createStoryboardModalCanvasActions(
  ctx: EditStoryboardImageModalCtx,
  core: CanvasActionCore
) {
  const {
    beginCanvasTaskOverlay,
    endCanvasTaskOverlay,
    clearUpscaleOverlay,
    clearModalCanvasOverlayLoadingUi
  } = core

const handleUpscaleModelSelect = async (payload: {
  modelCode: string
  resolution: string
  imageIndex: number
}) => {
  const sceneIdx = ctx.currentSceneIndex.get()
  const imageIndex = payload.imageIndex
  const img = ctx.currentSceneImages()[imageIndex] as any
  if (!img?.url) {
    message.warning('Choose an available image first')
    return
  }

  const storyboardId = ctx.sceneStoryboardIdNum(sceneIdx)
  if (storyboardId == null) {
    message.warning('Missing shot ID, cannot upscale')
    return
  }

  const genRecordId = ctx.resolveStoryboardRecordId(img)
  if (genRecordId == null) {
    message.warning('No valid generation record; generate the shot image before upscaling')
    return
  }

  const modelCode = String(payload.modelCode || '').trim()
  if (!modelCode) {
    message.warning('No upscale model; ask the admin to configure the image_upscale pool')
    return
  }

  const beforeCount = (ctx.props().scenes[sceneIdx]?.images || []).length

  /** 剧集隔离：任务归属启动时 scope；切集后终态收尾不得写当前集扁平 store、不得 toast */
  const taskScope = captureCreationLiveGenScope()
  const taskSessionScope = modalGenSessionScopeFromScopeKey(taskScope.scopeKey)

  beginCanvasTaskOverlay(sceneIdx, imageIndex, 'upscale', 'Submitting upscale…')
  ctx.upscaleContext.current = { sceneIndex: sceneIdx, imageIndex }
  activeCanvasOverlayFollowStoryboardIds.add(storyboardId)

  let upscaleResult: Awaited<ReturnType<typeof runStoryboardImageUpscaleTask>>
  try {
    upscaleResult = await runStoryboardImageUpscaleTask({
      genRecordId,
      modelCode,
      resolution: payload.resolution,
      onSubmitted: ({ taskId }) => {
        ctx.store().setStoryboardImageGenTask(
          storyboardId,
          { taskId, sceneIdx, kind: 'upscale', imageIdx: imageIndex },
          taskScope.scopeKey
        )
        ctx.syncModalImageGenSessionTaskId(
          storyboardId,
          sceneIdx,
          taskId,
          {
            tab: 'upscale',
            imageIdx: imageIndex
          },
          taskSessionScope,
          taskScope.scopeKey
        )
        ctx.suspendLateModalImageFollowIfScopeChanged(taskId, taskScope)
      },
      onProgress: (p) => {
        ctx.upscaleProgressText.set(
          formatTaskSseJoinedLiveText(p, '') ||
            (typeof p.percent === 'number' ? `${Math.round(p.percent)}%` : '') ||
            'Upscaling…'
        )
        const task = ctx.getModalImageGenTask(storyboardId)
        if (task?.taskId) {
          ctx.store().setStoryboardImageGenTask(
            storyboardId,
            {
              taskId: task.taskId,
              sceneIdx,
              kind: 'upscale',
              imageIdx: imageIndex,
              message: p.message,
              stepTitle: p.stepTitle
            },
            taskScope.scopeKey
          )
        }
      }
    })
  } catch (e: unknown) {
    if (!matchesCreationLiveGenScope(taskScope)) {
      ctx.store().clearStoryboardImageGenTask(storyboardId, taskScope.scopeKey)
      clearModalImageGenSession(taskSessionScope)
      return
    }
    ctx.upscaleUiPhase.set('failed')
    ctx.canvasOverlayTaskKind.set('upscale')
    clearModalImageGenSession(ctx.storyboardImageModalSessionScope())
    ctx.store().clearStoryboardImageGenTask(storyboardId)
    ctx.clearStoryboardPanelImageGenerating(storyboardId)
    ctx.upscaleFailedMessage.set(String((e as Error)?.message || 'Upscale task error'))
    return
  } finally {
    activeCanvasOverlayFollowStoryboardIds.delete(storyboardId)
  }

  /** 剧集隔离：已切集则只清任务所属 scope 桶快照，不写当前集 UI/store、不 toast */
  if (!matchesCreationLiveGenScope(taskScope)) {
    ctx.store().clearStoryboardImageGenTask(storyboardId, taskScope.scopeKey)
    clearModalImageGenSession(taskSessionScope)
    return
  }

  const overlayCtx = ctx.upscaleContext.current
  if (!overlayCtx) {
    clearUpscaleOverlay()
    return
  }

  if (!upscaleResult.ok) {
    ctx.upscaleUiPhase.set('failed')
    ctx.canvasOverlayTaskKind.set('upscale')
    clearModalImageGenSession(ctx.storyboardImageModalSessionScope())
    ctx.store().clearStoryboardImageGenTask(storyboardId)
    ctx.clearStoryboardPanelImageGenerating(storyboardId)
    ctx.clearLocalGeneratingPlaceholdersForScene(sceneIdx)
    ctx.upscaleFailedMessage.set(
      'errorMessage' in upscaleResult
        ? upscaleResult.errorMessage || 'Upscale task failed'
        : 'Upscale task failed'
    )
    return
  }

  clearModalCanvasOverlayLoadingUi(storyboardId, sceneIdx, imageIndex, 'upscale')

  await ctx.refreshSceneRecordsAfterTask(storyboardId, upscaleResult, beforeCount, genRecordId)

  if (matchesCreationLiveGenScope(taskScope)) message.success('Upscale complete')
}

const handleMultiAngle = (imageIndex: number) => {
  const img = ctx.currentSceneImages()[imageIndex]
  if (!img?.url) {
    message.warning('Choose an available image first')
    return
  }
  ctx.multiAngleTargetIndex.current = imageIndex
  ctx.multiAngleImageUrl.set(img.url)
  ctx.showMultiAngleModal.set(true)
}

const handleMultiAngleGenerate = async (payload: MultiAngleGeneratePayload) => {
  const imageIndex = ctx.multiAngleTargetIndex.current
  if (imageIndex === null) return
  if (!ctx.currentSceneImages()[imageIndex]) {
    message.warning('Current image is stale; close the multi-angle dialog and retry')
    return
  }

  const storyboardId = ctx.currentStoryboardId()
  if (!storyboardId) {
    message.warning('Missing shot ID, cannot start multi-angle')
    return
  }

  const rawImg = ctx.currentSceneImages()[imageIndex] as Record<string, unknown>
  const imageUrl = String(payload.imageUrl || rawImg?.url || rawImg?.thumbnail || '').trim()
  if (!imageUrl) {
    message.warning('Invalid image URL, cannot start multi-angle')
    return
  }

  const isNineGrid = payload.mode === 'nineGridFixed'
  const modelCode = String(
    (isNineGrid ? ctx.nineGridSelectedModel() : ctx.multiViewSelectedModel())?.id || ''
  ).trim()
  if (!modelCode) {
    message.warning(isNineGrid ? 'No 3x3 grid model available' : 'Choose a multi-angle model first')
    return
  }

  let angles: string[]
  if (isNineGrid) {
    angles = (payload.nineGridAngles || []).map((a) => String(a || '').trim())
    if (angles.length !== 9 || angles.some((a) => !a)) {
      message.warning('Invalid 3x3 camera data, please retry')
      return
    }
  } else {
    const anglePrompt = String(payload.multiAnglePromptConcat || '').trim()
    if (!anglePrompt) {
      message.warning('Camera prompt cannot be empty')
      return
    }
    angles = [anglePrompt]
  }

  const sceneIdx = ctx.currentSceneIndex.get()
  const beforeCount = (ctx.props().scenes[sceneIdx]?.images || []).length
  const overlayKind = isNineGrid ? 'ninegrid' : 'multiangle'

  /** 剧集隔离：任务归属启动时 scope；切集后终态收尾不得写当前集扁平 store、不得 toast */
  const taskScope = captureCreationLiveGenScope()
  const taskSessionScope = modalGenSessionScopeFromScopeKey(taskScope.scopeKey)

  beginCanvasTaskOverlay(
    sceneIdx,
    imageIndex,
    overlayKind,
    isNineGrid ? 'Submitting 3x3 grid task...' : 'Submitting multi-angle task...'
  )
  activeCanvasOverlayFollowStoryboardIds.add(storyboardId)

  let result: Awaited<ReturnType<typeof runStoryboardMultiViewGridImageTask>>
  try {
    result = await runStoryboardMultiViewGridImageTask({
      storyboardId,
      imageUrl,
      angles,
      modelCode,
      aspectRatio: isNineGrid
        ? ctx.nineGridAspectRatio.get() || '1:1'
        : ctx.generationSettings.get().aspectRatio || '1:1',
      onSubmitted: ({ taskId }) => {
        ctx.store().setStoryboardImageGenTask(
          storyboardId,
          { taskId, sceneIdx, kind: overlayKind, imageIdx: imageIndex },
          taskScope.scopeKey
        )
        ctx.syncModalImageGenSessionTaskId(
          storyboardId,
          sceneIdx,
          taskId,
          {
            tab: overlayKind,
            imageIdx: imageIndex
          },
          taskSessionScope,
          taskScope.scopeKey
        )
        ctx.suspendLateModalImageFollowIfScopeChanged(taskId, taskScope)
      },
      onProgress: (p) => {
        ctx.upscaleProgressText.set(
          p.message || p.stepTitle || (isNineGrid ? 'Generating 3x3 grid...' : 'Generating multi-angle...')
        )
        const task = ctx.getModalImageGenTask(storyboardId)
        if (task?.taskId) {
          ctx.store().setStoryboardImageGenTask(
            storyboardId,
            {
              taskId: task.taskId,
              sceneIdx,
              kind: overlayKind,
              imageIdx: imageIndex,
              message: p.message,
              stepTitle: p.stepTitle
            },
            taskScope.scopeKey
          )
        }
      }
    })
  } catch (e: unknown) {
    if (!matchesCreationLiveGenScope(taskScope)) {
      ctx.store().clearStoryboardImageGenTask(storyboardId, taskScope.scopeKey)
      clearModalImageGenSession(taskSessionScope)
      return
    }
    clearModalImageGenSession(ctx.storyboardImageModalSessionScope())
    ctx.store().clearStoryboardImageGenTask(storyboardId)
    ctx.clearStoryboardPanelImageGenerating(storyboardId)
    endCanvasTaskOverlay()
    message.error(
      String((e as Error)?.message || (isNineGrid ? '3x3 grid generation failed' : 'Multi-angle generation failed'))
    )
    return
  } finally {
    activeCanvasOverlayFollowStoryboardIds.delete(storyboardId)
  }

  // 关弹窗再进：旧跟随被抢占 / 良性断连且任务仍进行中 → 勿清 Pinia、勿 toast
  if (!result.ok && 'deferred' in result && result.deferred) {
    return
  }

  /** 剧集隔离：已切集则只清任务所属 scope 桶快照，不写当前集 UI/store、不 toast */
  if (!matchesCreationLiveGenScope(taskScope)) {
    ctx.store().clearStoryboardImageGenTask(storyboardId, taskScope.scopeKey)
    clearModalImageGenSession(taskSessionScope)
    return
  }

  if (!result.ok) {
    clearModalImageGenSession(ctx.storyboardImageModalSessionScope())
    ctx.store().clearStoryboardImageGenTask(storyboardId)
    ctx.clearStoryboardPanelImageGenerating(storyboardId)
    endCanvasTaskOverlay()
    message.error(
      'errorMessage' in result
        ? result.errorMessage || (isNineGrid ? '3x3 grid generation failed' : 'Multi-angle generation failed')
        : isNineGrid
          ? '3x3 grid generation failed'
          : 'Multi-angle generation failed'
    )
    return
  }

  clearModalCanvasOverlayLoadingUi(storyboardId, sceneIdx, imageIndex, overlayKind)
  await ctx.refreshSceneRecordsAfterTask(storyboardId, result, beforeCount)

  if (matchesCreationLiveGenScope(taskScope)) {
    message.success(isNineGrid ? '3x3 grid generation complete' : 'Multi-angle generation complete')
  }
}

const handleModifyImage = (imageIndex: number) => {
  const img = ctx.currentSceneImages()[imageIndex]
  if (!img?.url) {
    message.warning('Choose an editable image first')
    return
  }
  ctx.touchEditImageUrl.set(img.url)
  ctx.showTouchEditModal.set(true)
}


  return {
    handleUpscaleModelSelect,
    handleMultiAngle,
    handleMultiAngleGenerate,
    handleModifyImage
  }
}
