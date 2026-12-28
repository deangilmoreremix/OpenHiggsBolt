import { getRouteLikeSnapshot } from '@/hooks/useRouteLike'
import { useCreationStore } from '@/stores/creation'
import type { AssetExtractType } from '@/types/business-api'
import type { StoryboardPanel, StoryboardVideoPanel, DubbingPanel } from '@/types'
import { buildAssetExtractSubmitBody } from '@/utils/assetExtractSubmitBody'
import {
  userAssetExtractEstimate,
  userAssetExtractFormGenerate,
  userAssetExtractFormGenerateImage,
  userAssetExtractParallel
} from '@/utils/businessApi'
import {
  extractFormGenerateImageSubmitTaskId,
  extractFormGenerateTextSubmitTaskId
} from '@/components/steps/scene-character-prop/scpTaskUtils'
import { syncExtractedAssetsFromServer } from '@/hooks/createFlowExtractAgents/extractRuntime'
import {
  FORM_GENERATE_SCENE_CODE_BY_TYPE,
  FORM_IMAGE_SCENE_CODE_BY_TYPE,
  resolveProjectGenImageSubmitFields,
  resolveProjectGenLlmSubmitFields
} from '@/utils/projectGenConfig'
import { resolveStoryScriptSaveContext } from '@/utils/storyScriptSaveContext'
import {
  collectStudioFlowAssetsMissingForms,
  collectStudioFlowAllFormIdsMissingImages,
  collectStudioFlowFormIdsMissingImages,
  countStudioFlowRpsAssets,
  type StudioFlowRpsAssetType
} from './studioFlowAutoPipelineAssets'
import { waitStudioFlowTaskStreamDone, maybeOpenStudioFlowRechargeFromMessage } from './studioFlowAutoPipelineTask'
import {
  markStudioFlowRpsNodesGeneratingByFormIds,
  seedStudioFlowTaskFormIdTargets
} from './studioFlowProject'
import { skipsStoryboardImageGeneration } from '@/utils/creationModeUiRules'
import { resolveStoryboardPanelCoverImage } from '@/utils/storyboardImageCover'
import { panelHasStoryboardVideo } from '@/utils/storyboardVideoBatchShared'

export type StudioFlowAutoPipelineStage =
  | 'extract'
  | 'form-text'
  | 'form-image'
  | 'storyboard-script'
  | 'storyboard-image'
  | 'storyboard-video'
  | 'dubbing'
  | 'done'

export interface StudioFlowAutoPipelineProgress {
  stage: StudioFlowAutoPipelineStage
  title: string
  message: string
  percent?: number
}

export interface StudioFlowAutoPipelineRunOptions {
  projectId: number
  episodeId: number
  /** 从该阶段开始（含）；用于失败/充值后续跑 */
  fromStage?: StudioFlowAutoPipelineStage
  onProgress: (progress: StudioFlowAutoPipelineProgress) => void
  shouldCancel: () => boolean
  onStageComplete?: (stage: StudioFlowAutoPipelineStage) => void | Promise<void>
  /** 任务已提交、等待 SSE 期间刷新画布任务投影 */
  onTaskSubmitted?: (stage: StudioFlowAutoPipelineStage) => void | Promise<void>
  runStoryboardScriptBatch: (panels: StoryboardPanel[]) => Promise<{
    ok: boolean
    panels: StoryboardPanel[]
    message?: string
  }>
  runStoryboardImageBatch: (panels: StoryboardPanel[]) => Promise<{
    ok: boolean
    panels: StoryboardPanel[]
    message?: string
  }>
  runStoryboardVideoBatch: (payload: {
    scriptPanels: StoryboardPanel[]
    videoPanels: StoryboardVideoPanel[]
  }) => Promise<{
    ok: boolean
    message?: string
  }>
  runDubbingBatch: (payload: {
    scriptPanels: StoryboardPanel[]
    dubbingPanels: DubbingPanel[]
    panelIndices: number[]
  }) => Promise<{
    ok: boolean
    message?: string
  }>
}

const STAGE_TITLES: Record<StudioFlowAutoPipelineStage, string> = {
  extract: 'Extract scenes/characters/props',
  'form-text': 'Generate form copy',
  'form-image': 'Batch generate form images',
  'storyboard-script': 'Generate storyboard script',
  'storyboard-image': 'Batch generate shot images',
  'storyboard-video': 'Batch generate shot videos',
  dubbing: 'Batch voice-over',
  done: 'Pipeline complete'
}

