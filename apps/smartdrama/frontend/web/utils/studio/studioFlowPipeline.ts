export type StudioFlowPipelineStageId =
  | 'p0-create'
  | 'p1-config'
  | 'p2-script'
  | 'p3-rps'
  | 'p4-rps-image'
  | 'p5-storyboard'
  | 'p6-video'
  | 'p7-delivery'

export type StudioFlowPipelinePhase = 'running' | 'await-confirm' | 'paused' | 'completed'

export interface StudioFlowPipelineState {
  projectId: number
  episodeId: number
  stageId: StudioFlowPipelineStageId
  phase: StudioFlowPipelinePhase
  updatedAt: string
}

export const STUDIO_FLOW_PIPELINE_STAGES: Array<{
  id: StudioFlowPipelineStageId
  title: string
  summary: string
}> = [
  { id: 'p0-create', title: 'Create a project', summary: 'Confirm type and name' },
  { id: 'p1-config', title: 'Project settings', summary: 'Confirm style, model and ratio' },
  { id: 'p2-script', title: 'Script', summary: 'Generate or confirm script' },
  { id: 'p3-rps', title: 'Forms', summary: 'Extract character/scene/prop forms' },
  { id: 'p4-rps-image', title: 'Form image', summary: 'Batch generate form references' },
  { id: 'p5-storyboard', title: 'Storyboard script', summary: 'Auto generate storyboard script' },
  { id: 'p6-video', title: 'Shot video', summary: 'Batch generate shot videos' },
  { id: 'p7-delivery', title: 'Delivery', summary: 'Preview, export and publish' }
]

export function studioFlowPipelineStorageKey(projectId: number, episodeId: number): string {
  return `studio-flow-pipeline:${projectId}:${episodeId}`
}

export function readStudioFlowPipelineState(
  projectId: number,
  episodeId: number
): StudioFlowPipelineState | null {
  if (typeof window === 'undefined') return null
  const raw = window.localStorage.getItem(studioFlowPipelineStorageKey(projectId, episodeId))
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as StudioFlowPipelineState
    if (parsed.projectId !== projectId || parsed.episodeId !== episodeId) return null
    return parsed
  } catch {
    return null
  }
}

export function writeStudioFlowPipelineState(state: StudioFlowPipelineState): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(
    studioFlowPipelineStorageKey(state.projectId, state.episodeId),
    JSON.stringify(state)
  )
}

export function nextStudioFlowPipelineStage(
  stageId: StudioFlowPipelineStageId
): StudioFlowPipelineStageId | null {
  const index = STUDIO_FLOW_PIPELINE_STAGES.findIndex((stage) => stage.id === stageId)
  if (index < 0 || index >= STUDIO_FLOW_PIPELINE_STAGES.length - 1) return null
  return STUDIO_FLOW_PIPELINE_STAGES[index + 1]?.id ?? null
}

export function createStudioFlowPipelineState(
  projectId: number,
  episodeId: number
): StudioFlowPipelineState {
  return {
    projectId,
    episodeId,
    stageId: 'p1-config',
    phase: 'await-confirm',
    updatedAt: new Date().toISOString()
  }
}
