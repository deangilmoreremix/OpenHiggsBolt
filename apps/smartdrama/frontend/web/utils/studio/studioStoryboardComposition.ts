import type { StudioNodeData } from '@/types/studio'

export type StudioStoryboardCompositionCategory =
  | 'narrative'
  | 'texture'
  | 'space'
  | 'setting'

export type StudioStoryboardCompositionRoute =
  | 'setting_edit'
  | 'multi_view'
  | 'nine_grid'
  | 'edit'

export interface StudioStoryboardCompositionItem {
  id: string
  label: string
  category: StudioStoryboardCompositionCategory
  showInHeader: boolean
  description: string
  promptTemplate: string
  imagePurpose: NonNullable<StudioNodeData['imagePurpose']>
  generateRoute: StudioStoryboardCompositionRoute
  subtitle?: string
  /** 设定类辅助：scene | character | prop；非设定类省略 */
  settingSubject?: 'scene' | 'character' | 'prop'
  /** 可映射时写入 generationOptions.benchPreset */
  benchPreset?: 'three_view' | 'multi_camera' | 'quad_grid'
}

export const STUDIO_STORYBOARD_COMPOSITION_CATEGORY_LABEL: Record<
  StudioStoryboardCompositionCategory,
  string
> = {
  narrative: 'Storytelling',
  texture: 'Look adjustments',
  space: 'Space and camera',
  setting: 'Reference sheet'
}

/**
 * 分镜构图功能目录（头栏子集 + Composer 双栏全量）。
 * 生成路由与 prompt 集中在此，UI 只读配置，禁止在组件内复制一份「差不多」的清单。
 */
