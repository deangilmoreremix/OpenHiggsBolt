import type { StudioNodeData, StudioNodeKind } from '@/types/studio'
import type { StudioEmptyPresetId } from './studioNodeEmptyNextSteps'

export interface StudioEmptyPresetNode {
  role: string
  kind: StudioNodeKind
  offset: { x: number; y: number }
  data: Partial<StudioNodeData>
}

export interface StudioEmptyPreset {
  id: StudioEmptyPresetId
  anchorKind: StudioNodeKind
  anchorRole: string
  anchorPatch?: Partial<StudioNodeData>
  nodes: readonly StudioEmptyPresetNode[]
  edges: ReadonlyArray<{ sourceRole: string; targetRole: string }>
  selectRole: string
  sourceScriptRole?: string
}

const IMAGE_TO_PROMPT = 'Generate a structured English prompt from the image, covering subject, environment, lighting, camera language and style keywords.'
const SAMPLE_SCRIPT = 'In an old station on a rainy night, a young woman follows a broken melody to find her father, missing for years. The speakers suddenly come alive, and a familiar figure appears at the end of the platform.'

function sampleSourceImage(): string {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420"><defs><linearGradient id="sky" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#60708d"/><stop offset="1" stop-color="#c9a77d"/></linearGradient></defs><rect width="640" height="420" fill="url(#sky)"/><circle cx="500" cy="92" r="54" fill="#fff2c4" opacity=".8"/><path d="M0 310 135 190l92 82 96-150 112 142 92-92 113 138v110H0Z" fill="#26364d" opacity=".84"/><text x="28" y="384" fill="#fff" font-family="Arial,sans-serif" font-size="22" opacity=".88">Replaceable HD sample source</text></svg>'
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export const STUDIO_EMPTY_PRESETS: Record<StudioEmptyPresetId, StudioEmptyPreset> = {
  'text-to-video': {
    id: 'text-to-video', anchorKind: 'text', anchorRole: 'text',
    anchorPatch: { emptyNextStepConsumed: true },
    nodes: [{ role: 'video', kind: 'video', offset: { x: 370, y: 0 }, data: { title: 'Text to video', prompt: 'Generate a narratively coherent video with a steady camera from the referenced text.', status: 'empty' } }],
    edges: [{ sourceRole: 'text', targetRole: 'video' }], selectRole: 'video'
  },
  'image-to-prompt': {
    id: 'image-to-prompt', anchorKind: 'text', anchorRole: 'text',
    anchorPatch: { title: 'Image to prompt', prompt: IMAGE_TO_PROMPT, status: 'empty', mediaKind: 'text', emptyNextStepConsumed: true },
    nodes: [{ role: 'image', kind: 'image', offset: { x: -330, y: 0 }, data: { title: 'Upload reference image', imagePurpose: 'reference', status: 'empty' } }],
    edges: [{ sourceRole: 'image', targetRole: 'text' }], selectRole: 'text'
  },
  'text-to-audio': {
    id: 'text-to-audio', anchorKind: 'text', anchorRole: 'text',
    anchorPatch: { emptyNextStepConsumed: true },
    nodes: [{ role: 'audio', kind: 'voice', offset: { x: 370, y: 0 }, data: { title: 'Text to music', prompt: 'Generate audio matching the narrative mood, rhythm and atmosphere of the referenced text.', status: 'empty' } }],
    edges: [{ sourceRole: 'text', targetRole: 'audio' }], selectRole: 'audio'
  },
  'image-to-image': {
    id: 'image-to-image', anchorKind: 'image', anchorRole: 'target',
    anchorPatch: { title: 'Image to image', imagePurpose: 'generic', prompt: 'Generate a new image from the uploaded reference with a consistent subject and crisp detail.', status: 'empty', emptyNextStepConsumed: true },
    nodes: [{ role: 'source', kind: 'image', offset: { x: -330, y: 0 }, data: { title: 'Image-to-image source', imagePurpose: 'reference', status: 'empty' } }],
    edges: [{ sourceRole: 'source', targetRole: 'target' }], selectRole: 'target'
  },
  'image-hd': {
    id: 'image-hd', anchorKind: 'image', anchorRole: 'target',
    anchorPatch: { title: 'Upscale image', imagePurpose: 'hd', prompt: 'Improve image clarity while keeping the original composition and subject detail.', status: 'empty', emptyNextStepConsumed: true },
    nodes: [{ role: 'source', kind: 'image', offset: { x: -330, y: 0 }, data: { title: 'HD sample source', imagePurpose: 'reference', mediaKind: 'image', mediaUrl: sampleSourceImage(), mediaAspectRatio: 640 / 420, resultSummary: 'Default sample, upload to replace', status: 'success' } }],
    edges: [{ sourceRole: 'source', targetRole: 'target' }], selectRole: 'target'
  },
  'image-to-video': {
    id: 'image-to-video', anchorKind: 'video', anchorRole: 'video',
    anchorPatch: { title: 'Image to video', prompt: 'Generate a natural, coherent moving shot from the referenced image.', status: 'empty', emptyNextStepConsumed: true },
    nodes: [{ role: 'image', kind: 'image', offset: { x: -330, y: 0 }, data: { title: 'Video reference image', imagePurpose: 'reference', status: 'empty' } }],
    edges: [{ sourceRole: 'image', targetRole: 'video' }], selectRole: 'video'
  },
  'first-frame-to-video': {
    id: 'first-frame-to-video', anchorKind: 'video', anchorRole: 'video',
    anchorPatch: { title: 'First frame video', prompt: 'Generate a video with a consistent subject and coherent motion starting from the first frame.', status: 'empty', emptyNextStepConsumed: true },
    nodes: [{ role: 'first', kind: 'image', offset: { x: -330, y: 0 }, data: { title: 'First frame image', imagePurpose: 'storyboard', status: 'empty' } }],
    edges: [{ sourceRole: 'first', targetRole: 'video' }], selectRole: 'video'
  },
  'first-last-frame-to-video': {
    id: 'first-last-frame-to-video', anchorKind: 'video', anchorRole: 'video',
    anchorPatch: { title: 'First/last frame to video', prompt: 'Generate a natural, coherent transition video with a stable subject between the first and last frames.', generationOptions: { endFrameEnabled: true }, status: 'empty', emptyNextStepConsumed: true },
    nodes: [
      { role: 'first', kind: 'image', offset: { x: -330, y: -105 }, data: { title: 'First frame image', imagePurpose: 'storyboard', status: 'empty' } },
      { role: 'last', kind: 'image', offset: { x: -330, y: 105 }, data: { title: 'Last frame image', imagePurpose: 'storyboard', status: 'empty' } }
    ],
    edges: [{ sourceRole: 'first', targetRole: 'video' }, { sourceRole: 'last', targetRole: 'video' }], selectRole: 'video'
  },
  'audio-image-to-video': {
    id: 'audio-image-to-video', anchorKind: 'voice', anchorRole: 'audio',
    anchorPatch: { emptyNextStepConsumed: true },
    nodes: [
      { role: 'image', kind: 'image', offset: { x: 0, y: 370 }, data: { title: 'Video frame reference', imagePurpose: 'reference', status: 'empty' } },
      { role: 'video', kind: 'video', offset: { x: 370, y: 70 }, data: { title: 'Audio to video', prompt: 'Generate a synced video combining the referenced audio\'s rhythm with the image subject.', status: 'empty' } }
    ],
    edges: [{ sourceRole: 'audio', targetRole: 'video' }, { sourceRole: 'image', targetRole: 'video' }], selectRole: 'video'
  },
  'script-to-storyboard': {
    id: 'script-to-storyboard', anchorKind: 'storyboard_script', anchorRole: 'storyboard',
    anchorPatch: { title: 'Script to storyboard script', prompt: 'Break down shots from the referenced script and produce a clear, executable storyboard script.', status: 'empty', mediaKind: 'text', emptyNextStepConsumed: true },
    nodes: [{ role: 'script', kind: 'text', offset: { x: -370, y: 0 }, data: { title: 'Default script source', documentContent: SAMPLE_SCRIPT, mediaKind: 'text', status: 'success' } }],
    edges: [{ sourceRole: 'script', targetRole: 'storyboard' }], selectRole: 'storyboard', sourceScriptRole: 'script'
  },
  'characters-to-storyboard': {
    id: 'characters-to-storyboard', anchorKind: 'storyboard_script', anchorRole: 'storyboard',
    anchorPatch: { title: 'Characters to storyboard script', prompt: 'Design a plot with clear relationships and conflict around the referenced character and break it into executable storyboards.', status: 'empty', mediaKind: 'text', emptyNextStepConsumed: true },
    nodes: [
      { role: 'character-a', kind: 'image', offset: { x: -330, y: -105 }, data: { title: 'Character A', imagePurpose: 'character', status: 'empty' } },
      { role: 'character-b', kind: 'image', offset: { x: -330, y: 105 }, data: { title: 'Character B', imagePurpose: 'character', status: 'empty' } }
    ],
    edges: [{ sourceRole: 'character-a', targetRole: 'storyboard' }, { sourceRole: 'character-b', targetRole: 'storyboard' }], selectRole: 'storyboard'
  }
}
