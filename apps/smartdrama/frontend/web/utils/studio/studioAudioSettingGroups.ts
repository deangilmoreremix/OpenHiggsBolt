import type { AudioClientContract, AudioSchema } from '@/types/audio-model'
import { audioFieldContract, audioGet, audioSchema, audioSchemaType, isImplicitAudioField } from '@/utils/audioModelContract'
import type { ParameterConstraint } from '@/utils/modelParameterConstraints'

/** 接口没给可读标题时的中文名。有标题时以接口标题为准，这里不覆盖。 */
const LABELS: Record<string, string> = {
  prompt: 'Music description', text_prompt: 'Audio description', description: 'Music description', lyrics: 'Lyrics',
  language_code: 'Language', audio_config: 'Audio output', audio_setting: 'Audio output',
  sample_rate: 'Sample rate', audio_sample_rate: 'Sample rate', format: 'Output format', output_format: 'Output format', bitrate: 'Bitrate',
  music_length_ms: 'Music duration', duration: 'Duration', n: 'Result count', variants_num: 'Version count',
  gender: 'Vocal gender', vocal_gender: 'Vocal gender', voice_id: 'Voice', vocal_id: 'Singing voice',
  references: 'Reference assets', audio_url: 'Reference audio', image_url: 'Reference image', videos: 'Music video', video: 'Music video', video_url: 'Music video',
  reference_id: 'Style reference audio', melody_id: 'Melody reference', instrumental_id: 'Accompaniment reference', upload_audio_id: 'Edit original audio',
  image_id: 'Music image', video_id: 'Music video', song_id: 'My past songs', url: 'Audio to process',
  text: 'Voice-over text', inputs: 'Voice-over segments', messages: 'Streaming messages', queryParameters: 'Output settings',
  stream: 'Stream response', mode: 'Mode', styles: 'Music style', force_instrumental: 'Instrumental', is_instrumental: 'Instrumental',
  lyrics_optimizer: 'Lyrics optimization', stems: 'Also output stems', ducking: 'Duck music under vocals', preserve_speech: 'Keep video vocals',
  add_sfx: 'Add sound effects', separate_tracks: 'Separate tracks', use_audio_as_reference: 'Original video audio',
  composition_plan: 'Structured composition plan', chunks: 'Music sections', generate_type: 'Track type',
  extend_at: 'Continue from (ms)', extend_type: 'Continuation mode', edit_start: 'Edit start (ms)', edit_end: 'Edit end (ms)',
  generate_start: 'Generation start (ms)', generate_end: 'Generation end (ms)', watermark: 'Watermark', aigc_watermark: 'AI watermark',
  close_socket: 'End stream', close_context: 'End context', voices: 'Register voice', settings: 'Voice-over settings',
  segments: 'Music timeline', start: 'Start time (s)', label: 'Section label',
  enable_subtitle: 'Subtitle', enable: 'Enable', speech_rate: 'Speech rate', loudness_rate: 'Loudness', pitch: 'Pitch', pitch_rate: 'Pitch', emotion: 'Mood',
  speed: 'Speech rate', vol: 'Volume', channel: 'Channel', speaker: 'Speaker'
}

const SUMMARY = ['language_code', 'audio_sample_rate', 'sample_rate', 'format', 'output_format', 'duration', 'music_length_ms']
const RANK: Record<string, number> = {
  language_code: 0, voice_id: 1, vocal_id: 1, audio_sample_rate: 2, sample_rate: 2,
  format: 3, output_format: 3, bitrate: 4, duration: 5, music_length_ms: 5, lyrics: 6
}

export interface AudioSettingOption { value: unknown; label: string }

export interface AudioSettingGroup {
  path: string
  title: string
  required: boolean
  kind: 'segments' | 'switch' | 'number' | 'text' | 'menu' | 'slider' | 'list' | 'field'
  value: unknown
  schema: AudioSchema
  options?: AudioSettingOption[]
  minimum?: number
  maximum?: number
}

