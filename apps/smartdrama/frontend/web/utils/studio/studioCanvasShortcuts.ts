import type { StudioMode } from '@/types/studio'

/** React Flow 画布手势使用的按键，和快捷键面板共用，避免两处各写一套。 */
export const STUDIO_CANVAS_PAN_KEY = 'Space'
export const STUDIO_CANVAS_SELECTION_KEY = 'Shift'
export const STUDIO_CANVAS_ZOOM_KEY = 'Control'

export type StudioCanvasShortcutAction =
  | 'temporary-pan'
  | 'dismiss'
  | 'undo'
  | 'redo'
  | 'copy'
  | 'paste'
  | 'duplicate'
  | 'delete'
  | 'zoom-in'
  | 'zoom-out'
  | 'edge-flow'
  | 'edge-reference'
  | 'edge-sequence'

type ShortcutEvent = {
  key: string
  code: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
}

export function resolveStudioCanvasShortcut(event: ShortcutEvent): StudioCanvasShortcutAction | null {
  if (event.code === STUDIO_CANVAS_PAN_KEY) return 'temporary-pan'
  if (event.key === 'Escape') return 'dismiss'
  const command = event.ctrlKey || event.metaKey
  const key = event.key.toLowerCase()
  if (command && (key === 'z' || key === 'y')) {
    return key === 'y' || event.shiftKey ? 'redo' : 'undo'
  }
  if (command && key === 'c') return 'copy'
  if (command && key === 'v') return 'paste'
  if (command && key === 'd') return 'duplicate'
  if (event.key === 'Delete' || event.key === 'Backspace') return 'delete'
  if (event.key === '+' || event.key === '=') return 'zoom-in'
  if (event.key === '-' || event.key === '_') return 'zoom-out'
  if (event.key === '1') return 'edge-flow'
  if (event.key === '2') return 'edge-reference'
  if (event.key === '3') return 'edge-sequence'
  return null
}

export type StudioCanvasShortcutToken =
  | { kind: 'command' }
  | { kind: 'text'; text: string }
  | { kind: 'wheel' }
  | { kind: 'pinch' }
  | { kind: 'pointer' }
  | { kind: 'trackpad' }

export interface StudioCanvasShortcutItem {
  id: string
  label: string
  group: 'create' | 'zoom' | 'move' | 'other'
  chords: StudioCanvasShortcutToken[][]
  modes?: StudioMode[]
  hint?: string
  hintOrder?: number
}

