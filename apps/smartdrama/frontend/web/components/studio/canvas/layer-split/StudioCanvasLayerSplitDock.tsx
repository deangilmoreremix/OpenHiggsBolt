'use client'

import { requestStudioNodeToolFocus } from '@/utils/studio/studioCanvasFocus'

import { useEffect, useMemo, useRef, useState } from 'react'
import { message } from 'antd'
import { useCanvasProjectRuntime } from '@/components/studio/free/CanvasProjectRuntimeContext'
import { StudioCreditAmount } from '@/components/studio/composer/StudioCreditSendButton'
import { StudioCanvasDropdownPopover } from '@/components/studio/canvas/StudioCanvasDropdownMenu'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { requestCanvasImageQuote } from '@/hooks/studio/useCanvasImageQuote'
import { useCanvasQuote } from '@/hooks/studio/useCanvasQuote'
import { useCanvasGatewayIdentity } from '@/hooks/studio/useCanvasGatewayIdentity'
import { canvasQuoteIdentity } from '@/utils/canvas/canvasQuote'
import { studioCanvasQuoteCredits } from '@/utils/studio/studioCanvasQuoteDisplay'
import { useStudioUiStore } from '@/stores/studioUi'
import type { BillingQuoteVO, UserModelListByFuncGroupVO } from '@/types/business-api'
import type { UserImageGenerationRequest } from '@/types/generation-api'
import type { StudioCanvasNode } from '@/types/studio'
import { apiErrorMessage } from '@/utils/apiError'
import { canvasUserModelListByFuncCodes } from '@/utils/business/model'
import { findModelCapability, modelForCapability, modelSupportsCapability, resolveModelSizeOptions } from '@/utils/modelCapability'
import { placeStudioNodeWithoutOverlap, toStudioNodeRect } from '@/utils/studio/studioNodePlacement'
import { studioNodeToComposerRef } from '@/utils/studio/studioReferencePicker'
import { studioRegionThumbStyle } from '@/utils/studio/studioRegionThumbStyle'

const FUNC_CODE = 'canvas.image.layer_split'
const CAPABILITY_CODE = 'image_layer_decomposition'
const DEFAULT_PROMPT = 'Separate subjects into editable transparent layers and fill in the background'

type PreparedQuote = {
  fingerprint: string
  identity: string
  source: { resourceId: string; expectedVersion: number }
  quote: BillingQuoteVO
}

