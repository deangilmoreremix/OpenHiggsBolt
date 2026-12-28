import type { StudioNodeKind } from '@/types/studio'

export type StudioEmptyPresetId =
  | 'text-to-video'
  | 'image-to-prompt'
  | 'text-to-audio'
  | 'image-to-image'
  | 'image-hd'
  | 'image-to-video'
  | 'first-frame-to-video'
  | 'first-last-frame-to-video'
  | 'audio-image-to-video'
  | 'script-to-storyboard'
  | 'characters-to-storyboard'

export type StudioNodeEmptyNextStepAction =
  | { type: 'enter-text-rich-edit' }
  | { type: 'apply-preset'; presetId: StudioEmptyPresetId }
  | { type: 'upload-then-link-img2img' }
  | { type: 'open-storyboard-workflow' }

export interface StudioNodeEmptyNextStep {
  id: string
  label: string
  action: StudioNodeEmptyNextStepAction
}

const NEXT_STEPS: Partial<Record<StudioNodeKind, readonly StudioNodeEmptyNextStep[]>> = {
  text: [
    { id: 'write', label: 'Write my own', action: { type: 'enter-text-rich-edit' } },
    { id: 'text-video', label: 'Text to video', action: { type: 'apply-preset', presetId: 'text-to-video' } },
    { id: 'image-prompt', label: 'Image to prompt', action: { type: 'apply-preset', presetId: 'image-to-prompt' } },
    { id: 'text-audio', label: 'Text to music', action: { type: 'apply-preset', presetId: 'text-to-audio' } }
  ],
  image: [
    { id: 'image-image', label: 'Image to image', action: { type: 'upload-then-link-img2img' } },
    { id: 'image-hd', label: 'Upscale image', action: { type: 'apply-preset', presetId: 'image-hd' } }
  ],
  video: [
    { id: 'image-video', label: 'Image to video', action: { type: 'apply-preset', presetId: 'image-to-video' } },
    { id: 'first-video', label: 'First frame video', action: { type: 'apply-preset', presetId: 'first-frame-to-video' } },
    { id: 'first-last-video', label: 'First/last frame to video', action: { type: 'apply-preset', presetId: 'first-last-frame-to-video' } }
  ],
  voice: [
    { id: 'audio-video', label: 'Audio to video', action: { type: 'apply-preset', presetId: 'audio-image-to-video' } }
  ],
  storyboard_script: [
    { id: 'write-storyboard', label: 'Write my own storyboard script', action: { type: 'open-storyboard-workflow' } },
    { id: 'script-storyboard', label: 'Script to storyboard script', action: { type: 'apply-preset', presetId: 'script-to-storyboard' } },
    { id: 'characters-storyboard', label: 'Characters to storyboard script', action: { type: 'apply-preset', presetId: 'characters-to-storyboard' } }
  ]
}

export function studioNodeEmptyNextSteps(kind: StudioNodeKind): readonly StudioNodeEmptyNextStep[] {
  return NEXT_STEPS[kind] ?? []
}
