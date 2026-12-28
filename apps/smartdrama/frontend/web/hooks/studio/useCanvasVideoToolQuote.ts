'use client'

import { useEffect, useMemo, useRef } from 'react'
import type { CanvasProjectWorkspaceRuntime } from './useCanvasProjectWorkspace'
import type { RunStudioVideoOperationInput } from './useStudioVideoOperation'
import { canvasQuoteVideoTool } from '@/utils/business/canvas'
import { useStudioUiStore } from '@/stores/studioUi'
import type { StudioCanvasNode } from '@/types/studio'
import { useCanvasQuoteReferencePreparation } from './useCanvasQuoteReferencePreparation'
import { canvasVideoToolRequest, canvasVideoToolRoute } from './runCanvasVideoTool'
import { useCanvasQuote } from './useCanvasQuote'
import { canvasResourceMatchesNodeMedia } from '@/utils/canvas/canvasCurrentResultResource'

export function useCanvasVideoToolQuote(
  input: RunStudioVideoOperationInput | null,
  runtime: CanvasProjectWorkspaceRuntime | null
) {
  const workspaceId = runtime?.project?.workspace?.workspaceId
  const ownerNodeId = useStudioUiStore(state => state.activeNodeId)
  const sourceResource = input && runtime?.nodeResources(input.source.id).find(resource => resource.mediaType === 'VIDEO' && canvasResourceMatchesNodeMedia(resource, input.source.data))
  const sourceVersion = input && runtime?.getNodeVersion(input.source.id)
  const preparation = useCanvasQuoteReferencePreparation(input?.source ?? { id: '', data: {} } as StudioCanvasNode, runtime, {
    onlySelf: true, ownerNodeId: ownerNodeId ?? '', auto: Boolean(input && (!sourceResource || !sourceVersion))
  })
  const key = useMemo(() => input && workspaceId ? JSON.stringify({
    workspaceId,
    sourceId: input.source.id,
    sourceVersion,
    sourceUrl: input.source.data.mediaUrl,
    sourceResourceId: sourceResource?.resourceId,
    operation: input.operation,
    modelCode: input.modelCode,
    generationSettings: input.generationSettings,
    resolution: input.resolution,
    interpolationMode: input.interpolationMode,
    frameRate: input.frameRate,
    slowMotionFactor: input.slowMotionFactor,
    regions: input.regions,
    clipRange: input.clipRange,
    prompt: input.prompt,
    subjectEdits: input.subjectEdits
  }) : '', [input, sourceResource?.resourceId, sourceVersion, workspaceId])
  const stableInput = useMemo(() => input, [key]) // eslint-disable-line react-hooks/exhaustive-deps -- key is the serialized quote input
  const runtimeRef = useRef(runtime)
  useEffect(() => { runtimeRef.current = runtime }, [runtime])

  const quote = useCanvasQuote('video-tool', key ? JSON.parse(key) as Record<string, unknown> : null, async (_request, signal) => {
    const currentRuntime = runtimeRef.current
    const source = stableInput
    if (!source || !currentRuntime || !workspaceId || !source.modelCode || !sourceVersion
      || String(currentRuntime.project?.workspace?.workspaceId) !== String(workspaceId)
      || currentRuntime.getNodeVersion(source.source.id) !== sourceVersion) throw new Error('Source video or canvas changed, requote')
    signal.throwIfAborted()
    const route = canvasVideoToolRoute(source.operation)
    if (!route) throw new Error('This video tool can\'t be quoted')
    if (!sourceResource || sourceResource.mediaType !== 'VIDEO') throw new Error('Source video not ready; complete references before quoting')
    const replacementIds = source.operation === 'SUBJECT_REPLACE'
      ? (source.subjectEdits ?? []).map(mark => mark.replacementResourceId) : []
    if (replacementIds.some(id => !id)) throw new Error('Re-register the subject replacement reference')
    const imageIds = [...new Set(replacementIds.filter((id): id is string => Boolean(id)))]
    const request = await canvasVideoToolRequest(source, source.modelCode, route.capabilityCode, imageIds)
    signal.throwIfAborted()
    const registeredSourceVersion = currentRuntime.getNodeVersion(source.source.id)
    if (!registeredSourceVersion || registeredSourceVersion !== sourceVersion) throw new Error('Source video changed, requote')
    return canvasQuoteVideoTool({
      workspaceId, resourceIds: [sourceResource.resourceId, ...imageIds],
      videoTool: { operation: route.operation, sourceObjectId: source.source.id,
        sourceExpectedVersion: registeredSourceVersion, sourceResourceId: sourceResource.resourceId },
      request
    }, signal)
  }, key && !sourceVersion ? 'Source video node not saved' : key && !input?.modelCode ? 'Choose a video model first'
    : key && !sourceResource ? 'Source video not ready; complete references before quoting' : '')
  return { ...quote, quote: preparation.busy || preparation.error ? null : quote.quote,
    loading: preparation.busy || quote.loading,
    status: preparation.busy ? 'LOADING' as const : preparation.error ? 'BLOCKED' as const : quote.status,
    error: preparation.error || quote.error,
    preparingReferences: preparation.busy }
}