export const STUDIO_STORYBOARD_COMPOSITIONS: readonly StudioStoryboardCompositionItem[] = [
  {
    id: 'blocking_storyboard',
    label: 'Blocking storyboard',
    category: 'narrative',
    showInHeader: false,
    description: 'Click to generate a storyboard sheet with camera and shot-size direction from this image.',
    promptTemplate:
      'From the reference image, generate a complete blocking storyboard sheet: several continuous shot panels showing camera movement, shot sizes and camera position changes, with strictly consistent character identity, costume and scene style, cinematic storyboard feel, clearly readable panel layout',
    imagePurpose: 'storyboard',
    generateRoute: 'edit',
    subtitle: 'Create a storyboard group with narrative path',
    benchPreset: 'multi_camera'
  },
  {
    id: 'storyboard',
    label: 'Storyboard',
    category: 'narrative',
    showInHeader: false,
    description: 'Click to quickly expand a storyboard of related shots.',
    promptTemplate:
      'From the reference image, generate a lightweight storyboard sheet: several related shots, consistent subject and lighting style, clear composition, suitable for story preview',
    imagePurpose: 'storyboard',
    generateRoute: 'edit',
    subtitle: 'Expand related shots',
    benchPreset: 'quad_grid'
  },
  {
    id: 'storyboard_25',
    label: '25-cell continuous storyboard',
    category: 'narrative',
    showInHeader: true,
    description: 'Click to generate about 25 angles and shot sizes as one storyboard sheet.',
    promptTemplate:
      'From the reference image, generate one continuous 5x5 storyboard sheet of about 25 panels: break down the same scene completely from wide shots to close-ups with multiple angles and shot sizes, even and clear panels, consistent subject identity and environment style, output one sheet only without splitting it',
    imagePurpose: 'storyboard',
    generateRoute: 'nine_grid',
    subtitle: 'Multi-angle, multi-size breakdown',
    benchPreset: 'multi_camera'
  },
  {
    id: 'plot_quad_grid',
    label: '4-panel plot projection',
    category: 'narrative',
    showInHeader: true,
    description: 'Click to generate a 4-beat timeline in four panels.',
    promptTemplate:
      'From the reference image, generate a four-panel story progression sheet: four continuous panels in timeline order (setup, escalation, climax, outcome), clear narrative, strong character and scene consistency, output one four-panel image only',
    imagePurpose: 'storyboard',
    generateRoute: 'nine_grid',
    subtitle: 'Four-beat timeline',
    benchPreset: 'quad_grid'
  },
  {
    id: 'frame_plus_3s',
    label: 'Projection - 3 s later',
    category: 'narrative',
    showInHeader: true,
    description: 'Click to project the moment about 3 s later.',
    promptTemplate:
      'From the reference image, infer the next moment about 3 seconds later: the action and plot continue naturally, with strictly consistent character identity, costume, scene and lighting style, as a single finished image',
    imagePurpose: 'storyboard',
    generateRoute: 'edit',
    subtitle: 'Next moment'
  },
  {
    id: 'frame_minus_5s',
    label: 'Projection - 5 s before',
    category: 'narrative',
    showInHeader: true,
    description: 'Click to project the moment about 5 s earlier.',
    promptTemplate:
      'From the reference image, infer the moment about 5 seconds earlier: a plausible lead-up to the current frame, with strictly consistent character identity, costume, scene and lighting style, as a single finished image',
    imagePurpose: 'storyboard',
    generateRoute: 'edit',
    subtitle: 'Previous moment'
  },
  {
    id: 'portrait_texture',
    label: 'Portrait retouch',
    category: 'texture',
    showInHeader: false,
    description: 'Click to enhance skin and lighting; composition and identity unchanged.',
    promptTemplate:
      'Refine the portrait quality of the reference image: enhance skin detail, lighting depth on the figure and clarity, without changing composition, pose, costume or character identity, cinematic portrait look',
    imagePurpose: 'character',
    generateRoute: 'edit',
    subtitle: 'Enhance skin and lighting'
  },
  {
    id: 'cinematic_lighting',
    label: 'Cinematic lighting fix',
    category: 'texture',
    showInHeader: true,
    description: 'Click to unify cinematic tones and light.',
    promptTemplate:
      'Apply cinematic lighting correction to the reference image: unify color tone and contrast, strengthen cinematic lighting, keep the main composition, identity details and scene structure intact',
    imagePurpose: 'generic',
    generateRoute: 'edit',
    subtitle: 'Unify tone and depth'
  },
  {
    id: 'panorama_720',
    label: '720 panorama',
    category: 'space',
    showInHeader: false,
    description: 'Click to generate a viewable 720/equirectangular panorama.',
    promptTemplate:
      'From the reference image, generate a 720-degree panorama: equirectangular projection with complete look-around spatial relationships, continuous environment without hard seams, consistent subject and mood, suitable for panoramic viewing',
    imagePurpose: 'scene',
    generateRoute: 'edit',
    subtitle: 'AI panorama'
  },
  {
    id: 'multi_camera_9',
    label: 'Multi-angle 3x3',
    category: 'space',
    showInHeader: true,
    description: 'Click to generate about 9 angles and shot sizes from this image; supports model resolution.',
    promptTemplate:
      'From the reference image, generate a multi-camera nine-panel sheet: about 9 different camera positions and shot sizes (eye level, high/low angle, close-up, wide), strictly consistent subject identity, clear even panels, output one nine-panel image only',
    imagePurpose: 'storyboard',
    generateRoute: 'multi_view',
    subtitle: 'Multi-angle images',
    benchPreset: 'multi_camera'
  },
  {
    id: 'character_face_three_view',
    label: 'Face turnaround',
    category: 'setting',
    showInHeader: true,
    description: 'Click to generate a standard multi-view face sheet.',
    promptTemplate:
      'From the reference image, generate a three-view character face sheet: standard front and side face views, strictly consistent features, hairstyle and colors, clean background, accurate proportions, suitable for locking face consistency',
    imagePurpose: 'character',
    generateRoute: 'setting_edit',
    subtitle: 'Standard face views',
    settingSubject: 'character',
    benchPreset: 'three_view'
  },
  {
    id: 'character_setting',
    label: 'Character sheet',
    category: 'setting',
    showInHeader: true,
    description: 'Click for character key art and breakdown with consistent identity.',
    promptTemplate:
      'From the reference image, generate a character design sheet: hero view plus breakdown of appearance, costume and color scheme, strictly consistent identity, features, hairstyle, costume and build, clean background, clear details',
    imagePurpose: 'character',
    generateRoute: 'setting_edit',
    subtitle: 'Key art and design breakdown',
    settingSubject: 'character'
  },
  {
    id: 'character_three_view',
    label: 'Character turnaround',
    category: 'setting',
    showInHeader: true,
    description: 'Click for full front, side and back views.',
    promptTemplate:
      'From the reference image, generate a full-body three-view character sheet: complete front, side and back views with strictly consistent identity, features, hairstyle, costume, build and colors, accurate proportions, clean background',
    imagePurpose: 'character',
    generateRoute: 'setting_edit',
    subtitle: 'Full character sheet: front, side, back',
    settingSubject: 'character',
    benchPreset: 'three_view'
  },
  {
    id: 'scene_setting',
    label: 'Scene sheet',
    category: 'setting',
    showInHeader: true,
    description: 'Click to set up environment composition, space and mood.',
    promptTemplate:
      'From the reference image, generate a scene design sheet: consistent spatial structure, era, materials, lighting and visual style, no unrelated characters added, clear composition suitable as an environment reference',
    imagePurpose: 'scene',
    generateRoute: 'setting_edit',
    subtitle: 'Environment and mood',
    settingSubject: 'scene',
    benchPreset: 'quad_grid'
  },
  {
    id: 'prop_setting',
    label: 'Prop sheet',
    category: 'setting',
    showInHeader: true,
    description: 'Click for multi-view product design of an object/prop.',
    promptTemplate:
      'From the reference image, generate a prop design sheet: strictly consistent structure, materials, proportions, functional details and wear, shown clearly from multiple views on a clean background, suitable for locking prop consistency',
    imagePurpose: 'prop',
    generateRoute: 'setting_edit',
    subtitle: 'Multi-view object design',
    settingSubject: 'prop'
  }
]

