import { Modal } from 'antd'
import type { BillingQuoteVO } from '@/types/business-api'
import type { CanvasProjectWorkspaceRuntime } from './useCanvasProjectWorkspace'
import type { RunStudioVideoOperationInput } from './useStudioVideoOperation'
import { canvasUserModelListByFuncCodes } from '@/utils/business/model'
import { modelSupportsCapability } from '@/utils/modelCapability'
import { studioNodeToComposerRef } from '@/utils/studio/studioReferencePicker'
import { canvasQuoteVideoTool } from '@/utils/business/canvas'
import { studioCanvasQuoteCredits } from '@/utils/studio/studioCanvasQuoteDisplay'
import { canvasVideoToolRequest, canvasVideoToolWithModelSettings, canvasVideoToolRoute } from './runCanvasVideoTool'

/** The same business-model selection and authoritative quote used by canvas video submission. */
export async function quoteCanvasVideoToolSelection(
  input: RunStudioVideoOperationInput,
  runtime: CanvasProjectWorkspaceRuntime
): Promise<{ modelCode: string; modelName: string; quote: BillingQuoteVO }> {
  const route = canvasVideoToolRoute(input.operation)
  const projectId = runtime.project?.projectId
  const workspaceId = runtime.project?.workspace?.workspaceId
  if (!route || !projectId || !workspaceId) throw new Error('Canvas video tool or project unavailable')
  const groups = await canvasUserModelListByFuncCodes([route.funcCode], String(projectId))
  const group = groups.find((item) => item.funcCode === route.funcCode)
  const models = (group?.models ?? []).filter((item) => modelSupportsCapability(item, route.capabilityCode))
  const requested = String(input.modelCode || '').trim()
  const selected = requested
    ? models.find((item) => item.modelCode === requested)
    : models.find((item) => item.modelCode === group?.defaultModelCode) ?? models[0]
  if (!selected) throw new Error(requested ? 'Model not bound to this tool, choose again' : 'No model for this video tool')
  const source = await runtime.resolveResourceReference(studioNodeToComposerRef(input.source))
  if (source.mediaType !== 'VIDEO') throw new Error('Wrong source video type')
  const replacementIds = input.operation === 'SUBJECT_REPLACE'
    ? (input.subjectEdits ?? []).map((mark) => mark.replacementResourceId) : []
  if (replacementIds.some((id) => !id)) throw new Error('Re-register the subject replacement reference')
  const imageIds = [...new Set(replacementIds.filter((id): id is string => Boolean(id)))]
  // Resource registration may save the source node and advance its version.
  const sourceExpectedVersion = runtime.getNodeVersion(input.source.id)
  if (!sourceExpectedVersion) throw new Error('Source video node not saved')
  const quote = await canvasQuoteVideoTool({
    workspaceId,
    resourceIds: [source.resourceId, ...imageIds],
    videoTool: {
      operation: route.operation,
      sourceObjectId: input.source.id,
      sourceExpectedVersion,
      sourceResourceId: source.resourceId
    },
    request: await canvasVideoToolRequest(canvasVideoToolWithModelSettings(input, selected), selected.modelCode, route.capabilityCode, imageIds)
  })
  if (studioCanvasQuoteCredits(quote) == null) throw new Error('No billing rule for this model and parameters')
  return { modelCode: selected.modelCode, modelName: selected.modelName || selected.modelCode, quote }
}

/** Quoting does not create a node, task or charge. The caller submits only after confirmation. */
export async function confirmCanvasVideoToolQuote(
  input: RunStudioVideoOperationInput,
  runtime: CanvasProjectWorkspaceRuntime
): Promise<string | null> {
  const priced = await quoteCanvasVideoToolSelection(input, runtime)
  const credits = studioCanvasQuoteCredits(priced.quote)
  if (credits == null) throw new Error('No billing rule for this model and parameters')
  return new Promise((resolve) => {
    Modal.confirm({
      title: `Confirm ${input.label}`,
      content: `${priced.modelName} · estimated ${credits === 0 ? 'no SmartDrama credits (your provider account may bill)' : `use ${credits} credits`}. Actual cost per task settlement.`,
      okText: 'Confirm processing', cancelText: 'Back',
      onOk: () => resolve(priced.modelCode),
      onCancel: () => resolve(null)
    })
  })
}