export function studioFlowAutoPipelineStageTitle(stage: StudioFlowAutoPipelineStage): string {
  return STAGE_TITLES[stage] || stage
}

const PIPELINE_STAGE_ORDER: StudioFlowAutoPipelineStage[] = [
  'extract',
  'form-text',
  'form-image',
  'storyboard-script',
  'storyboard-image',
  'storyboard-video',
  'dubbing'
]

/** 专业版 / 多参跳过分镜图；图生 / 宫格在分镜脚本后多一步出图 */
export function studioFlowAutoPipelineStages(
  creationMode?: string | null
): StudioFlowAutoPipelineStage[] {
  return PIPELINE_STAGE_ORDER.filter((stage) =>
    stage !== 'storyboard-image' || !skipsStoryboardImageGeneration(creationMode)
  )
}

export function studioFlowAutoPipelineStartIndex(
  stages: StudioFlowAutoPipelineStage[],
  fromStage?: StudioFlowAutoPipelineStage
): number {
  if (!fromStage) return 0
  const exact = stages.indexOf(fromStage)
  if (exact >= 0) return exact
  const origin = PIPELINE_STAGE_ORDER.indexOf(fromStage)
  const next = stages.findIndex((stage) => PIPELINE_STAGE_ORDER.indexOf(stage) > origin)
  return next >= 0 ? next : stages.length
}

function parseTaskId(raw: unknown): number | null {
  const value = Number(raw)
  return Number.isFinite(value) && value > 0 ? value : null
}

function reportProgress(
  onProgress: StudioFlowAutoPipelineRunOptions['onProgress'],
  stage: StudioFlowAutoPipelineStage,
  message: string,
  percent?: number
) {
  onProgress({
    stage,
    title: STAGE_TITLES[stage],
    message,
    percent
  })
}

async function runExtractStage(
  options: StudioFlowAutoPipelineRunOptions
): Promise<{ ok: boolean; message?: string; skipped?: boolean }> {
  const store = useCreationStore.getState()
  const route = getRouteLikeSnapshot()
  const ctx = await resolveStoryScriptSaveContext(store, route)
  if (!ctx) return { ok: false, message: 'Missing project info, can\'t extract' }

  const existingCount = await countStudioFlowRpsAssets(ctx.projectId, ctx.episodeId)
  if (existingCount > 0) {
    reportProgress(options.onProgress, 'extract', 'Assets exist, skipping extraction')
    return { ok: true, skipped: true }
  }

  const extractTypes: AssetExtractType[] = ['scene', 'character', 'prop']
  reportProgress(options.onProgress, 'extract', 'Submitting extraction…')

  const estimate = await userAssetExtractEstimate({
    projectId: ctx.projectId,
    episodeId: ctx.episodeId,
    extractTypes
  })
  const isSeries = String(estimate?.projectType || '').toLowerCase() === 'series'
  const runOnce = async (types: AssetExtractType[]) => {
    if (!types.length) return { ok: true as const }
    const submitBody = await buildAssetExtractSubmitBody({
      store,
      route,
      extractTypes: types,
      modelCodes: store.extractModelCodes,
      overwrite: false
    })
    if (!submitBody) return { ok: false as const, message: 'Can\'t build extraction request' }
    const submit = await userAssetExtractParallel(submitBody)
    const taskId = parseTaskId((submit as { taskId?: number }).taskId ?? submit.id)
    if (!taskId) return { ok: false as const, message: 'Extraction submission failed' }

    const outcome = await waitStudioFlowTaskStreamDone(taskId, (snapshot) => {
      reportProgress(
        options.onProgress,
        'extract',
        snapshot.message || snapshot.stepTitle || 'Extracting…',
        snapshot.progress
      )
    })
    if (!outcome.ok) return { ok: false as const, message: outcome.message || 'Extraction failed' }

    await syncExtractedAssetsFromServer(ctx, types)
    return { ok: true as const }
  }

  if (isSeries && extractTypes.includes('character') &&
    (extractTypes.includes('scene') || extractTypes.includes('prop'))) {
    const characterOutcome = await runOnce(['character'])
    if (!characterOutcome.ok) return characterOutcome
    if (options.shouldCancel()) return { ok: false, message: 'Canceled' }
    const rest: AssetExtractType[] = []
    if (extractTypes.includes('scene')) rest.push('scene')
    if (extractTypes.includes('prop')) rest.push('prop')
    return runOnce(rest)
  }

  return runOnce(extractTypes)
}

