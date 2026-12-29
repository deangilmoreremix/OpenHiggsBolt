'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { studioEditorSourceChanged } from '@/utils/studio/studioEditorSource'
import { message } from 'antd'
import { useCanvasGatewayIdentity } from './useCanvasGatewayIdentity'
import { canvasQuoteIdentity } from '@/utils/canvas/canvasQuote'
import { useCanvasProjectRuntime } from '@/components/studio/free/CanvasProjectRuntimeContext'
import { useStudioUiStore } from '@/stores/studioUi'
import type { UserModelListByFuncGroupVO } from '@/types/business-api'
import type { StudioCanvasNode, StudioImagePurpose } from '@/types/studio'
import type { CanvasImageEditInput } from './useCanvasProjectWorkspace'
import { canvasUserModelListByFuncCodes } from '@/utils/business/model'
import { runStudioRequestSingleFlight } from '@/utils/studio/studioRequestSingleFlight'
import { studioNodeToComposerRef } from '@/utils/studio/studioReferencePicker'
import { findModelCapability, modelSupportsCapability } from '@/utils/modelCapability'

export const IMAGE_EDIT_FUNC_CODES = [
  'canvas.image.redraw', 'canvas.image.erase', 'canvas.image.expand', 'canvas.image.relight',
  'canvas.image.touch_edit', 'canvas.image.emotion', 'canvas.image.portrait_texture',
  'canvas.image.multi_view', 'canvas.image.style_apply'
] as const

type EditFuncCode = typeof IMAGE_EDIT_FUNC_CODES[number]
type PendingEdit = { funcCode: EditFuncCode; capabilityCode: CanvasImageEditInput['capabilityCode']; modelCode: string; purpose: StudioImagePurpose; label: string; prompt: string; expectedImageCount?: number }

