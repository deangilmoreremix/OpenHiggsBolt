// Turns packages/studio/src/models.js (the source of truth) into SmartDrama's MuAPI model rows, the request
// schema the server builds payloads from, and the model picker's entries.
// Usage: node apps/smartdrama/tools/generate-muapi-catalog.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as models from '../../../packages/studio/src/models.js'
import { getVideoToolOptionDefinitions } from '../../../packages/studio/src/videoToolCapabilities.js'
import { imageModelPickerEntries, videoModelMenuEntries } from '../../../packages/studio/src/modelFamilies.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const SQL = `${root}sql/zz-muapi-catalog.sql`
const SCHEMA = `${root}aid-interface/aid-interface-main/src/main/resources/muapi/catalog.json`
const PICKER = `${root}frontend/web/components/model-picker/catalog.json`

// Models seeded by zz-muapi.sql and zz-video-muapi.sql keep their rows and hand-written requests.
const SEEDED = {
  'nano-banana-2': 'muapi-nano-banana-2',
  'nano-banana-2-edit': 'muapi-nano-banana-2-edit',
  'bytedance-seedream-v4.5': 'muapi-seedream-v4.5',
  'seedance-2-vip-image-to-video': 'muapi-seedance-2-vip-i2v',
  'kling-v2.1-master-i2v': 'muapi-kling-v2.1-master-i2v',
  'seedance-2-vip-omni-reference': 'muapi-seedance-2-vip-omni',
  'sync-lipsync': 'muapi-sync-lipsync',
  'seedvr2-image-upscale': 'muapi-seedvr2-upscale',
  'ai-video-upscaler': 'muapi-ai-video-upscaler',
  'minimax-speech-2.6-turbo': 'muapi-minimax-speech-2.6-turbo',
  'minimax-speech-2.6-hd': 'muapi-minimax-speech-2.6-hd',
}
const MUSIC = /^(suno-create-music|suno-generate-sounds|minimax-music|lyria|mmaudio)/
const LAST_FRAME = ['last_image', 'end_image_url', 'last_image_url', 'last_frame_url']
const VIDEO_FIELDS = ['video_url', 'videos_list', 'video_files', 'video_urls', 'reference_video_urls']
const AUDIO_FIELDS = ['audio_files', 'audios_list']

// Canvas image tools. A mask model changes only the white area of mask_url; an instruction model
// follows the tool's prompt (the server writes it for lighting, angle, emotion and element edits).
const MASK = ['image_edit', 'image_inpainting', 'image_outpainting']
const LAYERS = ['image_layer_decomposition']
const EDIT = {
  'qwen2-1-image-to-image': MASK,
  'nano-banana-2-edit': ['image_edit'],
  'nano-banana-pro-edit': ['image_edit'],
  'bytedance-seedream-v4.5-edit': ['image_edit'],
  'gpt-image-2-edit': ['image_edit'],
  'flux-kontext-pro-i2i': ['image_edit'],
  'bytedance-seedream-5.0-pro-layer': LAYERS,
  'seedream-5.0-flash-layerize': LAYERS,
}
const TOOL_POOLS = {
  image_edit: ['redraw', 'relight', 'touch_edit', 'emotion', 'multi_view', 'portrait_texture', 'style_apply'],
  image_inpainting: ['redraw', 'erase'],
  image_outpainting: ['expand'],
  image_layer_decomposition: ['layer_split'],
  image_upscale: ['upscale'],
}
const editsOf = (item) => (item.upscale || item.id === 'seedvr2-image-upscale' ? ['image_upscale'] : EDIT[item.endpoint || item.id] || [])

const only = (required, allowed) => required.every((name) => allowed.includes(name))
const missing = (required, allowed) => required.filter((name) => !allowed.includes(name)).join(', ')

