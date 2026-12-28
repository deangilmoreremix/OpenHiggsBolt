import React, { useEffect, useState } from 'react';
import { Alert, AutoComplete, Button, Input, InputNumber, Modal, Select, Space, Switch, Form, message, Tag } from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined, CalculatorOutlined, DeleteOutlined, HolderOutlined, PlusOutlined } from '@ant-design/icons';
import type { CapabilityModel, InputPricing, Sku, SkuEditData, PreviewResult } from './types';
import { makeEmptySku } from './helpers';
import { METER_TYPE_OPTIONS } from '@/utils/enums';
import {
  PRESET_DURATION, PRESET_SIZE, classifySizeOption, compareSizeOptions, formatSizeLabel
} from './constants';
import type { ModelSkuCoverageReport, ModelSkuCoverageStatus } from '@/api/aid/aimanage';
import { isSkuMainPriceConfigured, skuPriceLabel } from './billingSummary';


interface Props {
  data: SkuEditData;
  isTokenBilling: boolean;
  /** 计费口径（TOKEN / PER_IMAGE / PER_SECOND / SKU_PACKAGE / PER_CHAR），决定价格列与提示文案 */
  meterType?: string;
  modelType?: string;
  protocol?: string;
  capability?: CapabilityModel;
  /** 影响服务端覆盖推演的模型草稿摘要；变化后旧结果立即失效。 */
  coverageRevision?: string;
  onChange: (d: SkuEditData) => void;
  onCheckCoverage?: () => Promise<ModelSkuCoverageReport>;
  previewResult: PreviewResult | null;
  previewLoading: boolean;
  onPreview: (inputTokens: number, outputTokens: number) => void;
}

/** 带表头标签的字段容器：输入框上方显示灰色小标签，运营一眼知道每个框是什么 */
function Field({ label, width, children }: { label: string; width?: number | string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, width }}>
      <span style={{ fontSize: 11, color: '#94a3b8', lineHeight: '14px' }}>{label}</span>
      {children}
    </div>
  );
}

