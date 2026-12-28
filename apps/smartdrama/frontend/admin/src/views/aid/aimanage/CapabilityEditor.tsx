import React, { useMemo, useState } from 'react';
import { Alert, Button, Checkbox, Input, InputNumber, Select, Space, Switch, Tooltip, message } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import type { CapabilityModel, Model } from './types';
import {
  PRESET_SIZE, PRESET_ASPECT, PRESET_DURATION, GENERATION_SCENE_OPTIONS, classifySizeOption,
  compareSizeOptions, formatSizeLabel
} from './constants';

interface Props {
  modelType: string;
  form: Model;
  cap: CapabilityModel;
  onCapChange: (c: CapabilityModel) => void;
  onFormChange: (patch: Partial<Model>) => void;
}

/** 分组小标题：统一 13px 中黑，右侧可带键名提示 */
function GroupLabel({ text, keyName }: { text: string; keyName?: string }) {
  return (
    <div style={{ fontWeight: 500, fontSize: 13, marginBottom: 6, color: '#334155' }}>
      {text}
      {keyName && <code className="code-text" style={{ marginLeft: 6 }}>{keyName}</code>}
    </div>
  );
}

export default function CapabilityEditor({ modelType, form, cap, onCapChange, onFormChange }: Props) {
  const [newSize, setNewSize] = useState('');
  const [newWidth, setNewWidth] = useState<number | null>(null);
  const [newHeight, setNewHeight] = useState<number | null>(null);
  const [newAspect, setNewAspect] = useState('');
  const [newDuration, setNewDuration] = useState(5);
  const defaultAudioEnabled = cap.supportsAudio && cap.defaultAudio !== false;
  const defaultAudioLabel = cap.defaultAudio === true ? 'On'
    : cap.defaultAudio === false ? 'Close' : 'Not configured (on for compatibility)';
  const configurableAsyncVideo = form.protocol === 'configurable-async-video';

  const presetSizes = PRESET_SIZE[modelType] || [];
  const presetAspects = PRESET_ASPECT[modelType] || [];
  const sizeChoices = useMemo(() => {
    const all = [...cap.sizeOptions];
    const labels = new Set(all.map((value) => formatSizeLabel(value).toLowerCase()));
    presetSizes.forEach((value) => {
      const key = formatSizeLabel(value).toLowerCase();
      if (!labels.has(key)) {
        labels.add(key);
        all.push(value);
      }
    });
    return all.sort(compareSizeOptions);
  }, [cap.sizeOptions, presetSizes]);
  const sizeGroups = useMemo(() => {
    const labels = { pixel: 'Pixel size', p: 'P resolution', k: 'K resolution', other: 'Model-specific spec' };
    return (['pixel', 'p', 'k', 'other'] as const).map((group) => ({
      label: labels[group],
      options: sizeChoices
        .filter((value) => classifySizeOption(value) === group)
        .map((value) => ({ label: formatSizeLabel(value), value }))
    })).filter((group) => group.options.length > 0);
  }, [sizeChoices]);
  const aspectChoices = useMemo(() => {
    const all = [...presetAspects];
    cap.aspectRatioOptions.forEach((v) => { if (!all.includes(v)) all.push(v); });
    return all;
  }, [cap.aspectRatioOptions, presetAspects]);
  const durationChoices = useMemo(() => {
    const all = [...PRESET_DURATION];
    cap.durationOptions.forEach((v) => { if (!all.includes(v)) all.push(v); });
    return all.sort((a, b) => a - b);
  }, [cap.durationOptions]);
  const generationSceneOptions = modelType === 'image'
    ? GENERATION_SCENE_OPTIONS.image
    : modelType === 'video' ? GENERATION_SCENE_OPTIONS.video : [];

  const updateCap = (patch: Partial<CapabilityModel>) => onCapChange({ ...cap, ...patch });

  const updateTextModalities = (values: string[]) => {
    const inputModalities = Array.from(new Set(['TEXT', ...values]));
    const supportsImageInput = inputModalities.includes('IMAGE');
    const maxInputImages = supportsImageInput ? cap.maxInputImages : 0;
    updateCap({ inputModalities, maxInputImages,
      maxInputVideos: inputModalities.includes('VIDEO') ? cap.maxInputVideos : 0,
      maxInputAudios: inputModalities.includes('AUDIO') ? cap.maxInputAudios : 0,
      maxInputDocuments: inputModalities.includes('DOCUMENT') ? cap.maxInputDocuments : 0 });
    onFormChange({ supportsImageInput,
      supportsMultiImageInput: supportsImageInput && (maxInputImages === -1 || Number(maxInputImages) > 1) });
  };

  const resolutionMappingValue = (source: string) => {
    const mapping = cap.upstreamResolutionMap || {};
    const key = Object.keys(mapping).find((item) => item.toLowerCase() === source.toLowerCase());
    return key ? mapping[key] : '';
  };

  const updateResolutionMapping = (source: string, target: string) => {
    const next = { ...(cap.upstreamResolutionMap || {}) };
    Object.keys(next).forEach((key) => {
      if (key.toLowerCase() === source.toLowerCase()) delete next[key];
    });
    if (target) next[source] = target;
    updateCap({ upstreamResolutionMap: next });
  };

  if (modelType === 'audio') {
    const formatChoices = Array.from(new Set([
      'mp3', 'wav', 'flac', 'pcm', 'pcm16', 'ogg_opus', ...(cap.audioFormatOptions || [])
    ]));
    const sampleRateChoices = Array.from(new Set([
      8000, 16000, 22050, 24000, 32000, 44100, 48000, ...(cap.audioSampleRateOptions || [])
    ])).sort((a, b) => a - b);
    return <div>
      {cap.parseError && <Alert type="error" showIcon style={{ marginBottom: 12 }}
        message="The existing capability configuration cannot be parsed"
        description="To avoid overwriting historical configuration, repair it with a verified catalog template first." />}
      {Object.keys(cap.preservedCapability || {}).length > 0 && <Alert type="info" showIcon style={{ marginBottom: 12 }}
        message="Some system-reserved extended capabilities exist and are kept as is on save." />}
      <Alert type="info" showIcon style={{ marginBottom: 14 }}
        message="Speech synthesis, voice design and reference-sample cloning are configured separately; these limits apply before quoting and pre-charging." />

      <div style={{ marginBottom: 16 }}>
        <GroupLabel text="Business mode and required conditions" />
        <Space wrap align="end">
          <div><GroupLabel text="Audio operation" keyName="audioOperation" /><Select allowClear style={{ width: 190 }}
            value={cap.audioOperation || undefined} onChange={(value) => updateCap({ audioOperation: value || null })}
            options={[
              { value: 'synthesis', label: 'Speech synthesis' },
              { value: 'design', label: 'Voice design' },
              { value: 'clone', label: 'Reference sample cloning' }
            ]} /></div>
          <div><GroupLabel text="Text required" keyName="ttsTextRequired" /><Switch checked={cap.ttsTextRequired === true}
            onChange={(value) => updateCap({ ttsTextRequired: value })} /></div>
          <div><GroupLabel text="Voice required" keyName="ttsVoiceRequired" /><Switch checked={cap.ttsVoiceRequired === true}
            onChange={(value) => updateCap({ ttsVoiceRequired: value })} /></div>
          <div><GroupLabel text="Reference sample required" keyName="voiceSampleRequired" /><Switch checked={cap.voiceSampleRequired === true}
            onChange={(value) => updateCap(value ? { voiceSampleRequired: true }
              : { voiceSampleRequired: false, voiceSampleFormats: [], voiceSampleMaxFileSizeMb: null })} /></div>
        </Space>
      </div>

      <div style={{ marginBottom: 16 }}>
        <GroupLabel text="Output audio" />
        <Space wrap align="end">
          <div><GroupLabel text="Allowed formats" keyName="audioFormatOptions" /><Select mode="multiple" style={{ width: 330 }}
            options={formatChoices.map((value) => ({ value, label: value }))} value={cap.audioFormatOptions || []}
            onChange={(values) => updateCap({ audioFormatOptions: values })} /></div>
          <div><GroupLabel text="Default format" keyName="defaultAudioFormat" /><Select allowClear style={{ width: 150 }}
            value={cap.defaultAudioFormat || undefined} options={(cap.audioFormatOptions || []).map((value) => ({ value, label: value }))}
            onChange={(value) => updateCap({ defaultAudioFormat: value || null })} /></div>
          <div><GroupLabel text="Allowed sample rates" keyName="audioSampleRateOptions" /><Select mode="multiple" style={{ width: 360 }}
            options={sampleRateChoices.map((value) => ({ value, label: `${value} Hz` }))}
            value={cap.audioSampleRateOptions || []} onChange={(values) => updateCap({ audioSampleRateOptions: values.sort((a, b) => a - b) })} /></div>
          <div><GroupLabel text="Default sample rate" keyName="defaultAudioSampleRate" /><Select allowClear style={{ width: 150 }}
            value={cap.defaultAudioSampleRate ?? undefined}
            options={(cap.audioSampleRateOptions || []).map((value) => ({ value, label: `${value} Hz` }))}
            onChange={(value) => updateCap({ defaultAudioSampleRate: value ?? null })} /></div>
        </Space>
        <Space wrap align="end" style={{ marginTop: 10 }}>
          <div><GroupLabel text="Streaming supported" keyName="supportsAudioStreaming" /><Switch checked={cap.supportsAudioStreaming === true}
            onChange={(value) => updateCap({ supportsAudioStreaming: value })} /></div>
          <div><GroupLabel text="Timestamps supported" keyName="supportsTimestamp" /><Switch checked={cap.supportsTimestamp === true}
            onChange={(value) => updateCap({ supportsTimestamp: value })} /></div>
          <div><GroupLabel text="Preset voices" keyName="builtInVoiceOptions" /><Select mode="tags" style={{ width: 360 }}
            value={cap.builtInVoiceOptions || []} placeholder="Official voice codes only"
            onChange={(values) => updateCap({ builtInVoiceOptions: values })} /></div>
        </Space>
      </div>

      <div style={{ marginBottom: 16 }}>
        <GroupLabel text="Voice control ranges" />
        <Space wrap align="end">
          <div><GroupLabel text="Min speed" keyName="speechRateMin" /><InputNumber precision={0} value={cap.speechRateMin ?? null}
            onChange={(value) => updateCap({ speechRateMin: value })} /></div>
          <div><GroupLabel text="Max speed" keyName="speechRateMax" /><InputNumber precision={0} value={cap.speechRateMax ?? null}
            onChange={(value) => updateCap({ speechRateMax: value })} /></div>
          <div><GroupLabel text="Min volume" keyName="loudnessRateMin" /><InputNumber precision={0} value={cap.loudnessRateMin ?? null}
            onChange={(value) => updateCap({ loudnessRateMin: value })} /></div>
          <div><GroupLabel text="Max volume" keyName="loudnessRateMax" /><InputNumber precision={0} value={cap.loudnessRateMax ?? null}
            onChange={(value) => updateCap({ loudnessRateMax: value })} /></div>
          <div><GroupLabel text="Min pitch" keyName="pitchMin" /><InputNumber precision={0} value={cap.pitchMin ?? null}
            onChange={(value) => updateCap({ pitchMin: value })} /></div>
          <div><GroupLabel text="Max pitch" keyName="pitchMax" /><InputNumber precision={0} value={cap.pitchMax ?? null}
            onChange={(value) => updateCap({ pitchMax: value })} /></div>
        </Space>
        <Space wrap align="end" style={{ marginTop: 10 }}>
          <div><GroupLabel text="Emotion options" keyName="emotionOptions" /><Select mode="tags" style={{ width: 430 }}
            value={cap.emotionOptions || []} onChange={(values) => updateCap({ emotionOptions: values })} /></div>
          <div><GroupLabel text="Emotion intensity" keyName="supportsEmotionScale" /><Switch checked={cap.supportsEmotionScale === true}
            onChange={(value) => updateCap({ supportsEmotionScale: value })} /></div>
        </Space>
      </div>

      <div style={{ marginBottom: 14 }}>
        <GroupLabel text="Reference sample limits" />
        <Space wrap align="end">
          <div><GroupLabel text="Sample formats" keyName="voiceSampleFormats" /><Select mode="multiple" style={{ width: 260 }}
            disabled={cap.voiceSampleRequired !== true} value={cap.voiceSampleFormats || []}
            options={['mp3', 'wav', 'm4a', 'flac', 'ogg'].map((value) => ({ value, label: value }))}
            onChange={(values) => updateCap({ voiceSampleFormats: values })} /></div>
          <div><GroupLabel text="Max size per sample (MB)" keyName="voiceSampleMaxFileSizeMb" /><InputNumber min={0.01} step={0.1}
            disabled={cap.voiceSampleRequired !== true} value={cap.voiceSampleMaxFileSizeMb ?? null}
            onChange={(value) => updateCap({ voiceSampleMaxFileSizeMb: value })} /></div>
        </Space>
        <div className="help-text" style={{ marginTop: 4 }}>Preset candidates only assist editing; formats and parameters not selected in the model configuration are not enabled automatically.</div>
      </div>
    </div>;
  }

  if (modelType === 'text') {
    return <div>
      {cap.parseError && <Alert type="error" showIcon style={{ marginBottom: 12 }}
        message="The existing capability configuration cannot be parsed"
        description="To avoid overwriting historical configuration with empty values, the current structured edit cannot be saved. Repair the configuration via controlled migration or a verified catalog template first." />}
      {Object.keys(cap.preservedCapability || {}).length > 0 && (
        <Alert type="info" showIcon style={{ marginBottom: 12 }}
          message="Some system-reserved extended capabilities exist and are kept as is on save." />
      )}
      <Alert type="info" showIcon style={{ marginBottom: 12 }}
        message="Declares model capability; streaming and thinking are decided per business call, and real provider usage determines settlement." />
      <div style={{ marginBottom: 14 }}>
        <GroupLabel text="Input modalities" keyName="inputModalities" />
        <Checkbox.Group
          options={['TEXT', 'IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT']}
          value={cap.inputModalities || ['TEXT']}
          onChange={(values) => updateTextModalities(values as string[])}
        />
      </div>
      <Space wrap align="end" style={{ marginBottom: 14 }}>
        {[
          ['IMAGE', 'Image limit', 'maxInputImages'],
          ['VIDEO', 'Video limit', 'maxInputVideos'],
          ['AUDIO', 'Audio limit', 'maxInputAudios'],
          ['DOCUMENT', 'Document limit', 'maxInputDocuments']
        ].map(([modality, label, field]) => (
          <div key={field}>
            <GroupLabel text={label} keyName={field} />
            <InputNumber min={-1} precision={0} style={{ width: 120 }}
              disabled={!(cap.inputModalities || []).includes(modality)}
              value={(cap as any)[field] ?? null}
              placeholder="Leave empty if unverified"
              onChange={(value) => {
                updateCap({ [field]: value } as Partial<CapabilityModel>);
                if (field === 'maxInputImages') {
                  onFormChange({ supportsMultiImageInput: value === -1 || Number(value) > 1 });
                }
              }} />
          </div>
        ))}
        <div>
          <GroupLabel text="Total MB for all input media" keyName="maxInputMediaTotalFileSizeMb" />
          <InputNumber min={0.01} step={0.1} style={{ width: 180 }}
            disabled={!(cap.inputModalities || []).some((value) => value !== 'TEXT')}
            value={cap.maxInputMediaTotalFileSizeMb ?? null}
            placeholder="Independent of the per-file limit"
            onChange={(value) => updateCap({ maxInputMediaTotalFileSizeMb: value })} />
        </div>
        <div>
          <GroupLabel text="Max media URL length" keyName="inputMediaMaxUrlLength" />
          <InputNumber min={1} precision={0} style={{ width: 160 }}
            disabled={!(cap.inputModalities || []).some((value) => value !== 'TEXT')}
            value={cap.inputMediaMaxUrlLength ?? null}
            placeholder="Leave empty if unverified"
            onChange={(value) => updateCap({ inputMediaMaxUrlLength: value })} />
        </div>
      </Space>
      <div style={{ marginBottom: 14 }}>
        <GroupLabel text="Message roles allowed for media" keyName="inputMediaAllowedMessageRoles" />
        <Select mode="multiple" allowClear style={{ width: 460 }}
          disabled={!(cap.inputModalities || []).some((value) => value !== 'TEXT')}
          options={['user', 'developer', 'system', 'assistant', 'tool', 'function'].map((value) => ({ value, label: value }))}
          value={cap.inputMediaAllowedMessageRoles || []}
          placeholder="Empty means the protocol has no extra role restriction"
          onChange={(value) => updateCap({ inputMediaAllowedMessageRoles: value })} />
      </div>
      <div style={{ marginBottom: 14 }}>
        <GroupLabel text="Output modalities" keyName="outputModalities" />
        <Checkbox.Group
          options={['TEXT', 'IMAGE', 'VIDEO', 'AUDIO']}
          value={cap.outputModalities || ['TEXT']}
          onChange={(values) => updateCap({ outputModalities: values as string[] })}
        />
      </div>

      <Space wrap align="end" style={{ marginBottom: 14 }}>
        <div><GroupLabel text="Context tokens" keyName="contextWindowTokens" /><InputNumber min={1} precision={0} value={cap.contextWindowTokens ?? null} onChange={(v) => updateCap({ contextWindowTokens: v })} /></div>
        <div><GroupLabel text="Max output tokens" keyName="maxOutputTokens" /><InputNumber min={1} precision={0} value={cap.maxOutputTokens ?? null} onChange={(v) => updateCap({ maxOutputTokens: v })} /></div>
        <div><GroupLabel text="Max characters for non-CJK prompts" keyName="maxPromptCharacters" /><InputNumber min={1} precision={0} value={cap.maxPromptCharacters ?? null} onChange={(v) => updateCap({ maxPromptCharacters: v })} /></div>
        <div><GroupLabel text="Max characters for CJK prompts" keyName="maxPromptCharactersCjk" /><InputNumber min={1} precision={0} value={cap.maxPromptCharactersCjk ?? null} placeholder="Empty uses the general limit" onChange={(v) => updateCap({ maxPromptCharactersCjk: v })} /></div>
        <div><GroupLabel text="Max document pages" keyName="maxInputDocumentPages" /><InputNumber min={1} precision={0} disabled={!(cap.inputModalities || []).includes('DOCUMENT')} value={cap.maxInputDocumentPages ?? null} onChange={(v) => updateCap({ maxInputDocumentPages: v })} /></div>
        <div><GroupLabel text="Min video seconds" keyName="minInputVideoDurationSeconds" /><InputNumber min={0.001} step={0.1} disabled={!(cap.inputModalities || []).includes('VIDEO')} value={cap.minInputVideoDurationSeconds ?? null} onChange={(v) => updateCap({ minInputVideoDurationSeconds: v })} /></div>
        <div><GroupLabel text="Max video seconds" keyName="maxInputVideoDurationSeconds" /><InputNumber min={0.001} step={0.1} disabled={!(cap.inputModalities || []).includes('VIDEO')} value={cap.maxInputVideoDurationSeconds ?? null} onChange={(v) => updateCap({ maxInputVideoDurationSeconds: v })} /></div>
        <div><GroupLabel text="Total video seconds" keyName="maxInputVideoTotalDurationSeconds" /><InputNumber min={0.001} step={0.1} disabled={!(cap.inputModalities || []).includes('VIDEO')} value={cap.maxInputVideoTotalDurationSeconds ?? null} onChange={(v) => updateCap({ maxInputVideoTotalDurationSeconds: v })} /></div>
        <div><GroupLabel text="Min audio seconds" keyName="minInputAudioDurationSeconds" /><InputNumber min={0.001} step={0.1} disabled={!(cap.inputModalities || []).includes('AUDIO')} value={cap.minInputAudioDurationSeconds ?? null} onChange={(v) => updateCap({ minInputAudioDurationSeconds: v })} /></div>
        <div><GroupLabel text="Max audio seconds" keyName="maxInputAudioDurationSeconds" /><InputNumber min={0.001} step={0.1} disabled={!(cap.inputModalities || []).includes('AUDIO')} value={cap.maxInputAudioDurationSeconds ?? null} onChange={(v) => updateCap({ maxInputAudioDurationSeconds: v })} /></div>
        <div><GroupLabel text="Total audio seconds" keyName="maxInputAudioTotalDurationSeconds" /><InputNumber min={0.001} step={0.1} disabled={!(cap.inputModalities || []).includes('AUDIO')} value={cap.maxInputAudioTotalDurationSeconds ?? null} onChange={(v) => updateCap({ maxInputAudioTotalDurationSeconds: v })} /></div>
      </Space>
      <Space wrap align="end" style={{ marginBottom: 14 }}>
        {[
          ['IMAGE', 'MB per image', 'maxInputImageFileSizeMb'],
          ['VIDEO', 'MB per video', 'maxInputVideoFileSizeMb'],
          ['AUDIO', 'MB per audio', 'maxInputAudioFileSizeMb'],
          ['DOCUMENT', 'MB per document', 'maxInputDocumentFileSizeMb']
        ].map(([modality, label, field]) => (
          <div key={field}>
            <GroupLabel text={label} keyName={field} />
            <InputNumber min={0.01} step={0.1} style={{ width: 150 }}
              disabled={!(cap.inputModalities || []).includes(modality)}
              value={(cap as any)[field] ?? null}
              onChange={(value) => updateCap({ [field]: value } as Partial<CapabilityModel>)} />
          </div>
        ))}
      </Space>
      <Space wrap align="end" style={{ marginBottom: 14 }}>
        {[
          ['IMAGE', 'Image formats', 'inputImageFormats'],
          ['VIDEO', 'Video formats', 'inputVideoFormats'],
          ['AUDIO', 'Audio formats', 'inputAudioFormats'],
          ['DOCUMENT', 'Document formats', 'inputDocumentFormats']
        ].map(([modality, label, field]) => (
          <div key={field}><GroupLabel text={label} keyName={field} /><Select mode="tags" style={{ width: 210 }}
            disabled={!(cap.inputModalities || []).includes(modality)} value={(cap as any)[field] || []}
            onChange={(value) => updateCap({ [field]: value } as Partial<CapabilityModel>)} /></div>
        ))}
      </Space>
      <div style={{ marginBottom: 14 }}>
        <GroupLabel text="Image input frame limits" />
        <Space wrap align="end">
          <div><GroupLabel text="Min side (px)" keyName="inputImageMinDimensionPixels" /><InputNumber min={1} precision={0}
            disabled={!(cap.inputModalities || []).includes('IMAGE')} value={cap.inputImageMinDimensionPixels ?? null}
            onChange={(value) => updateCap({ inputImageMinDimensionPixels: value })} /></div>
          <div><GroupLabel text="Max side (px)" keyName="inputImageMaxDimensionPixels" /><InputNumber min={1} precision={0}
            disabled={!(cap.inputModalities || []).includes('IMAGE')} value={cap.inputImageMaxDimensionPixels ?? null}
            onChange={(value) => updateCap({ inputImageMaxDimensionPixels: value })} /></div>
          <div><GroupLabel text="High-count threshold (images)" keyName="inputImageHighCountThreshold" /><InputNumber min={1} precision={0}
            disabled={!(cap.inputModalities || []).includes('IMAGE')} value={cap.inputImageHighCountThreshold ?? null}
            onChange={(value) => updateCap({ inputImageHighCountThreshold: value })} /></div>
          <div><GroupLabel text="Max side after threshold (px)" keyName="inputImageHighCountMaxDimensionPixels" /><InputNumber min={1} precision={0}
            disabled={!(cap.inputModalities || []).includes('IMAGE')} value={cap.inputImageHighCountMaxDimensionPixels ?? null}
            onChange={(value) => updateCap({ inputImageHighCountMaxDimensionPixels: value })} /></div>
          <div><GroupLabel text="Min total pixels" keyName="inputImageMinPixels" /><InputNumber min={1} precision={0}
            disabled={!(cap.inputModalities || []).includes('IMAGE')} value={cap.inputImageMinPixels ?? null}
            onChange={(value) => updateCap({ inputImageMinPixels: value })} /></div>
          <div><GroupLabel text="Max total pixels" keyName="inputImageMaxPixels" /><InputNumber min={1} precision={0}
            disabled={!(cap.inputModalities || []).includes('IMAGE')} value={cap.inputImageMaxPixels ?? null}
            onChange={(value) => updateCap({ inputImageMaxPixels: value })} /></div>
          <div><GroupLabel text="Min aspect ratio" keyName="inputImageMinAspectRatio" /><InputNumber min={0.001} precision={4}
            disabled={!(cap.inputModalities || []).includes('IMAGE')} value={cap.inputImageMinAspectRatio ?? null}
            onChange={(value) => updateCap({ inputImageMinAspectRatio: value })} /></div>
          <div><GroupLabel text="Max aspect ratio" keyName="inputImageMaxAspectRatio" /><InputNumber min={0.001} precision={4}
            disabled={!(cap.inputModalities || []).includes('IMAGE')} value={cap.inputImageMaxAspectRatio ?? null}
            onChange={(value) => updateCap({ inputImageMaxAspectRatio: value })} /></div>
        </Space>
      </div>
      <div style={{ marginBottom: 14 }}>
        <GroupLabel text="Video input frame limits" />
        <Space wrap align="end">
          <div><GroupLabel text="Min side (px)" keyName="inputVideoMinDimensionPixels" /><InputNumber min={1} precision={0}
            disabled={!(cap.inputModalities || []).includes('VIDEO')} value={cap.inputVideoMinDimensionPixels ?? null}
            onChange={(value) => updateCap({ inputVideoMinDimensionPixels: value })} /></div>
          <div><GroupLabel text="Max side (px)" keyName="inputVideoMaxDimensionPixels" /><InputNumber min={1} precision={0}
            disabled={!(cap.inputModalities || []).includes('VIDEO')} value={cap.inputVideoMaxDimensionPixels ?? null}
            onChange={(value) => updateCap({ inputVideoMaxDimensionPixels: value })} /></div>
          <div><GroupLabel text="Min total pixels" keyName="inputVideoMinPixels" /><InputNumber min={1} precision={0}
            disabled={!(cap.inputModalities || []).includes('VIDEO')} value={cap.inputVideoMinPixels ?? null}
            onChange={(value) => updateCap({ inputVideoMinPixels: value })} /></div>
          <div><GroupLabel text="Max total pixels" keyName="inputVideoMaxPixels" /><InputNumber min={1} precision={0}
            disabled={!(cap.inputModalities || []).includes('VIDEO')} value={cap.inputVideoMaxPixels ?? null}
            onChange={(value) => updateCap({ inputVideoMaxPixels: value })} /></div>
          <div><GroupLabel text="Min aspect ratio" keyName="inputVideoMinAspectRatio" /><InputNumber min={0.001} precision={4}
            disabled={!(cap.inputModalities || []).includes('VIDEO')} value={cap.inputVideoMinAspectRatio ?? null}
            onChange={(value) => updateCap({ inputVideoMinAspectRatio: value })} /></div>
          <div><GroupLabel text="Max aspect ratio" keyName="inputVideoMaxAspectRatio" /><InputNumber min={0.001} precision={4}
            disabled={!(cap.inputModalities || []).includes('VIDEO')} value={cap.inputVideoMaxAspectRatio ?? null}
            onChange={(value) => updateCap({ inputVideoMaxAspectRatio: value })} /></div>
          <div><GroupLabel text="Min frame rate" keyName="inputVideoMinFps" /><InputNumber min={0.001} precision={3}
            disabled={!(cap.inputModalities || []).includes('VIDEO')} value={cap.inputVideoMinFps ?? null}
            onChange={(value) => updateCap({ inputVideoMinFps: value })} /></div>
          <div><GroupLabel text="Max frame rate" keyName="inputVideoMaxFps" /><InputNumber min={0.001} precision={3}
            disabled={!(cap.inputModalities || []).includes('VIDEO')} value={cap.inputVideoMaxFps ?? null}
            onChange={(value) => updateCap({ inputVideoMaxFps: value })} /></div>
        </Space>
        <div className="help-text" style={{ marginTop: 4 }}>
          Only enter hard limits published by the original vendor or TokenDance; once enabled, the server reads real media metadata and rejects out-of-range input before pre-charging.
        </div>
      </div>
      <Space wrap align="start">
        <div><GroupLabel text="Streaming output" keyName="supportsStreaming" /><Switch checked={cap.supportsStreaming === true} onChange={(v) => updateCap({ supportsStreaming: v })} /></div>
        <div><GroupLabel text="Tool calls" keyName="supportsToolCalling" /><Switch checked={cap.supportsToolCalling === true} onChange={(v) => updateCap({ supportsToolCalling: v })} /></div>
        <div>
          <GroupLabel text="Prefix continuation" keyName="supportsChatPrefix" />
          <Switch aria-label="Prefix continuation" checked={cap.supportsChatPrefix === true} onChange={(v) => updateCap({ supportsChatPrefix: v })} />
          <div className="help-text">Enable only when the current protocol supports it; the last assistant message is used as the continuation prefix.</div>
        </div>
        <div><GroupLabel text="Structured output" keyName="supportsStructuredOutput" /><Switch checked={cap.supportsStructuredOutput === true} onChange={(v) => updateCap({ supportsStructuredOutput: v })} /></div>
        <div><GroupLabel text="Context caching" keyName="supportsContextCaching" /><Switch checked={cap.supportsContextCaching === true} onChange={(v) => updateCap({ supportsContextCaching: v })} /></div>
        <div><GroupLabel text="Built-in tools" keyName="supportsBuiltinTools" /><Switch checked={cap.supportsBuiltinTools === true} onChange={(v) => updateCap({ supportsBuiltinTools: v })} /></div>
        <div><GroupLabel text="Thinking supported" keyName="supportsReasoning" /><Switch checked={cap.supportsReasoning === true} onChange={(v) => updateCap(v ? { supportsReasoning: true } : { supportsReasoning: false, supportsReasoningDisable: false, returnsReasoningContent: false, supportsReasoningBudget: false, defaultReasoningEnabled: false, reasoningApiStyle: undefined, outputTokenApiField: undefined, allowedReasoningLevels: [] })} /></div>
        <div><GroupLabel text="Can be disabled" keyName="supportsReasoningDisable" /><Switch disabled={!cap.supportsReasoning} checked={cap.supportsReasoningDisable === true} onChange={(v) => updateCap({ supportsReasoningDisable: v })} /></div>
        <div><GroupLabel text="Return thinking content" keyName="returnsReasoningContent" /><Switch disabled={!cap.supportsReasoning} checked={cap.returnsReasoningContent === true} onChange={(v) => updateCap({ returnsReasoningContent: v })} /></div>
        <div><GroupLabel text="Token budget supported" keyName="supportsReasoningBudget" /><Switch disabled={!cap.supportsReasoning} checked={cap.supportsReasoningBudget === true} onChange={(v) => updateCap(v ? { supportsReasoningBudget: true } : { supportsReasoningBudget: false, defaultReasoningBudgetTokens: null, maxReasoningBudgetTokens: null })} /></div>
        <div><GroupLabel text="On by default" keyName="defaultReasoningEnabled" /><Switch disabled={!cap.supportsReasoning} checked={cap.defaultReasoningEnabled === true} onChange={(v) => updateCap({ defaultReasoningEnabled: v })} /></div>
      </Space>
      <Space wrap align="end" style={{ marginTop: 14 }}>
        <div><GroupLabel text="Protocol mapping" keyName="reasoningApiStyle" /><Select allowClear style={{ width: 160 }} value={cap.reasoningApiStyle}
          onChange={(v) => updateCap({ reasoningApiStyle: v })}
          options={['OPENAI', 'QWEN', 'DEEPSEEK', 'GEMINI', 'AGNES'].map((value) => ({ value, label: value }))} /></div>
        <div><GroupLabel text="Output limit field" keyName="outputTokenApiField" /><Select allowClear style={{ width: 210 }} value={cap.outputTokenApiField}
          onChange={(v) => updateCap({ outputTokenApiField: v })}
          options={['max_tokens', 'max_completion_tokens', 'maxOutputTokens'].map((value) => ({ value, label: value }))} /></div>
        <div><GroupLabel text="Allowed levels" keyName="allowedReasoningLevels" /><Select mode="tags" style={{ width: 300 }} value={cap.allowedReasoningLevels || []}
          onChange={(v) => updateCap({ allowedReasoningLevels: v })}
          options={['minimal', 'low', 'medium', 'high', 'xhigh', 'max'].map((value) => ({ value, label: value }))} /></div>
        <div><GroupLabel text="Default level" keyName="defaultReasoningLevel" /><Select allowClear style={{ width: 160 }} disabled={!cap.supportsReasoning}
          value={cap.defaultReasoningLevel} onChange={(v) => updateCap({ defaultReasoningLevel: v })}
          options={(cap.allowedReasoningLevels || []).map((value) => ({ value, label: value }))} /></div>
        <div><GroupLabel text="Default thinking budget" keyName="defaultReasoningBudgetTokens" /><InputNumber min={1} precision={0} style={{ width: 170 }}
          disabled={!cap.supportsReasoning || !cap.supportsReasoningBudget} value={cap.defaultReasoningBudgetTokens ?? null}
          onChange={(v) => updateCap({ defaultReasoningBudgetTokens: v })} /></div>
        <div><GroupLabel text="Max thinking budget" keyName="maxReasoningBudgetTokens" /><InputNumber min={1} precision={0} style={{ width: 170 }}
          disabled={!cap.supportsReasoning || !cap.supportsReasoningBudget} value={cap.maxReasoningBudgetTokens ?? null}
          onChange={(v) => updateCap({ maxReasoningBudgetTokens: v })} /></div>
      </Space>
    </div>;
  }
  const updateScene = (scene: string, patch: any) => {
    onCapChange({ ...cap, sceneRules: { ...cap.sceneRules, [scene]: { ...(cap.sceneRules as any)[scene], ...patch } } });
  };
  const sceneInputRules = (scene: keyof CapabilityModel['sceneRules']) => {
    const rule = cap.sceneRules[scene];
    const stringValues = (value: unknown) => Array.isArray(value)
      ? value.filter((item): item is string => typeof item === 'string') : [];
    const inputOptions = [
      { value: 'text', label: 'Text' },
      { value: 'image', label: 'Reference image' },
      { value: 'video', label: 'Reference video' },
      { value: 'audio', label: 'Reference audio' },
      { value: 'firstFrame', label: 'First frame image' },
      { value: 'lastFrame', label: 'Last frame image' }
    ];
    return (
      <Space wrap align="end" style={{ marginTop: 6, marginBottom: 8 }}>
        <div><GroupLabel text="Allowed input" /><Select mode="multiple" style={{ width: 250 }} options={inputOptions}
          value={stringValues(rule.allowedInputs)} onChange={(values) => updateScene(scene, { allowedInputs: values })} /></div>
        <div><GroupLabel text="All required" /><Select mode="multiple" style={{ width: 220 }} options={inputOptions}
          value={stringValues(rule.requiredInputs)} onChange={(values) => updateScene(scene, { requiredInputs: values })} /></div>
        <div><GroupLabel text="At least one required" /><Select mode="multiple" style={{ width: 220 }} options={inputOptions}
          value={stringValues(rule.requiredAnyOf)} onChange={(values) => updateScene(scene, { requiredAnyOf: values })} /></div>
      </Space>
    );
  };

  const addCustomSize = () => {
    const v = newSize.trim();
    if (!v) return;
    if (!cap.sizeOptions.includes(v)) updateCap({ sizeOptions: [...cap.sizeOptions, v] });
    setNewSize('');
  };
  const addPixelSize = () => {
    if (!newWidth || !newHeight) return;
    const value = `${Math.trunc(newWidth)}x${Math.trunc(newHeight)}`;
    if (!cap.sizeOptions.some((item) => formatSizeLabel(item) === formatSizeLabel(value))) {
      updateCap({ sizeOptions: [...cap.sizeOptions, value].sort(compareSizeOptions) });
    }
    setNewWidth(null);
    setNewHeight(null);
  };
  const addCustomAspect = () => {
    const v = newAspect.trim();
    if (!v || !/^\d+\s*:\s*\d+$/.test(v)) { message.error('Format must be width:height'); return; }
    const norm = v.replace(/\s+/g, '');
    if (!cap.aspectRatioOptions.includes(norm)) updateCap({ aspectRatioOptions: [...cap.aspectRatioOptions, norm] });
    setNewAspect('');
  };
  const addCustomDuration = () => {
    if (!newDuration || newDuration <= 0) return;
    if (!cap.durationOptions.includes(newDuration)) {
      updateCap({ durationOptions: [...cap.durationOptions, newDuration].sort((a, b) => a - b) });
    }
  };

  return (
    <div>
      {cap.parseError && <Alert type="error" showIcon style={{ marginBottom: 12 }}
        message="The existing capability configuration cannot be parsed"
        description="To avoid overwriting historical configuration with empty values, the current structured edit cannot be saved. Repair the configuration via controlled migration or a verified catalog template first." />}
      {Object.keys(cap.preservedCapability || {}).length > 0 && (
        <Alert type="info" showIcon style={{ marginBottom: 12 }}
          message="Some system-reserved extended capabilities exist and are not overwritten when saving on this page." />
      )}

      <Space wrap align="end" style={{ marginBottom: 14 }}>
        <div>
          <GroupLabel text="Max characters for non-CJK prompts" keyName="maxPromptCharacters" />
          <InputNumber min={1} precision={0} value={cap.maxPromptCharacters ?? null}
            placeholder="Leave empty if unverified" onChange={(value) => updateCap({ maxPromptCharacters: value })} />
        </div>
        <div>
          <GroupLabel text="Max characters for CJK prompts" keyName="maxPromptCharactersCjk" />
          <InputNumber min={1} precision={0} value={cap.maxPromptCharactersCjk ?? null}
            placeholder="Empty uses the general limit" onChange={(value) => updateCap({ maxPromptCharactersCjk: value })} />
        </div>
      </Space>

      <div style={{ marginBottom: 14 }}>
        <GroupLabel text="Output file format" keyName="outputFormatOptions" />
        <Space wrap align="end">
          <div>
            <GroupLabel text="Officially supported formats" />
            <Select mode="tags" style={{ width: 300 }} value={cap.outputFormatOptions}
              placeholder="e.g. mp4, mov, png, jpeg, wav"
              onChange={(values) => {
                const normalized = values.map((value) => value.trim().toLowerCase()).filter(Boolean);
                updateCap({
                  outputFormatOptions: Array.from(new Set(normalized)),
                  defaultOutputFormat: cap.defaultOutputFormat && normalized.includes(cap.defaultOutputFormat)
                    ? cap.defaultOutputFormat : null
                });
              }} />
          </div>
          <div>
            <GroupLabel text="Default output format" keyName="defaultOutputFormat" />
            <Select allowClear style={{ width: 180 }} value={cap.defaultOutputFormat || undefined}
              placeholder="Leave empty if unverified"
              options={cap.outputFormatOptions.map((value) => ({ value, label: value }))}
              onChange={(value) => updateCap({ defaultOutputFormat: value || null })} />
          </div>
        </Space>
        <div className="help-text" style={{ marginTop: 4 }}>Configure only output formats the protocol actually supports; the default must be one of the enabled formats.</div>
      </div>

      {modelType === 'video' && (
        <div style={{ marginBottom: 14 }}>
          <GroupLabel text="Output frame rate" keyName="outputFpsOptions" />
          <Space wrap align="end">
            <div>
              <GroupLabel text="Officially supported frame rates" />
              <Select mode="tags" style={{ width: 300 }}
                value={cap.outputFpsOptions.map(String)}
                options={[12, 15, 16, 18, 20, 23, 24, 25, 30, 48, 50, 60]
                  .map((value) => ({ value: String(value), label: `${value} fps` }))}
                placeholder="Select or enter an official frame rate"
                onChange={(values) => {
                  const normalized = Array.from(new Set(values.map(Number)
                    .filter((value) => Number.isInteger(value) && value > 0))).sort((a, b) => a - b);
                  updateCap({
                    outputFpsOptions: normalized,
                    defaultOutputFps: cap.defaultOutputFps && normalized.includes(cap.defaultOutputFps)
                      ? cap.defaultOutputFps : null
                  });
                }} />
            </div>
            <div>
              <GroupLabel text="Default output frame rate" keyName="defaultOutputFps" />
              <Select allowClear style={{ width: 180 }} value={cap.defaultOutputFps ?? undefined}
                placeholder="Leave empty if unverified"
                options={cap.outputFpsOptions.map((value) => ({ value, label: `${value} fps` }))}
                onChange={(value) => updateCap({ defaultOutputFps: value ?? null })} />
            </div>
          </Space>
          <div className="help-text" style={{ marginTop: 4 }}>Output frame rate is configured separately from the reference video input frame rate; enable only one value for a fixed frame rate.</div>
        </div>
      )}

      {(modelType === 'image' || modelType === 'video') && <>
      {/* 规格 */}
      <div style={{ marginBottom: 14 }}>
        <GroupLabel text="Spec options" keyName="sizeOptions" />
        <Select
          mode="multiple"
          style={{ width: '100%', maxWidth: 820 }}
          placeholder="Select only specs the vendor explicitly supports"
          value={cap.sizeOptions}
          options={sizeGroups}
          onChange={(values) => updateCap({ sizeOptions: values.sort(compareSizeOptions) })}
        />
        <div className="help-text" style={{ marginTop: 4 }}>
          Pixel size, P resolution and K resolution are saved separately; candidates are not enabled automatically, and 2K is not converted to 1440P.
        </div>
        <Space size={4} style={{ marginTop: 6 }} wrap>
          <InputNumber size="small" min={1} precision={0} style={{ width: 100 }} placeholder="Width" value={newWidth} onChange={setNewWidth} />
          <span>×</span>
          <InputNumber size="small" min={1} precision={0} style={{ width: 100 }} placeholder="Height" value={newHeight} onChange={setNewHeight} />
          <Button size="small" icon={<PlusOutlined />} onClick={addPixelSize}>Add pixel size</Button>
        </Space>
        <Space size={4} style={{ marginTop: 6 }}>
          <Input size="small" style={{ width: 180 }} placeholder="Model-specific spec, e.g. auto" value={newSize} onChange={(e) => setNewSize(e.target.value)} onPressEnter={addCustomSize} />
          <Button size="small" icon={<PlusOutlined />} onClick={addCustomSize}>Add specific spec</Button>
        </Space>
      </div>

      {modelType === 'image' && (
        <div style={{ marginBottom: 14 }}>
          <GroupLabel text="Output total pixel range" />
          <Space wrap align="end">
            <div><GroupLabel text="Min total pixels" keyName="minOutputPixels" /><InputNumber min={1} precision={0}
              value={cap.minOutputPixels ?? null} onChange={(value) => updateCap({ minOutputPixels: value })} /></div>
            <div><GroupLabel text="Max total pixels" keyName="maxOutputPixels" /><InputNumber min={1} precision={0}
              value={cap.maxOutputPixels ?? null} onChange={(value) => updateCap({ maxOutputPixels: value })} /></div>
            <div><GroupLabel text="Min output aspect ratio" keyName="minOutputAspectRatio" /><InputNumber min={0.01} precision={4} step={0.01}
              value={cap.minOutputAspectRatio ?? null} onChange={(value) => updateCap({ minOutputAspectRatio: value })} /></div>
            <div><GroupLabel text="Max output aspect ratio" keyName="maxOutputAspectRatio" /><InputNumber min={0.01} precision={4} step={0.01}
              value={cap.maxOutputAspectRatio ?? null} onChange={(value) => updateCap({ maxOutputAspectRatio: value })} /></div>
          </Space>
          <div className="help-text" style={{ marginTop: 4 }}>
            Total pixels = width × height; aspect ratio = width ÷ height. Empty means not published by the vendor, so no limit can be assumed.
          </div>
          {cap.minOutputAspectRatio != null && cap.maxOutputAspectRatio != null
            && cap.minOutputAspectRatio > cap.maxOutputAspectRatio && (
            <div style={{ color: '#ff4d4f', marginTop: 4 }}>Min output aspect ratio cannot exceed the max.</div>
          )}
        </div>
      )}

      {configurableAsyncVideo && (
        <div style={{ marginBottom: 14 }}>
          <GroupLabel text="Upstream resolution mapping" keyName="upstreamResolutionMap" />
          {cap.sizeOptions.length === 0 ? (
            <div className="help-text">Configure spec options first, then enter the corresponding upstream values.</div>
          ) : (
            <Space direction="vertical" size={6}>
              {cap.sizeOptions.map((source) => (
                <Space key={source} size={8} align="center">
                  <code className="code-text" style={{ minWidth: 70, display: 'inline-block' }}>{source}</code>
                  <span style={{ color: '#94a3b8' }}>→</span>
                  <Input
                    size="small"
                    style={{ width: 220 }}
                    value={resolutionMappingValue(source)}
                    placeholder="Empty uses system default conversion"
                    onChange={(event) => updateResolutionMapping(source, event.target.value)}
                  />
                </Space>
              ))}
            </Space>
          )}
          <div className="help-text" style={{ marginTop: 6, maxWidth: 620 }}>
            Fill in each item with the actual upstream enum, e.g. business spec  <code>2K</code>  can map to  <code>2k</code>  or  <code>1440p</code>.
            Saved into the capability configuration automatically, no manual JSON editing; leave empty to keep the protocol’s default conversion.
          </div>
        </div>
      )}

      {/* 比例 */}
      <div style={{ marginBottom: 14 }}>
        <GroupLabel text="Ratio options" keyName="aspectRatioOptions" />
        <Checkbox.Group value={cap.aspectRatioOptions} onChange={(v) => updateCap({ aspectRatioOptions: v as string[] })}>
          {aspectChoices.map((o) => <Checkbox key={o} value={o}>{o}</Checkbox>)}
        </Checkbox.Group>
        <Space size={4} style={{ marginTop: 6 }}>
          <Input size="small" style={{ width: 120 }} placeholder="e.g. 5:4" value={newAspect} onChange={(e) => setNewAspect(e.target.value)} onPressEnter={addCustomAspect} />
          <Button size="small" icon={<PlusOutlined />} onClick={addCustomAspect}>Add</Button>
        </Space>
      </div>

      </>}

      {/* 时长（仅 video） */}
      {modelType === 'video' && (
        <div style={{ marginBottom: 14 }}>
          <GroupLabel text="Duration options" keyName="durationOptions" />
          <Checkbox.Group value={cap.durationOptions} onChange={(v) => updateCap({ durationOptions: (v as number[]).sort((a, b) => a - b) })}>
            {durationChoices.map((o) => <Checkbox key={o} value={o}>{o === -1 ? 'Adaptive' : `${o} s`}</Checkbox>)}
          </Checkbox.Group>
          <Space size={4} style={{ marginTop: 6 }}>
            <InputNumber size="small" style={{ width: 80 }} min={0.1} max={600} step={0.1} value={newDuration} onChange={(v) => setNewDuration(v || 5)} />
            <Button size="small" icon={<PlusOutlined />} onClick={addCustomDuration}>Add</Button>
          </Space>
          <div style={{ marginTop: 8 }}>
            <Space wrap align="end">
              <div><GroupLabel text="Min generation length (s)" /><InputNumber min={0} step={0.1} value={cap.durationMin ?? null}
                onChange={(value) => updateCap({ durationMin: value })} /></div>
              <div><GroupLabel text="Max generation length (s)" /><InputNumber min={0} step={0.1} value={cap.durationMax ?? null}
                onChange={(value) => updateCap({ durationMax: value })} /></div>
            </Space>
          </div>
          <div className="help-text" style={{ marginTop: 4 }}>The generation length range limits output video, independent of the per-clip and total length limits for reference video input below.</div>
        </div>
      )}

      {modelType === 'video' && (
        <div style={{ marginBottom: 14 }}>
          <GroupLabel text="Reference audio file input" keyName="supportsReferenceAudio" />
          <Space size={12} align="center" wrap>
            <span style={{ fontSize: 12, color: '#64748b' }}>
              Accepts reference audio files
              <Switch
                size="small"
                style={{ marginLeft: 6 }}
                checked={cap.supportsReferenceAudio === true}
                onChange={(v) => updateCap({ supportsReferenceAudio: v })}
              />
            </span>
            <span style={{ fontSize: 12, color: '#64748b' }}>
              Depends on audio-with-video output
              <Switch
                size="small"
                style={{ marginLeft: 6 }}
                disabled={!cap.supportsReferenceAudio}
                checked={cap.referenceAudioRequiresGeneratedAudio !== false}
                onChange={(v) => updateCap({ referenceAudioRequiresGeneratedAudio: v })}
              />
            </span>
            <span style={{ fontSize: 12, color: '#64748b' }}>
              Requires an image or video too
              <Switch
                size="small"
                style={{ marginLeft: 6 }}
                disabled={!cap.supportsReferenceAudio}
                checked={cap.referenceAudioRequiresVisualInput === true}
                onChange={(v) => updateCap({ referenceAudioRequiresVisualInput: v })}
              />
            </span>
          </Space>
          <div style={{ marginTop: 6, color: '#94a3b8', fontSize: 12 }}>
            Check only if the upstream requires reference audio and audio-with-video to be enabled together.
          </div>
          <div style={{ marginTop: 8 }}>
            <Space size={8} wrap>
              <span>Min count</span>
              <InputNumber size="small" min={0} max={64} precision={0} disabled={!cap.supportsReferenceAudio}
                value={cap.minReferenceAudios ?? undefined}
                onChange={(v) => updateCap({ minReferenceAudios: v == null ? null : Math.trunc(Number(v)) })} />
              <span>Max count</span>
              <InputNumber size="small" min={-1} max={64} precision={0} disabled={!cap.supportsReferenceAudio}
                value={cap.maxReferenceAudios ?? undefined}
                onChange={(v) => updateCap({ maxReferenceAudios: v == null ? null : Math.trunc(Number(v)) })} />
              <span>Min per clip</span>
              <InputNumber size="small" min={0} max={600} step={0.1} addonAfter="s" disabled={!cap.supportsReferenceAudio}
                value={cap.referenceAudioMinDurationSeconds ?? undefined}
                onChange={(v) => updateCap({ referenceAudioMinDurationSeconds: v })} />
              <span>Max per clip</span>
              <InputNumber size="small" min={0} max={600} step={0.1} addonAfter="s" disabled={!cap.supportsReferenceAudio}
                value={cap.referenceAudioMaxDurationSeconds ?? undefined}
                onChange={(v) => updateCap({ referenceAudioMaxDurationSeconds: v })} />
              <span>Max total length</span>
              <InputNumber size="small" min={0} max={1800} step={0.1} addonAfter="s" disabled={!cap.supportsReferenceAudio}
                value={cap.referenceAudioMaxTotalDurationSeconds ?? undefined}
                onChange={(v) => updateCap({ referenceAudioMaxTotalDurationSeconds: v })} />
              <span>Max file size</span>
              <InputNumber size="small" min={0.01} max={10240} step={0.1} addonAfter="MB" disabled={!cap.supportsReferenceAudio}
                value={cap.referenceAudioMaxFileSizeMb ?? undefined}
                onChange={(v) => updateCap({ referenceAudioMaxFileSizeMb: v })} />
            </Space>
          </div>
          <div style={{ marginTop: 8 }}>
            <span style={{ marginRight: 8 }}>Supported formats</span>
            <Checkbox.Group
              disabled={!cap.supportsReferenceAudio}
              options={[
                { label: 'Any format (*)', value: '*' },
                { label: 'WAV', value: 'wav' },
                { label: 'MP3', value: 'mp3' }
              ]}
              value={cap.referenceAudioFormats}
              onChange={(v) => {
                const values = v as string[];
                const hadWildcard = cap.referenceAudioFormats.includes('*');
                const next = values.includes('*')
                  ? (hadWildcard ? values.filter((item) => item !== '*') : ['*'])
                  : values;
                updateCap({ referenceAudioFormats: next });
              }}
            />
          </div>
          <div className="help-text" style={{ marginTop: 4, maxWidth: 660 }}>
            {cap.referenceAudioRequiresGeneratedAudio !== false
              ? 'The current configuration requires generating sound when reference audio is submitted.'
              : 'The current configuration allows submitting reference audio alone, without generating sound.'}
            Count -1 means the vendor states no limit; empty means unverified. Exceeding count, per-clip or total length limits rejects the task before creation and pre-charging. “Any format (*)” can only be selected alone.
          </div>
        </div>
      )}

      {(modelType === 'image' || modelType === 'video') && <>
      {/* 单次最多参考图张数 maxReferenceImages（image / video 通用，四态语义） */}
      <div style={{ marginBottom: 14 }}>
        <GroupLabel text="Max reference images per request" keyName="maxReferenceImages" />
        <Space size={8} align="center">
          <InputNumber
            size="small"
            style={{ width: 120 }}
            min={-1}
            max={64}
            precision={0}
            placeholder="Empty = default"
            value={cap.maxReferenceImages ?? undefined}
            onChange={(v) => {
              if (v == null) {
                updateCap({ maxReferenceImages: null });
                return;
              }
              const n = Math.trunc(Number(v));
              updateCap({ maxReferenceImages: Number.isFinite(n) && n >= -1 ? n : null });
            }}
          />
          <span className="help-text" style={{ maxWidth: 520 }}>
            Four states: <b>empty</b> = not configured, falls back to the vendor default at runtime; <b>-1</b> = unlimited; <b>0</b> = reference images forbidden (model does not support image-to-image yet; set N to enable later); <b>N</b> = max N images.
            Empty means not configured; -1 only for an explicit vendor “no limit”; 0 forbids; a positive integer is a hard limit. Over the limit, the task is rejected before creation and pre-charging, without truncating materials.
          </span>
        </Space>
      </div>

      <div style={{ marginBottom: 14 }}>
        <GroupLabel text="Reference image file and frame limits" />
        <Space wrap align="end">
          <div><GroupLabel text="Supported formats" /><Select mode="tags" style={{ width: 210 }} value={cap.referenceImageFormats || []}
            onChange={(values) => updateCap({ referenceImageFormats: values })} /></div>
          <div><GroupLabel text="Max size per file (MB)" /><InputNumber min={0.01} step={0.1} value={cap.referenceImageMaxFileSizeMb ?? null}
            onChange={(value) => updateCap({ referenceImageMaxFileSizeMb: value })} /></div>
          <div><GroupLabel text="Min side (px)" /><InputNumber min={1} precision={0} value={cap.referenceImageMinDimensionPixels ?? null}
            onChange={(value) => updateCap({ referenceImageMinDimensionPixels: value })} /></div>
          <div><GroupLabel text="Max side (px)" /><InputNumber min={1} precision={0} value={cap.referenceImageMaxDimensionPixels ?? null}
            onChange={(value) => updateCap({ referenceImageMaxDimensionPixels: value })} /></div>
          <div><GroupLabel text="Min total pixels per image" /><InputNumber min={1} precision={0} value={cap.referenceImageMinPixels ?? null}
            onChange={(value) => updateCap({ referenceImageMinPixels: value })} /></div>
          <div><GroupLabel text="Max total pixels per image" /><InputNumber min={1} precision={0} value={cap.referenceImageMaxPixels ?? null}
            onChange={(value) => updateCap({ referenceImageMaxPixels: value })} /></div>
          <div><GroupLabel text="Min aspect ratio" /><InputNumber min={0.001} precision={4} value={cap.referenceImageMinAspectRatio ?? null}
            onChange={(value) => updateCap({ referenceImageMinAspectRatio: value })} /></div>
          <div><GroupLabel text="Max aspect ratio" /><InputNumber min={0.001} precision={4} value={cap.referenceImageMaxAspectRatio ?? null}
            onChange={(value) => updateCap({ referenceImageMaxAspectRatio: value })} /></div>
        </Space>
        <div className="help-text" style={{ marginTop: 4 }}>
          Total pixels = width × height, a separate constraint from min/max side. Only enter limits the vendor explicitly publishes; leave empty without reliable data.
        </div>
      </div>

      </>}

      {modelType === 'video' && (
        <div style={{ marginBottom: 14 }}>
          <GroupLabel text="Reference video input" keyName="supportsVideoInput" />
          <Space wrap align="center" style={{ marginBottom: 8 }}>
            <span>Reference video supported</span>
            <Switch checked={cap.supportsVideoInput === true}
              onChange={(checked) => updateCap({ supportsVideoInput: checked })} />
            <span>Min count</span>
            <InputNumber min={0} max={64} precision={0} disabled={!cap.supportsVideoInput}
              value={cap.minReferenceVideos ?? null}
              onChange={(value) => updateCap({ minReferenceVideos: value })} />
            <span>Max count</span>
            <InputNumber min={-1} max={64} precision={0} disabled={!cap.supportsVideoInput}
              value={cap.maxReferenceVideos ?? null}
              onChange={(value) => updateCap({ maxReferenceVideos: value })} />
          </Space>
          <Space wrap align="end">
            <div><GroupLabel text="Supported formats" /><Select mode="tags" style={{ width: 190 }} disabled={!cap.supportsVideoInput}
              value={cap.referenceVideoFormats || []} onChange={(values) => updateCap({ referenceVideoFormats: values })} /></div>
            <div><GroupLabel text="Min per clip (s)" /><InputNumber min={0} step={0.1} disabled={!cap.supportsVideoInput}
              value={cap.referenceVideoMinDurationSeconds ?? null} onChange={(value) => updateCap({ referenceVideoMinDurationSeconds: value })} /></div>
            <div><GroupLabel text="Max per clip (s)" /><InputNumber min={0} step={0.1} disabled={!cap.supportsVideoInput}
              value={cap.referenceVideoMaxDurationSeconds ?? null} onChange={(value) => updateCap({ referenceVideoMaxDurationSeconds: value })} /></div>
            <div><GroupLabel text="Max total length (s)" /><InputNumber min={0} step={0.1} disabled={!cap.supportsVideoInput}
              value={cap.referenceVideoMaxTotalDurationSeconds ?? null} onChange={(value) => updateCap({ referenceVideoMaxTotalDurationSeconds: value })} /></div>
            <div><GroupLabel text="Max size per file (MB)" /><InputNumber min={0.01} step={0.1} disabled={!cap.supportsVideoInput}
              value={cap.referenceVideoMaxFileSizeMb ?? null} onChange={(value) => updateCap({ referenceVideoMaxFileSizeMb: value })} /></div>
          </Space>
          <Space wrap align="end" style={{ marginTop: 8 }}>
            <div><GroupLabel text="Min side (px)" /><InputNumber min={1} precision={0} disabled={!cap.supportsVideoInput}
              value={cap.referenceVideoMinDimensionPixels ?? null} onChange={(value) => updateCap({ referenceVideoMinDimensionPixels: value })} /></div>
            <div><GroupLabel text="Max side (px)" /><InputNumber min={1} precision={0} disabled={!cap.supportsVideoInput}
              value={cap.referenceVideoMaxDimensionPixels ?? null} onChange={(value) => updateCap({ referenceVideoMaxDimensionPixels: value })} /></div>
            <div><GroupLabel text="Min total pixels" /><InputNumber min={1} precision={0} disabled={!cap.supportsVideoInput}
              value={cap.referenceVideoMinPixels ?? null} onChange={(value) => updateCap({ referenceVideoMinPixels: value })} /></div>
            <div><GroupLabel text="Max total pixels" /><InputNumber min={1} precision={0} disabled={!cap.supportsVideoInput}
              value={cap.referenceVideoMaxPixels ?? null} onChange={(value) => updateCap({ referenceVideoMaxPixels: value })} /></div>
            <div><GroupLabel text="Min aspect ratio" /><InputNumber min={0.001} precision={4} disabled={!cap.supportsVideoInput}
              value={cap.referenceVideoMinAspectRatio ?? null} onChange={(value) => updateCap({ referenceVideoMinAspectRatio: value })} /></div>
            <div><GroupLabel text="Max aspect ratio" /><InputNumber min={0.001} precision={4} disabled={!cap.supportsVideoInput}
              value={cap.referenceVideoMaxAspectRatio ?? null} onChange={(value) => updateCap({ referenceVideoMaxAspectRatio: value })} /></div>
            <div><GroupLabel text="Min FPS" /><InputNumber min={0.001} precision={3} disabled={!cap.supportsVideoInput}
              value={cap.referenceVideoMinFps ?? null} onChange={(value) => updateCap({ referenceVideoMinFps: value })} /></div>
            <div><GroupLabel text="Max FPS" /><InputNumber min={0.001} precision={3} disabled={!cap.supportsVideoInput}
              value={cap.referenceVideoMaxFps ?? null} onChange={(value) => updateCap({ referenceVideoMaxFps: value })} /></div>
          </Space>
          <div className="help-text" style={{ marginTop: 4 }}>Inputs over the video count, per-clip length, total length or frame limits are rejected; empty does not assume a vendor limit.</div>
        </div>
      )}

      {modelType === 'video' && (
        <div style={{ marginBottom: 14 }}>
          <GroupLabel text="Video scenes and audio capability" />
          <Space wrap align="end">
            <div><GroupLabel text="General video scene" keyName="videoScenario" /><Select allowClear showSearch style={{ width: 190 }}
              value={cap.videoScenario || undefined} onChange={(value) => updateCap({ videoScenario: value || null })}
              options={['text', 'first_frame', 'first_last_frame', 'reference', 'edit'].map((value) => ({ value, label: value }))} /></div>
            {form.protocol === 'seedance:generations' && <div><GroupLabel text="Seedance task type" keyName="seedanceTaskTypeOptions" />
              <Select mode="multiple" style={{ width: 300 }} value={cap.seedanceTaskTypeOptions}
                options={['reference', 'edit', 'extend', 'auto'].map((value) => ({ value, label: value }))}
                onChange={(values) => updateCap({ seedanceTaskTypeOptions: values })} /></div>}
            <div><GroupLabel text="Kling protocol scene" keyName="klingScenario" /><Select allowClear showSearch style={{ width: 210 }}
              value={cap.klingScenario || undefined} onChange={(value) => updateCap({ klingScenario: value || null })}
              options={[
                'turbo_i2v', 'standard_i2v', 'standard_multi', 'omni_t2v', 'omni_i2v',
                'omni_first_last', 'omni_reference', 'omni_feature_video', 'omni_edit'
              ].map((value) => ({ value, label: value }))} /></div>
            <div><GroupLabel text="Audio mode" keyName="audioModeOptions" /><Select mode="tags" style={{ width: 240 }}
              value={cap.audioModeOptions} options={['off', 'native', 'original'].map((value) => ({ value, label: value }))}
              onChange={(values) => updateCap({ audioModeOptions: Array.from(new Set(values.map((value) => value.trim().toLowerCase()).filter(Boolean))) })} /></div>
            <div><GroupLabel text="Generate sound by default" keyName="defaultAudio" /><Select allowClear style={{ width: 190 }}
              disabled={!cap.supportsAudio} value={cap.defaultAudio == null ? undefined : cap.defaultAudio}
              placeholder="Not configured (on for compatibility)"
              options={[{ value: true, label: 'On by default' }, { value: false, label: 'Off by default' }]}
              onChange={(value) => updateCap({ defaultAudio: value == null ? null : value })} /></div>
            <div><GroupLabel text="Audio type" keyName="audioTypes" /><Select mode="multiple" style={{ width: 300 }}
              value={cap.audioTypes} disabled={!cap.supportsAudio}
              options={[
                { value: 'all', label: 'All sound' },
                { value: 'speech_only', label: 'Voice only' },
                { value: 'sound_effect_only', label: 'Sound effects only' }
              ]} onChange={(values) => updateCap({ audioTypes: values })} /></div>
          </Space>
          <Space wrap align="end" style={{ marginTop: 10 }}>
            <div><GroupLabel text="Background music supported" keyName="supportsBgm" /><Switch disabled={cap.supportsAudio !== true} checked={cap.supportsBgm === true}
              onChange={(checked) => updateCap({ supportsBgm: checked })} /></div>
            <div><GroupLabel text="Reference voice ID supported" keyName="supportsVoiceId" /><Switch checked={cap.supportsVoiceId === true}
              onChange={(checked) => updateCap({ supportsVoiceId: checked })} /></div>
            <div><GroupLabel text="Voice control supported" keyName="supportsVoiceControl" /><Switch disabled={cap.supportsAudio !== true} checked={cap.supportsVoiceControl === true}
              onChange={(checked) => updateCap({ supportsVoiceControl: checked })} /></div>
            <div><GroupLabel text="Subject elements supported" keyName="supportsElements" /><Switch checked={cap.supportsElements === true}
              onChange={(checked) => updateCap(checked ? { supportsElements: true }
                : { supportsElements: false, maxElements: null, elementTypeRequired: false })} /></div>
            <div><GroupLabel text="Subject element limit" keyName="maxElements" /><InputNumber min={1} precision={0}
              disabled={cap.supportsElements !== true} value={cap.maxElements ?? null}
              onChange={(value) => updateCap({ maxElements: value })} /></div>
            <div><GroupLabel text="Subjects must declare a type" keyName="elementTypeRequired" /><Switch disabled={cap.supportsElements !== true}
              checked={cap.elementTypeRequired === true} onChange={(checked) => updateCap({ elementTypeRequired: checked })} /></div>
          </Space>
          <div className="help-text" style={{ marginTop: 4 }}>Scenes, audio modes and subject capability are enabled only per each protocol’s official enums; preset candidates are not written into the model automatically.</div>
        </div>
      )}

      {modelType === 'video' && (
        <div style={{ marginBottom: 14 }}>
          <GroupLabel text="Mixed material limits" />
          <Space wrap align="end">
            <div><GroupLabel text="Combined image/video/audio limit" /><InputNumber min={-1} precision={0} value={cap.maxReferenceMaterials ?? null}
              onChange={(value) => updateCap({ maxReferenceMaterials: value })} /></div>
            <div><GroupLabel text="Combined size of all input media (MB)" /><InputNumber min={0.01} step={0.1} value={cap.maxInputMediaTotalFileSizeMb ?? null}
              onChange={(value) => updateCap({ maxInputMediaTotalFileSizeMb: value })} /></div>
            <div><GroupLabel text="Combined input + output video duration (s)" /><InputNumber min={0.001} step={0.1} value={cap.maxInputOutputVideoDurationSeconds ?? null}
              onChange={(value) => updateCap({ maxInputOutputVideoDurationSeconds: value })} /></div>
          </Space>
          <div className="help-text" style={{ marginTop: 4 }}>Fill in only official hard limits; -1 only when the vendor explicitly states no limit.</div>
        </div>
      )}

      {modelType === 'image' && (
        <div style={{ marginBottom: 14 }}>
          <GroupLabel text="Combined size of all input media (MB)" keyName="maxInputMediaTotalFileSizeMb" />
          <InputNumber min={0.01} step={0.1} value={cap.maxInputMediaTotalFileSizeMb ?? null}
            placeholder="Independent of the per-file limit"
            onChange={(value) => updateCap({ maxInputMediaTotalFileSizeMb: value })} />
          <div className="help-text" style={{ marginTop: 4 }}>Sum of file sizes of all input media in this request.</div>
        </div>
      )}

      {(modelType === 'image' || modelType === 'video') && <>
      {/* 最少参考图张数 minReferenceImages（image / video 通用，缺图前置拦截） */}
      <div style={{ marginBottom: 14 }}>
        <GroupLabel text="Min reference images" keyName="minReferenceImages" />
        <Space size={8} align="center">
          <InputNumber
            size="small"
            style={{ width: 120 }}
            min={0}
            max={64}
            precision={0}
            placeholder="Empty = not required"
            value={cap.minReferenceImages ?? undefined}
            onChange={(v) => {
              if (v == null) {
                updateCap({ minReferenceImages: null });
                return;
              }
              const n = Math.trunc(Number(v));
              updateCap({ minReferenceImages: Number.isFinite(n) && n >= 0 ? n : null });
            }}
          />
          <span className="help-text" style={{ maxWidth: 520 }}>
            <b>Empty / 0</b>= images not required (text-only generation allowed); <b>N≥1</b>= at least N input images required; requests without them are blocked before task creation/charging (message “Provide at least N images”), avoiding a wasted freeze-and-refund cycle after failing upstream.
            Suggested: image-to-image / image-to-video / reference-image video = 1; first/last frame = 2 (first + last); multi-frame = 2 (first + at least 1 keyframe).
          </span>
        </Space>
      </div>

      {/* 音画同出：仅 video；运营按官方文档勾选后，C 端才展示「生成声音」开关 */}
      </>}

      {modelType === 'video' && (
        <div style={{ marginBottom: 14 }}>
          <GroupLabel text="Audio with video" keyName="supportsAudio" />
          <Space size={12} align="center" wrap>
            <span style={{ fontSize: 12, color: '#64748b' }}>
              Lets users choose to generate sound
              <Switch
                size="small"
                style={{ marginLeft: 6 }}
                checked={cap.supportsAudio === true}
                onChange={(v) => updateCap(v ? { supportsAudio: true }
                  : {
                      supportsAudio: false, defaultAudio: false, supportsBgm: false,
                      supportsVoiceControl: false, audioTypes: []
                    })}
              />
            </span>
            {configurableAsyncVideo && (
              <>
                <span style={{ fontSize: 12, color: '#64748b' }}>Upstream audio switch</span>
                <Select
                  size="small"
                  style={{ width: 220 }}
                  disabled={cap.supportsAudio !== true}
                  value={cap.upstreamAudioField ?? 'generate_audio'}
                  onChange={(v: CapabilityModel['upstreamAudioField']) => updateCap({ upstreamAudioField: v })}
                  options={[
                    { value: 'generate_audio', label: 'generate_audio' },
                    { value: 'audio', label: 'audio' },
                    { value: 'none', label: 'Not sent (handled implicitly upstream)' }
                  ]}
                />
              </>
            )}
          </Space>
          <div className="help-text" style={{ marginTop: 4, maxWidth: 560 }}>
            Configure per official docs: Seedance 2.0 / Fast / Mini (<code>generate_audio</code>), Vidu Q3 series (<code>audio</code>) and others can enable it.
            When enabled, writes  <code>capability.supportsAudio=true</code>, meaning users may choose “Generate sound”; it does not set whether it is on by default.
            The current default is <strong>{defaultAudioEnabled ? 'On' : 'Close'}</strong>
            {' '}(historical default: {defaultAudioLabel});
            the client API returns  <code>capability.defaultGenerateAudio</code> accordingly. When off or unsupported, selection is disabled and the backend also rejects  <code>generateAudio=true</code>.
            {configurableAsyncVideo && <>
              For channel models that only accept reference audio and sync audio automatically, select “<strong>Not sent</strong>”; the page still shows audio-video sync, but requests omit  <code>audio</code>  or  <code>generate_audio</code>.
            </>}
            <br />
            . Keep it off for models that are always silent or whose docs declare no audio capability; do not guess.
          </div>
        </div>
      )}

      {/* Base64 传图：凡涉及图片传入的模型（图生图 / 图生视频 / 首尾帧 / 参考生视频）均可配置 */}
      {(modelType === 'image' || modelType === 'video') && (
        <div style={{ marginBottom: 14 }}>
          <GroupLabel text="Base64 image input" />
          <Space size={12} align="center" wrap>
            <span style={{ fontSize: 12, color: '#64748b' }}>
              Vendor supports Base64 image input
              <Switch
                size="small"
                style={{ marginLeft: 6 }}
                checked={cap.supportsBase64Image === true}
                onChange={(v) => updateCap({ supportsBase64Image: v, base64ImageEnabled: v ? cap.base64ImageEnabled : false })}
              />
            </span>
            <Tooltip title={cap.supportsBase64Image ? '' : 'This API only accepts image URLs (confirm support in the official docs, turn on “Vendor support” on the left, then enable)'}>
              <span style={{ fontSize: 12, color: cap.supportsBase64Image ? '#64748b' : '#cbd5e1' }}>
                Enable Base64 image input
                <Switch
                  size="small"
                  style={{ marginLeft: 6 }}
                  disabled={cap.supportsBase64Image !== true}
                  checked={cap.base64ImageEnabled === true}
                  onChange={(v) => updateCap({ base64ImageEnabled: v })}
                />
              </span>
            </Tooltip>
          </Space>
          <div className="help-text" style={{ marginTop: 4, maxWidth: 560 }}>
            Both off = the model receives images by URL (default).<b>Vendor support</b> is checked per model docs (an API fact, not a free toggle): “Enable” on the right is clickable only if supported; otherwise it is greyed out with “URL image input only”.
            <br />
            Turning on <b>Enabled</b> makes the system download reference images, convert them to Base64 and send them inline, for cases where the upstream gateway cannot fetch from the business CDN (e.g. gpt-image-2 getting 404 on intranet images). Currently only gpt-image-2 and Agnes image models support inline Base64.
          </div>
        </div>
      )}

      {/* 场景规则 */}
      {(modelType === 'image' || modelType === 'video') && <div style={{ marginBottom: 14 }}>
        <GroupLabel text="Scene rules" keyName="sceneRules" />
          <Space style={{ marginBottom: 8 }}>
          <span style={{ fontSize: 12, color: '#64748b' }}>Strictly validate scene input</span>
          <Switch size="small" checked={cap.strictSceneRules === true}
            onChange={(checked) => updateCap({ strictSceneRules: checked })} />
          </Space>
          <div style={{ marginBottom: 10 }}>
            <GroupLabel text="Allowed generation scenes" keyName="allowedScenes" />
            <Select mode="multiple" style={{ width: '100%', maxWidth: 720 }}
              value={cap.allowedScenes}
              options={generationSceneOptions}
              onChange={(values) => updateCap({ allowedScenes: values })} />
            <div className="help-text">Enable only officially supported scenes; with strict validation on, unlisted scenes are rejected before billing.</div>
          </div>
        {modelType === 'image' && (
          <>
            <div style={{ marginBottom: 4 }}><span style={{ fontSize: 12, color: '#64748b' }}>Text to image textToImage: </span>
              <Checkbox checked={cap.sceneRules.textToImage.supportsAspectRatio} onChange={(e) => updateScene('textToImage', { supportsAspectRatio: e.target.checked })}>Ratio</Checkbox>
              <Checkbox checked={cap.sceneRules.textToImage.supportsSizePreset} onChange={(e) => updateScene('textToImage', { supportsSizePreset: e.target.checked })}>Spec</Checkbox>
            </div>
            {sceneInputRules('textToImage')}
            <div><span style={{ fontSize: 12, color: '#64748b' }}>Image to image imageToImage: </span>
              <Checkbox checked={cap.sceneRules.imageToImage.supportsAspectRatio} onChange={(e) => updateScene('imageToImage', { supportsAspectRatio: e.target.checked })}>Ratio</Checkbox>
              <Checkbox checked={cap.sceneRules.imageToImage.supportsSizePreset} onChange={(e) => updateScene('imageToImage', { supportsSizePreset: e.target.checked })}>Spec</Checkbox>
              <Checkbox checked={cap.sceneRules.imageToImage.aspectRatioFollowInput} onChange={(e) => updateScene('imageToImage', { aspectRatioFollowInput: e.target.checked })}>Ratio follows input</Checkbox>
            </div>
            {sceneInputRules('imageToImage')}
          </>
        )}
        {modelType === 'video' && (
          <>
            <div style={{ marginBottom: 4 }}><span style={{ fontSize: 12, color: '#64748b' }}>Text to video textToVideo: </span>
              <Checkbox checked={cap.sceneRules.textToVideo.supportsAspectRatio} onChange={(e) => updateScene('textToVideo', { supportsAspectRatio: e.target.checked })}>Ratio</Checkbox>
              <Checkbox checked={cap.sceneRules.textToVideo.supportsSizePreset} onChange={(e) => updateScene('textToVideo', { supportsSizePreset: e.target.checked })}>Spec</Checkbox>
              <Checkbox checked={cap.sceneRules.textToVideo.supportsDuration} onChange={(e) => updateScene('textToVideo', { supportsDuration: e.target.checked })}>Duration</Checkbox>
            </div>
            {sceneInputRules('textToVideo')}
            <div><span style={{ fontSize: 12, color: '#64748b' }}>Image to video imageToVideo: </span>
              <Checkbox checked={cap.sceneRules.imageToVideo.supportsAspectRatio} onChange={(e) => updateScene('imageToVideo', { supportsAspectRatio: e.target.checked })}>Ratio</Checkbox>
              <Checkbox checked={cap.sceneRules.imageToVideo.supportsSizePreset} onChange={(e) => updateScene('imageToVideo', { supportsSizePreset: e.target.checked })}>Spec</Checkbox>
              <Checkbox checked={cap.sceneRules.imageToVideo.supportsDuration} onChange={(e) => updateScene('imageToVideo', { supportsDuration: e.target.checked })}>Duration</Checkbox>
              <Checkbox checked={cap.sceneRules.imageToVideo.aspectRatioFollowInput} onChange={(e) => updateScene('imageToVideo', { aspectRatioFollowInput: e.target.checked })}>Ratio follows input</Checkbox>
            </div>
            {sceneInputRules('imageToVideo')}
            <div style={{ marginTop: 8 }}><span style={{ fontSize: 12, color: '#64748b' }}>First/last frame startEndToVideo: </span>
              <Checkbox checked={cap.sceneRules.startEndToVideo.supportsAspectRatio} onChange={(e) => updateScene('startEndToVideo', { supportsAspectRatio: e.target.checked })}>Ratio</Checkbox>
              <Checkbox checked={cap.sceneRules.startEndToVideo.supportsSizePreset} onChange={(e) => updateScene('startEndToVideo', { supportsSizePreset: e.target.checked })}>Spec</Checkbox>
              <Checkbox checked={cap.sceneRules.startEndToVideo.supportsDuration} onChange={(e) => updateScene('startEndToVideo', { supportsDuration: e.target.checked })}>Duration</Checkbox>
              <Checkbox checked={cap.sceneRules.startEndToVideo.aspectRatioFollowInput} onChange={(e) => updateScene('startEndToVideo', { aspectRatioFollowInput: e.target.checked })}>Ratio follows input</Checkbox>
            </div>
            {sceneInputRules('startEndToVideo')}
            <div style={{ marginTop: 8 }}><span style={{ fontSize: 12, color: '#64748b' }}>Multimodal reference referenceToVideo: </span>
              <Checkbox checked={cap.sceneRules.referenceToVideo.supportsAspectRatio} onChange={(e) => updateScene('referenceToVideo', { supportsAspectRatio: e.target.checked })}>Ratio</Checkbox>
              <Checkbox checked={cap.sceneRules.referenceToVideo.supportsSizePreset} onChange={(e) => updateScene('referenceToVideo', { supportsSizePreset: e.target.checked })}>Spec</Checkbox>
              <Checkbox checked={cap.sceneRules.referenceToVideo.supportsDuration} onChange={(e) => updateScene('referenceToVideo', { supportsDuration: e.target.checked })}>Duration</Checkbox>
            </div>
            {sceneInputRules('referenceToVideo')}
            <div style={{ marginTop: 8 }}><span style={{ fontSize: 12, color: '#64748b' }}>Video edit / extend videoToVideo: </span>
              <Checkbox checked={cap.sceneRules.videoToVideo.supportsAspectRatio} onChange={(e) => updateScene('videoToVideo', { supportsAspectRatio: e.target.checked })}>Ratio</Checkbox>
              <Checkbox checked={cap.sceneRules.videoToVideo.supportsSizePreset} onChange={(e) => updateScene('videoToVideo', { supportsSizePreset: e.target.checked })}>Spec</Checkbox>
              <Checkbox checked={cap.sceneRules.videoToVideo.supportsDuration} onChange={(e) => updateScene('videoToVideo', { supportsDuration: e.target.checked })}>Duration</Checkbox>
            </div>
            {sceneInputRules('videoToVideo')}
          </>
        )}
      </div>}

    </div>
  );
}