/** Returns {mode, type} when a SmartDrama screen can supply every required input, else {reason}. */
function classify(group, model) {
  const required = model.required || []
  const inputs = model.inputs || {}
  const has = (...names) => names.some((name) => inputs[name] || model.imageField === name || model.videoField === name)
  if ((group === 'i2i' || group === 'i2v') && !has('images_list', 'image_url', 'first_frame_url')) {
    return { reason: 'takes no source picture (it works on an earlier MuAPI request)' }
  }
  const needs = (allowed) => (only(required, allowed) ? null : { reason: `requires ${missing(required, allowed)}, which no SmartDrama screen supplies` })
  if (group === 't2i') return needs(['prompt']) || { type: 'image', mode: 'text_to_image' }
  if (group === 'i2i') {
    if (/upscal/i.test(`${model.id} ${model.family}`)) return needs(['image_url', 'images_list']) || { type: 'image', mode: 'image_to_image', upscale: true }
    if (model.hasPrompt === false) return { reason: 'image tool without a prompt; SmartDrama has no screen for it' }
    return needs(['prompt', 'image_url', 'images_list']) || { type: 'image', mode: 'image_to_image' }
  }
  if (group === 't2v') {
    if (/extend/i.test(model.id) || required.includes('request_id') || !inputs.prompt) return { reason: 'continues an earlier MuAPI request; SmartDrama does not keep that id' }
    return needs(['prompt']) || { type: 'video', mode: 'text_to_video' }
  }
  if (group === 'i2v') {
    const reference = /reference|omni/i.test(model.id)
    return needs(['prompt', 'image_url', 'images_list', 'first_frame_url'])
      || { type: 'video', mode: reference ? 'reference_to_video' : 'image_to_video' }
  }
  if (group === 'v2v') {
    if (/upscal/i.test(`${model.id} ${model.family}`) && only(required, ['video_url']) && has(...VIDEO_FIELDS)) return { type: 'video', mode: 'video_enhance' }
    return { reason: 'video editing tool; SmartDrama has no screen that edits a source video' }
  }
  if (group === 'lipsync') {
    if (model.category !== 'video') return { reason: 'animates a still picture with audio; SmartDrama lip sync works on a video' }
    return needs(['video_url', 'audio_url']) || { type: 'video', mode: 'lip_sync' }
  }
  if (group === 'audio') {
    if (MUSIC.test(model.id)) return needs(['prompt', 'style', 'title', 'lyrics']) || { type: 'audio', mode: 'music' }
    if (inputs.audio_url || inputs.audios_list || required.includes('task_id')) return { reason: 'works on an existing audio file or Suno task; no SmartDrama screen for it' }
    return { reason: 'speech or voice model without entries in SmartDrama\'s voice library' }
  }
  return { reason: `${group} has no matching SmartDrama screen` }
}

const groups = {
  t2i: models.t2iModels, i2i: models.i2iModels, t2v: models.t2vModels, i2v: models.i2vModels, v2v: models.v2vModels,
  lipsync: models.lipsyncModels, recast: models.recastModels, motion: models.motionControlModels, audio: models.audioModels,
}

const listed = []
const excluded = []
const codes = new Set(Object.values(SEEDED))
/** studio variant id (per group) -> SmartDrama model code */
const codeByVariant = new Map()
for (const [group, list] of Object.entries(groups)) {
  for (const model of list) {
    const endpoint = model.endpoint || model.id
    const seeded = SEEDED[endpoint]
    if (seeded) {
      if (!codeByVariant.has(`${group}:${model.id}`)) codeByVariant.set(`${group}:${model.id}`, seeded)
      listed.push({ group, id: model.id, code: seeded, endpoint, seeded: true, type: group === 'audio' ? 'audio' : /i$/.test(group) ? 'image' : 'video' })
      continue
    }
    const verdict = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(endpoint) ? classify(group, model) : { reason: 'endpoint is not a single path segment' }
    if (verdict.reason) {
      excluded.push({ group, id: model.id, reason: verdict.reason })
      continue
    }
    let code = `muapi-${model.id}`
    if (codes.has(code)) code = `${code}-${group}`
    codes.add(code)
    codeByVariant.set(`${group}:${model.id}`, code)
    listed.push({ group, id: model.id, code, endpoint, model, ...verdict })
  }
}

