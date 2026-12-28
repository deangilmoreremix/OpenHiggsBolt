import type {
  StudioCanvasNode,
  StudioStoryboardAssetKind,
  StudioStoryboardAssetRef,
  StudioStoryboardDialogueItem,
  StudioStoryboardTableRow
} from '@/types/studio'

export const STUDIO_STORYBOARD_ROW_COLORS = ['', '#10251f', '#252014', '#132432', '#231b2d', '#25272b'] as const

let fallbackId = 0

function localId(prefix: string): string {
  const randomId = globalThis.crypto?.randomUUID?.()
  if (randomId) return `${prefix}-${randomId}`
  fallbackId += 1
  return `${prefix}-${Date.now()}-${fallbackId}`
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function duration(value: unknown): number {
  const next = Number(value)
  if (!Number.isFinite(next)) return 5
  return Math.min(10, Math.max(3, Math.round(next)))
}

export function createStudioStoryboardRow(index: number): StudioStoryboardTableRow {
  return {
    id: localId('shot'),
    shot: `Shot ${index}`,
    duration: 5,
    description: '',
    shotSize: '',
    lighting: '',
    dialogue: [],
    soundEffect: '',
    cameraMovement: '',
    finalPrompt: '',
    motionPrompt: ''
  }
}

function normalizeDialogue(value: unknown): StudioStoryboardDialogueItem[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item, index) => {
    if (!item || typeof item !== 'object') return []
    const source = item as Partial<StudioStoryboardDialogueItem>
    const kind = source.kind === 'narration' ? 'narration' : 'dialogue'
    return [{
      id: text(source.id) || `line-${index + 1}`,
      kind,
      speaker: kind === 'dialogue' ? text(source.speaker) : undefined,
      content: text(source.content)
    }]
  })
}

export function normalizeStudioStoryboardRows(value: unknown): StudioStoryboardTableRow[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item, index) => {
    if (!item || typeof item !== 'object') return []
    const source = item as Partial<StudioStoryboardTableRow> & { title?: unknown }
    return [{
      id: text(source.id) || `shot-${index + 1}`,
      shot: text(source.shot) || `Shot ${index + 1}`,
      duration: duration(source.duration),
      description: text(source.description) || text(source.title),
      shotSize: text(source.shotSize),
      lighting: text(source.lighting),
      dialogue: normalizeDialogue(source.dialogue),
      soundEffect: text(source.soundEffect),
      cameraMovement: text(source.cameraMovement),
      finalPrompt: text(source.finalPrompt),
      motionPrompt: text(source.motionPrompt),
      rowColor: STUDIO_STORYBOARD_ROW_COLORS.includes(source.rowColor as typeof STUDIO_STORYBOARD_ROW_COLORS[number])
        ? source.rowColor
        : undefined
    }]
  })
}

export function studioStoryboardRowsFromNode(node: StudioCanvasNode): StudioStoryboardTableRow[] {
  const stored = normalizeStudioStoryboardRows(node.data.storyboardRows)
  if (stored.length) return stored
  const localText = node.data.resultSummary || (node.data.status === 'success' ? node.data.prompt : '')
  const paragraphs = String(localText || '').split(/\r?\n+/).map((line) => line.trim()).filter(Boolean)
  if (paragraphs.length) {
    return paragraphs.map((description, index) => ({
      ...createStudioStoryboardRow(index + 1),
      description
    }))
  }
  return [createStudioStoryboardRow(1)]
}

export function normalizeStudioStoryboardAssets(
  value: unknown,
  availableNodeIds?: ReadonlySet<string>
): StudioStoryboardAssetRef[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const order: Record<StudioStoryboardAssetKind, number> = { scene: 0, character: 1, prop: 2 }
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const source = item as Partial<StudioStoryboardAssetRef>
    if (source.kind !== 'scene' && source.kind !== 'character' && source.kind !== 'prop') return []
    const nodeId = text(source.nodeId)
    const imageUrl = text(source.imageUrl)
    if (!nodeId || !imageUrl || seen.has(source.kind)) return []
    if (availableNodeIds && !availableNodeIds.has(nodeId)) return []
    seen.add(source.kind)
    return [{ kind: source.kind, nodeId, title: text(source.title) || 'Untitled image', imageUrl }]
  }).sort((left, right) => order[left.kind] - order[right.kind])
}

function dialogueText(items: StudioStoryboardDialogueItem[]): string {
  return items
    .filter((item) => item.content.trim())
    .map((item) => item.kind === 'narration'
      ? `Narration: ${item.content.trim()}`
      : `${item.speaker?.trim() || 'No character bound'}: ${item.content.trim()}`)
    .join('; ')
}

export function composeBalancedStoryboardPrompt(row: StudioStoryboardTableRow): Pick<StudioStoryboardTableRow, 'finalPrompt' | 'motionPrompt'> {
  const dialogue = dialogueText(row.dialogue)
  const visual = [
    `${row.shot}, ${row.duration}s`,
    row.shotSize && `Shot size: ${row.shotSize}`,
    row.description && `Visual: ${row.description}`,
    row.lighting && `Lighting and mood: ${row.lighting}`,
    dialogue && `Dialogue and narration: ${dialogue}`,
    row.soundEffect && `SFX: ${row.soundEffect}`
  ].filter(Boolean).join('. ')
  const motion = [
    `${row.duration}s continuous shot`,
    row.cameraMovement && `Camera: ${row.cameraMovement}`,
    row.description && `Keep action and visuals: ${row.description}`,
    dialogue && `Match performance rhythm: ${dialogue}`,
    row.soundEffect && `Sound rhythm: ${row.soundEffect}`
  ].filter(Boolean).join('. ')
  return { finalPrompt: visual, motionPrompt: motion }
}