export function StudioCanvasLayerSplitDock({ node }: { node: StudioCanvasNode }) {
  const runtime = useCanvasProjectRuntime()
  const { identity, connected } = useCanvasGatewayIdentity()
  const session = useStudioUiStore((state) => state.layerSplitSession)
  const closeSession = useStudioUiStore((state) => state.closeLayerSplitSession)
  const addNode = useStudioUiStore((state) => state.addNode)
  const addConnection = useStudioUiStore((state) => state.addConnection)
  const selectNodes = useStudioUiStore((state) => state.selectNodes)
  const projectId = String(runtime?.project?.projectId || '')
  const [catalog, setCatalog] = useState<{ projectId: string; identity: string; group: UserModelListByFuncGroupVO | null; error: string } | null>(null)
  const [modelCode, setModelCode] = useState('')
  const [size, setSize] = useState('')
  const [layerCount, setLayerCount] = useState<number | null>(null)
  const [textRecognition, setTextRecognition] = useState(false)
  const [prompt, setPrompt] = useState(session?.draftPrompt?.trim() || DEFAULT_PROMPT)
  const [prepared, setPrepared] = useState<PreparedQuote | null>(null)
  const [modelOpen, setModelOpen] = useState(false)
  const [sizeOpen, setSizeOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const regions = session?.regions ?? []
  const activeRegion = regions.find((region) => region.id === session?.activeRegionId) ?? regions.at(-1)
  const selectionInstruction = regions.map((region, index) => {
    const { x, y, w, h } = region.rect
    return `Selection ${index + 1}: top-left (${Math.round(x * 100)}%,${Math.round(y * 100)}%), size (${Math.round(w * 100)}%,${Math.round(h * 100)}%)`
  }).join('; ')
  const requestPrompt = selectionInstruction ? `${prompt.trim()}. Focus on separating the boxed objects: ${selectionInstruction}` : prompt.trim()

  useEffect(() => {
    if (!projectId || !connected) return
    let active = true
    void canvasUserModelListByFuncCodes([FUNC_CODE], projectId).then((groups) => {
      if (active) setCatalog({ projectId, identity, group: groups.find((group) => group.funcCode === FUNC_CODE) || null, error: '' })
    }).catch((error: unknown) => {
      if (active) setCatalog({ projectId, identity, group: null, error: apiErrorMessage(error, 'Failed to load layer separation models') })
    })
    return () => { active = false }
  }, [projectId, identity, connected])

  const currentCatalog = connected && catalog?.projectId === projectId && catalog.identity === identity ? catalog : null
  const group = currentCatalog?.group
  const models = useMemo(() => (group?.models || []).filter((item) => modelSupportsCapability(item, CAPABILITY_CODE)), [group])
  const selectedCode = modelCode || models.find((item) => item.modelCode === group?.defaultModelCode)?.modelCode || models[0]?.modelCode || ''
  const model = models.find((item) => item.modelCode === selectedCode)
  const capability = findModelCapability(model, CAPABILITY_CODE)
  const sizeParameter = capability?.parameterSchema?.find((parameter) => parameter.name === 'size')
  const countParameter = capability?.parameterSchema?.find((parameter) => parameter.name === 'expectedImageCount')
  const minCount = countParameter?.minimum ?? 17
  const maxCount = countParameter?.maximum ?? 17
  const count = layerCount ?? Number(countParameter?.defaultValue ?? 17)
  const countValid = Number.isInteger(count) && count >= minCount && count <= maxCount
  const canRecognizeText = Boolean(capability?.parameterSchema?.find((parameter) => parameter.name === 'options')
    ?.properties?.some((parameter) => parameter.name === 'textRecognition'))
  const parameters = canRecognizeText ? { textRecognition } : undefined
  const capabilityModel = modelForCapability(model, CAPABILITY_CODE)
  const schemaSizes = (sizeParameter?.choices || []).filter((choice): choice is string => typeof choice === 'string')
  const sizes = schemaSizes.length ? schemaSizes : resolveModelSizeOptions(capabilityModel)
  const defaultSize = String(sizeParameter?.defaultValue || model?.defaultSizeCode || sizes[0] || '').trim()
  const selectedSize = sizes.find((item) => item.toLowerCase() === size.toLowerCase())
    || sizes.find((item) => item.toLowerCase() === defaultSize.toLowerCase()) || sizes[0] || ''
  const fingerprint = JSON.stringify({ projectId, nodeId: node.id, mediaUrl: node.data.mediaUrl, modelCode: selectedCode, size: selectedSize, count, parameters, prompt: requestPrompt })
  const prepareSource = runtime?.prepareLayerSplitSource
  const unavailable = !connected ? 'Canvas not connected yet; models reload once connected'
    : !runtime?.canEdit ? 'This account has view-only access'
    : !runtime.canUseFeature('canvas.generate') ? 'This account cannot generate on the canvas'
      : runtime.isNodeBusy(node.id) ? 'The source node is generating'
        : !model ? currentCatalog ? currentCatalog.error || 'No layer separation model; check the business model settings' : 'Reading available models'
          : !selectedSize ? 'The model has no resolution configured'
            : !countValid ? `Max output images must be between ${minCount} and ${maxCount}` : ''

  const requestFor = (source: PreparedQuote['source']): UserImageGenerationRequest => ({
    modelName: selectedCode,
    funcCode: FUNC_CODE,
    capabilityCode: CAPABILITY_CODE,
    projectId,
    workspaceId: String(runtime?.project?.workspace.workspaceId || ''),
    clientRequestId: 'layer-split-quote',
    prompt: requestPrompt,
    size: selectedSize,
    expectedImageCount: count,
    parameters,
    imageEdit: {
      operation: 'LAYER_SPLIT',
      sourceResourceId: source.resourceId,
      sourceObjectId: node.id,
      sourceExpectedVersion: source.expectedVersion
    }
  })

  const pricing = useCanvasQuote('layer-split', session?.nodeId === node.id && prepareSource && !unavailable && prompt.trim() && regions.length
    ? JSON.parse(fingerprint) as Record<string, unknown> : null, async (_request, signal) => {
    if (!prepareSource) throw new Error('Source image not ready')
    const identity = canvasQuoteIdentity()
    const source = await prepareSource(node.id)
    signal.throwIfAborted()
    const nextQuote = await requestCanvasImageQuote(requestFor(source))
    signal.throwIfAborted()
    if (canvasQuoteIdentity() !== identity) throw new Error('Canvas account or connection changed, requote')
    setPrepared({ fingerprint, identity, source, quote: nextQuote })
    return nextQuote
  })
  const quote = pricing.quote
  const readySource = prepared?.fingerprint === fingerprint && prepared.identity === canvasQuoteIdentity() ? prepared.source : null
  const quotedCredits = studioCanvasQuoteCredits(quote)

  if (!session || session.nodeId !== node.id || !runtime) return null

  const submitDisabledReason = !regions.length ? 'Box the objects to separate on the image first'
    : unavailable || (!prompt.trim() ? 'Enter a layer separation prompt' : '')
      || (pricing.error || (!quote && !pricing.loading ? 'Complete the parameters' : ''))
  const actionHint = !regions.length ? 'Box the objects to separate on the image first'
    : !prompt.trim() ? 'Enter a layer separation prompt' : ''

  const run = () => {
    if (busyRef.current || unavailable || !quote || !readySource || !regions.length) return
    busyRef.current = true
    setBusy(true)
    let resultId = ''
    try {
      if (!prompt.trim()) throw new Error('Enter a layer separation prompt')
      const source = readySource
      const state = useStudioUiStore.getState()
      const sourceNode = state.nodes.find((item) => item.id === node.id)
      if (!sourceNode?.data.mediaUrl) throw new Error('Source node no longer valid')
      const occupied = state.nodes.map(toStudioNodeRect)
      const position = placeStudioNodeWithoutOverlap(
        { x: sourceNode.position.x + 310, y: sourceNode.position.y },
        { width: 240, height: 180 }, occupied
      )
      resultId = addNode('image', position, {
        title: `${sourceNode.data.title} · layer separation`,
        subtitle: `Separated from ${sourceNode.data.title}`,
        zoneId: sourceNode.data.zoneId,
        storyboardId: sourceNode.data.storyboardId,
        status: 'queued',
        mediaKind: 'image',
        imagePurpose: 'layer_separation',
        composerHidden: true,
        prompt: requestPrompt,
        model: model!.modelCode,
        modelName: model!.modelName,
        modelCostCredits: model!.costCredits,
        modelIsFree: model!.isFree,
        generationOptions: { ...sourceNode.data.generationOptions, count },
        composerRefs: [studioNodeToComposerRef(sourceNode)],
        imageToolOptions: { sourceNodeId: sourceNode.id, modelCode: model!.modelCode },
        resultSummary: 'Waiting for layer separation'
      })
      addConnection({ source: sourceNode.id, target: resultId, sourceHandle: null, targetHandle: null }, 'reference')
      selectNodes([resultId])
      closeSession()
      window.requestAnimationFrame(() => requestStudioNodeToolFocus(resultId))
      void runtime.generateNode('image', resultId, requestPrompt, {
        imageEdit: {
          sourceNodeId: sourceNode.id,
          sourceResourceId: source.resourceId,
          modelCode: model!.modelCode,
          funcCode: FUNC_CODE,
          capabilityCode: CAPABILITY_CODE,
          expectedImageCount: count,
          parameters,
          size: selectedSize,
          imageEdit: { operation: 'LAYER_SPLIT', sourceObjectId: sourceNode.id, sourceExpectedVersion: source.expectedVersion }
        }
      }).then((accepted) => {
        if (!accepted && useStudioUiStore.getState().nodes.find((item) => item.id === resultId)?.data.status === 'queued') {
          useStudioUiStore.getState().updateNodeData(resultId, { status: 'failed', errorMessage: 'Layer separation submission failed' })
        }
      }).catch((error: unknown) => {
        useStudioUiStore.getState().updateNodeData(resultId, { status: 'failed', errorMessage: apiErrorMessage(error, 'Layer separation submission failed') })
        message.error(apiErrorMessage(error, 'Layer separation submission failed'))
      })
    } catch (error: unknown) {
      if (resultId) useStudioUiStore.getState().updateNodeData(resultId, { status: 'failed', errorMessage: apiErrorMessage(error, 'Layer separation submission failed') })
      message.error(apiErrorMessage(error, 'Layer separation submission failed'))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <div className="studio-layer-split-panel" role="dialog" aria-label="Layer separation panel">
      <h3 className="studio-layer-split-panel__title">Layer separation</h3>
      <div className="studio-layer-split-panel__fields">
        <label>Model
          <StudioCanvasDropdownPopover ariaLabel="Choose layer separation model" modelKind="image" open={modelOpen} onOpenChange={setModelOpen}
            items={models.map((item) => ({ key: item.modelCode, label: item.modelName }))}
            activeKey={selectedCode} onSelect={(value) => {
              if (value === selectedCode) return
              setModelCode(value)
              setSize('')
              setLayerCount(null)
              setTextRecognition(false)
              setPrepared(null)
            }}
            trigger={<button type="button" className="studio-layer-split-panel__select" disabled={busy || !models.length}>{model?.modelName || 'No models available'}<span aria-hidden>⌄</span></button>} />
        </label>
        <label>Resolution
          <StudioCanvasDropdownPopover ariaLabel="Choose layer separation resolution" open={sizeOpen} onOpenChange={setSizeOpen}
            items={sizes.map((item) => ({ key: item, label: item }))}
            activeKey={selectedSize} onSelect={(value) => { if (value === selectedSize) return; setSize(value); setPrepared(null) }}
            trigger={<button type="button" className="studio-layer-split-panel__select" disabled={busy || !sizes.length}>{selectedSize || 'No specs available'}<span aria-hidden>⌄</span></button>} />
        </label>
      </div>
      {maxCount > minCount || canRecognizeText ? (
        <div className="studio-layer-split-panel__fields">
          {maxCount > minCount ? <label>Max output images (incl. background)
            <input type="number" className="studio-layer-split-panel__select" min={minCount} max={maxCount}
              value={layerCount !== null && Number.isNaN(layerCount) ? '' : count} disabled={busy}
              aria-invalid={!countValid} onChange={(event) => setLayerCount(event.target.valueAsNumber)} />
          </label> : null}
          {canRecognizeText ? <label>Detect text and styles
            <input type="checkbox" checked={textRecognition} disabled={busy}
              onChange={(event) => setTextRecognition(event.target.checked)} />
          </label> : null}
        </div>
      ) : null}
      <div className="studio-layer-split-panel__prompt-wrap">
        {activeRegion && node.data.mediaUrl ? <span className="studio-layer-split-panel__thumb"
          role="img" aria-label="Box selection preview" style={studioRegionThumbStyle(node.data.mediaUrl, activeRegion.rect, 48)} /> : null}
        <textarea className="studio-layer-split-panel__prompt" value={prompt} rows={3}
          placeholder="Box the objects on the image, then describe the layers"
          onChange={(event) => { setPrompt(event.target.value); setPrepared(null) }} />
      </div>
      {unavailable ? <p className="studio-layer-split-panel__status" role="status">{unavailable}</p> : null}
      {!unavailable && pricing.error ? (
        <div className="studio-layer-split-panel__status">
          <p role="status">{pricing.error}</p>
          <button type="button" className="studio-layer-split-panel__btn studio-layer-split-panel__btn--ghost"
            disabled={busy || pricing.loading} onClick={pricing.refresh}>Requote</button>
        </div>
      ) : null}

      <div className="studio-layer-split-panel__actions">
        {actionHint && !busy ? <p className="studio-layer-split-panel__reason" role="status">{actionHint}</p> : null}
        <button type="button" className="studio-layer-split-panel__btn studio-layer-split-panel__btn--ghost" onClick={() => closeSession()}>Cancel</button>
        <StudioCanvasTooltip title={submitDisabledReason || undefined}>
          <span><button type="button" className="studio-layer-split-panel__btn studio-layer-split-panel__btn--primary"
            disabled={busy || Boolean(unavailable) || !prompt.trim() || !quote || !readySource || !regions.length}
            onClick={run}>
            {busy ? 'Processing…' : <><StudioCreditAmount credits={quotedCredits ?? 0} isFree={quote?.isFree === true} authoritative={quotedCredits != null}
              pendingQuote={quotedCredits == null} loading={pricing.loading} error={pricing.error} quoteStatus={pricing.status} />Separate</>}
          </button></span>
        </StudioCanvasTooltip>
      </div>
    </div>
  )
}