function params(model) {
  const inputs = { ...(model.inputs || {}) }
  // Media fields the studios name outside `inputs`.
  if (model.imageField && !inputs[model.imageField]) inputs[model.imageField] = { type: model.imageField === 'images_list' ? 'array' : 'string' }
  if (model.videoField && !inputs[model.videoField]) inputs[model.videoField] = { type: 'string' }
  if (model.hasPrompt && !inputs.prompt) inputs.prompt = { type: 'string' }
  if (model.category === 'video') {
    inputs.video_url ||= { type: 'string' }
    inputs.audio_url ||= { type: 'string' }
  }
  const out = {}
  for (const [name, input] of Object.entries(inputs)) {
    const param = { type: input.type || 'string' }
    for (const key of ['enum', 'default', 'minValue', 'maxValue', 'step', 'maxItems', 'minItems']) {
      if (input[key] !== undefined && input[key] !== null) param[key] = input[key]
    }
    out[name] = param
  }
  return out
}

const schema = {}
for (const item of listed.filter((entry) => !entry.seeded)) {
  schema[item.code] = {
    endpoint: item.endpoint,
    type: item.type,
    mode: item.mode,
    imageField: item.model.imageField || null,
    required: item.model.required || [],
    params: params(item.model),
  }
}

const strings = (param) => (param?.enum || []).filter((value) => typeof value === 'string')
function range(param) {
  if (!param) return []
  if (param.enum) return param.enum.map(Number).filter(Number.isInteger)
  const { minValue: min, maxValue: max, step = 1 } = param
  if (!Number.isInteger(min) || !Number.isInteger(max) || !Number.isInteger(step) || step < 1) return []
  return Array.from({ length: Math.floor((max - min) / step) + 1 }, (_, index) => min + index * step)
}

function row(item) {
  const spec = schema[item.code]
  const p = spec.params
  const video = item.type === 'video'
  const ratios = strings(p.aspect_ratio)
  const sizes = strings(p.resolution).length ? strings(p.resolution) : strings(p.quality)
  const durations = range(p.duration)
  const imageField = spec.imageField || ['images_list', 'image_url', 'first_frame_url'].find((name) => p[name])
  const takesImage = item.type !== 'audio' && item.mode !== 'text_to_image' && item.mode !== 'text_to_video'
    && item.mode !== 'video_enhance' && item.mode !== 'lip_sync' && Boolean(imageField)
  const maxImages = !takesImage ? 0 : imageField === 'images_list' ? p.images_list?.maxItems || (item.mode === 'image_to_video' ? 1 : 10) : 1
  const lastFrame = video && item.mode === 'image_to_video' && LAST_FRAME.some((name) => p[name])
  const videos = VIDEO_FIELDS.some((name) => p[name])
  const audios = AUDIO_FIELDS.some((name) => p[name])
  const capability = {}
  if (ratios.length) capability.aspectRatioOptions = ratios
  if (ratios.length) capability.defaultAspectRatio = ratios.includes(p.aspect_ratio.default) ? p.aspect_ratio.default : ratios[0]
  if (sizes.length) capability.sizeOptions = sizes
  const sizeDefault = (p.resolution || p.quality)?.default
  if (sizes.length) capability.defaultSize = sizes.includes(sizeDefault) ? sizeDefault : sizes[0]
  if (durations.length) capability.durationOptions = durations
  if (durations.length) capability.defaultDurationSeconds = durations.includes(Number(p.duration.default)) ? Number(p.duration.default) : durations[0]
  if (item.type === 'image' || takesImage) {
    capability.maxReferenceImages = maxImages + (lastFrame && maxImages < 2 ? 1 : 0)
    capability.minReferenceImages = takesImage ? p[imageField]?.minItems || 1 : 0
  }
  if (video) capability.supportsAudio = ['generate_audio', 'enable_audio', 'generate_audio_switch', 'sound', 'audio'].some((name) => p[name])
  if (item.mode === 'reference_to_video') {
    capability.supportsVideoInput = videos
    if (videos) capability.maxReferenceVideos = 3
    capability.supportsReferenceAudio = audios
    if (audios) capability.maxReferenceAudios = 3
  }
  if (item.mode === 'video_enhance') Object.assign(capability, { supportsVideoInput: true, maxReferenceVideos: 1, minReferenceVideos: 1, maxReferenceImages: 0 })
  if (item.mode === 'lip_sync') Object.assign(capability, { lipSync: true, supportsVideoInput: true })
  if (item.type === 'audio') Object.assign(capability, { ttsTextRequired: true, ttsVoiceRequired: false, maxPromptCharacters: 5000 })
  if (p.prompt && item.type === 'image') capability.allowCustomWH = false
  if (editsOf(item).length) capability.editCapabilities = editsOf(item)
  return {
    code: item.code,
    endpoint: item.endpoint,
    name: `${item.model.name} (MuAPI)`.slice(0, 100),
    type: item.type,
    mode: item.upscale ? 'image_to_image' : item.mode,
    protocol: item.type === 'audio' ? 'muapi-speech' : `muapi-${item.type}`,
    capability,
    flags: {
      supports_text_input: p.prompt ? 1 : 0,
      supports_system_prompt: 0,
      supports_image_input: maxImages > 0 ? 1 : 0,
      supports_multi_image_input: maxImages > 1 ? 1 : 0,
      supports_aspect_ratio: ratios.length ? 1 : 0,
      supports_size_preset: sizes.length ? 1 : 0,
      supports_duration: durations.length ? 1 : 0,
      supports_first_frame: takesImage && video ? 1 : 0,
      supports_last_frame: lastFrame ? 1 : 0,
    },
  }
}

