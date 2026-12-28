import type { StudioCanvasNode } from '@/types/studio'

export type StudioFlowBatchIntent =
  | 'batch-rps-image'
  | 'batch-storyboard-image'
  | 'batch-storyboard-video'
  | 'batch-delete-storyboard'
  | 'batch-dubbing'

export const STUDIO_FLOW_BATCH_INTENT_LABELS: Record<StudioFlowBatchIntent, string> = {
  'batch-rps-image': 'Batch form images',
  'batch-storyboard-image': 'Batch shot images',
  'batch-storyboard-video': 'Batch shot videos',
  'batch-delete-storyboard': 'Batch delete shots',
  'batch-dubbing': 'Batch voice-over'
}

const BATCH_INTENT_ORDER: StudioFlowBatchIntent[] = [
  'batch-rps-image',
  'batch-storyboard-image',
  'batch-storyboard-video',
  'batch-delete-storyboard',
  'batch-dubbing'
]

function isFlowItemNode(node: StudioCanvasNode): boolean {
  return node.data.flowBinding?.role === 'item'
}

function nodeMatchesBatchIntent(node: StudioCanvasNode, intent: StudioFlowBatchIntent): boolean {
  const binding = node.data.flowBinding
  if (!binding || binding.role !== 'item') return false
  switch (intent) {
    case 'batch-rps-image':
      return binding.entityType === 'rps_asset' && binding.step === 'scene-character'
    case 'batch-storyboard-image':
      return binding.entityType === 'storyboard' && (
        node.data.kind === 'image' || String(binding.bindingKey).startsWith('flow:storyboard-image:')
      )
    case 'batch-delete-storyboard':
      return binding.entityType === 'storyboard' && node.data.kind === 'storyboard_script'
    case 'batch-storyboard-video':
      return binding.entityType === 'storyboard_video' && binding.step === 'storyboard-video'
    case 'batch-dubbing':
      return binding.entityType === 'dubbing' && binding.step === 'dubbing'
    default:
      return false
  }
}

export type StudioFlowBatchSelectionResult =
  | { ok: true; nodes: StudioCanvasNode[]; intent: StudioFlowBatchIntent }
  | { ok: false; reason: string; invalidIds: string[] }

export function validateFlowBatchSelection(
  nodes: StudioCanvasNode[],
  intent: StudioFlowBatchIntent
): StudioFlowBatchSelectionResult {
  if (nodes.length < 2) {
    return { ok: false, reason: 'Select at least 2 nodes for batch tasks', invalidIds: [] }
  }
  const invalidIds = nodes.filter((node) => !nodeMatchesBatchIntent(node, intent)).map((node) => node.id)
  if (invalidIds.length) {
    return {
      ok: false,
      reason: `Selection doesn't match "${STUDIO_FLOW_BATCH_INTENT_LABELS[intent]}"; select one node type`,
      invalidIds
    }
  }
  return { ok: true, nodes, intent }
}

export function inferStudioFlowBatchIntent(nodes: StudioCanvasNode[]): StudioFlowBatchIntent | null {
  if (nodes.length < 2) return null
  for (const intent of BATCH_INTENT_ORDER) {
    const result = validateFlowBatchSelection(nodes, intent)
    if (result.ok) return intent
  }
  return null
}

export function resolveStudioFlowBatchSelection(nodes: StudioCanvasNode[]): StudioFlowBatchSelectionResult | null {
  const intent = inferStudioFlowBatchIntent(nodes)
  if (!intent) {
    if (nodes.length < 2) return null
    return {
      ok: false,
      reason: 'Selection mixes workflow node types',
      invalidIds: nodes.filter((node) => !isFlowItemNode(node)).map((node) => node.id)
    }
  }
  return validateFlowBatchSelection(nodes, intent)
}

export function studioFlowBatchIntentHint(intent: StudioFlowBatchIntent): string {
  switch (intent) {
    case 'batch-rps-image':
      return 'Batch generate reference images for chosen forms'
    case 'batch-storyboard-image':
      return 'Batch generate shot images for chosen shots'
    case 'batch-storyboard-video':
      return 'Batch generate videos for chosen video nodes'
    case 'batch-delete-storyboard':
      return 'Batch delete chosen shots (needs confirmation)'
    case 'batch-dubbing':
      return 'Batch submit for chosen voice-over nodes'
    default:
      return ''
  }
}
