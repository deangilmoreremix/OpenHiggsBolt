import type { CreationStep } from '~/types'
import type { UserProjectType } from '~/types/business-api'
/** 创作流程步骤元数据（与路由 `/create/<key>`、流程条一致） */
export interface CreationFlowStepMeta {
  key: CreationStep
  title: string
  description: string
  guide: string
}

export const CREATION_FLOW_STEPS: CreationFlowStepMeta[] = [
  {
    key: 'global-setting',
    title: 'Project settings',
    description: 'Set work type, aspect and creative strategy',
    guide: 'Enter name and type, set ratio, script type and model strategy'
  },
  {
    key: 'story-script',
    title: 'Script',
    description: 'Write or import the script',
    guide: 'Write or paste the script, or import Word and other documents'
  },
  {
    key: 'scene-character',
    title: 'Assets',
    description: 'Extract and refine scenes, characters and props',
    guide: 'Extract assets from the script and batch generate form images and designs'
  },
  {
    key: 'storyboard-script',
    title: 'Storyboard',
    description: 'Plan shot scripts and storyboards',
    guide: 'Break the script into shots and generate storyboard script and images'
  },
  {
    key: 'storyboard-video',
    title: 'Video generation',
    description: 'Turn storyboards into motion video',
    guide: 'Generate or upload video per shot and submit in batch'
  },
  {
    key: 'dubbing',
    title: 'Audio-video sync',
    description: 'Add voice-over and lip sync',
    guide: 'Set narration or dialogue per shot; lips are matched automatically'
  },
  {
    key: 'preview',
    title: 'Preview',
    description: 'Preview, export and publish',
    guide: 'Play through to check pacing, export the full video, then publish or save'
  }
]

/** 流程步骤名称唯一映射，供步骤条以外的流程目录复用。 */
export const CREATION_FLOW_STEP_TITLE_MAP = Object.fromEntries(
  CREATION_FLOW_STEPS.map((step) => [step.key, step.title])
) as Record<CreationStep, string>

/**
 * 流程条展示步骤：剧集隐藏「项目配置」，从剧本创作起共 6 步；
 * 后端步骤枚举仍为 7 步，点击/状态用 CREATE_FLOW_STEP_ORDER 真实下标。
 */
export function getCreateFlowDisplaySteps(
  projectType: UserProjectType | null | undefined
): CreationFlowStepMeta[] {
  if (projectType === 'series') {
    return CREATION_FLOW_STEPS.filter((s) => s.key !== 'global-setting')
  }
  return CREATION_FLOW_STEPS
}
