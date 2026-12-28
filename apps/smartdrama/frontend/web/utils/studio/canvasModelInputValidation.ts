import type { UserModelListItem } from '@/types/business-api'
import type { UserGenerationReference } from '@/types/generation-api'
import { resolveCapabilityRecord } from '@/utils/modelCapability'
import { canvasVideoCapabilityLabel } from './canvasGenerationModels'
import type { CanvasGenerationReferenceCandidate } from './canvasGeneration'

export class CanvasGenerationInputError extends Error {}

type Capability = Record<string, unknown>
interface ReferenceContext {
  mode: string
  sources: Capability[]
  inputs: { media: string; role: UserGenerationReference['role'] }[]
}

type ReferenceRule = (context: ReferenceContext) => string | undefined

const modeLabels: Record<string, string> = {
  image_to_video: 'First frame', last_frame_to_video: 'Last frame', image_to_image: 'Image to image', text_to_image: 'Text to image'
}

function limits(sources: Capability[], field: string): number[] {
  return sources.map(source => source[field]).filter((n): n is number =>
    typeof n === 'number' && Number.isInteger(n) && n >= 0)
}

const referenceCounts: ReferenceRule = ({ inputs, sources, mode }) => {
  const counts = { IMAGE: 0, VIDEO: 0, AUDIO: 0 }
  for (const { media } of inputs) {
    if (media === 'IMAGE' || media === 'VIDEO' || media === 'AUDIO') counts[media]++
  }
  const maximums = [
    ['maxReferenceImages', counts.IMAGE, 'Reference images', ' imgs'],
    ['maxReferenceVideos', counts.VIDEO, 'Reference video', ' videos'],
    ['maxReferenceAudios', counts.AUDIO, 'Reference audio', ' videos'],
    ['maxReferenceMaterials', counts.IMAGE + counts.VIDEO + counts.AUDIO, 'Reference assets', ' videos']
  ] as const
  for (const [field, count, label, unit] of maximums) {
    const max = Math.min(...limits(sources, field))
    if (count > max) return max === 0
      ? `In ${mode}, model doesn't support ${label}; remove it or switch`
      : `In ${mode}, model supports up to ${max} ${unit} ${label}; ${count} ${unit} selected, remove extras or switch`
  }
  const minimum = Math.max(...limits(sources, 'minReferenceImages'))
  if (counts.IMAGE < minimum) return `${mode} needs at least ${minimum} reference images, ${counts.IMAGE} selected; add or switch mode.`
}

const mediaLabels: Record<string, string> = {
  image: 'Reference images', video: 'Reference video', audio: 'Reference audio', firstframe: 'First frame image', lastframe: 'Last frame image'
}

function inputName(input: string) {
  const name = input.trim().toLowerCase().replace(/[_-]/g, '')
  if (/^start(frame|image)$/.test(name)) return 'firstframe'
  if (/^end(frame|image)$/.test(name)) return 'lastframe'
  return name.replace(/^(?:reference)?(image|video|audio)s?$/, '$1')
}

const referenceTypes: ReferenceRule = ({ inputs, sources, mode }) => {
  for (const { media, role } of inputs) {
    const frame = role === 'FIRST_FRAME' || role === 'LAST_FRAME'
    const name = inputName(frame ? role : media)
    if (!mediaLabels[name]) continue
    for (const source of sources) {
      const allowed = Array.isArray(source.allowedInputs) ? source.allowedInputs.filter((v): v is string => typeof v === 'string').map(inputName) : []
      if ((name === 'video' && source.supportsVideoInput === false)
        || (name === 'audio' && source.supportsReferenceAudio === false)
        || (allowed.length > 0 && !allowed.includes(name) && !(frame && allowed.includes('image')))) {
        return `${mode} doesn't support ${mediaLabels[name]}; remove it or switch`
      }
    }
  }
}

const referenceRules: ReferenceRule[] = [referenceCounts, referenceTypes]

/** 报价和正式提交使用同一组规则。根目录限制只属于其默认能力。 */
export function validateCanvasGenerationReferenceLimits(
  model: UserModelListItem | undefined, code: string,
  references: UserGenerationReference[], candidates: CanvasGenerationReferenceCandidate[]
) {
  if (!model) return
  const capability = resolveCapabilityRecord(model)
  const option = model.availableCapabilities?.find(item => item.code === code)
  const modeCode = option?.generateMode || code
  const scene = modeCode.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())
  const sceneRule = (capability.sceneRules as Record<string, Capability> | undefined)?.[scene]
  const defaultCode = model.capabilityCode || model.generateMode
  const sources = [!defaultCode || defaultCode === code ? capability : undefined, sceneRule, option?.presentation]
    .filter((source): source is Capability => source != null)
  const label = modeLabels[modeCode] ?? canvasVideoCapabilityLabel(modeCode, option?.label)
  const mode = !label || label === modeCode ? 'current mode' : /(模式|mode)$/i.test(label) ? label : `${label} mode`
  const media = new Map(candidates.map(item => [item.resourceId, item.mediaType]))
  const inputs = references.map(ref => ({ media: media.get(ref.resourceId) ?? '', role: ref.role }))
  for (const rule of referenceRules) {
    const message = rule({ mode, sources, inputs })
    if (message) throw new CanvasGenerationInputError(message)
  }
}

/** 普通生成模型允许无提示词时，报价与提交均保留真实的空输入。 */
export function canvasModelPromptPolicy(model: UserModelListItem | null | undefined, code?: string | null) {
  const presentation = model?.availableCapabilities?.find(option => option.code === code)?.presentation
  const acceptsText = (presentation?.supportsTextInput ?? model?.supportsTextInput) !== false
  const optional = !acceptsText || (presentation?.promptOptional ?? resolveCapabilityRecord(model).promptOptional) === true
  return { acceptsText, optional }
}
