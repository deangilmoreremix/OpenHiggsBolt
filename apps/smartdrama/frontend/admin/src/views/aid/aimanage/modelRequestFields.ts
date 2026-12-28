import type { ModelParameter } from './modelDefinition';

const definitions: Record<string, [string, ModelParameter['type']]> = {
  prompt: ['Prompt', 'string'], options: ['Protocol extension parameters', 'object'], messages: ['Chat messages', 'array'],
  size: ['Output spec', 'string'], negativePrompt: ['Negative prompt', 'string'], referenceImageUrl: ['Reference image', 'string'],
  maskImageUrl: ['Mask image', 'string'], maskEncoding: ['Mask selection semantics', 'string'],
  targetWidth: ['Target width', 'integer'], targetHeight: ['Target height', 'integer'],
  sourceX: ['Original top-left X', 'integer'], sourceY: ['Original top-left Y', 'integer'],
  brightness: ['Brightness', 'number'], colorTemperature: ['Color temperature', 'integer'],
  keyLightAzimuth: ['Key light azimuth', 'number'], keyLightElevation: ['Key light elevation', 'number'],
  rimLightEnabled: ['Rim light', 'boolean'], rimLightAzimuth: ['Rim light azimuth', 'number'],
  rimLightElevation: ['Rim light elevation', 'number'],
  expectedImageCount: ['Number of images', 'integer'], imageUrl: ['First frame image', 'string'], durationSeconds: ['Output duration (s)', 'integer'],
  aspectRatio: ['Aspect ratio', 'string'], audio: ['Generate sound', 'boolean'], bgm: ['Generate background music', 'boolean'],
  audioType: ['Sound type', 'string'], voiceId: ['Video voice', 'string'], referenceAudios: ['Reference audio list', 'array'],
  referenceVideoRecordIds: ['Reference video record', 'array'], ttsText: ['Dubbing text', 'string'], voiceCode: ['Voice', 'string'],
  language: ['Language', 'string'], emotion: ['Emotion', 'string'], emotionScale: ['Emotion intensity', 'integer'],
  speechRate: ['Speed', 'integer'], loudnessRate: ['Volume', 'integer'], pitch: ['Pitch', 'integer'],
  audioFormat: ['Output audio format', 'string'], sampleRate: ['Sample rate', 'integer'], enableTimestamp: ['Timestamps', 'boolean'],
  reasoningEnabled: ['Enable thinking', 'boolean'], reasoningLevel: ['Thinking effort', 'string'],
  reasoningBudgetTokens: ['Thinking budget', 'integer'], includeReasoning: ['Return thinking', 'boolean']
};
const fields: Record<string, string[]> = {
  text: ['prompt', 'messages', 'options', 'reasoningEnabled', 'reasoningLevel', 'reasoningBudgetTokens', 'includeReasoning'],
  image: ['prompt', 'size', 'negativePrompt', 'referenceImageUrl', 'maskImageUrl', 'maskEncoding',
    'targetWidth', 'targetHeight', 'sourceX', 'sourceY', 'brightness', 'colorTemperature',
    'keyLightAzimuth', 'keyLightElevation', 'rimLightEnabled', 'rimLightAzimuth', 'rimLightElevation',
    'expectedImageCount', 'options'],
  video: ['prompt', 'imageUrl', 'durationSeconds', 'aspectRatio', 'audio', 'bgm', 'audioType', 'voiceId', 'referenceAudios', 'referenceVideoRecordIds', 'options'],
  audio: ['ttsText', 'voiceCode', 'language', 'emotion', 'emotionScale', 'speechRate', 'loudnessRate', 'pitch', 'audioFormat', 'sampleRate', 'enableTimestamp', 'options']
};

export function requestFieldOptions(modelType: string) {
  return (fields[modelType] || []).map((name) => ({ value: name, label: `${definitions[name][0]} (${name})` }));
}

export function requestFieldDefinition(name: string): ModelParameter {
  const [label, type] = definitions[name] || [name, 'string'];
  if (name === 'referenceImageUrl') return { name, label, type, widget: 'image', materialRole: 'reference_image', formats: ['png', 'jpeg', 'jpg', 'webp'] };
  if (name === 'maskImageUrl') return { name, label, type, widget: 'image', materialRole: 'mask', formats: ['png', 'jpeg', 'jpg', 'webp'],
    description: 'Selection image for region editing; the server converts it per provider protocol, no manual protocol parameters needed.' };
  if (name === 'maskEncoding') return { name, label, type, widget: 'select', choices: ['BLACK_WHITE', 'ALPHA'], defaultValue: 'BLACK_WHITE',
    description: 'Black/white or alpha selection; the server adapts the encoding.' };
  if (['targetWidth', 'targetHeight'].includes(name)) return { name, label, type, unit: 'px', minimum: 1 };
  if (['sourceX', 'sourceY'].includes(name)) return { name, label, type, unit: 'px', minimum: 0 };
  if (name === 'colorTemperature') return { name, label, type, unit: 'K' };
  if (['keyLightAzimuth', 'keyLightElevation', 'rimLightAzimuth', 'rimLightElevation'].includes(name)) return { name, label, type, unit: '°' };
  return { name, label, type, properties: type === 'object' ? [] : undefined,
    items: type === 'array' ? { name: 'item', label: 'List item', type: name === 'referenceVideoRecordIds' ? 'integer' : 'object', properties: [] } : undefined };
}