const SLIDER_FIELDS = new Set(['speech_rate', 'loudness_rate', 'speed', 'vol', 'pitch', 'pitch_rate'])
const SLIDER_FALLBACK: Record<string, { min: number; max: number }> = {
  speech_rate: { min: -50, max: 100 }, loudness_rate: { min: -50, max: 100 }, speed: { min: -50, max: 100 }, vol: { min: -50, max: 100 },
  pitch: { min: -12, max: 12 }, pitch_rate: { min: -12, max: 12 }
}

function sliderBounds(name: string, schema: AudioSchema) {
  if (!SLIDER_FIELDS.has(name)) return null
  const fallback = SLIDER_FALLBACK[name]
  const min = schema.minimum ?? fallback?.min
  const max = schema.maximum ?? fallback?.max
  if (min == null || max == null || min >= max) return null
  return { min, max }
}

function hasVisibleControl(contract: AudioClientContract, schema: AudioSchema, path: string, required: boolean, depth: number): boolean {
  if (depth > 12 || path === contract.promptPath || contract.managedFields.includes(path)) return false
  const resolved = audioSchema(schema, contract.schema)
  const name = path.split('.').filter(part => !/^\d+$/.test(part)).at(-1) ?? ''
  if (name && (isImplicitAudioField(name, required) || name.endsWith('_data') || name.endsWith('_base64'))) return false
  if (audioFieldContract(contract, path)) return false
  if (audioSchemaType(resolved) === 'object' && resolved.properties) {
    return Object.entries(resolved.properties).some(([key, child]) => hasVisibleControl(contract, child, `${path}.${key}`, resolved.required?.includes(key) ?? false, depth + 1))
  }
  if (audioSchemaType(resolved) === 'array') return hasVisibleControl(contract, resolved.items ?? {}, `${path}.0`, true, depth + 1)
  return true
}

const machineName = (value: string) => /^[A-Za-z0-9_.]+$/.test(value)

export function audioSettingLabel(name: string, schema?: AudioSchema) {
  const title = schema?.title?.trim()
  if (title && !machineName(title)) return title
  return LABELS[name] ?? title ?? name
}

function choiceLabel(contract: AudioClientContract, name: string, item: unknown) {
  const custom = contract.choiceLabels?.[name]?.[String(item)]
  if (custom) return custom
  if ((name === 'sample_rate' || name === 'audio_sample_rate') && typeof item === 'number' && item >= 1000 && item % 100 === 0) {
    const khz = item / 1000
    return `${Number.isInteger(khz) ? khz : Math.round(khz * 10) / 10}k`
  }
  return String(item)
}

function pushGroup(
  groups: AudioSettingGroup[],
  contract: AudioClientContract,
  schema: AudioSchema,
  path: string,
  required: boolean,
  current: unknown
) {
  const name = path.split('.').at(-1) ?? path
  const label = audioSettingLabel(name, schema)
  const title = ['采样率', 'Sample rate'].includes(String(label)) && !schema.enum?.length && !contract.sharedChoices[name]?.length ? 'Sample rate (Hz)' : label
  const file = audioFieldContract(contract, path)
  if (file || isImplicitAudioField(name, required)) return
  if (schema.oneOf?.length || schema.anyOf?.length || name === 'segments' && audioSchemaType(schema) === 'string') {
    groups.push({ path, title, required, kind: 'field', value: current, schema })
    return
  }
  const type = audioSchemaType(schema)
  if (type === 'array') {
    if (!hasVisibleControl(contract, schema.items ?? {}, `${path}.0`, true, 0)) return
    groups.push({ path, title, required, kind: 'list', value: current, schema })
    return
  }
  const bounds = type === 'number' || type === 'integer' ? sliderBounds(name, schema) : null
  if (bounds) {
    groups.push({ path, title, required, kind: 'slider', value: current, schema, minimum: bounds.min, maximum: bounds.max })
    return
  }
  const choices = schema.enum ?? contract.sharedChoices[name]
  if (choices?.length && choices.length <= 8) {
    groups.push({
      path, title, required, kind: 'segments', value: current, schema,
      options: choices.map(item => ({ value: item, label: choiceLabel(contract, name, item) }))
    })
    return
  }
  if (choices?.length) {
    groups.push({
      path, title, required, kind: 'menu', value: current, schema,
      options: choices.map(item => ({ value: item, label: choiceLabel(contract, name, item) }))
    })
    return
  }
  groups.push({
    path, title, required,
    kind: type === 'boolean' ? 'switch' : type === 'number' || type === 'integer' ? 'number' : 'text',
    value: current, schema
  })
}

