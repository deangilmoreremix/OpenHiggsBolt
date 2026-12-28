import type { StudioNodeKind } from '@/types/studio'

export type StudioMaterialNodeKind = 'official_asset' | 'style_library'

export function isStudioMaterialNodeKind(kind: StudioNodeKind): kind is StudioMaterialNodeKind {
  return kind === 'official_asset' || kind === 'style_library'
}

export interface StudioAddMenuItem {
  kind: StudioNodeKind
  label: string
}

export interface StudioAddMenuGroup {
  id: 'library'
  label: 'Library'
  description: string
  children: StudioAddMenuItem[]
}

export type StudioAddMenuEntry = StudioAddMenuItem | StudioAddMenuGroup

/** Full node inventory, including types that have dedicated creation workflows. */
export const STUDIO_ADD_MENU: StudioAddMenuEntry[] = [
  { kind: 'image', label: 'Image' },
  { kind: 'video', label: 'Video' },
  { kind: 'frame_breakdown', label: 'Shot-by-shot breakdown' },
  { kind: 'smart_edit', label: 'Edit film' },
  { kind: 'text', label: 'Text' },
  { kind: 'storyboard_script', label: 'Storyboard script' },
  { kind: 'director', label: '3D previz' },
  {
    id: 'library',
    label: 'Library',
    description: 'Styles and official assets',
    children: [
      { kind: 'style_library', label: 'Style library' },
      { kind: 'official_asset', label: 'Official assets' }
    ]
  },
  { kind: 'voice', label: 'Audio' },
  { kind: 'note', label: 'Notes' }
]

export function isStudioAddMenuGroup(entry: StudioAddMenuEntry): entry is StudioAddMenuGroup {
  return 'children' in entry
}

export const STUDIO_NODE_KIND_ORDER = STUDIO_ADD_MENU.flatMap((entry) =>
  isStudioAddMenuGroup(entry) ? entry.children.map(({ kind }) => kind) : [entry.kind]
)

export function studioShortcutLabel(action: 'paste' | 'undo', platform: 'mac' | 'win'): string {
  const key = action === 'paste' ? 'V' : 'Z'
  return platform === 'mac' ? `⌘${key}` : `Ctrl+${key}`
}

export function defaultZoneByKind(kind: StudioNodeKind): string {
  const zones: Record<StudioNodeKind, string> = {
    image: 'scene-character',
    video: 'storyboard-video',
    frame_breakdown: 'storyboard-video',
    smart_edit: 'storyboard-video',
    text: 'story-script',
    storyboard_script: 'storyboard-script',
    director: 'storyboard-script',
    style_library: 'scene-character',
    official_asset: 'scene-character',
    voice: 'dubbing',
    note: 'global-setting'
  }
  return zones[kind]
}