function DurationMatchInput({ value, onChange }: { value: number | null; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState(value == null ? '' : String(value));
  useEffect(() => setDraft(value == null ? '' : String(value)), [value]);
  const commit = (raw: string) => {
    const parsed = Number(raw);
    if (raw.trim() !== '' && Number.isFinite(parsed) && parsed >= 0) {
      setDraft(String(parsed));
      onChange(parsed);
    }
    else setDraft(value == null ? '' : String(value));
  };
  return <AutoComplete size="small" style={{ width: 150 }} value={draft}
    options={PRESET_DURATION.map((seconds) => ({ value: String(seconds), label: `${seconds} s` }))}
    onChange={setDraft} onSelect={(next) => commit(next)} onBlur={() => commit(draft)} />;
}

type MatchKind = 'number' | 'boolean' | 'enum';
interface MatchDefinition { key: string; label: string; kind: MatchKind; options?: string[]; }

const GENERATE_MODE_VALUES = [
  'TEXT_TO_IMAGE', 'IMAGE_EDIT', 'UPSCALE',
  'TEXT_TO_VIDEO', 'IMAGE_TO_VIDEO', 'VIDEO_TO_VIDEO', 'EDGE_TO_VIDEO', 'MULTI_TO_VIDEO'
];
const OPERATION_VALUES = [
  'TEXT_GENERATE', 'IMAGE_GENERATE', 'VIDEO_GENERATE', 'SYNTHESIZE',
  'REFERENCE_CLONE', 'DESIGN'
];
const SCENE_VALUES = [...GENERATE_MODE_VALUES, ...OPERATION_VALUES];

/** 公共计费提取器会产出的常用字段；扩展字段仍无损保留，但不要求运营手写键名。 */
const MATCH_DEFINITIONS: MatchDefinition[] = [
  { key: 'resolution', label: 'Resolution/definition', kind: 'enum' },
  { key: 'inputResolution', label: 'Source video resolution', kind: 'enum', options: ['360p', '720p', '1080p', '4K'] },
  { key: 'capabilityCode', label: 'Call capability', kind: 'enum', options: ['text_to_video', 'image_to_video', 'start_end_to_video', 'reference_to_video', 'video_edit', 'video_extend', 'video_enhance'] },
  { key: 'generateMode', label: 'Generation mode', kind: 'enum', options: GENERATE_MODE_VALUES },
  { key: 'audioMode', label: 'Audio mode', kind: 'enum' },
  { key: 'scene', label: 'Trusted business scene', kind: 'enum', options: SCENE_VALUES },
  { key: 'protocol', label: 'Protocol', kind: 'enum' },
  { key: 'operation', label: 'Operation type', kind: 'enum', options: OPERATION_VALUES },
  { key: 'durationMin', label: 'Min generation duration (s)', kind: 'number' },
  { key: 'durationMax', label: 'Max generation duration (s)', kind: 'number' },
  { key: 'inputTokensMin', label: 'Min input tokens', kind: 'number' },
  { key: 'inputTokensMax', label: 'Max input tokens', kind: 'number' },
  { key: 'outputPixelsMin', label: 'Min total output pixels', kind: 'number' },
  { key: 'outputPixelsMax', label: 'Max total output pixels', kind: 'number' },
  { key: 'inputVideoCountMin', label: 'Min input videos', kind: 'number' },
  { key: 'inputVideoCountMax', label: 'Max input videos', kind: 'number' },
  { key: 'referenceVideoCountMin', label: 'Min reference videos', kind: 'number' },
  { key: 'referenceVideoCountMax', label: 'Max reference videos', kind: 'number' },
  { key: 'referenceAudioCountMin', label: 'Min reference audios', kind: 'number' },
  { key: 'referenceAudioCountMax', label: 'Max reference audios', kind: 'number' },
  { key: 'inputVideoSecondsMin', label: 'Min total input video duration (s)', kind: 'number' },
  { key: 'inputVideoSecondsMax', label: 'Max total input video duration (s)', kind: 'number' },
  { key: 'referenceImageCountMin', label: 'Min reference images', kind: 'number' },
  { key: 'referenceImageCountMax', label: 'Max reference images', kind: 'number' },
  { key: 'imageCount', label: 'Output image count', kind: 'number' },
  { key: 'outputCount', label: 'Output count', kind: 'number' },
  { key: 'audio', label: 'Audio with video', kind: 'boolean' },
  { key: 'generateAudio', label: 'Generate sound', kind: 'boolean' },
  { key: 'hasVideoInput', label: 'Includes video input', kind: 'boolean' }
];

const MATCH_DEFINITION_MAP = new Map(MATCH_DEFINITIONS.map((definition) => [definition.key, definition]));

const scalarStrings = (value: unknown): string[] => {
  const values = Array.isArray(value) ? value : [value];
  if (values.some((item) => item !== null && typeof item === 'object')) return [];
  return values.filter((item) => ['string', 'number'].includes(typeof item)).map((item) => String(item));
};

const finiteNumber = (value: unknown): number | null => {
  if (value == null || value === '' || typeof value === 'object') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const COVERAGE_META: Record<ModelSkuCoverageStatus, { color: string; label: string }> = {
  NOT_APPLICABLE: { color: 'default', label: 'No check needed in this mode' },
  COMPLETE: { color: 'success', label: 'Finite combinations covered' },
  GAPS: { color: 'error', label: 'Some combinations lack prices' },
  CONFLICTS: { color: 'error', label: 'Same-priority conflicts exist' },
  REVIEW_REQUIRED: { color: 'warning', label: 'Manual verification still needed' }
};

const displayCoverageValue = (value: unknown): string => {
  if (value == null) return 'Empty';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (['string', 'number'].includes(typeof value)) return String(value);
  if (Array.isArray(value) && value.every((item) => ['string', 'number', 'boolean'].includes(typeof item))) {
    return value.map((item) => displayCoverageValue(item)).join(', ');
  }
  return 'Composite value (verify)';
};

const skuMatchSummary = (sku: Sku): string => {
  const entries = Object.entries(sku.match || {});
  if (entries.length === 0) return 'Fallback rule: all unmatched requests';
  const visible = entries.slice(0, 3).map(([key, value]) => {
    const label = MATCH_DEFINITION_MAP.get(key)?.label || key;
    return `${label} ${displayCoverageValue(value)}`;
  });
  if (entries.length > visible.length) visible.push(`Plus ${entries.length - visible.length} `);
  return visible.join(' · ');
};

export default function SkuEditor({
  data, isTokenBilling, meterType, modelType, protocol, capability, coverageRevision,
  onChange, onCheckCoverage, previewResult, previewLoading, onPreview
}: Props) {
  const mt = (meterType || (isTokenBilling ? 'TOKEN' : '')).toUpperCase();
  const effectiveMeterType = (sku: Sku) => (sku.meterType || mt).toUpperCase();
  const hasTokenSku = isTokenBilling || data.skuList.some((sku) => effectiveMeterType(sku) === 'TOKEN');
  const enabledSkuCount = data.skuList.filter((sku) => sku.enabled).length;
  const pricedSkuCount = data.skuList.filter((sku) => sku.enabled
    && isSkuMainPriceConfigured(sku as unknown as Record<string, unknown>, mt)).length;
  const pixelTiers = data.imageOutputPixelTiers || [];
  const pixelTierInvalid = pixelTiers.length > 0 && (pixelTiers.some((tier, index) =>
    tier.price == null || tier.price < 0 || (index < pixelTiers.length - 1
      ? tier.maxPixels == null || tier.maxPixels <= 0
        || (index > 0 && tier.maxPixels <= (pixelTiers[index - 1].maxPixels || 0))
      : tier.maxPixels != null))
    || pixelTiers.some((tier) => (tier.price || 0) > Math.max(0, ...data.skuList
      .filter((sku) => sku.enabled).map((sku) => Number(sku.price || 0)))));
  const [matchDlgOpen, setMatchDlgOpen] = useState(false);
  const [matchTargetIdx, setMatchTargetIdx] = useState<number | null>(null);
  const [matchNewKey, setMatchNewKey] = useState('');
  const [coverage, setCoverage] = useState<ModelSkuCoverageReport | null>(null);
  const [coverageLoading, setCoverageLoading] = useState(false);
  const coverageRequestRef = React.useRef(false);
  const coverageSequenceRef = React.useRef(0);
  useEffect(() => {
    coverageSequenceRef.current += 1;
    setCoverage(null);
  }, [data, capability, coverageRevision, meterType, modelType, protocol]);
  const resolutionValues = [...(capability?.sizeOptions || [])];
  const resolutionLabels = new Set(resolutionValues.map((value) => formatSizeLabel(value).toLowerCase()));
  (PRESET_SIZE[modelType || ''] || []).forEach((value) => {
    const canonical = formatSizeLabel(value).toLowerCase();
    if (!resolutionLabels.has(canonical)) {
      resolutionLabels.add(canonical);
      resolutionValues.push(value);
    }
  });
  resolutionValues.sort(compareSizeOptions);
  const resolutionOptions = [
    { kind: 'pixel' as const, label: 'Pixel size' },
    { kind: 'p' as const, label: 'P resolution' },
    { kind: 'k' as const, label: 'K resolution' },
    { kind: 'other' as const, label: 'Model-specific spec' }
  ].map((group) => ({
    label: group.label,
    options: resolutionValues.filter((value) => classifySizeOption(value) === group.kind)
      .map((value) => ({ value, label: formatSizeLabel(value) }))
  })).filter((group) => group.options.length > 0);
  const capabilityWarnings: string[] = [];
  const rawImageLimit = modelType === 'text' ? capability?.maxInputImages : capability?.maxReferenceImages;
  const rawVideoLimit = modelType === 'text' ? capability?.maxInputVideos : capability?.maxReferenceVideos;
  const rawVideoSecondsLimit = modelType === 'text'
    ? capability?.maxInputVideoTotalDurationSeconds : capability?.referenceVideoMaxTotalDurationSeconds;
  const imageLimit = rawImageLimit == null ? null : Number(rawImageLimit);
  const videoLimit = rawVideoLimit == null ? null : Number(rawVideoLimit);
  const videoSecondsLimit = rawVideoSecondsLimit == null ? null : Number(rawVideoSecondsLimit);
  if (imageLimit != null && imageLimit >= 0 && Number(data.inputPricing?.image?.maxCount) > imageLimit) {
    capabilityWarnings.push(`Image billing cap exceeds capability limit ${imageLimit}`);
  }
  if (videoLimit != null && videoLimit >= 0 && Number(data.inputPricing?.video?.maxCount) > videoLimit) {
    capabilityWarnings.push(`Video billing cap exceeds capability limit ${videoLimit}`);
  }
  if (videoSecondsLimit != null && videoSecondsLimit >= 0
    && Number(data.inputPricing?.video?.maxSeconds) > videoSecondsLimit) {
    capabilityWarnings.push(`Video billed seconds cap exceeds capability limit ${videoSecondsLimit}`);
  }
  if (data.inputPricing?.image?.freeCount != null && data.inputPricing?.image?.maxCount != null
    && Number(data.inputPricing.image.freeCount) > Number(data.inputPricing.image.maxCount)) {
    capabilityWarnings.push('Free image count cannot exceed the billed image cap');
  }
  data.skuList.forEach((sku, index) => {
    const resolution = sku.match?.resolution;
    const values = scalarStrings(resolution);
    const supported = new Set((capability?.sizeOptions || []).map((value) => formatSizeLabel(value).toLowerCase()));
    // OpenAI image billing derives a tier from pixel dimensions before SKU matching.
    // A tier such as 2K is therefore valid even when sizeOptions stores 2048x2048.
    const derivedTiers = new Set<string>();
    if (modelType === 'image' && protocol === 'openai-image') {
      for (const size of capability?.sizeOptions || []) {
        if (String(size).toLowerCase() === 'auto') {
          derivedTiers.add('1k');
          continue;
        }
        const dimensions = String(size).match(/^(\d+)\s*[x×*]\s*(\d+)$/i);
        if (!dimensions) continue;
        const maxDimension = Math.max(Number(dimensions[1]), Number(dimensions[2]));
        derivedTiers.add(maxDimension >= 3840 ? '4k' : maxDimension >= 2048 ? '2k' : maxDimension >= 1024 ? '1k' : 'sd');
      }
    }
    const validTierInSku = values.some((value) => derivedTiers.has(String(value).toLowerCase()));
    if (values.some((value) => {
      const normalized = formatSizeLabel(value).toLowerCase();
      return supported.size > 0 && !supported.has(normalized) && !derivedTiers.has(normalized)
        && !(normalized === 'sd' && validTierInSku);
    })) {
      capabilityWarnings.push(`SKU-${index + 1} uses a spec not enabled in the capability`);
    }
    if ((sku.match?.audio === true || sku.match?.generateAudio === true) && capability?.supportsAudio !== true) {
      capabilityWarnings.push(`SKU-${index + 1} requires sound generation, but the capability is not enabled`);
    }
    if ((sku.match?.hasVideoInput === true || sku.match?.hasVideo === true) && capability?.supportsVideoInput !== true) {
      capabilityWarnings.push(`SKU-${index + 1} requires video input, but the capability is not enabled`);
    }
    const imageCountMax = finiteNumber(sku.match?.referenceImageCountMax);
    const inputVideoCountMax = finiteNumber(sku.match?.inputVideoCountMax);
    const referenceVideoCountMax = finiteNumber(sku.match?.referenceVideoCountMax);
    const referenceAudioCountMax = finiteNumber(sku.match?.referenceAudioCountMax);
    const inputVideoSecondsMax = finiteNumber(sku.match?.inputVideoSecondsMax);
    const audioLimit = capability?.maxReferenceAudios == null ? null : Number(capability.maxReferenceAudios);
    if (imageLimit != null && imageLimit >= 0 && imageCountMax != null && imageCountMax > imageLimit) {
      capabilityWarnings.push(`SKU-${index + 1} reference image count exceeds capability limit ${imageLimit}`);
    }
    if (videoLimit != null && videoLimit >= 0
      && [inputVideoCountMax, referenceVideoCountMax].some((value) => value != null && value > videoLimit)) {
      capabilityWarnings.push(`SKU-${index + 1} reference video count exceeds capability limit ${videoLimit}`);
    }
    if (audioLimit != null && audioLimit >= 0 && referenceAudioCountMax != null && referenceAudioCountMax > audioLimit) {
      capabilityWarnings.push(`SKU-${index + 1} reference audio count exceeds capability limit ${audioLimit}`);
    }
    if (videoSecondsLimit != null && videoSecondsLimit >= 0
      && inputVideoSecondsMax != null && inputVideoSecondsMax > videoSecondsLimit) {
      capabilityWarnings.push(`SKU-${index + 1} input video duration exceeds capability limit ${videoSecondsLimit}`);
    }
  });

  const update = (patch: Partial<SkuEditData>) => onChange({ ...data, ...patch });
  const checkCoverage = async () => {
    if (!onCheckCoverage || data.parseError || capability?.parseError || coverageRequestRef.current) return;
    const sequence = ++coverageSequenceRef.current;
    coverageRequestRef.current = true;
    setCoverageLoading(true);
    try {
      const result = await onCheckCoverage();
      if (sequence === coverageSequenceRef.current) setCoverage(result);
    } catch {
      // 统一请求拦截器负责错误提示；旧检查结果已经失效，不继续展示。
    } finally {
      coverageRequestRef.current = false;
      if (sequence === coverageSequenceRef.current) setCoverageLoading(false);
    }
  };
  const updateSku = (idx: number, patch: Partial<Sku>) => {
    const list = data.skuList.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    update({ skuList: list });
  };
  /** 更新规则级输入媒体计费（image / video 两段按需合并） */
  const updateInputPricing = (patch: Partial<InputPricing>) => {
    update({ inputPricing: { ...(data.inputPricing || {}), ...patch } });
  };
  /** 更新某条 SKU 的输入媒体计费覆盖 */
  const updateSkuInputPricing = (idx: number, patch: Partial<InputPricing>) => {
    const sku = data.skuList[idx];
    updateSku(idx, { inputPricing: { ...(sku.inputPricing || {}), ...patch } });
  };
  const [draggedSkuIndex, setDraggedSkuIndex] = useState<number | null>(null);
  const moveSku = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || to >= data.skuList.length) return;
    const list = [...data.skuList];
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    update({ skuList: list.map((sku, index) => ({ ...sku, priority: (index + 1) * 10 })) });
  };
  const addSku = () => update({ skuList: [...data.skuList, makeEmptySku(isTokenBilling, data.skuList.length + 1)] });
  const removeSku = (idx: number) => update({ skuList: data.skuList.filter((_, i) => i !== idx) });

  const openAddMatch = (idx: number) => {
    setMatchTargetIdx(idx);
    setMatchNewKey('');
    setMatchDlgOpen(true);
  };
  const confirmAddMatch = () => {
    if (!matchNewKey) { message.error('Select condition'); return; }
    if (matchTargetIdx === null) return;
    const sku = data.skuList[matchTargetIdx];
    const definition = MATCH_DEFINITION_MAP.get(matchNewKey);
    const defaultValue = definition?.kind === 'boolean' ? false : definition?.kind === 'number' ? 0 : '';
    updateSku(matchTargetIdx, { match: { ...sku.match, [matchNewKey]: defaultValue } });
    setMatchDlgOpen(false);
  };
  const removeMatchKey = (idx: number, key: string) => {
    const sku = data.skuList[idx];
    const next: Record<string, unknown> = { ...sku.match };
    delete next[key];
    updateSku(idx, { match: next });
  };
  const updateMatchValue = (idx: number, key: string, value: unknown) => {
    const sku = data.skuList[idx];
    updateSku(idx, { match: { ...sku.match, [key]: value } });
  };

  const renderMatchEditor = (idx: number, key: string, value: unknown) => {
    const definition = MATCH_DEFINITION_MAP.get(key);
    const invalidKnownValue = !!definition && (
      (definition.kind === 'number' && value != null && value !== ''
        && (typeof value === 'object' || !Number.isFinite(Number(value))))
      || (definition.kind === 'boolean' && typeof value !== 'boolean')
      || (definition.kind === 'enum' && scalarStrings(value).length === 0 && value !== '' && value != null)
    );
    if (!definition || invalidKnownValue) {
      const kind = Array.isArray(value) ? 'List' : value !== null && typeof value === 'object' ? 'Object' : typeof value;
      return (
        <Space size={6}>
          <Tag color={invalidKnownValue ? 'warning' : 'blue'}>{invalidKnownValue ? 'Keep unrecognized value' : 'Keep extended condition'}</Tag>
          <span style={{ fontSize: 12 }}>{key} ({kind})</span>
          <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => removeMatchKey(idx, key)} />
        </Space>
      );
    }
    let editor: React.ReactNode;
    if (definition.kind === 'number') {
      const parsed = value == null || value === '' ? null : typeof value === 'number' ? value : Number(value);
      const numericValue = parsed != null && Number.isFinite(parsed) ? parsed : null;
      editor = key.toLowerCase().includes('duration') || key.toLowerCase().includes('seconds')
        ? <DurationMatchInput value={numericValue} onChange={(next) => updateMatchValue(idx, key, next)} />
        : <InputNumber size="small" min={0} precision={0} style={{ width: 150 }}
            value={numericValue} onChange={(next) => updateMatchValue(idx, key, next ?? 0)} />;
    } else if (definition.kind === 'boolean') {
      editor = <Select size="small" style={{ width: 150 }} value={value === true}
        options={[{ value: true, label: 'Yes' }, { value: false, label: 'No' }]}
        onChange={(next) => updateMatchValue(idx, key, next)} />;
    } else {
      const options: any[] = key === 'resolution'
        ? resolutionOptions
        : key === 'audioMode'
          ? (capability?.audioModeOptions?.length ? capability.audioModeOptions : ['off', 'native', 'original'])
            .map((item) => ({ value: item, label: item }))
        : key === 'protocol' && protocol
          ? [{ value: protocol, label: protocol }]
        : (definition.options || []).map((item) => ({ value: item, label: item }));
      const selected = value == null || value === '' ? [] : scalarStrings(value);
      editor = <Select size="small" mode="tags" style={{ width: 220 }} value={selected} options={options}
        onChange={(next) => updateMatchValue(idx, key, next.length <= 1 ? next[0] || '' : next)} />;
    }
    return (
      <Space size={4} align="end" style={{ background: '#fff', padding: '4px 6px', borderRadius: 4, border: '1px solid #e5e7eb' }}>
        <Field label={definition.label} width={definition.kind === 'enum' ? 220 : 150}>{editor}</Field>
        <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => removeMatchKey(idx, key)} />
      </Space>
    );
  };

  return (
    <div>
      {data.parseError && <Alert type="error" showIcon style={{ marginBottom: 12 }}
        message="The existing billing configuration cannot be parsed"
        description="The structured editor will not silently rebuild invalid historical configuration as empty rules; repair it via controlled migration before editing SKUs." />}
      <div className="sku-editor__overview">
        <div className="sku-editor__overview-copy">
          <strong>SKU price table</strong>
          <span>Each SKU is a set of match conditions and official cost, matched by priority from low to high.</span>
        </div>
        <div className="sku-editor__stats" aria-label="SKU configuration stats">
          <div><span>All SKUs</span><strong>{data.skuList.length}</strong></div>
          <div><span>Enabled</span><strong>{enabledSkuCount}</strong></div>
          <div className={pricedSkuCount < enabledSkuCount ? 'warning' : ''}><span>Priced</span><strong>{pricedSkuCount}/{enabledSkuCount}</strong></div>
        </div>
        <Space className="sku-editor__actions" wrap>
          {onCheckCoverage && <Button size="small" loading={coverageLoading}
            disabled={data.parseError || capability?.parseError} onClick={checkCoverage}>Check price coverage</Button>}
          <Button size="small" type="primary" icon={<PlusOutlined />} onClick={addSku}>Add SKU</Button>
        </Space>
      </div>
      {modelType === 'image' && mt === 'PER_IMAGE' && (
        <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: 12, marginBottom: 12 }}>
          <Space wrap style={{ marginBottom: pixelTiers.length ? 10 : 0 }}>
            <strong>Settled by actual output pixels per image</strong>
            <Button size="small" disabled={data.parseError} onClick={() => update({
              imageOutputPixelTiers: pixelTiers.length ? [] : [
                { maxPixels: 2610000, price: null }, { maxPixels: null, price: null }
              ]
            })}>{pixelTiers.length ? 'Disable tiered pricing' : 'Enable tiered pricing'}</Button>
          </Space>
          {pixelTiers.length > 0 && <>
            <div style={{ color: '#64748b', marginBottom: 10 }}>
              Billed by the actual size of each image returned; the per-image SKU price above should be the highest tier, used to pre-freeze the maximum image count.
            </div>
            <Space direction="vertical" size={8} style={{ width: '100%' }}>
              {pixelTiers.map((tier, index) => <Space key={index} wrap align="end">
                <Field label={`Tier ${index + 1} · pixel limit`} width={170}>
                  {index === pixelTiers.length - 1 ? <Input value="Above pixels" disabled /> :
                    <InputNumber aria-label={`Tier ${index + 1} pixel limit`} min={1} precision={0}
                      value={tier.maxPixels} style={{ width: '100%' }}
                      onChange={(value) => update({ imageOutputPixelTiers: pixelTiers.map((item, i) =>
                        i === index ? { ...item, maxPixels: value } : item) })} />}
                </Field>
                <Field label="Base price (CNY/image)" width={170}>
                  <InputNumber aria-label={`Tier ${index + 1} base price`} min={0} precision={6}
                    value={tier.price} style={{ width: '100%' }}
                    onChange={(value) => update({ imageOutputPixelTiers: pixelTiers.map((item, i) =>
                      i === index ? { ...item, price: value } : item) })} />
                </Field>
                {index < pixelTiers.length - 1 && <Button size="small" danger
                  onClick={() => update({ imageOutputPixelTiers: pixelTiers.filter((_, i) => i !== index) })}>Remove</Button>}
              </Space>)}
              <Button size="small" disabled={data.parseError} onClick={() => update({
                imageOutputPixelTiers: [
                  ...pixelTiers.slice(0, -1),
                  { maxPixels: (pixelTiers[pixelTiers.length - 2]?.maxPixels || 0) + 1000000, price: null },
                  pixelTiers[pixelTiers.length - 1]
                ]
              })}>Add tier</Button>
            </Space>
            {pixelTierInvalid && <Alert type="error" showIcon style={{ marginTop: 10 }}
              message="Tiered pricing incomplete"
              description="Tier pixel limits must increase, the last tier covering anything above; each needs a price not higher than the highest per-image pre-freeze price of enabled SKUs." />}
          </>}
        </div>
      )}
      {coverage && (
        <div style={{ marginBottom: 12, padding: 10, border: '1px solid #e2e8f0', borderRadius: 8, background: '#f8fafc' }}>
          <Space wrap>
            <Tag color={COVERAGE_META[coverage.status].color}>{COVERAGE_META[coverage.status].label}</Tag>
            <span style={{ fontSize: 12, color: '#64748b' }}>Checked  {coverage.checkedCombinations}  finite combinations</span>
          </Space>
          {coverage.missingCombinations.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 4 }}>Examples of unpriced combinations (up to 50 returned by the server)</div>
              <Space direction="vertical" size={4} style={{ width: '100%' }}>
                {coverage.missingCombinations.map((combination, index) => (
                  <Space key={index} wrap size={4}>
                    <span style={{ color: '#94a3b8', fontSize: 12 }}>#{index + 1}</span>
                    {Object.entries(combination).map(([key, value]) => (
                      <Tag key={key}>{key}: {displayCoverageValue(value)}</Tag>
                    ))}
                  </Space>
                ))}
              </Space>
            </div>
          )}
          {coverage.conflicts.length > 0 && (
            <Alert type="error" showIcon style={{ marginTop: 8 }} message="SKUs of the same priority match together"
              description={coverage.conflicts.join('; ')} />
          )}
          {coverage.warnings.length > 0 && (
            <Alert type="warning" showIcon style={{ marginTop: 8 }} message="Check scope notes"
              description={coverage.warnings.join('; ')} />
          )}
          <div className="help-text" style={{ marginTop: 6 }}>
            The check covers only finite parameter domains declared by the model; it generates no rates and calls no model. Custom or infinite domains still need manual verification with real requests.
          </div>
        </div>
      )}
      {capabilityWarnings.length > 0 && (
        <Alert style={{ marginBottom: 12 }} type="warning" showIcon
          message="SKU conditions conflict with the current capability"
          description={Array.from(new Set(capabilityWarnings)).join('; ')} />
      )}
      {hasTokenSku && (
        <div style={{ marginBottom: 12 }}>
          <Space wrap>
            <span style={{ fontSize: 12, color: '#64748b' }}>Character:token ratio: </span>
            <InputNumber size="small" value={data.charToTokenRatio} min={1} max={10} onChange={(v) => update({ charToTokenRatio: v || 2 })} />
            <span style={{ fontSize: 12, color: '#64748b' }}>Usage billing: </span>
            <Select size="small" style={{ width: 160 }} value={data.usagePricingMode || 'AGGREGATE'}
              onChange={(v) => update({ usagePricingMode: v })}
              options={[{ value: 'AGGREGATE', label: 'AGGREGATE' }, { value: 'BUCKETED', label: 'BUCKETED' }]} />
          </Space>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
            <span style={{ fontSize: 12, color: '#64748b' }}>Allow overage deduction: </span>
            <Switch size="small" checked={data.allowExtraCharge === true}
              onChange={(checked) => update({ allowExtraCharge: checked })} />
            <span style={{ fontSize: 12, color: '#64748b' }}>
              When on, usage above the pre-frozen amount can be charged additionally; when off, settlement is capped at the frozen amount.
            </span>
          </div>
          <Alert style={{ marginTop: 8 }} type="info" showIcon
            message={data.usagePricingMode === 'BUCKETED'
              ? 'Bucketed mode: uncached, cache read and cache write are billed exclusively; answer output and thinking output are billed exclusively.'
              : 'Aggregate mode: still billed by total input/output; cache and thinking details are for audit only and not charged twice.'} />
        </div>
      )}

      {/* 规则级输入媒体计费：参考图/输入视频附加费默认值（0 或不填 = 不计费；SKU 内可按档位覆盖视频输入价） */}
      <div style={{ border: '1px dashed #cbd5e1', borderRadius: 8, padding: 10, marginBottom: 12, background: '#f8fafc' }}>
        <div style={{ fontWeight: 500, fontSize: 13, marginBottom: 6 }}>Input media billing (model default)</div>
        <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 8 }}>
          Reference images per image and input videos per second are added to the pre-charge; a price of 0 or empty = not billed. Vendor “first N free” can be configured directly without flattening prices.
        </div>
        <Space wrap align="end">
          <Field label="Input image list price (CNY/image)" width={180}>
            <InputNumber size="small" style={{ width: '100%' }} min={0} precision={8}
              value={data.inputPricing?.image?.unitPrice ?? null}
              onChange={(v) => updateInputPricing({ image: { ...(data.inputPricing?.image || {}), unitPrice: v } })} />
          </Field>
          <Field label="Free input images" width={150}>
            <InputNumber size="small" style={{ width: '100%' }} min={0} precision={0}
              value={data.inputPricing?.image?.freeCount ?? null}
              onChange={(v) => updateInputPricing({ image: { ...(data.inputPricing?.image || {}), freeCount: v } })} />
          </Field>
          <Field label="Billed image cap (empty = none)" width={170}>
            <InputNumber size="small" style={{ width: '100%' }} min={0} precision={0}
              value={data.inputPricing?.image?.maxCount ?? null}
              onChange={(v) => updateInputPricing({ image: { ...(data.inputPricing?.image || {}), maxCount: v } })} />
          </Field>
          <Field label="Input video list price (CNY/s)" width={180}>
            <InputNumber size="small" style={{ width: '100%' }} min={0} precision={8}
              value={data.inputPricing?.video?.unitPrice ?? null}
              onChange={(v) => updateInputPricing({ video: { ...(data.inputPricing?.video || {}), unitPrice: v } })} />
          </Field>
          <Field label="Billed video seconds cap (pre-charged if duration unknown)" width={220}>
            <InputNumber size="small" style={{ width: 120 }} min={0} step={0.1}
              value={data.inputPricing?.video?.maxSeconds ?? null}
              onChange={(v) => updateInputPricing({ video: { ...(data.inputPricing?.video || {}), maxSeconds: v } })} />
          </Field>
          <Field label="Input video clip limit (empty = none)" width={180}>
            <InputNumber size="small" style={{ width: 120 }} min={0} precision={0}
              value={data.inputPricing?.video?.maxCount ?? null}
              onChange={(v) => updateInputPricing({ video: { ...(data.inputPricing?.video || {}), maxCount: v } })} />
          </Field>
        </Space>
      </div>
      {data.skuList.length === 0 && (
        <div className="sku-editor__empty" role="status">
          <strong>SKU billing is on but there are no price rules</strong>
          <span>Add at least one enabled SKU with match conditions and official price to form a complete billing configuration.</span>
          <Button type="primary" icon={<PlusOutlined />} onClick={addSku}>Add the first SKU</Button>
        </div>
      )}
      {data.skuList.map((sku, idx) => {
        const skuPrice = skuPriceLabel(sku as unknown as Record<string, unknown>, effectiveMeterType(sku));
        const priceMissing = sku.enabled
          && !isSkuMainPriceConfigured(sku as unknown as Record<string, unknown>, mt);
        return (
        <div key={idx} className={`sku-editor__card${sku.enabled ? '' : ' disabled'}${priceMissing ? ' price-missing' : ''}`}
          onDragOver={(event) => { if (draggedSkuIndex !== null) event.preventDefault(); }}
          onDrop={(event) => { event.preventDefault(); if (draggedSkuIndex !== null) moveSku(draggedSkuIndex, idx); setDraggedSkuIndex(null); }}>
          <div className="sku-editor__card-header">
            <div className="sku-editor__card-identity">
              <span className="sku-editor__index">SKU-{idx + 1}</span>
              <div>
                <strong>{sku.skuName || 'Unnamed SKU'}</strong>
                <span>{sku.skuCode || 'No SKU code yet'}</span>
              </div>
            </div>
            <Space wrap>
              <Button size="small" icon={<ArrowUpOutlined />} disabled={idx === 0}
                aria-label={`Move up ${sku.skuName || `SKU-${idx + 1}`}`} onClick={() => moveSku(idx, idx - 1)} />
              <Button size="small" icon={<ArrowDownOutlined />} disabled={idx === data.skuList.length - 1}
                aria-label={`Move down ${sku.skuName || `SKU-${idx + 1}`}`} onClick={() => moveSku(idx, idx + 1)} />
              <span draggable aria-hidden="true"
                title="Drag to reorder SKUs, or use the up/down buttons on either side"
                style={{ cursor: 'grab', color: '#64748b', display: 'inline-flex', padding: 4 }}
                onDragStart={(event) => { setDraggedSkuIndex(idx); event.dataTransfer.effectAllowed = 'move'; }}
                onDragEnd={() => setDraggedSkuIndex(null)}><HolderOutlined /></span>
              <Tag color={priceMissing ? 'error' : sku.enabled ? 'success' : 'default'}>{sku.enabled ? skuPrice : 'Disabled'}</Tag>
              <Switch size="small" checked={sku.enabled} checkedChildren="Enabled" unCheckedChildren="Disabled"
                aria-label={`SKU-${idx + 1}Enabled state`} onChange={(v) => updateSku(idx, { enabled: v })} />
              <Button size="small" type="link" danger icon={<DeleteOutlined />} onClick={() => removeSku(idx)}>Delete</Button>
            </Space>
          </div>
          <div className="sku-editor__match-summary">{skuMatchSummary(sku)}</div>
          <Space wrap style={{ marginBottom: 8 }} align="end">
            <Field label="SKU code (unique ID, recorded in settlement snapshots)" width={200}>
              <Input size="small" placeholder="e.g. AGNES_VIDEO_V20_PER_TASK" value={sku.skuCode} onChange={(e) => updateSku(idx, { skuCode: e.target.value })} />
            </Field>
            <Field label="SKU name (shown in client billing details)" width={200}>
              <Input size="small" placeholder="e.g. Agnes Video v2.0 per call" value={sku.skuName} onChange={(e) => updateSku(idx, { skuName: e.target.value })} />
            </Field>
            <Field label="Priority (lower matches first)" width={130}>
              <InputNumber size="small" style={{ width: '100%' }} placeholder="1" value={sku.priority} min={1} onChange={(v) => updateSku(idx, { priority: v || 1 })} />
            </Field>
            <Field label="This SKU’s pricing basis (empty = inherit model)" width={210}>
              <Select
                size="small"
                allowClear
                placeholder={`Inherit: ${mt}`}
                value={sku.meterType || undefined}
                options={METER_TYPE_OPTIONS.map((o) => ({ label: o.label, value: o.value }))}
                onChange={(v) => updateSku(idx, { meterType: v || null })}
              />
            </Field>
            <Field label="Remarks (internal notes)" width={200}>
              <Input size="small" placeholder="e.g. official $0.005/s × 700" value={sku.remark} onChange={(e) => updateSku(idx, { remark: e.target.value })} />
            </Field>
          </Space>

          {/* 匹配条件 */}
          <div style={{ background: '#fafbfc', padding: 10, borderRadius: 6, marginBottom: 8 }}>
            <div style={{ fontSize: 12, color: '#64748b', marginBottom: 6 }}>
              Match conditions (this tier applies only when all are met; no conditions = catch-all):
            </div>
            <Space wrap align="end">
              {Object.entries(sku.match || {}).map(([key, value]) => (
                <React.Fragment key={key}>{renderMatchEditor(idx, key, value)}</React.Fragment>
              ))}
              <Button size="small" icon={<PlusOutlined />} onClick={() => openAddMatch(idx)}>Add condition</Button>
              {Object.keys(sku.match || {}).length === 0 && (
                <span style={{ color: '#94a3b8', fontSize: 12 }}>No conditions; this tier is the fallback price.</span>
              )}
            </Space>
          </div>

          {/* 价格（按计费口径显示对应单价列） */}
          <div className="sku-editor__price-section">
            <div className="sku-editor__section-title">
              <span>Official list price</span>
              <Tag color={priceMissing ? 'error' : 'blue'}>{skuPrice}</Tag>
            </div>
            {effectiveMeterType(sku) === 'TOKEN' ? (
              <Space wrap align="end">
                <Field label="Input list price (CNY/million tokens)" width={210}>
                  <InputNumber size="small" style={{ width: '100%' }} min={0} precision={8} value={sku.inputPricePerMillion} onChange={(v) => updateSku(idx, { inputPricePerMillion: v })} />
                </Field>
                <Field label="Output list price (CNY/million tokens)" width={210}>
                  <InputNumber size="small" style={{ width: '100%' }} min={0} precision={8} value={sku.outputPricePerMillion} onChange={(v) => updateSku(idx, { outputPricePerMillion: v })} />
                </Field>
                <Field label="Cache read list price (CNY/million tokens)" width={210}>
                  <InputNumber size="small" style={{ width: '100%' }} min={0} precision={8} value={sku.cachedInputPricePerMillion} onChange={(v) => updateSku(idx, { cachedInputPricePerMillion: v })} />
                </Field>
                <Field label="Cache write list price (CNY/million tokens)" width={210}>
                  <InputNumber size="small" style={{ width: '100%' }} min={0} precision={8} value={sku.cacheWritePricePerMillion} onChange={(v) => updateSku(idx, { cacheWritePricePerMillion: v })} />
                </Field>
                <Field label="Thinking output list price (CNY/million tokens)" width={210}>
                  <InputNumber size="small" style={{ width: '100%' }} min={0} precision={8} value={sku.reasoningPricePerMillion} onChange={(v) => updateSku(idx, { reasoningPricePerMillion: v })} />
                </Field>
              </Space>
            ) : effectiveMeterType(sku) === 'PER_SECOND' ? (
              <Space wrap align="end">
                <Field label="List price per second (CNY/s)" width={190}>
                  <InputNumber size="small" style={{ width: '100%' }} min={0} precision={8} value={sku.pricePerSecond} onChange={(v) => updateSku(idx, { pricePerSecond: v })} />
                </Field>
                <Field label="Package list price (legacy inheritance only; new configs need a per-second price)" width={360}>
                  <InputNumber size="small" style={{ width: 130 }} min={0} precision={6} value={sku.price} onChange={(v) => updateSku(idx, { price: v })} />
                </Field>
                <Field label="Input video list price (CNY/s, optional; overrides model-level input billing)" width={330}>
                  <InputNumber size="small" style={{ width: 130 }} min={0} precision={8}
                    value={sku.inputPricing?.video?.unitPrice ?? null}
                    onChange={(v) => updateSkuInputPricing(idx, { video: { ...(sku.inputPricing?.video || {}), unitPrice: v } })} />
                </Field>
                <div style={{ flexBasis: '100%' }}>
                  <label>Composite video token billing <Switch size="small" aria-label={`${sku.skuCode} composite video token billing`}
                    checked={sku.compositeVideoTokens != null} onChange={(enabled) => updateSku(idx, {
                      compositeVideoTokens: enabled ? { inputPricePerMillion: 0, textOutputPricePerMillion: 0,
                        reasoningPricePerMillion: 0, videoOutputPricePerMillion: 0, videoTokensPerSecond: null,
                        estimatedTextOutputTokens: 0, estimatedReasoningTokens: 0 } : null
                    })} /></label>
                  {sku.compositeVideoTokens && <>
                    <p>Only for this SKU: video is pre-frozen per second; input, answer and thinking are settled separately by actual tokens. Actual total input replaces the reference material estimate; the estimate flag is kept when usage is missing.</p>
                    <Space wrap align="end">{([
                      ['inputPricePerMillion', 'Input list price (CNY/million tokens)'],
                      ['textOutputPricePerMillion', 'Answer output list price (CNY/million tokens)'],
                      ['reasoningPricePerMillion', 'Thinking list price (CNY/million tokens)'],
                      ['videoOutputPricePerMillion', 'Video output list price (CNY/million tokens)'],
                      ['videoTokensPerSecond', 'Video token coefficient per second (required)'],
                      ['estimatedTextOutputTokens', 'Pre-frozen answer tokens'],
                      ['estimatedReasoningTokens', 'Pre-frozen thinking tokens']
                    ] as const).map(([key, label]) => <Field key={key} label={label} width={220}>
                      <InputNumber aria-label={`${sku.skuCode} ${label}`} min={0}
                        precision={key.startsWith('estimated') ? 0 : 8} style={{ width: '100%' }}
                        value={sku.compositeVideoTokens?.[key] as number | null}
                        onChange={(value) => updateSku(idx, { compositeVideoTokens: { ...sku.compositeVideoTokens!, [key]: value } })} />
                    </Field>)}</Space>
                  </>}
                </div>
              </Space>
            ) : effectiveMeterType(sku) === 'PER_CHAR' ? (
              <Space wrap align="end">
                <Field label="List price per character (CNY/character)" width={220}>
                  <InputNumber size="small" style={{ width: '100%' }} min={0} precision={8} value={sku.pricePerChar} onChange={(v) => updateSku(idx, { pricePerChar: v })} />
                </Field>
                <Field label="Price per call (legacy inheritance only; new configs need a character price)" width={350}>
                  <InputNumber size="small" style={{ width: 130 }} min={0} precision={6} value={sku.price} onChange={(v) => updateSku(idx, { price: v })} />
                </Field>
                <Field label="Fixed surcharge per call (CNY/call, can stack with character fee)" width={330}>
                  <InputNumber size="small" style={{ width: 150 }} min={0} precision={6}
                    value={sku.fixedSurcharge} onChange={(v) => updateSku(idx, { fixedSurcharge: v })} />
                </Field>
              </Space>
            ) : (
              <Space wrap align="end">
                <Field
                  label={effectiveMeterType(sku) === 'PER_IMAGE' && sku.outputPixelsPerUnit ? 'List price per output pixel unit (CNY/unit)'
                    : effectiveMeterType(sku) === 'PER_IMAGE' ? 'List price per image (CNY/image)'
                    : effectiveMeterType(sku) === 'PER_CREDIT' ? 'Price per provider credit (CNY/credit)'
                    : effectiveMeterType(sku) === 'SKU_PACKAGE' ? 'Package list price (CNY/call)'
                    : 'Fixed list price (CNY/call)'}
                  width={260}
                >
                  <InputNumber size="small" style={{ width: 130 }} min={0} precision={6} value={sku.price} onChange={(v) => updateSku(idx, { price: v })} />
                </Field>
                {effectiveMeterType(sku) === 'PER_IMAGE' && (
                  <>
                    <Field label="Output pixels covered per price unit (optional; e.g. 24000000 = 24 MP, partial units count as one)" width={380}>
                      <InputNumber size="small" style={{ width: '100%' }} min={1} precision={0}
                        value={sku.outputPixelsPerUnit} onChange={(v) => updateSku(idx, { outputPixelsPerUnit: v })} />
                    </Field>
                    <Field label="Input image list price (CNY/image, optional; overrides model-level input billing)" width={330}>
                      <InputNumber size="small" style={{ width: 130 }} min={0} precision={8}
                        value={sku.inputPricing?.image?.unitPrice ?? null}
                        onChange={(v) => updateSkuInputPricing(idx, { image: { ...(sku.inputPricing?.image || {}), unitPrice: v } })} />
                    </Field>
                    <Field label="Free input images (SKU override)" width={230}>
                      <InputNumber size="small" style={{ width: 130 }} min={0} precision={0}
                        value={sku.inputPricing?.image?.freeCount ?? null}
                        onChange={(v) => updateSkuInputPricing(idx, { image: { ...(sku.inputPricing?.image || {}), freeCount: v } })} />
                    </Field>
                  </>
                )}
                {effectiveMeterType(sku) === 'SKU_PACKAGE' && (
                  <>
                    <Field label="Input video list price (CNY/s, optional; overrides model-level input billing)" width={330}>
                      <InputNumber size="small" style={{ width: 130 }} min={0} precision={8}
                        value={sku.inputPricing?.video?.unitPrice ?? null}
                        onChange={(v) => updateSkuInputPricing(idx, { video: { ...(sku.inputPricing?.video || {}), unitPrice: v } })} />
                    </Field>
                    <Field label="Fixed surcharge per call (CNY/call)" width={240}>
                      <InputNumber size="small" style={{ width: 150 }} min={0} precision={6}
                        value={sku.fixedSurcharge} onChange={(v) => updateSku(idx, { fixedSurcharge: v })} />
                    </Field>
                  </>
                )}
              </Space>
            )}
          </div>
        </div>
        );
      })}

      {/* 试算 */}
      {data.skuList.length > 0 && (
        <TrialCalc isTokenBilling={hasTokenSku} loading={previewLoading} result={previewResult} onCalc={onPreview} />
      )}

      {/* 添加匹配条件弹窗 */}
      <Modal title="Add match condition" open={matchDlgOpen} onCancel={() => setMatchDlgOpen(false)} onOk={confirmAddMatch} width={460} destroyOnClose>
        <Form layout="vertical">
          <Form.Item label="Condition type" required help="For numeric ranges add lower and upper bounds separately; all conditions in one SKU must be met to match.">
            <Select
              showSearch
              placeholder="Select match condition"
              value={matchNewKey || undefined}
              onChange={setMatchNewKey}
              options={MATCH_DEFINITIONS
                .filter((definition) => !Object.prototype.hasOwnProperty.call(
                  data.skuList[matchTargetIdx ?? -1]?.match || {}, definition.key
                ))
                .map((definition) => ({ value: definition.key, label: definition.label }))}
            />
          </Form.Item>
          <Alert type="info" showIcon message="After adding, choose or enter values on the SKU card; historical extended conditions are kept but need no manual structured editing." />
        </Form>
      </Modal>
    </div>
  );
}

