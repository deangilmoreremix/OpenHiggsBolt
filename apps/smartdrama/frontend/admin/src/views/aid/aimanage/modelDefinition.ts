import type { ConfigValue } from './StructuredValueEditor';

export interface ModelParameter {
  name: string;
  label: string;
  type: 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array';
  widget?: string;
  description?: string;
  unit?: string;
  required?: boolean;
  defaultValue?: ConfigValue;
  minimum?: number;
  maximum?: number;
  step?: number;
  choices?: ConfigValue[];
  properties?: ModelParameter[];
  items?: ModelParameter;
  alternatives?: ModelParameter[];
  materialRole?: string;
  formats?: string[];
  minDurationSeconds?: number;
  maxDurationSeconds?: number;
  maxTotalDurationSeconds?: number;
  maxFileSizeMb?: number;
  maxFileSizeBytes?: number;
  clipDurationSeconds?: number;
}
export interface ModelRuleCondition {
  match?: 'all' | 'any';
  conditions?: ModelRuleCondition[];
  field: string;
  operator: string;
  value?: ConfigValue;
  valueField?: string;
}
export interface ModelParameterRule {
  label: string;
  match: 'all' | 'any';
  conditions: ModelRuleCondition[];
  actions: Array<{ field: string; operator: string; value?: ConfigValue; valueField?: string }>;
}
export const MATERIAL_STATISTICS = [
  ['materials.imageCount', 'Reference image count'], ['materials.videoCount', 'Reference video count'], ['materials.audioCount', 'Reference audio count'],
  ['materials.totalCount', 'Total material count'], ['materials.videoDurationSeconds', 'Total input video duration (s)'], ['materials.audioDurationSeconds', 'Total input audio duration (s)']
].map(([value, label]) => ({ value, label }));
export interface ModelProtocolBinding {
  code: string;
  protocol: string;
  upstreamModel?: string;
  apiSuffix?: string;
  apiVersion?: string;
  taskQuerySuffix?: string;
  defaultBinding: boolean;
  enabled: boolean;
  capability?: Record<string, ConfigValue>;
  presentation?: Record<string, ConfigValue>;
  fixedParameters?: Record<string, ConfigValue>;
  parameterMapping?: Record<string, ConfigValue>;
  mappings?: Array<{ source: string; target: string; type?: string }>;
  billingMode?: string;
  billingRule?: Record<string, ConfigValue>;
  costCredits?: number;
}
export interface ModelCapabilityDefinition {
  inputDescriptions?: string[];
  code: string;
  label: string;
  generateMode: string;
  enabled: boolean;
  defaultCapability: boolean;
  evidenceStatus?: string;
  sourceUrls?: string[];
  parameters: ModelParameter[];
  rules: ModelParameterRule[];
  presentation?: Record<string, ConfigValue>;
  bindings: ModelProtocolBinding[];
}

export const CAPABILITY_OPTIONS = [
  ['text', 'Text generation'], ['text_to_image', 'Text to image'], ['image_to_image', 'Image to image'],
  ['image_edit', 'Image editing'], ['image_inpainting', 'Region editing'], ['image_outpainting', 'Image outpainting'],
  ['image_layer_decomposition', 'Layer separation'],
  ['image_upscale', 'Image upscaling'], ['text_to_video', 'Text to video'],
  ['image_to_video', 'First-frame image to video'], ['start_end_to_video', 'First/last frame'], ['reference_to_video', 'Multi-reference'],
  ['last_frame_to_video', 'Last-frame image to video'],
  ['feature_video', 'Video feature reference'], ['video_edit', 'Video editing'], ['video_extend', 'Video extension'], ['video_enhance', 'Video upscaling'],
  ['video_to_video', 'Video conversion'], ['lip_sync', 'Lip sync'], ['audio', 'Speech synthesis'], ['voice_clone', 'Voice cloning'],
  ['text_to_music', 'Music from text or lyrics'], ['video_to_music', 'Soundtrack for video or image'], ['audio_stem_separation', 'Audio stem separation'], ['lyrics', 'Lyrics generation and editing'], ['audio_resource', 'Audio resources and composition plan']
].map(([value, label]) => ({ value, label }));

export const parameterPaths = (fields: ModelParameter[], prefix = ''): string[] => fields.flatMap((field) => [
  prefix + field.name, ...parameterPaths(field.properties || [], `${prefix}${field.name}.`)
]);

export function definitionErrors(definitions: ModelCapabilityDefinition[]): string[] {
  const errors: string[] = [];
  if (!definitions.length) errors.push('Add a model capability');
  const defaultCount = definitions.filter((d) => d.enabled && d.defaultCapability).length;
  if (defaultCount === 0) errors.push('Select one enabled default capability');
  if (defaultCount > 1) errors.push(`Selected ${defaultCount} default capabilities; keep only one`);
  const codes = new Set<string>();
  const checkFields = (fields: ModelParameter[], prefix: string) => {
    const names = new Set<string>();
    for (const field of fields) {
      if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(field.name) || names.has(field.name)) errors.push(`${prefix}: parameter name is invalid or duplicated`);
      names.add(field.name);
      if (field.minimum != null && field.maximum != null && field.minimum > field.maximum) errors.push(`${prefix}${field.label}: min cannot exceed max`);
      if (field.step != null && field.step <= 0) errors.push(`${prefix}${field.label}: step must be greater than zero`);
      checkFields(field.properties || [], `${prefix}${field.label} / `);
      if (field.type === 'array' && !field.items) errors.push(`${prefix}${field.label}: configure list items`);
      if (field.items) checkFields([field.items], `${prefix}${field.label} / `);
    }
  };
  for (const definition of definitions) {
    if (!/^[a-z][a-z0-9_-]{0,95}$/.test(definition.code) || codes.has(definition.code)) errors.push('Capability code is invalid or duplicated');
    codes.add(definition.code);
    if (!definition.label || !definition.generateMode) errors.push('Enter a capability name and select a capability type');
    if (definition.enabled) {
      const defaultCount = definition.bindings.filter((route) => route.enabled && route.defaultBinding).length;
      if (defaultCount === 0) errors.push(`${definition.label}: select one default protocol`);
      if (defaultCount > 1) errors.push(`${definition.label}: selected ${defaultCount} default protocols; keep one`);
    }
    if (definition.bindings.some((r) => !r.protocol || !/^[a-z][a-z0-9_-]{0,95}$/.test(r.code))) errors.push(`${definition.label}: call protocol configuration incomplete`);
    checkFields(definition.parameters, `${definition.label} / `);
    const paths = [...parameterPaths(definition.parameters), ...MATERIAL_STATISTICS.map((item) => item.value)];
    const validCondition = (condition: ModelRuleCondition, depth = 0): boolean => depth <= 8 && (condition.match
      ? Boolean(condition.conditions?.length) && condition.conditions!.every((child) => validCondition(child, depth + 1))
      : paths.includes(condition.field));
    for (const rule of definition.rules) {
      if (!rule.conditions.length || !rule.actions.length || !rule.conditions.every((condition) => validCondition(condition)) || rule.actions.some((action) => !paths.includes(action.field))) errors.push(`${definition.label}: condition rule fields incomplete`);
    }
  }
  return [...new Set(errors)];
}