const BY_ID = new Map(STUDIO_STORYBOARD_COMPOSITIONS.map((item) => [item.id, item]))

/** 头栏展示顺序（与规格 §6.1 锁定一致，不依赖目录声明顺序） */
const HEADER_ORDER = [
  'scene_setting',
  'character_setting',
  'character_three_view',
  'character_face_three_view',
  'prop_setting',
  'multi_camera_9',
  'plot_quad_grid',
  'storyboard_25',
  'cinematic_lighting',
  'frame_plus_3s',
  'frame_minus_5s'
] as const

export function getStudioStoryboardComposition(
  id: string | undefined | null
): StudioStoryboardCompositionItem | undefined {
  if (!id) return undefined
  return BY_ID.get(id)
}

export function listStudioStoryboardCompositionHeaderItems(): StudioStoryboardCompositionItem[] {
  return HEADER_ORDER.map((id) => BY_ID.get(id)).filter(
    (item): item is StudioStoryboardCompositionItem => Boolean(item?.showInHeader)
  )
}

export function groupStudioStoryboardCompositionsByCategory(): Record<
  StudioStoryboardCompositionCategory,
  StudioStoryboardCompositionItem[]
> {
  const groups: Record<StudioStoryboardCompositionCategory, StudioStoryboardCompositionItem[]> = {
    narrative: [],
    texture: [],
    space: [],
    setting: []
  }
  for (const item of STUDIO_STORYBOARD_COMPOSITIONS) {
    groups[item.category].push(item)
  }
  return groups
}

export function buildStudioStoryboardCompositionPrompt(
  item: StudioStoryboardCompositionItem,
  userText: string
): string {
  const extra = userText.trim()
  if (!extra) return item.promptTemplate
  return `${item.promptTemplate}。补充要求：${extra}`
}

export function buildStudioStoryboardCompositionNodePatch(
  item: StudioStoryboardCompositionItem
): Partial<StudioNodeData> {
  const generationOptions = item.benchPreset
    ? { benchPreset: item.benchPreset }
    : undefined
  return {
    storyboardCompositionId: item.id,
    imagePurpose: item.imagePurpose,
    ...(generationOptions ? { generationOptions } : {})
  }
}

/**
 * 头栏选功能后写入派生节点的字段。
 * 必须 status=empty：deriveImageNode 默认 queued 会被节点卡当成「生成中」。
 */
export function buildStudioStoryboardCompositionDerivedUpdate(
  item: StudioStoryboardCompositionItem
): Partial<StudioNodeData> {
  return {
    ...buildStudioStoryboardCompositionNodePatch(item),
    prompt: '',
    status: 'empty',
    resultSummary: undefined,
    errorMessage: undefined
  }
}

export function resolveStudioStoryboardCompositionReferenceUrl(
  node: Pick<StudioNodeData, 'mediaUrl' | 'composerRefs'>
): string {
  const fromMedia = String(node.mediaUrl || '').trim()
  if (fromMedia) return fromMedia
  for (const ref of node.composerRefs ?? []) {
    const url = String(ref.previewUrl || '').trim()
    if (url) return url
  }
  return ''
}