function TrialCalc({ isTokenBilling, loading, result, onCalc }: { isTokenBilling: boolean; loading: boolean; result: PreviewResult | null; onCalc: (i: number, o: number) => void }) {
  const [inputT, setInputT] = useState<number>(1000);
  const [outputT, setOutputT] = useState<number>(500);
  const MAX_TOKENS = 10_000_000; // 限制试算规模
  const snapshot = result?.snapshot;
  const calculatedInputTokens = Number(snapshot?.requestParams?.inputTokens ?? inputT);
  const calculatedOutputTokens = Number(snapshot?.requestParams?.outputTokens ?? outputT);
  const formatAmount = (value?: number) => {
    if (value == null || Number.isNaN(Number(value))) return '0';
    return Number(value).toLocaleString('en-US', { maximumFractionDigits: 8, useGrouping: false });
  };
  return (
    <div style={{ marginTop: 12, padding: 12, background: 'rgba(37, 99, 235, 0.04)', borderRadius: 8, border: '1px dashed rgba(37, 99, 235, 0.3)' }}>
      <div style={{ fontWeight: 500, fontSize: 13, marginBottom: 8, color: '#2563eb' }}><CalculatorOutlined /> Billing estimate</div>
      <Space wrap align="center">
        {isTokenBilling ? (
          <>
            <span style={{ fontSize: 12 }}>Input tokens:</span>
            <InputNumber size="small" min={0} max={MAX_TOKENS} style={{ width: 120 }} value={inputT} onChange={(v) => setInputT(v ?? 0)} />
            <span style={{ fontSize: 12 }}>Output tokens:</span>
            <InputNumber size="small" min={0} max={MAX_TOKENS} style={{ width: 120 }} value={outputT} onChange={(v) => setOutputT(v ?? 0)} />
          </>
        ) : (
          <span style={{ fontSize: 12, color: '#64748b' }}>The estimate uses the first SKU’s match conditions</span>
        )}
        <Button size="small" type="primary" loading={loading} onClick={() => onCalc(Math.min(inputT, MAX_TOKENS), Math.min(outputT, MAX_TOKENS))}>Estimate</Button>
      </Space>
      {result && (
        <div style={{ marginTop: 10, padding: '10px 12px', background: '#fff', borderRadius: 6, fontSize: 13, lineHeight: '22px' }}>
          <div>
            {result.skuCode && <span style={{ color: '#10b981', marginRight: 12 }}>✓ Matched: {result.skuCode}</span>}
            {result.amount != null && <span style={{ fontWeight: 600, color: '#dc2626' }}>Pre-charge: {formatAmount(result.amount)} credits</span>}
            {result.matched === false && <span style={{ color: '#dc2626' }}>{result.errorMessage || 'No billing rule matched'}</span>}
          </div>
          {snapshot && result.amount != null && (
            <>
              {isTokenBilling && snapshot.inputPricePerMillion != null && snapshot.outputPricePerMillion != null && (
                <div style={{ color: '#64748b' }}>
                  List price: ({formatAmount(calculatedInputTokens)} × {formatAmount(snapshot.inputPricePerMillion)} ÷ 1,000,000)
                  {' + '}({formatAmount(calculatedOutputTokens)} × {formatAmount(snapshot.outputPricePerMillion)} ÷ 1,000,000)
                  {' = '}{formatAmount(snapshot.baseAmount)} CNY
                </div>
              )}
              <div style={{ color: '#334155', fontWeight: 500 }}>
                Billing formula: {formatAmount(snapshot.baseAmount)} CNY
                {' × '}{formatAmount(snapshot.globalBillingMultiplier)} credits/CNY
                {' × '}{formatAmount(snapshot.modelBillingMultiplier)} = {formatAmount(result.amount)} credits
              </div>
              <div style={{ color: '#94a3b8', fontSize: 12 }}>
                List price × model base multiplier × model multiplier = final credits pre-charged
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