const quote = (value) => (value === null || value === undefined ? 'NULL' : typeof value === 'number' ? String(value) : `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`)

/** Which function pools offer a model, and under which capability. */
function pools(item) {
  const type = `f.\`model_type\`='${item.type}'`
  const codesIn = (...names) => `f.\`func_code\` IN (${names.map(quote).join(',')})`
  if (item.upscale) return [[codesIn('image_upscale'), 'image_to_image']]
  if (editsOf(item) === LAYERS) return []
  if (item.type === 'image') {
    const own = [`${type} AND f.\`generate_mode\`='${item.mode}' AND f.\`func_code\`<>'image_upscale'`, item.mode]
    // Chat drawing in the asset and storyboard editors also runs without a reference picture.
    return item.mode === 'text_to_image' ? [own, [codesIn('image_edit'), 'text_to_image']] : [own]
  }
  const canvas = (capability) => [codesIn('canvas.video.generate'), capability]
  if (item.mode === 'text_to_video') return [canvas('text_to_video')]
  if (item.mode === 'image_to_video') {
    const out = [[codesIn('main_storyboard_video_image', 'main_storyboard_video_grid'), 'image_to_video'], canvas('image_to_video')]
    if (LAST_FRAME.some((name) => schema[item.code].params[name])) out.push([codesIn('main_storyboard_video_edge'), 'start_end_to_video'])
    return out
  }
  if (item.mode === 'reference_to_video') return [[codesIn('main_storyboard_video', 'main_storyboard_video_multi_pro'), 'reference_to_video'], canvas('reference_to_video')]
  if (item.mode === 'video_enhance') return [[codesIn('video_enhance'), 'video_enhance']]
  if (item.mode === 'lip_sync') return [[codesIn('storyboard_lip_sync'), 'lip_sync']]
  return [] // music has its own screen
}