async function runFormTextForTab(
  options: StudioFlowAutoPipelineRunOptions,
  tab: StudioFlowRpsAssetType,
  assetIds: number[]
): Promise<{ ok: boolean; message?: string }> {
  if (!assetIds.length) return { ok: true }
  const store = useCreationStore.getState()
  const projectId = store.currentProjectId
  if (!projectId) return { ok: false, message: 'Missing project information' }

  const label = tab === 'scene' ? 'Scenes' : tab === 'character' ? 'Characters' : 'Props'
  reportProgress(
    options.onProgress,
    'form-text',
    `Generating form copy for ${assetIds.length} ${label}…`
  )

  const fields = await resolveProjectGenLlmSubmitFields(
    projectId,
    FORM_GENERATE_SCENE_CODE_BY_TYPE[tab]
  )
  if (!fields.agentCode) {
    return { ok: false, message: `Configure an agent for "${label} form" in generation settings` }
  }

  const submit = await userAssetExtractFormGenerate({
    assetIds,
    agentCode: fields.agentCode,
    ...(fields.modelCode ? { modelCode: fields.modelCode } : {})
  })
  const taskId = extractFormGenerateTextSubmitTaskId(submit)
  if (!taskId) return { ok: false, message: 'Form copy submission failed' }

  const outcome = await waitStudioFlowTaskStreamDone(taskId, (snapshot) => {
    reportProgress(
      options.onProgress,
      'form-text',
      snapshot.message || snapshot.stepTitle || `Generating ${label} form copy…`,
      snapshot.progress
    )
  })
  return outcome.ok
    ? { ok: true }
    : { ok: false, message: outcome.message || `${label} form copy failed` }
}

async function runFormTextStage(
  options: StudioFlowAutoPipelineRunOptions
): Promise<{ ok: boolean; message?: string; skipped?: boolean }> {
  const { projectId, episodeId } = options
  const tabs: StudioFlowRpsAssetType[] = ['scene', 'character', 'prop']
  let ranAny = false

  for (const tab of tabs) {
    if (options.shouldCancel()) return { ok: false, message: 'Canceled' }
    const assetIds = await collectStudioFlowAssetsMissingForms(projectId, episodeId, tab)
    if (!assetIds.length) continue
    ranAny = true
    const outcome = await runFormTextForTab(options, tab, assetIds)
    if (!outcome.ok) return outcome
  }

  if (!ranAny) {
    reportProgress(options.onProgress, 'form-text', 'Form copy ready, skipping')
    return { ok: true, skipped: true }
  }
  return { ok: true }
}

async function runFormImageStage(
  options: StudioFlowAutoPipelineRunOptions
): Promise<{ ok: boolean; message?: string; skipped?: boolean }> {
  const { projectId, episodeId } = options
  const missingFormIds = await collectStudioFlowAllFormIdsMissingImages(projectId, episodeId)
  if (!missingFormIds.length) {
    reportProgress(options.onProgress, 'form-image', 'Form images ready, skipping')
    return { ok: true, skipped: true }
  }

  const store = useCreationStore.getState()
  const projectType = store.currentProjectType === 'series' ? 'series' : 'movie'
  const tabs: StudioFlowRpsAssetType[] = ['scene', 'character', 'prop']
  let ranAny = false

  for (const tab of tabs) {
    if (options.shouldCancel()) return { ok: false, message: 'Canceled' }
    const tabFormIds = await collectStudioFlowFormIdsMissingImages(projectId, episodeId, tab)
    if (!tabFormIds.length) continue

    const label = tab === 'scene' ? 'Scenes' : tab === 'character' ? 'Characters' : 'Props'
    reportProgress(
      options.onProgress,
      'form-image',
      `Generating reference images for ${tabFormIds.length} ${label} forms…`
    )

    const fields = await resolveProjectGenImageSubmitFields(
      store.currentProjectId,
      FORM_IMAGE_SCENE_CODE_BY_TYPE[tab]
    )
    if (!fields.agentCode) {
      return { ok: false, message: `Configure an agent for "${label} image" in generation settings` }
    }

    const submit = await userAssetExtractFormGenerateImage({
      formIds: tabFormIds,
      agentCode: fields.agentCode,
      ...(fields.modelCode ? { modelCode: fields.modelCode } : {}),
      ...(fields.resolution ? { resolution: fields.resolution } : {}),
      ...(fields.aspectRatio ? { aspectRatio: fields.aspectRatio } : {})
    })
    const taskId = extractFormGenerateImageSubmitTaskId(submit)
    if (!taskId) return { ok: false, message: 'Form image submission failed' }

    ranAny = true
    seedStudioFlowTaskFormIdTargets({
      projectId,
      projectType,
      episodeId,
      taskId,
      formIds: tabFormIds,
      taskType: 'FORM_IMAGE_BATCH'
    })
    markStudioFlowRpsNodesGeneratingByFormIds(tabFormIds)
    await options.onTaskSubmitted?.('form-image')

    const outcome = await waitStudioFlowTaskStreamDone(taskId, (snapshot) => {
      reportProgress(
        options.onProgress,
        'form-image',
        snapshot.message || snapshot.stepTitle || `Generating ${label} form images…`,
        snapshot.progress
      )
    })
    if (!outcome.ok) return { ok: false, message: outcome.message || `${label} form images failed` }
  }

  if (!ranAny) {
    reportProgress(options.onProgress, 'form-image', 'Form images ready, skipping')
    return { ok: true, skipped: true }
  }
  return { ok: true }
}