const PROMPT_SOURCE_FIELDS: ReadonlySet<keyof StudioStoryboardTableRow> = new Set([
  'duration',
  'description',
  'shotSize',
  'lighting',
  'dialogue',
  'soundEffect',
  'cameraMovement'
])

export function patchStudioStoryboardRow(
  row: StudioStoryboardTableRow,
  patch: Partial<StudioStoryboardTableRow>
): StudioStoryboardTableRow {
  const sourceChanged = Object.keys(patch).some((key) => PROMPT_SOURCE_FIELDS.has(key as keyof StudioStoryboardTableRow))
  return sourceChanged
    ? { ...row, ...patch, finalPrompt: '', motionPrompt: '' }
    : { ...row, ...patch }
}

export function storyboardRowsToPrompt(rows: StudioStoryboardTableRow[]): string {
  return rows.map((row, index) => {
    const dialogue = dialogueText(row.dialogue)
    const details = [
      `${index + 1}. ${row.shot} (${row.duration}s)`,
      row.description && `Visual: ${row.description}`,
      row.shotSize && `Shot size: ${row.shotSize}`,
      row.lighting && `Lighting: ${row.lighting}`,
      dialogue && `Dialogue and narration: ${dialogue}`,
      row.soundEffect && `SFX: ${row.soundEffect}`,
      row.cameraMovement && `Camera: ${row.cameraMovement}`,
      row.finalPrompt && `Storyboard prompt: ${row.finalPrompt}`,
      row.motionPrompt && `Video motion prompt: ${row.motionPrompt}`
    ].filter(Boolean)
    return details.join('\n')
  }).join('\n\n')
}

export interface StudioStoryboardProgress {
  confirmedShots: number
  assetCount: number
  promptCount: number
  totalShots: number
  complete: boolean
}

export function studioStoryboardProgress(
  rows: StudioStoryboardTableRow[],
  assets: StudioStoryboardAssetRef[]
): StudioStoryboardProgress {
  const totalShots = rows.length
  const confirmedShots = rows.filter((row) => row.description.trim()).length
  const promptCount = rows.filter((row) => row.finalPrompt.trim() && row.motionPrompt.trim()).length
  return {
    confirmedShots,
    assetCount: new Set(assets.map((asset) => asset.kind)).size,
    promptCount,
    totalShots,
    complete: totalShots > 0 && promptCount === totalShots
  }
}

export function buildStoryboardSynthesisInstruction(
  rows: StudioStoryboardTableRow[],
  assets: StudioStoryboardAssetRef[]
): string {
  const input = rows.map((row) => ({
    id: row.id,
    shot: row.shot,
    duration: row.duration,
    description: row.description,
    shotSize: row.shotSize,
    lighting: row.lighting,
    dialogue: row.dialogue,
    soundEffect: row.soundEffect,
    cameraMovement: row.cameraMovement
  }))
  return [
    'For the storyboard shots below, write professional prompts in English that can be used directly for storyboard image and video motion generation.',
    'Output only a JSON object, with no Markdown, explanation or extra fields; the top-level format must be {"shots":[...]}.',
    'Each shots item must be {"id":"original shot id","finalPrompt":"storyboard image prompt","motionPrompt":"video motion prompt"}.',
    `Available assets: ${JSON.stringify(assets.map((asset) => ({ kind: asset.kind, title: asset.title })))}`,
    `Shots: ${JSON.stringify(input)}`
  ].join('\n')
}

function jsonPayload(raw: string): unknown {
  const trimmed = raw.trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]?.trim()
  const candidate = fenced || trimmed
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('Model returned no shot object')
  try {
    return JSON.parse(candidate.slice(start, end + 1))
  } catch {
    throw new Error('Invalid model response')
  }
}

export function applyStoryboardSynthesisResult(
  rows: StudioStoryboardTableRow[],
  raw: string
): StudioStoryboardTableRow[] {
  const value = jsonPayload(raw)
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid model response')
  const root = value as Record<string, unknown>
  if (Object.keys(root).length !== 1 || !Array.isArray(root.shots)) throw new Error('Invalid model response')
  const shots = root.shots
  if (shots.length !== rows.length) throw new Error('Model returned too few shots')
  const expectedIds = new Set(rows.map((row) => row.id))
  const byId = new Map<string, Pick<StudioStoryboardTableRow, 'finalPrompt' | 'motionPrompt'>>()
  shots.forEach((item) => {
    if (!item || typeof item !== 'object') throw new Error('Invalid model response')
    const source = item as Record<string, unknown>
    if (Object.keys(source).length !== 3) throw new Error('Invalid model response')
    const id = text(source.id)
    const finalPrompt = text(source.finalPrompt)
    const motionPrompt = text(source.motionPrompt)
    if (!expectedIds.has(id) || byId.has(id) || !finalPrompt || !motionPrompt) {
      throw new Error('Model returned incomplete shots')
    }
    byId.set(id, { finalPrompt, motionPrompt })
  })
  if (byId.size !== rows.length) {
    throw new Error('Model returned too few shots')
  }
  return rows.map((row) => ({ ...row, ...byId.get(row.id)! }))
}