const sql = [
  '-- Generated by tools/generate-muapi-catalog.mjs from packages/studio/src/models.js. Do not edit.',
  '-- Run after zz-muapi.sql and zz-video-muapi.sql; safe to run again. Free on the SmartDrama side.',
  'SET NAMES utf8mb4;',
  '',
]
function bind(code, where, capability, preferred) {
  sql.push(`UPDATE \`aid_ai_model_func_config\` f JOIN \`aid_ai_model\` m ON m.\`model_code\`=${quote(code)}`
    + ` SET f.\`model_ids\`=JSON_ARRAY_APPEND(f.\`model_ids\`,'$',m.\`id\`) WHERE ${where} AND NOT JSON_CONTAINS(f.\`model_ids\`,CAST(m.\`id\` AS CHAR));`)
  sql.push('INSERT INTO `aid_ai_business_model_binding` (`func_code`,`model_id`,`capability_code`,`default_capability`,`sort_order`,`create_by`,`create_time`)'
    + ` SELECT f.\`func_code\`,m.\`id\`,${quote(capability)},${preferred ? 1 : 0},1000,'installation',NOW() FROM \`aid_ai_model_func_config\` f JOIN \`aid_ai_model\` m ON m.\`model_code\`=${quote(code)}`
    + ` WHERE ${where} AND NOT EXISTS (SELECT 1 FROM \`aid_ai_business_model_binding\` b WHERE b.\`func_code\`=f.\`func_code\` AND b.\`model_id\`=m.\`id\`${preferred ? '' : ` AND b.\`capability_code\`=${quote(capability)}`});`)
}

for (const item of listed.filter((entry) => !entry.seeded)) {
  const r = row(item)
  const columns = {
    model_code: r.code, real_model_code: r.endpoint, model_name: r.name, model_type: r.type, generate_mode: r.mode, protocol: r.protocol,
    capability_json: JSON.stringify(r.capability), ...r.flags, max_output_count: 1, default_output_count: 1,
    default_size_code: r.capability.defaultSize?.length <= 20 ? r.capability.defaultSize : null,
    default_aspect_ratio: r.capability.defaultAspectRatio ?? null,
    default_duration_seconds: r.capability.defaultDurationSeconds ?? null,
    cost_credits: 0, billing_multiplier: 1, billing_mode: 'FIXED', billing_version: 1, is_free: 1, priority: 50,
    status: '0', del_flag: '0', image_refine: 0, capability_inited: 1, create_by: 'installation',
  }
  const names = Object.keys(columns)
  sql.push(`INSERT INTO \`aid_ai_model\` (\`provider_id\`,${names.map((n) => `\`${n}\``).join(',')},\`create_time\`)`
    + ` SELECT (SELECT \`id\` FROM \`aid_ai_provider\` WHERE \`provider_code\`='muapi'),${names.map((n) => quote(columns[n])).join(',')},NOW() FROM DUAL`
    + ` WHERE NOT EXISTS (SELECT 1 FROM \`aid_ai_model\` WHERE \`model_code\`=${quote(r.code)});`)
  for (const [where, capability] of pools(item)) bind(r.code, where, capability, true)
}

bind('muapi-nano-banana-2', "f.`func_code`='image_edit'", 'text_to_image', true)

// Also run on installations that already hold these rows.
for (const item of listed.filter((entry) => editsOf(entry).length)) {
  const list = editsOf(item).map(quote).join(',')
  sql.push(`UPDATE \`aid_ai_model\` SET \`capability_json\`=JSON_SET(\`capability_json\`,'$.editCapabilities',JSON_ARRAY(${list}))${editsOf(item) === LAYERS ? ',\`max_output_count\`=17' : ''} WHERE \`model_code\`=${quote(item.code)};`)
  const bound = new Set()
  for (const capability of editsOf(item)) {
    for (const pool of TOOL_POOLS[capability]) {
      bind(item.code, `f.\`func_code\`=${quote(`canvas.image.${pool}`)}`, capability, !bound.has(pool))
      bound.add(pool)
    }
  }
}