async function runStoryboardScriptStage(
  options: StudioFlowAutoPipelineRunOptions
): Promise<{ ok: boolean; message?: string; skipped?: boolean }> {
  const store = useCreationStore.getState()
  const panels = store.formData.storyboardScript?.panels ?? []
  reportProgress(
    options.onProgress,
    'storyboard-script',
    panels.length ? 'Keeping existing shots and adding new script…' : 'Generating storyboard script…'
  )
  const result = await options.runStoryboardScriptBatch(panels)
  if (!result.ok) {
    maybeOpenStudioFlowRechargeFromMessage(result.message)
    return { ok: false, message: result.message || 'Storyboard script failed' }
  }
  store.updateFormData({ storyboardScript: { panels: result.panels } })
  return { ok: true }
}

async function runStoryboardImageStage(
  options: StudioFlowAutoPipelineRunOptions
): Promise<{ ok: boolean; message?: string; skipped?: boolean }> {
  const store = useCreationStore.getState()
  const creationMode = store.formData.globalSetting?.creationMode
  if (skipsStoryboardImageGeneration(creationMode)) {
    reportProgress(options.onProgress, 'storyboard-image', 'Mode needs no shot images, skipping')
    return { ok: true, skipped: true }
  }
  const panels = store.formData.storyboardScript?.panels ?? []
  if (!panels.length) {
    reportProgress(options.onProgress, 'storyboard-image', 'No shots, skipping images')
    return { ok: true, skipped: true }
  }
  if (panels.every((panel) => Boolean(resolveStoryboardPanelCoverImage(panel)))) {
    reportProgress(options.onProgress, 'storyboard-image', 'Shot images ready, keeping nodes')
    return { ok: true, skipped: true }
  }
  reportProgress(options.onProgress, 'storyboard-image', `Generating images for ${panels.length} shots…`)
  const result = await options.runStoryboardImageBatch(panels)
  if (!result.ok) {
    maybeOpenStudioFlowRechargeFromMessage(result.message)
    return { ok: false, message: result.message || 'Shot image generation failed' }
  }
  store.updateFormData({ storyboardScript: { panels: result.panels } })
  return { ok: true }
}

async function runStoryboardVideoStage(
  options: StudioFlowAutoPipelineRunOptions
): Promise<{ ok: boolean; message?: string; skipped?: boolean }> {
  const store = useCreationStore.getState()
  const scriptPanels = store.formData.storyboardScript?.panels ?? []
  if (!scriptPanels.length) {
    reportProgress(options.onProgress, 'storyboard-video', 'No shots, skipping videos')
    return { ok: true, skipped: true }
  }
  const videoPanels = [...(store.formData.storyboardVideo?.panels ?? [])]
  const hasMissingVideo = scriptPanels.some((_, index) => {
    const panel = videoPanels[index]
    return !panel || !panelHasStoryboardVideo(panel)
  })
  if (!hasMissingVideo) {
    reportProgress(options.onProgress, 'storyboard-video', 'Shot videos ready, keeping nodes')
    return { ok: true, skipped: true }
  }
  reportProgress(
    options.onProgress,
    'storyboard-video',
    `Generating videos for ${scriptPanels.length} shots…`
  )
  const result = await options.runStoryboardVideoBatch({ scriptPanels, videoPanels })
  if (!result.ok) {
    maybeOpenStudioFlowRechargeFromMessage(result.message)
    return { ok: false, message: result.message || 'Shot video failed' }
  }
  return { ok: true }
}

