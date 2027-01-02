'use client'

import { message } from 'antd'
import {
  userAssetExtractFormGenerate,
  userAssetExtractFormGenerateImage,
  userAssetRpsDeleteBatchByIds,
} from '~/utils/businessApi'
import { resolveStoryScriptSaveContext } from '~/utils/storyScriptSaveContext'
import {
  isFormIdUnderActiveStep3FormImageTask,
  registerStep3FormImageTask
} from '~/utils/step3FormImageTaskRegistry'
import {
  extractFormGenerateImageSubmitTaskId,
  extractFormGenerateTextSubmitTaskId,
  isBenignStep3TaskAbortError
} from './scpTaskUtils'
import type { BillingQuoteRequest } from '~/types/business-api'
import type { PendingFormCardItem, ScpCtx, TabKey } from './types'
import { createScpFormGenerateOps } from './scpFormGenerateOps'

export interface ScpGenerateActionsApi {
  handleAutoGenerateScene: (index: number, preferredFormId?: number) => Promise<void>
  resolveSceneAutoGenerateBillingRequest: (
    index: number,
    preferredFormId?: number
  ) => Promise<BillingQuoteRequest | null>
  runFormImageGenerate: (payload: {
    formId: number
    formName: string
    tab: TabKey
  }) => Promise<number | null>
  runSingleFormGenerate: (payload: {
    assetId: number
    tab: 'character' | 'prop'
    formKey: string
    formName: string
    /** 调用方已解析的形态 id（如手动添加角色/道具后） */
    formId?: number | null
  }) => Promise<void>
  runBatchPendingFormGenerate: (selectedAssetIds?: number[]) => Promise<void>
  /**
   * 单个「生成形态」与批量共用同一条 startTrackTask 跟踪链路：
   * 相同的卡片 busy loading + step3TabTaskProgress 顶栏进度文案，终态由 finalize 统一收尾。
   */
  runPendingExtractFormGenerate: (item: PendingFormCardItem) => Promise<void>
  handleDeletePendingFormCard: (item: PendingFormCardItem) => void
  handleBatchDeleteForActiveTab: (selectedAssetIds: number[]) => Promise<void>
  /**
   * 批量弹窗打开时刷新：以 /api/user/asset/rps/list 为唯一数据源，
   * 覆盖本地 sceneImages / characterFormImages / propFormImages，避免外层取消主图后弹窗仍显示旧图。
   */
  refreshBatchGenerateAssetItems: () => Promise<void>
  /** 与外层列表同源：角色/道具取各形态「使用中」图，不用可能陈旧的 characterImages/propImages */
  collectInUseFormImagesForAsset: (kind: 'character' | 'prop', assetIndex: number) => any[]
  handleBatchGenerateConfirm: (payload: {
    type: 'scene' | 'character' | 'prop'
    mode: 'image' | 'setting-card' | 'form' | 'delete'
    agent: string
    model: string
    resolution: string
    selectedItemIds: Array<string | number>
  }) => Promise<void>
}