// Video dubbing: the studios' HeyGen translate tool (speech translated, voice cloned, lips matched).
// Its own request is built by MuapiDubbingProviderClient; the languages are the studios' list.
const DUB = 'muapi-heygen-video-translate'
const language = getVideoToolOptionDefinitions(models.v2vModels.find((model) => model.id === 'heygen-video-translate')).find((option) => option.name === 'language' || option.key === 'language' || option.id === 'language')
const dubCapability = { muapiDubbing: true, ttsTextRequired: false, ttsVoiceRequired: false, outputModalities: ['VIDEO'], languages: language.enum, defaultLanguage: language.default }
sql.push('INSERT INTO `aid_ai_model` (`provider_id`,`model_code`,`real_model_code`,`model_name`,`model_type`,`generate_mode`,`protocol`,`capability_json`,'
  + '`supports_text_input`,`max_output_count`,`default_output_count`,`cost_credits`,`billing_multiplier`,`billing_mode`,`billing_version`,`is_free`,`priority`,`status`,`del_flag`,`capability_inited`,`create_by`,`create_time`)'
  + ` SELECT (SELECT \`id\` FROM \`aid_ai_provider\` WHERE \`provider_code\`='muapi'),${quote(DUB)},'heygen-video-translate','HeyGen Video Translate','audio','video_to_music','muapi-dubbing',${quote(JSON.stringify(dubCapability))},`
  + `0,1,1,0,1,'FIXED',1,1,50,'0','0',1,'installation',NOW() FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM \`aid_ai_model\` WHERE \`model_code\`=${quote(DUB)});`)
sql.push(`UPDATE \`aid_ai_model\` SET \`capability_json\`=${quote(JSON.stringify(dubCapability))} WHERE \`model_code\`=${quote(DUB)};`)
bind(DUB, "f.`func_code` IN ('canvas.video.soundtrack','storyboard.video.soundtrack')", 'video_to_music', true)

/** The studio's own picker entries, narrowed to the variants SmartDrama lists. */
function pickerEntries(entries, groupNames) {
  return entries.flatMap((entry) => {
    const codesOf = (id) => groupNames.map((group) => codeByVariant.get(`${group}:${id}`)).filter(Boolean)
    const ids = new Set([...(entry.variantIds || []), ...Object.values(entry.variants || {}).map((v) => v.model?.id),
      ...Object.values(entry.variantsByMode).map((v) => v.model.id), entry.defaultVariant?.model.id].filter(Boolean))
    const variants = [...ids].flatMap(codesOf)
    if (!variants.length) return []
    const variantsByMode = {}
    for (const [mode, variant] of Object.entries(entry.variantsByMode)) {
      const code = codeByVariant.get(`${mode}:${variant.model.id}`)
      if (code) variantsByMode[mode] = { model: { id: code } }
    }
    const { id, provider, provider_name: providerName } = entry.family
    return [{
      id: entry.id, name: entry.name, searchText: entry.searchText, family: { id, provider, provider_name: providerName },
      variantsByMode, defaultVariant: { model: { id: entry.defaultVariant.model.id } }, codes: [...new Set(variants)],
    }]
  })
}

const music = listed.filter((item) => item.mode === 'music').map((item) => ({
  id: item.code, name: item.model.name, description: item.model.description || '', required: item.model.required || [],
  inputs: item.model.inputs,
}))
// Which studio picker shows each model; used for pools whose models the studios do not list (lip sync, upscalers).
const kinds = Object.fromEntries(listed.filter((item) => item.type !== 'audio').map((item) => [item.code, item.type]))
const picker = { kinds, image: pickerEntries(imageModelPickerEntries, ['t2i', 'i2i']), video: pickerEntries(videoModelMenuEntries, ['t2v', 'i2v', 'v2v']), music }

const outputs = [
  [SQL, `${sql.join('\n')}\n`],
  [SCHEMA, `${JSON.stringify(schema, null, 1)}\n`],
  [PICKER, `${JSON.stringify(picker)}\n`],
]
if (process.argv.includes('--check')) {
  const stale = outputs.filter(([file, text]) => readFileSync(file, 'utf8') !== text).map(([file]) => file)
  if (stale.length) { console.error(`Out of date, run the generator:\n${stale.join('\n')}`); process.exit(1) }
} else for (const [file, text] of outputs) writeFileSync(file, text)

const count = (list, key) => list.reduce((out, item) => ({ ...out, [key(item)]: (out[key(item)] || 0) + 1 }), {})
console.log('listed', listed.length, count(listed, (i) => i.group))
console.log('excluded', excluded.length, count(excluded, (i) => i.group))
console.log(count(excluded, (i) => `${i.group}: ${i.reason}`))