async function runDubbingStage(
  options: StudioFlowAutoPipelineRunOptions
): Promise<{ ok: boolean; message?: string; skipped?: boolean }> {
  const store = useCreationStore.getState()
  const scriptPanels = store.formData.storyboardScript?.panels ?? []
  if (!scriptPanels.length) {
    reportProgress(options.onProgress, 'dubbing', 'No shots, skipping voice-over')
    return { ok: true, skipped: true }
  }
  const dubbingPanels = [...(store.formData.dubbing?.panels ?? [])]
  const panelIndices = scriptPanels
    .map((_, index) => index)
    .filter((index) => !studioFlowDubbingPanelCompleted(dubbingPanels[index]))
  if (!panelIndices.length) {
    reportProgress(options.onProgress, 'dubbing', 'Voice-over ready, keeping nodes')
    return { ok: true, skipped: true }
  }
  reportProgress(
    options.onProgress,
    'dubbing',
    `Generating voice-over for ${panelIndices.length} shots…`
  )
  const result = await options.runDubbingBatch({
    scriptPanels,
    dubbingPanels,
    panelIndices
  })
  if (!result.ok) {
    maybeOpenStudioFlowRechargeFromMessage(result.message)
    return { ok: false, message: result.message || 'Voice-over failed' }
  }
  return { ok: true }
}

export function studioFlowDubbingPanelCompleted(panel: DubbingPanel | undefined): boolean {
  if (!panel) return false
  return panel.status === 'done'
    || panel.storyboardDubbingConfirmed === true
    || Boolean(String(panel.dubbingLipSyncVideoUrl || '').trim())
    || Boolean(panel.dubbingGenHistory?.some((item) => String(item.url || '').trim()))
}

export async function runStudioFlowAutoPipeline(
  options: StudioFlowAutoPipelineRunOptions
): Promise<{ ok: boolean; failedStage?: StudioFlowAutoPipelineStage; message?: string }> {
  const stages: Array<{
    id: StudioFlowAutoPipelineStage
    run: () => Promise<{ ok: boolean; message?: string; skipped?: boolean }>
  }> = [
    { id: 'extract', run: () => runExtractStage(options) },
    { id: 'form-text', run: () => runFormTextStage(options) },
    { id: 'form-image', run: () => runFormImageStage(options) },
    { id: 'storyboard-script', run: () => runStoryboardScriptStage(options) },
    { id: 'storyboard-image', run: () => runStoryboardImageStage(options) },
    { id: 'storyboard-video', run: () => runStoryboardVideoStage(options) },
    { id: 'dubbing', run: () => runDubbingStage(options) }
  ]

  const creationMode = useCreationStore.getState().formData.globalSetting?.creationMode
  const allowed = new Set(studioFlowAutoPipelineStages(creationMode))
  const runnable = stages.filter((stage) => allowed.has(stage.id))
  const fromIndex = studioFlowAutoPipelineStartIndex(
    runnable.map((stage) => stage.id),
    options.fromStage
  )
  const stagesToRun = runnable.slice(fromIndex)

  for (const stage of stagesToRun) {
    if (options.shouldCancel()) {
      return { ok: false, failedStage: stage.id, message: 'Auto creation canceled' }
    }
    reportProgress(options.onProgress, stage.id, STAGE_TITLES[stage.id])
    try {
      const outcome = await stage.run()
      if (!outcome.ok) {
        maybeOpenStudioFlowRechargeFromMessage(outcome.message)
        return { ok: false, failedStage: stage.id, message: outcome.message }
      }
      if (!outcome.skipped) {
        await options.onStageComplete?.(stage.id)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Auto creation failed'
      maybeOpenStudioFlowRechargeFromMessage(message)
      return { ok: false, failedStage: stage.id, message }
    }
  }

  reportProgress(options.onProgress, 'done', 'Script brought in and later nodes advanced; export from "Delivery" in the top bar')
  return { ok: true }
}
