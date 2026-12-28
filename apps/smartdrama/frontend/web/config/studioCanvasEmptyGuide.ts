import type { StudioFlowStep, StudioNodeKind, StudioTemplate } from '@/types/studio'

export type StudioCanvasEmptyShortcutAction =
  | { type: 'add-node'; kind: StudioNodeKind; title?: string; imagePurpose?: 'character' | 'scene' | 'storyboard' | 'generic' }
  | { type: 'apply-template'; templateId: string }
  | { type: 'open-chat'; hint?: string }
  | { type: 'open-flow-step'; step: StudioFlowStep }

export interface StudioCanvasEmptyShortcut {
  id: string
  label: string
  tone: 'cyan' | 'rose' | 'blue' | 'violet' | 'neutral'
  badge?: string
  action: StudioCanvasEmptyShortcutAction
}

export const STUDIO_CANVAS_FREE_SHORTCUTS: StudioCanvasEmptyShortcut[] = [
  {
    id: 'text-to-video',
    label: 'Text to video',
    tone: 'cyan',
    action: { type: 'add-node', kind: 'video', title: 'Text to video' }
  },
  {
    id: 'image-background',
    label: 'Replace image background',
    tone: 'rose',
    action: { type: 'add-node', kind: 'image', title: 'Replace image background', imagePurpose: 'scene' }
  },
  {
    id: 'first-frame-video',
    label: 'First frame to video',
    tone: 'blue',
    action: { type: 'add-node', kind: 'image', title: 'First frame', imagePurpose: 'storyboard' }
  },
  {
    id: 'audio-to-video',
    label: 'Audio to video',
    tone: 'violet',
    action: { type: 'add-node', kind: 'voice', title: 'Audio to video' }
  },
  {
    id: 'template',
    label: 'Templates',
    tone: 'neutral',
    action: { type: 'apply-template', templateId: 'short-drama' }
  }
]

export const STUDIO_CANVAS_FLOW_SHORTCUTS: StudioCanvasEmptyShortcut[] = [
  {
    id: 'story-script',
    label: 'Story script generation',
    tone: 'cyan',
    action: { type: 'open-chat', hint: 'story-script' }
  },
  {
    id: 'character-sheet',
    label: 'Character turnaround',
    tone: 'rose',
    action: { type: 'open-chat', hint: 'character-sheet' }
  },
  {
    id: 'reference-video',
    label: 'Omni-reference video',
    tone: 'blue',
    badge: 'Pipeline',
    action: { type: 'open-chat', hint: 'reference-video' }
  },
  {
    id: 'end-frame-video',
    label: 'Last frame to video',
    tone: 'violet',
    badge: 'Pipeline',
    action: { type: 'open-chat', hint: 'end-frame-video' }
  }
]

export function resolveStudioCanvasTemplate(
  templates: StudioTemplate[],
  templateId: string
): StudioTemplate | undefined {
  return templates.find((item) => item.id === templateId)
}

const FLOW_SHORTCUT_SKILL_PATTERNS: Record<string, RegExp> = {
  'story-script': /剧本|脚本|screenplay|script_writ/i,
  'character-sheet': /角色|三视|character/i,
  'reference-video': /全能参考|参考生视频|reference/i,
  'end-frame-video': /收尾帧|首尾帧|end.?frame|edge.?video|first.?last/i
}

const FLOW_SHORTCUT_EMPTY_HINTS: Record<string, string> = {
  'story-script': 'Generate a script in the current project style, then bring it to the canvas in one click; assets and storyboards follow automatically.',
  'character-sheet': 'Generate a character turnaround in the current project style, then bring it to the canvas to continue with assets.',
  'reference-video': 'Generate video from the current project style and references, then bring it to the canvas in one click.',
  'end-frame-video': 'Generate video from a last frame in the current project style, then bring it to the canvas in one click.'
}

export function resolveFlowShortcutSkillCode(
  skills: Array<{ skillCode: string; name?: string | null; description?: string | null; capability?: string | null }>,
  hint?: string
): string | undefined {
  const pattern = hint ? FLOW_SHORTCUT_SKILL_PATTERNS[hint] : undefined
  if (!pattern) return undefined
  return skills.find((skill) =>
    pattern.test(`${skill.skillCode} ${skill.name || ''} ${skill.description || ''} ${skill.capability || ''}`)
  )?.skillCode
}

export function resolveFlowShortcutEmptyHint(
  skills: Array<{ skillCode: string; name?: string | null; description?: string | null; capability?: string | null }>,
  selectedSkillCode: string,
  fallback: string
): string {
  const skill = skills.find((item) => item.skillCode === selectedSkillCode)
  if (!skill) return fallback
  const blob = `${skill.skillCode} ${skill.name || ''} ${skill.description || ''} ${skill.capability || ''}`
  const matchedHint = Object.entries(FLOW_SHORTCUT_SKILL_PATTERNS).find(([, pattern]) => pattern.test(blob))?.[0]
  return (matchedHint && FLOW_SHORTCUT_EMPTY_HINTS[matchedHint]) || fallback
}