const ITEMS: StudioCanvasShortcutItem[] = [
  {
    id: 'copy',
    label: 'Copy node',
    group: 'create',
    chords: [[{ kind: 'command' }, { kind: 'text', text: 'C' }]]
  },
  {
    id: 'paste',
    label: 'Paste',
    group: 'create',
    chords: [[{ kind: 'command' }, { kind: 'text', text: 'V' }]]
  },
  {
    id: 'duplicate',
    label: 'Duplicate',
    group: 'create',
    chords: [[{ kind: 'command' }, { kind: 'text', text: 'D' }]]
  },
  {
    id: 'add',
    label: 'New node',
    group: 'create',
    modes: ['free'],
    chords: [[{ kind: 'text', text: 'Double-click empty space' }]]
  },
  {
    id: 'edge-flow',
    label: 'Flow link',
    group: 'create',
    chords: [[{ kind: 'text', text: '1' }]]
  },
  {
    id: 'edge-reference',
    label: 'Reference link',
    group: 'create',
    chords: [[{ kind: 'text', text: '2' }]]
  },
  {
    id: 'edge-sequence',
    label: 'Shot order',
    group: 'create',
    chords: [[{ kind: 'text', text: '3' }]]
  },
  {
    id: 'zoom-in',
    label: 'Zoom in',
    group: 'zoom',
    hint: '+/- zoom',
    hintOrder: 6,
    chords: [[{ kind: 'text', text: '+' }]]
  },
  {
    id: 'zoom-out',
    label: 'Zoom out',
    group: 'zoom',
    chords: [[{ kind: 'text', text: '−' }]]
  },
  {
    id: 'zoom-wheel',
    label: 'Wheel zoom',
    group: 'zoom',
    hint: 'Ctrl+wheel zoom',
    hintOrder: 5,
    chords: [[{ kind: 'text', text: 'Ctrl' }, { kind: 'wheel' }]]
  },
  {
    id: 'zoom-pinch',
    label: 'Trackpad zoom',
    group: 'zoom',
    chords: [[{ kind: 'pinch' }]]
  },
  {
    id: 'temporary-pan',
    label: 'Temporary hand',
    group: 'move',
    hint: 'Space for hand tool',
    hintOrder: 2,
    chords: [[{ kind: 'text', text: 'Space' }]]
  },
  {
    id: 'middle-pan',
    label: 'Middle-button pan',
    group: 'move',
    chords: [[{ kind: 'pointer' }]]
  },
  {
    id: 'wheel-pan',
    label: 'Wheel pan vertically',
    group: 'move',
    hint: 'Wheel pan vertically',
    hintOrder: 4,
    chords: [[{ kind: 'wheel' }]]
  },
  {
    id: 'trackpad-pan',
    label: 'Trackpad swipe vertically',
    group: 'move',
    chords: [[{ kind: 'trackpad' }]]
  },
  {
    id: 'marquee',
    label: 'Box select',
    group: 'move',
    hint: 'Drag box select with pointer',
    hintOrder: 1,
    chords: [[{ kind: 'text', text: 'Drag' }]]
  },
  {
    id: 'undo',
    label: 'Revoke',
    group: 'other',
    chords: [[{ kind: 'command' }, { kind: 'text', text: 'Z' }]]
  },
  {
    id: 'redo',
    label: 'Redo',
    group: 'other',
    chords: [
      [{ kind: 'command' }, { kind: 'text', text: 'Shift' }, { kind: 'text', text: 'Z' }],
      [{ kind: 'command' }, { kind: 'text', text: 'Y' }]
    ]
  },
  {
    id: 'delete',
    label: 'Delete',
    group: 'other',
    chords: [[{ kind: 'text', text: 'Delete' }], [{ kind: 'text', text: 'Backspace' }]]
  },
  {
    id: 'append-select',
    label: 'Add to selection',
    group: 'other',
    hint: 'Shift to add to selection',
    hintOrder: 3,
    chords: [[{ kind: 'text', text: 'Shift' }]]
  },
  {
    id: 'dismiss',
    label: 'Deselect',
    group: 'other',
    chords: [[{ kind: 'text', text: 'Esc' }]]
  }
]

const GROUPS = [
  { id: 'create', title: 'Create' },
  { id: 'zoom', title: 'Scale' },
  { id: 'move', title: 'Move canvas' },
  { id: 'other', title: 'Other' }
] as const

export function studioCanvasShortcutPlatform(): 'mac' | 'win' {
  if (typeof navigator === 'undefined') return 'win'
  return /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent) ? 'mac' : 'win'
}

export function studioCanvasShortcutSections(mode: StudioMode) {
  return GROUPS.map((group) => ({
    ...group,
    items: ITEMS.filter((item) => item.group === group.id && (!item.modes || item.modes.includes(mode)))
  })).filter((group) => group.items.length > 0)
}

export function studioCanvasShortcutHints(): string[] {
  return ITEMS
    .flatMap((item) => item.hint ? [{ hint: item.hint, order: item.hintOrder ?? 0 }] : [])
    .sort((left, right) => left.order - right.order)
    .map((item) => item.hint)
}

export function studioCanvasShortcutCommandLabel(platform: 'mac' | 'win'): string {
  return platform === 'mac' ? '⌘' : 'Ctrl'
}