export function useScpGenerateActions(ctx: ScpCtx): ScpGenerateActionsApi {
  const {
    runFormImageGenerate,
    runSingleFormGenerate,
    runBatchPendingFormGenerate,
    handleDeletePendingFormCard
  } = createScpFormGenerateOps(ctx)

  async function resolveSceneAutoGenerateFormIds(
    index: number,
    assetId: number,
    preferredFormId?: number
  ): Promise<number[]> {
    const latestRow = await ctx.fetchRpsRowByAssetIdWithLocalFallback({
      tab: 'scene',
      assetId,
      sceneIndex: index
    })
    const allFormIds = (latestRow?.forms ?? [])
      .filter((form) => form?.id != null && Number.isFinite(Number(form.id)))
      .map((form) => Number(form.id))
    const preferred =
      preferredFormId != null && Number.isFinite(Number(preferredFormId))
        ? Number(preferredFormId)
        : null
    const formsNeedingImage = (latestRow?.forms ?? [])
      .filter((form) => form?.id != null && Number.isFinite(Number(form.id)))
      .filter((form) => !String(form.imageUrl ?? '').trim())
      .map((form) => Number(form.id))
    return preferred != null && allFormIds.includes(preferred)
      ? [preferred]
      : formsNeedingImage.length > 0
        ? formsNeedingImage
        : allFormIds.slice(0, 1)
  }

  async function resolveSceneAutoGenerateBillingRequest(
    index: number,
    preferredFormId?: number
  ): Promise<BillingQuoteRequest | null> {
    const assetId = Number(ctx.sceneAssetIds.get()[index])
    if (!Number.isFinite(assetId) || assetId <= 0) return null
    const formIds = await resolveSceneAutoGenerateFormIds(index, assetId, preferredFormId)
    if (!formIds.length) return null
    const fields = await ctx.resolveFormImageApiSubmitFields('scene')
    return {
      quoteType: 'FORM_IMAGE',
      payload: {
        formIds,
        agentCode: fields.agentCode,
        ...(fields.modelCode ? { modelCode: fields.modelCode } : {}),
        ...(fields.resolution ? { resolution: fields.resolution } : {}),
        ...(fields.aspectRatio ? { aspectRatio: fields.aspectRatio } : {})
      }
    }
  }

  const handleAutoGenerateScene = async (index: number, preferredFormId?: number) => {
    if (!ctx.canAutoGenerateSceneImage(index)) {
      message.info('For manually added scenes use "Import image" to upload')
      return
    }
    const sceneName = ctx.localValue.get().scenes[index]
    const aid = ctx.sceneAssetIds.get()[index]
    if (aid == null) {
      message.warning('Missing scene asset ID, run smart extraction first')
      return
    }

    ctx.sceneGenerationStatus.set({ ...ctx.sceneGenerationStatus.get(), [index]: 'generating' })
    ctx.store().setSceneGenerationStatus(index, 'generating')
    await (async () => {
      const routeCtx = ctx.captureStep3RouteContext()
      try {
        const targetFormIds = await resolveSceneAutoGenerateFormIds(
          index,
          Number(aid),
          preferredFormId
        )
        if (!ctx.matchesStep3RouteContext(routeCtx)) return
        if (targetFormIds.length === 0) {
          throw new Error('No scene form available; generate forms first')
        }
        for (const formId of targetFormIds) {
          ctx.applyFormIdToStep3GeneratingSlots(formId)
        }
        for (let i = 0; i < targetFormIds.length; i++) {
          const formId = targetFormIds[i]!
          const displayName =
            targetFormIds.length === 1
              ? sceneName
              : `${sceneName} (${i + 1}/${targetFormIds.length})`
          const createdImageId = await runFormImageGenerate({
            formId,
            formName: displayName,
            tab: 'scene'
          })
          if (!ctx.matchesStep3RouteContext(routeCtx)) {
            ctx.finalizeSceneGenerateSuccessOffPage(index, sceneName, routeCtx)
            return
          }
          await ctx.tryUseFormImage({ imageId: createdImageId, formId })
          if (!ctx.matchesStep3RouteContext(routeCtx)) {
            ctx.finalizeSceneGenerateSuccessOffPage(index, sceneName, routeCtx)
            return
          }
        }
        if (ctx.matchesStep3RouteContext(routeCtx)) {
          await ctx.loadPersonalAssetsForTab('scene')
          ctx.sanitizeStep3SceneImagesState()
          ctx.reconcileStep3GeneratingWithLoadedImages()
        } else {
          ctx.finalizeSceneGenerateSuccessOffPage(index, sceneName, routeCtx)
          return
        }
        ctx.patchSceneGenStatus(index, 'success', routeCtx)
        message.success(`Scene image for "${sceneName}" generated`)
      } catch (e: unknown) {
        if (!ctx.matchesStep3RouteContext(routeCtx)) {
          if (isBenignStep3TaskAbortError(e)) {
            ctx.resolveAllStep3GeneratingStatusesIfNoOngoingTasks('idle')
          }
          return
        }
        if (isBenignStep3TaskAbortError(e)) {
          ctx.patchSceneGenStatus(index, 'idle', routeCtx)
        } else {
          ctx.patchSceneGenStatus(index, 'failed', routeCtx)
          const err = e as { msg?: string; message?: string }
          message.error(err?.msg || err?.message || `Scene image for "${sceneName}" failed, please retry`)
        }
      } finally {
        if (ctx.matchesStep3RouteContext(routeCtx)) {
          ctx.clearStep3ExtractingTaskProgressIfIdle()
        }
      }
    })()
  }

  /**
   * 单个「生成形态」与批量共用同一条 startTrackTask 跟踪链路：
   * 相同的卡片 busy loading + step3TabTaskProgress 顶栏进度文案，终态由 finalize 统一收尾。
   */
  async function runPendingExtractFormGenerate(item: PendingFormCardItem) {
    if (ctx.props().isExtracting) {
      message.warning('Asset extraction in progress; generate forms after it finishes')
      return
    }
    const { assetId, assetType: tab, title: formName } = item
    if (ctx.pendingFormGenBusy.get()[assetId]) {
      message.warning('This asset\'s form is generating, please wait')
      return
    }
    ctx.applyAssetIdToPendingFormTextGeneratingBusy(assetId)
    try {
      const textFields = await ctx.resolveFormTextSubmitFields(tab)
      const submitBody: { assetIds: number[]; agentCode: string; modelCode?: string } = {
        assetIds: [assetId],
        agentCode: textFields.agentCode,
        ...(textFields.modelCode ? { modelCode: textFields.modelCode } : {})
      }
      const submit = await userAssetExtractFormGenerate(submitBody)
      const taskId = extractFormGenerateTextSubmitTaskId(submit)
      if (!taskId) throw new Error('Form task submission failed: no task ID returned')

      message.success(`Submitted form generation for "${formName}"`)
      ctx.noteStep3TaskSubmitted()
      void ctx.startTrackTask({
        taskId,
        taskType: 'form_generate_batch',
        tab,
        assetIds: [assetId]
      })
    } catch (e: unknown) {
      ctx.resetPendingFormGenerateSlotsForAssetIds([assetId], tab)
      const err = e as { msg?: string; message?: string }
      message.error(err?.msg || err?.message || 'Form generation failed, please retry')
    }
  }

  async function handleBatchDeleteForActiveTab(selectedAssetIds: number[]) {
    const tab = ctx.activeTab.get()
    const typeLabel = tab === 'scene' ? 'Scenes' : tab === 'character' ? 'Characters' : 'Props'
    const assetIds = [...new Set(selectedAssetIds.filter((id) => Number.isFinite(id) && id > 0))]
    if (!assetIds.length || ctx.batchDeleteSubmitting.get()) return

    ctx.batchDeleteSubmitting.set(true)
    let errorNotified = false
    try {
      const { successIds, failCount, failures } = await userAssetRpsDeleteBatchByIds(assetIds)
      if (tab === 'scene') {
        for (const id of successIds) ctx.store().removeManualSceneAssetId(id)
      }
      const deleted = new Set(successIds)
      ctx.store().setPendingExtractFormAssets(
        ctx.store().pendingExtractFormAssets.filter(
          (x) => x.assetType !== tab || !deleted.has(Number(x.assetId))
        )
      )
      await ctx.loadPersonalAssetsForTab(tab)

      const failDetail = failures
        .map((f) => String(f?.reason || '').trim())
        .filter(Boolean)
        .slice(0, 2)
        .join('; ')
      if (failCount > 0 && successIds.length > 0) {
        message.warning(
          failDetail
            ? `Deleted ${successIds.length} ${typeLabel}, ${failCount} failed: ${failDetail}`
            : `Deleted ${successIds.length} ${typeLabel}, ${failCount} failed`
        )
        return
      }
      if (failCount > 0) {
        errorNotified = true
        const msg = failDetail || `Failed to batch delete ${typeLabel}`
        message.error(msg)
        throw new Error(msg)
      }
      message.success(`Deleted ${successIds.length} ${typeLabel}`)
    } catch (e: unknown) {
      if (!errorNotified) {
        const err = e as { msg?: string; message?: string }
        message.error(err?.msg || err?.message || `Failed to batch delete ${typeLabel}`)
      }
      throw e
    } finally {
      ctx.batchDeleteSubmitting.set(false)
    }
  }

  /**
   * 批量弹窗打开时刷新：以 /api/user/asset/rps/list 为唯一数据源，
   * 覆盖本地 sceneImages / characterFormImages / propFormImages，避免外层取消主图后弹窗仍显示旧图。
   */
  async function refreshBatchGenerateAssetItems() {
    const tab =
      ctx.batchGenerateMode.get() === 'setting-card' ? 'character' : ctx.batchGenerateType.get()
    const saveCtx = await resolveStoryScriptSaveContext(ctx.store(), ctx.route())
    if (!saveCtx) {
      throw new Error('Missing project info; open the work from "My works"')
    }
    const ok = await ctx.loadPersonalAssetsForTab(tab, {
      background: true,
      allowWhenExtracting: true
    })
    if (!ok) {
      throw new Error('Failed to refresh asset list')
    }
  }

  /** 与外层列表同源：角色/道具取各形态「使用中」图，不用可能陈旧的 characterImages/propImages */
  function collectInUseFormImagesForAsset(
    kind: 'character' | 'prop',
    assetIndex: number
  ): any[] {
    const forms =
      kind === 'character'
        ? (ctx.characterForms.get()[assetIndex] ?? [])
        : (ctx.propForms.get()[assetIndex] ?? [])
    const formImagesMap =
      kind === 'character' ? ctx.characterFormImages.get() : ctx.propFormImages.get()
    const out: any[] = []
    for (let fi = 0; fi < Math.max(forms.length, 1); fi++) {
      const slot = formImagesMap[`${assetIndex}-${fi}`] ?? []
      for (const img of slot) {
        if (String(img?.url ?? '').trim()) out.push(img)
      }
    }
    return out
  }

  const handleBatchGenerateConfirm = async (payload: {
    type: 'scene' | 'character' | 'prop'
    mode: 'image' | 'setting-card' | 'form' | 'delete'
    agent: string
    model: string
    resolution: string
    selectedItemIds: Array<string | number>
  }) => {
    if (payload.mode === 'form') {
      const selectedAssetIds = payload.selectedItemIds
        .map(Number)
        .filter((id) => Number.isFinite(id) && id > 0)
      await runBatchPendingFormGenerate(selectedAssetIds)
      return
    }
    if (payload.mode === 'delete') {
      const selectedAssetIds = payload.selectedItemIds
        .map(Number)
        .filter((id) => Number.isFinite(id) && id > 0)
      await handleBatchDeleteForActiveTab(selectedAssetIds)
      return
    }
    if (payload.mode === 'setting-card') {
      const selectedCharacterIndexes: number[] = []
      for (const rawId of payload.selectedItemIds) {
        const s = String(rawId)
        if (!s.startsWith('character-')) continue
        const idx = Number(s.slice('character-'.length))
        if (!Number.isFinite(idx) || idx < 0 || ctx.isManualCharacter(idx)) continue
        selectedCharacterIndexes.push(idx)
      }
      if (!selectedCharacterIndexes.length) {
        message.warning('Select at least one character')
        return
      }
      const { imageIds, skippedCount } = ctx.collectCharacterWhiteBaseImageIdsForSelectedCharacters(
        selectedCharacterIndexes
      )
      if (skippedCount > 0) {
        message.info(`Skipped ${skippedCount} character forms without a white-background image`)
      }
      await ctx.runBatchSettingCardGenerateForImageIds(imageIds, {
        agent: payload.agent,
        model: payload.model,
        resolution: payload.resolution
      })
      return
    }

    if (ctx.props().isExtracting) {
      message.warning('Asset extraction in progress; batch generate after it finishes')
      return
    }
    const tab: TabKey = payload.type
    const prefix = tab === 'scene' ? 'scene' : tab === 'character' ? 'character' : 'prop'
    const idMap =
      tab === 'scene'
        ? ctx.sceneFormIdsByIndex.get()
        : tab === 'character'
          ? ctx.characterFormIdsByIndex.get()
          : ctx.propFormIdsByIndex.get()

    const formIds: number[] = []
    const seenForm = new Set<number>()
    const seenAssetIdx = new Set<number>()
    for (const rawId of payload.selectedItemIds) {
      const s = String(rawId)
      if (!s.startsWith(`${prefix}-`)) continue
      const idx = Number(s.slice(prefix.length + 1))
      if (!Number.isFinite(idx) || idx < 0) continue
      if (tab === 'scene' && ctx.isManualScene(idx)) continue
      if (tab === 'character' && ctx.isManualCharacter(idx)) continue
      if (tab === 'prop' && ctx.isManualProp(idx)) continue
      seenAssetIdx.add(idx)
      for (const id of idMap[idx] ?? []) {
        const n = Number(id)
        if (!Number.isFinite(n) || n <= 0) continue
        if (seenForm.has(n)) continue
        seenForm.add(n)
        formIds.push(n)
      }
    }

    if (!formIds.length) {
      message.warning('No generatable forms in the selection; extract or add forms first')
      return
    }

    const modelFromModal = String(payload.model || '').trim()
    if (modelFromModal) {
      ctx.store().updateExtractImageModelCodes({ [tab]: modelFromModal })
    }

    const imageFields = await ctx.resolveFormImageApiSubmitFields(tab, {
      modelFromModal: payload.model,
      resolutionFromModal: payload.resolution,
      agentFromModal: payload.agent
    })

    for (const fid of formIds) {
      ctx.applyFormIdToStep3GeneratingSlots(fid)
    }

    try {
      const submit = await userAssetExtractFormGenerateImage({
        formIds,
        agentCode: imageFields.agentCode,
        ...(imageFields.modelCode ? { modelCode: imageFields.modelCode } : {}),
        ...(imageFields.resolution ? { resolution: imageFields.resolution } : {}),
        ...(imageFields.aspectRatio ? { aspectRatio: imageFields.aspectRatio } : {})
      })
      const taskId = extractFormGenerateImageSubmitTaskId(submit)
      if (!taskId) {
        for (const fid of formIds) ctx.resolveFormIdGeneratingSlotAfterCancel(fid)
        message.error('Batch image task submission failed: no task ID returned')
        return
      }
      registerStep3FormImageTask({
        taskId,
        tab,
        formIds,
        taskType: 'form_image_batch'
      })
      const typeLabel = tab === 'scene' ? 'Scene image' : tab === 'character' ? 'Character image' : 'Prop image'
      message.success(`Submitted batch ${typeLabel} generation for ${formIds.length} forms`)
      ctx.noteStep3TaskSubmitted()
      void ctx.startTrackTask({
        taskId,
        taskType: 'form_image_batch',
        tab
      })
    } catch (e: unknown) {
      for (const fid of formIds) {
        if (isFormIdUnderActiveStep3FormImageTask(fid)) continue
        ctx.resolveFormIdGeneratingSlotAfterCancel(fid)
      }
      const err = e as { msg?: string; message?: string }
      message.error(err?.msg || err?.message || 'Batch image submission failed')
    }
  }

  return {
    handleAutoGenerateScene,
    resolveSceneAutoGenerateBillingRequest,
    runFormImageGenerate,
    runSingleFormGenerate,
    runBatchPendingFormGenerate,
    runPendingExtractFormGenerate,
    handleDeletePendingFormCard,
    handleBatchDeleteForActiveTab,
    refreshBatchGenerateAssetItems,
    collectInUseFormImagesForAsset,
    handleBatchGenerateConfirm
  }
}
