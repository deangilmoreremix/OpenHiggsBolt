import React from 'react';
import { Alert, Checkbox, Collapse, Divider, Form, Input, Select, Space, Switch } from 'antd';
import CapabilityEditor from './CapabilityEditor';
import StructuredValueEditor, { type ConfigValue } from './StructuredValueEditor';
import { buildCapabilityJsonObject, parseCapabilityJsonToModel } from './helpers';
import type { Model } from './types';
import type { ModelCapabilityDefinition, ModelProtocolBinding } from './modelDefinition';
import { mediaCapabilityErrors, retainUneditedInvalidMediaFields } from './mediaCapabilityValidation';

/** 保留已有中文素材约束控件，配置归属于当前能力的调用渠道。 */
export default function ModelRouteCapabilityEditor({ definition, route, modelType, onChange }: {
  definition: ModelCapabilityDefinition;
  route: ModelProtocolBinding;
  modelType: string;
  onChange: (patch: Partial<ModelProtocolBinding>) => void;
}) {
  const form = { ...definition.presentation, ...route.presentation, modelType,
    generateMode: definition.generateMode, protocol: route.protocol } as Model;
  const cap = parseCapabilityJsonToModel(JSON.stringify(route.capability || {}));
  const mediaErrors = mediaCapabilityErrors(route.capability);
  // 常用控件只修改明确编辑的字段，避免对整份能力 JSON 做无关的默认值归一化。
  const patchCapability = (patch: Record<string, ConfigValue>) => { if (!cap.parseError) onChange({ capability: { ...route.capability, ...patch } }); };
  const targetResolutions = Array.isArray(route.capability?.targetResolutionOptions)
    ? route.capability.targetResolutionOptions.filter((value): value is string => typeof value === 'string') : null;
  const selectedSizes = targetResolutions || cap.sizeOptions;
  const sizes = targetResolutions || Array.from(new Set(['480P', '720P', '1080P', '2K', '4K', ...cap.sizeOptions]));
  const customResolution = !targetResolutions && cap.allowCustomWH === true && cap.sizeOptions.length === 0;
  const durations = Array.from(new Set([5, 10, 15, ...cap.durationOptions].map(Number)))
    .filter(Number.isFinite).sort((a, b) => a - b);
  return <>
    {route.protocol === 'gemini-omni-interactions-video' && <section aria-label="Interactions call channel">
      <Alert type="info" showIcon message="Official capability and current channel are configured separately" description="The full official capability is kept in the model definition. This only declares tasks and transfer formats confirmed open on the current channel; other Gemini models are not changed." style={{ marginBottom: 16 }} />
      <Form.Item label="response_format format" required>
        <Select aria-label="Interactions response format" value={route.capability?.interactionsResponseFormat as string}
          options={[{ value: 'array', label: 'Cloud native list' }, { value: 'object', label: 'Compatible channel object' }]}
          onChange={(value) => patchCapability({ interactionsResponseFormat: value })} />
      </Form.Item>
      <Form.Item label="Tasks open on the current channel" required>
        <Select mode="multiple" aria-label="Interactions open tasks" value={route.capability?.interactionsTasks as string[]}
          options={['text_to_video', 'image_to_video', 'reference_to_video', 'edit', 'extend', 'upscale'].map((value) => ({ value, label: value }))}
          onChange={(value) => patchCapability({ interactionsTasks: value })} />
      </Form.Item>
      <Form.Item label="Video delivery method" required><Select aria-label="Interactions video delivery method"
        value={route.capability?.interactionsDelivery as string} options={[{ value: 'uri', label: 'Resource URL' }, { value: 'inline', label: 'Inline bytes' }]}
        onChange={(value) => patchCapability({ interactionsDelivery: value })} /></Form.Item>
      {route.capability?.interactionsResponseFormat === 'array' && route.capability?.interactionsDelivery === 'uri' &&
        <Form.Item label="Cloud output GCS path" required extra="Enter an authorized output bucket path. Reads use a Google Bearer credential; keys are not forwarded to ordinary resource URLs.">
          <Input aria-label="Interactions Cloud output GCS path" value={route.capability?.interactionsOutputGcsUri as string}
            onChange={(event) => patchCapability({ interactionsOutputGcsUri: event.target.value })} />
        </Form.Item>}
      <Space wrap>
        <label>Background async and history storage <Switch aria-label="Interactions background async and history storage" checked={route.capability?.interactionsBackground === true}
          onChange={(value) => patchCapability({ interactionsBackground: value })} /></label>
        <label>Channel supports idempotency header <Switch aria-label="Interactions idempotency header" checked={route.capability?.interactionsIdempotency === true}
          onChange={(value) => patchCapability({ interactionsIdempotency: value })} /></label>
      </Space>
    </section>}
    {modelType === 'audio' && typeof route.capability?.officialAudioOperation === 'string' && <section aria-label="Official audio resource authorization">
      <Alert showIcon type="info" message="Personal assets in shared upstream accounts are validated by user ownership. The resources below are selectable by end users only after being explicitly opened; admin resource management is still permission-controlled." style={{ marginBottom: 16 }} />
      {[
        ['officialSharedVoiceIds', 'ElevenLabs shared voice IDs'],
        ['officialSharedDictionaryIds', 'ElevenLabs shared pronunciation dictionary IDs'],
        ['officialSharedVocalIds', 'Mureka shared reference voice IDs'],
        ['officialSharedSeedSpeakerIds', 'Seed shared speaker IDs'],
        ['officialSharedSeedFileIds', 'Seed Audio 1.5 shared voice file IDs']
      ].filter(([field]) => route.protocol === 'elevenlabs-audio' ? field.includes('Voice') || field.includes('Dictionary')
        : route.protocol === 'mureka-audio' ? field.includes('Vocal')
        : route.protocol === 'seed-audio' ? field === 'officialSharedSeedSpeakerIds'
        : route.protocol === 'seed-ark-audio' && route.capability?.officialAudioOperation?.toString().endsWith('_reference')
          && field.includes('Seed'))
        .map(([field, label]) => <Form.Item key={field} label={label} extra="Enter resource identifiers verified on the current upstream account and allowed for site users.">
          <Select mode="tags" aria-label={label} value={Array.isArray(route.capability?.[field]) ? route.capability[field] as string[] : []}
            onChange={(values) => patchCapability({ [field]: Array.from(new Set(values.map((value) => value.trim()).filter(Boolean))) })} />
        </Form.Item>)}
    </section>}
    {mediaErrors.length > 0 && <Alert type="error" showIcon role="alert" message="Media capability fields need correction"
      description={<ul>{mediaErrors.map((error) => <li key={`${error.field}-${error.message}`}>
        <code>{error.field}</code>: {error.message}
      </li>)}</ul>} />}
    {(modelType === 'video' || modelType === 'image') && <section className="model-capability-quick" aria-label="Common capability settings">
      <h3>Common capability settings</h3>
      <div className="model-capability-quick__field">
        <strong>Resolution / spec</strong>
        {customResolution ? <small>Set output size by target width and height, up to  {cap.maxOutputPixels
          ? `${Math.floor(cap.maxOutputPixels / 1000000)} MP` : 'Pixel limit follows model capability'}; pixel limits can be adjusted below.</small>
          : <Checkbox.Group disabled={cap.parseError} aria-label="Resolution / spec" options={sizes} value={selectedSizes}
            onChange={(values) => patchCapability(targetResolutions
              ? { targetResolutionOptions: values as string[] }
              : { sizeOptions: [
                  ...cap.sizeOptions.filter((value) => values.includes(value)),
                  ...values.filter((value) => !cap.sizeOptions.includes(value))
                ] })} />}
        {!customResolution && <small>Check according to what the model actually supports; custom sizes and upstream mapping are maintained in the full settings below.</small>}
      </div>
      {route.capability?.supportsAspectRatio === true && <div className="model-capability-quick__field">
        <strong>Aspect ratio</strong>
        <Checkbox.Group disabled={cap.parseError} aria-label="Aspect ratio" options={Array.from(new Set(['16:9', '9:16', '1:1', '4:3', '3:4', ...cap.aspectRatioOptions]))}
          value={cap.aspectRatioOptions} onChange={(values) => patchCapability({ aspectRatioOptions: [
            ...cap.aspectRatioOptions.filter((value) => values.includes(value)),
            ...values.filter((value) => !cap.aspectRatioOptions.includes(value))
          ] })} />
      </div>}
      {modelType === 'video' && <>
        {route.capability?.supportsDuration === true && <div className="model-capability-quick__field">
          <strong>Video duration (s)</strong>
          <Checkbox.Group disabled={cap.parseError} aria-label="Video duration (s)" options={durations}
            value={cap.durationOptions} onChange={(values) => patchCapability({
              durationOptions: Array.from(new Set(values.map(Number))).sort((a, b) => a - b)
            })} />
        </div>}
        <Space wrap size={[24, 12]}>
          <label>Audio-video sync / generate sound <Switch disabled={cap.parseError} aria-label="Audio-video sync / generate sound" checkedChildren="Supported" unCheckedChildren="Not supported"
            checked={cap.supportsAudio === true} onChange={(enabled) => patchCapability(enabled ? { supportsAudio: true }
              : { supportsAudio: false, defaultAudio: false, supportsBgm: false, supportsVoiceControl: false, audioTypes: [] })} /></label>
          <label>Generate sound by default <Select aria-label="Generate sound by default" allowClear style={{ width: 150 }} disabled={cap.parseError || !cap.supportsAudio}
            value={cap.defaultAudio ?? undefined} placeholder="Not configured"
            options={[{ value: true, label: 'On by default' }, { value: false, label: 'Off by default' }]}
            onChange={(value) => patchCapability({ defaultAudio: value ?? null })} /></label>
          <label>Reference audio file <Switch disabled={cap.parseError} aria-label="Reference audio files supported" checkedChildren="Supported" unCheckedChildren="Not supported"
            checked={cap.supportsReferenceAudio === true} onChange={(enabled) => patchCapability({ supportsReferenceAudio: enabled })} /></label>
          <label>Reference voice ID <Switch disabled={cap.parseError} aria-label="Reference voice ID supported" checkedChildren="Supported" unCheckedChildren="Not supported"
            checked={cap.supportsVoiceId === true} onChange={(enabled) => patchCapability({ supportsVoiceId: enabled })} /></label>
          <label>Video input <Switch disabled={cap.parseError} aria-label="Video input supported" checkedChildren="Supported" unCheckedChildren="Not supported"
            checked={cap.supportsVideoInput === true} onChange={(enabled) => patchCapability({ supportsVideoInput: enabled })} /></label>
        </Space>
      </>}
    </section>}
    <Divider orientation="left">Full capability and material limits</Divider>
    <CapabilityEditor modelType={modelType} form={form} cap={cap}
      onCapChange={(next) => {
        onChange({ capability: retainUneditedInvalidMediaFields(route.capability,
          { ...route.capability, ...buildCapabilityJsonObject(form, next) }, cap, next) });
      }}
      onFormChange={(patch) => onChange({ presentation: { ...route.presentation, ...patch } as ModelProtocolBinding['presentation'] })} />
    <Collapse items={[{ key: 'protocol', label: 'Extra protocol options', children:
      <StructuredValueEditor fixedType="object" value={route.capability || {}}
        onChange={(next) => onChange({ capability: next as ModelProtocolBinding['capability'] })} /> }]} />
  </>;
}