function visit(
  groups: AudioSettingGroup[],
  contract: AudioClientContract,
  value: Record<string, unknown>,
  constraints: Map<string, ParameterConstraint>,
  raw: AudioSchema,
  path: string,
  required: boolean,
  depth: number
) {
  if (depth > 12 || !path || path === contract.promptPath || contract.managedFields.includes(path)) return
  const name = path.split('.').at(-1) ?? path
  if (name.endsWith('_data') || name.endsWith('_base64') || audioFieldContract(contract, path)) return
  const current = audioGet(value, path)
  const constraint = constraints.get(`options.${path}`)
  if (constraint?.forbidden && current == null) return
  required ||= constraint?.required === true
  if (isImplicitAudioField(name, required)) return
  const base = audioSchema(raw, contract.schema)
  const schema = constraint?.choices
    ? { ...base, enum: constraint.choices.filter(option => !base.enum || base.enum.includes(option)) }
    : base
  if (audioSchemaType(schema) === 'object' && schema.properties && !schema.oneOf?.length && !schema.anyOf?.length && !audioFieldContract(contract, path)) {
    for (const [key, child] of Object.entries(schema.properties)) {
      visit(groups, contract, value, constraints, child, `${path}.${key}`, schema.required?.includes(key) ?? false, depth + 1)
    }
    return
  }
  pushGroup(groups, contract, schema, path, required, current)
}

function sortGroups(groups: AudioSettingGroup[]) {
  return groups
    .map((group, index) => ({ group, index }))
    .sort((left, right) => {
      const rank = (group: AudioSettingGroup) => RANK[group.path.split('.').at(-1) ?? ''] ?? (group.kind === 'segments' || group.kind === 'switch' ? 20 : 40)
      return rank(left.group) - rank(right.group) || left.index - right.index
    })
    .map(item => item.group)
}

/** 把当前能力的协议展开成一组设置。容器对象本身不是设置项。 */
export function projectAudioSettingGroups(
  contract: AudioClientContract,
  value: Record<string, unknown>,
  constraints: Map<string, ParameterConstraint>
) {
  const groups: AudioSettingGroup[] = []
  const root = audioSchema(contract.schema, contract.schema)
  for (const [key, child] of Object.entries(root.properties ?? {})) {
    visit(groups, contract, value, constraints, child, key, root.required?.includes(key) ?? false, 0)
  }
  return sortGroups(groups)
}

/** 数组里的一项继续用同一套设置，不再套一层表单框。 */
export function projectAudioSettingSlice(
  contract: AudioClientContract,
  value: Record<string, unknown>,
  schema: AudioSchema,
  path: string,
  constraints: Map<string, ParameterConstraint>
) {
  const groups: AudioSettingGroup[] = []
  visit(groups, contract, value, constraints, schema, path, true, 0)
  return sortGroups(groups)
}

export function studioAudioSettingChipLabel(contract: AudioClientContract, groups: AudioSettingGroup[]) {
  const parts: string[] = []
  for (const name of SUMMARY) {
    const group = groups.find(item => item.path.split('.').at(-1) === name && item.value != null && item.value !== '')
    if (!group) continue
    const matched = group.options?.find(option => option.value === group.value)?.label
    parts.push(matched ?? (name === 'duration' && typeof group.value === 'number' ? `${group.value} s`
      : name === 'music_length_ms' && typeof group.value === 'number' && group.value % 1000 === 0 ? `${group.value / 1000} s`
        : choiceLabel(contract, name, group.value)))
    if (parts.length === 4) break
  }
  return parts.length ? parts.join(' · ') : 'Audio settings'
}