export function useCanvasImageEdit(sourceNode: StudioCanvasNode) {
  const { canvasCurrentResultId: resultId, canvasPrimaryResourceId: resourceId, mediaUrl } = sourceNode.data
  const expectedSource = useMemo(() => ({ resultId, resourceId, mediaUrl }), [resultId, resourceId, mediaUrl])
  const assertSourceCurrent = useCallback((source: StudioCanvasNode) => {
    const state = useStudioUiStore.getState()
    const session = state.imageEditSession ?? state.touchEditSession ?? state.layerSplitSession
    if (studioEditorSourceChanged(expectedSource, source)
      || session?.nodeId === source.id && studioEditorSourceChanged(session.sourceIdentity, source)) {
      throw new Error('Source updated; confirm which asset this edit uses')
    }
  }, [expectedSource])
  const runtime = useCanvasProjectRuntime()
  const { identity, connected } = useCanvasGatewayIdentity()
  const enabled = Boolean(runtime)
  const projectId = runtime?.project?.projectId
  const catalogKey = connected && projectId ? `${identity}:${projectId}` : ''
  const [catalogState, setCatalogState] = useState<{ key: string; groups: UserModelListByFuncGroupVO[]; error: string }>({ key: '', groups: [], error: '' })
  const catalog = useMemo(() => catalogKey && catalogState.key === catalogKey ? catalogState.groups : [], [catalogState, catalogKey])
  const loading = enabled && Boolean(catalogKey) && catalogState.key !== catalogKey
  const error = catalogKey && catalogState.key === catalogKey ? catalogState.error : ''
  const disabledReason = !connected && enabled ? 'Canvas not connected' : !runtime?.canEdit ? 'This account has view-only access'
    : !runtime.canUseFeature('canvas.generate') ? 'This account cannot generate on the canvas'
      : runtime.isNodeBusy(sourceNode.id) ? 'The source node is generating' : ''

  useEffect(() => {
    if (!enabled || !projectId || !catalogKey) return
    let active = true
    void canvasUserModelListByFuncCodes(IMAGE_EDIT_FUNC_CODES, String(projectId)).then((groups) => {
      if (active) setCatalogState({ key: catalogKey, groups, error: '' })
    }).catch((reason: unknown) => {
      if (active) setCatalogState({ key: catalogKey, groups: [], error: reason instanceof Error ? reason.message : 'Failed to load image tool models' })
    })
    return () => { active = false }
  }, [enabled, projectId, catalogKey])

  const select = useCallback((funcCode: EditFuncCode, capabilityCode: CanvasImageEditInput['capabilityCode'], modelCode?: string) => {
    const group = catalog.find((item) => item.funcCode === funcCode)
    const models = (group?.models ?? []).filter((model) => modelSupportsCapability(model, capabilityCode))
    const model = modelCode
      ? models.find((item) => item.modelCode === modelCode)
      : models.find((item) => item.modelCode === group?.defaultModelCode) ?? models[0]
    const capability = findModelCapability(model, capabilityCode)
    return { models, model, capability }
  }, [catalog])

  const reserve = useCallback((input: PendingEdit) => {
    if (!runtime || disabledReason) throw new Error(disabledReason || 'Canvas can\'t edit images right now')
    const { model } = select(input.funcCode, input.capabilityCode, input.modelCode)
    if (!model) throw new Error('Chosen image edit model unavailable, choose again')
    const store = useStudioUiStore.getState()
    const source = store.nodes.find((item) => item.id === sourceNode.id)
    if (!source?.data.mediaUrl || source.data.kind !== 'image') throw new Error('Source node no longer valid')
    assertSourceCurrent(source)
    const resultId = store.deriveImageNode(source.id, source.data.generationOptions ?? {}, input.purpose, input.label, input.prompt)
    if (!resultId) throw new Error('Can\'t create image edit result node')
    store.updateNodeData(resultId, {
      model: model.modelCode, modelName: model.modelName,
      modelCostCredits: model.costCredits, modelIsFree: model.isFree,
      ...(input.expectedImageCount ? { generationOptions: { ...source.data.generationOptions, count: input.expectedImageCount } } : {}),
      imageToolOptions: { sourceNodeId: source.id, modelCode: model.modelCode }
    })
    // Own the target before mask upload / quote preflight can yield to autosave
    // or another node's terminal snapshot.
    runtime.reserveGenerationNode(resultId)
    return resultId
  }, [runtime, disabledReason, select, sourceNode.id, assertSourceCurrent])

  const submit = useCallback(async (input: Omit<CanvasImageEditInput, 'sourceNodeId' | 'funcCode'> & { funcCode: EditFuncCode; label: string; purpose: StudioImagePurpose; prompt: string; targetId?: string }) => {
    if (!runtime || disabledReason) {
      if (input.targetId) runtime?.releaseGenerationNode(input.targetId)
      message.warning(disabledReason || 'Canvas can\'t edit images right now')
      return false
    }
    const { model } = select(input.funcCode, input.capabilityCode, input.modelCode)
    if (!model) {
      if (input.targetId) runtime.releaseGenerationNode(input.targetId)
      message.warning('Chosen image edit model unavailable, choose again')
      return false
    }
    const initialStore = useStudioUiStore.getState()
    const initialSource = initialStore.nodes.find((item) => item.id === sourceNode.id)
    if (!initialSource?.data.mediaUrl || initialSource.data.kind !== 'image') {
      if (input.targetId) runtime.releaseGenerationNode(input.targetId)
      message.error('Source node no longer valid')
      return false
    }
    try { assertSourceCurrent(initialSource) }
    catch (reason) {
      if (input.targetId) runtime.releaseGenerationNode(input.targetId)
      message.error(reason instanceof Error ? reason.message : 'Source updated, confirm again')
      return false
    }
    const resultId = input.targetId ?? reserve(input)
    // Submission identity belongs to the generated target. Two edits of the
    // same source/function are valid independent tasks and must not share one promise.
    const key = `${initialStore.scopeKey}:${resultId}:image-edit`
    return runStudioRequestSingleFlight(key, async () => {
      const store = useStudioUiStore.getState()
      const source = store.nodes.find((item) => item.id === sourceNode.id)
      if (!source?.data.mediaUrl || source.data.kind !== 'image') throw new Error('Source node no longer valid')
      const target = store.nodes.find((item) => item.id === resultId)
      const targetSourceNodeId = target?.data.imageToolOptions?.sourceNodeId
        || target?.data.composerRefs?.find((ref) => ref.nodeId)?.nodeId
      if (!target || targetSourceNodeId !== source.id || target.data.model !== model.modelCode) {
        runtime.releaseGenerationNode(resultId)
        throw new Error('Image edit result node no longer valid')
      }
      try {
        assertSourceCurrent(source)
        return await runtime.generateNode('image', resultId, input.prompt, {
          imageEdit: {
            sourceNodeId: source.id, modelCode: model.modelCode,
            funcCode: input.funcCode, capabilityCode: input.capabilityCode,
            imageEdit: input.imageEdit, expectedImageCount: input.expectedImageCount,
            size: input.size, parameters: input.parameters
          }
        })
      } catch (reason: unknown) {
        message.error(reason instanceof Error ? reason.message : 'Image edit submission failed')
        return false
      } finally {
        runtime.releaseGenerationNode(resultId)
      }
    })
  }, [runtime, disabledReason, select, sourceNode.id, reserve, assertSourceCurrent])

  const ensureSourceResource = useCallback(async () => {
    if (!runtime) throw new Error('Canvas workspace not ready')
    if (!connected) throw new Error('Canvas not connected')
    const current = useStudioUiStore.getState().nodes.find((item) => item.id === sourceNode.id)
    if (!current?.data.mediaUrl) throw new Error('Source node no longer valid')
    assertSourceCurrent(current)
    const resource = await runtime.resolveResourceReference(studioNodeToComposerRef(current))
    if (canvasQuoteIdentity() !== identity) throw new Error('Canvas account or connection changed, prepare the source again')
    const latest = useStudioUiStore.getState().nodes.find(item => item.id === sourceNode.id)
    if (!latest) throw new Error('Source node no longer valid')
    assertSourceCurrent(latest)
    return resource
    // Re-run panel preparation after connection recovery, even when its project/source did not change.
  }, [runtime, sourceNode.id, identity, connected, assertSourceCurrent])

  const release = useCallback((nodeId: string) => runtime?.releaseGenerationNode(nodeId), [runtime])

  return { active: enabled, loading, error, disabledReason, select, reserve, release, submit, ensureSourceResource, project: runtime?.project, uploadResource: runtime?.uploadResource }
}
