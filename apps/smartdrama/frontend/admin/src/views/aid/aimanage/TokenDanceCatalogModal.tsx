import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Button, Descriptions, Divider, Empty, Input, Modal, Select, Space, Spin,
  Table, Tag, Tooltip, Typography, message
} from 'antd';
import { CloudDownloadOutlined, EyeOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { useNavigate } from 'react-router-dom';
import type { Provider } from './types';
import {
  getTokenDanceCatalogDetail,
  getTokenDanceCatalogStatus,
  importTokenDanceCatalogModels,
  listTokenDanceCatalog,
  previewTokenDanceCatalogModel,
  refreshTokenDanceCatalog,
  repairTokenDanceEmptyPricing,
  type TokenDanceCatalogCompatibility,
  type TokenDanceCatalogCostItem,
  type TokenDanceCatalogDetail,
  type TokenDanceCatalogPreview,
  type TokenDanceCatalogStatus,
  type TokenDanceCatalogSummary
} from '@/api/aid/aimanage';

interface Props {
  open: boolean;
  provider: Provider | null;
  onClose: () => void;
  onImported?: () => void | Promise<void>;
}

interface CostRow {
  key: string;
  kind: 'Tier' | 'SKU';
  rate: string | number;
  unit?: string;
  description?: string;
  conditions?: Record<string, unknown>;
}

const PROTOCOL_LABELS: Record<string, string> = {
  'openai:chat-completions': 'OpenAI Chat Completions',
  'openai:responses': 'OpenAI Responses',
  'anthropic:messages': 'Anthropic Messages',
  'ark:image-generations': 'Ark image generation',
  'openai:image-generations': 'OpenAI image generation',
  'seedance:generations': 'Seedance video task',
  'kling:text2video': 'Kling text to video',
  'kling:image2video': 'Kling image to video',
  'kling:omni-video': 'Kling Omni video',
  'wan3:video-synthesis': 'Tongyi Wan3 video',
  'happyhorse:video-synthesis': 'Tongyi dance video',
  'minimax:video_generation_v2': 'MiniMax video V2',
  'ark:tts': 'Ark dubbing',
  'ark:tts_ws': 'Ark streaming dubbing'
};

const FIELD_LABELS: Record<string, string> = {
  resolution: 'Definition', duration: 'Duration', size: 'Size', aspectRatio: 'Ratio',
  item: 'Meter item', unit: 'Range unit', lower: 'Lower bound', upper: 'Upper bound',
  quality: 'Quality', audio: 'Generate audio', imageCount: 'Image count',
  inputVideo: 'Input video', inputImage: 'Input image',
  inputModalities: 'Input modalities', outputModalities: 'Output modalities', allowedInputs: 'Allowed input',
  sizeOptions: 'Size/definition', aspectRatioOptions: 'Aspect ratio', durationOptions: 'Generation duration (s)',
  defaultSize: 'Default size/definition', defaultAspectRatio: 'Default aspect ratio',
  defaultDurationSeconds: 'Default generation duration (s)', allowCustomWH: 'Custom width/height allowed',
  outputFormatOptions: 'Output format', defaultOutputFormat: 'Default output format',
  maxPromptCharacters: 'Max characters for non-CJK prompts', maxPromptCharactersCjk: 'Max characters for CJK prompts', contextWindowTokens: 'Context tokens', maxOutputTokens: 'Max output tokens',
  maxInputImages: 'Input image limit', maxInputVideos: 'Input video limit',
  maxInputAudios: 'Input audio limit', maxInputDocuments: 'Input document limit', maxInputDocumentPages: 'Input document page limit',
  inputImageFormats: 'Input image formats', inputVideoFormats: 'Input video formats',
  minInputVideoDurationSeconds: 'Min seconds per video', maxInputVideoDurationSeconds: 'Max seconds per video',
  maxInputVideoTotalDurationSeconds: 'Total video seconds',
  minInputAudioDurationSeconds: 'Min seconds per audio', maxInputAudioDurationSeconds: 'Max seconds per audio',
  maxInputAudioTotalDurationSeconds: 'Total audio seconds',
  inputAudioFormats: 'Input audio formats', inputDocumentFormats: 'Input document formats',
  maxInputImageFileSizeMb: 'Max size per input image (MB)', maxInputVideoFileSizeMb: 'Max size per input video (MB)',
  maxInputAudioFileSizeMb: 'Max size per input audio (MB)', maxInputDocumentFileSizeMb: 'Max size per input document (MB)',
  maxReferenceImages: 'Reference image limit', minReferenceImages: 'Reference image minimum',
  referenceImageFormats: 'Reference image formats',
  referenceImageMinDimensionPixels: 'Min side per image (px)', referenceImageMaxDimensionPixels: 'Max side per image (px)',
  referenceImageMinPixels: 'Min total pixels per image', referenceImageMaxPixels: 'Max total pixels per image',
  referenceImageMinAspectRatio: 'Min reference image aspect ratio', referenceImageMaxAspectRatio: 'Max reference image aspect ratio',
  minOutputAspectRatio: 'Min output image aspect ratio', maxOutputAspectRatio: 'Max output image aspect ratio',
  referenceImageMaxFileSizeMb: 'Max size per reference image (MB)', maxInputMediaTotalFileSizeMb: 'Total of all input media (MB)',
  minReferenceVideos: 'Reference video minimum', maxReferenceVideos: 'Reference video limit',
  referenceVideoMinDurationSeconds: 'Min per reference video clip (s)', referenceVideoMaxDurationSeconds: 'Max per reference video clip (s)',
  referenceVideoMaxTotalDurationSeconds: 'Total reference video duration (s)', referenceVideoFormats: 'Reference video formats',
  referenceVideoMaxFileSizeMb: 'Max size per reference video (MB)',
  referenceVideoMinDimensionPixels: 'Reference video min side (px)', referenceVideoMaxDimensionPixels: 'Reference video max side (px)',
  referenceVideoMinAspectRatio: 'Reference video min aspect ratio', referenceVideoMaxAspectRatio: 'Reference video max aspect ratio',
  referenceVideoMinFps: 'Reference video min FPS', referenceVideoMaxFps: 'Reference video max FPS',
  minReferenceAudios: 'Reference audio minimum', maxReferenceAudios: 'Reference audio limit',
  referenceAudioMinDurationSeconds: 'Min per reference audio clip (s)', referenceAudioMaxDurationSeconds: 'Max per reference audio clip (s)',
  referenceAudioMaxTotalDurationSeconds: 'Total reference audio duration (s)', referenceAudioFormats: 'Reference audio formats',
  referenceAudioMaxFileSizeMb: 'Max size per reference audio (MB)', maxReferenceMaterials: 'Total reference material count limit',
  maxInputOutputVideoDurationSeconds: 'Combined input + output video (s)', supportsAudio: 'Audio generation supported',
  defaultAudio: 'Generate audio by default', audioModeOptions: 'Audio mode', audioTypes: 'Audio type',
  supportsBgm: 'Background music supported', supportsVoiceId: 'Voice selection supported', supportsVoiceControl: 'Voice control supported',
  supportsElements: 'Subject elements supported', maxElements: 'Subject element limit', elementTypeRequired: 'Subjects must declare a type',
  klingScenario: 'Kling protocol scene', videoScenario: 'General video scene',
  supportsVideoInput: 'Video input supported', supportsReferenceAudio: 'Reference audio supported',
  supportsBase64Image: 'Vendor supports Base64 images', supportsReasoning: 'Thinking supported',
  supportsStreaming: 'Streaming output', supportsToolCalling: 'Tool calls',
  supportsStructuredOutput: 'Structured output', supportsContextCaching: 'Context caching',
  supportsBuiltinTools: 'Built-in tools',
  supportsReasoningDisable: 'Thinking can be disabled', supportsReasoningContent: 'Return thinking content',
  supportsImageInput: 'Image input supported', supportsAudioInput: 'Audio input supported', supportsDocumentInput: 'Document input supported',
  audioOperation: 'Audio operation', ttsTextRequired: 'Dubbing text required', ttsVoiceRequired: 'Voice required',
  builtInVoiceOptions: 'Built-in voices', audioFormatOptions: 'Audio formats', defaultAudioFormat: 'Default audio format',
  audioSampleRateOptions: 'Sample rate', defaultAudioSampleRate: 'Default sample rate',
  supportsAudioStreaming: 'Streaming audio output', supportsTimestamp: 'Word/sentence timestamps',
  speechRateMin: 'Slowest speed', speechRateMax: 'Fastest speed', loudnessRateMin: 'Min volume', loudnessRateMax: 'Max volume',
  pitchMin: 'Min pitch', pitchMax: 'Max pitch', emotionOptions: 'Emotion options', supportsEmotionScale: 'Emotion intensity',
  voiceSampleRequired: 'Reference audio required', voiceSampleFormats: 'Reference audio formats', voiceSampleMaxFileSizeMb: 'Reference audio max size (MB)'
};

const CAPABILITY_DISPLAY_FIELDS = Object.keys(FIELD_LABELS).filter((key) => ![
  'resolution', 'duration', 'size', 'aspectRatio', 'item', 'unit', 'lower', 'upper',
  'quality', 'audio', 'imageCount', 'inputVideo', 'inputImage'
].includes(key));

const statusTag = (status?: string) => {
  if (status === 'CREATED_DISABLED') return <Tag color="success">Created (disabled)</Tag>;
  if (status === 'PROTOCOL_ADDED') return <Tag color="processing">Capability/protocol added</Tag>;
  if (status === 'UNCHANGED') return <Tag>Existing config unchanged</Tag>;
  if (status === 'VERIFIED') return <Tag color="success">Verified</Tag>;
  return <Tag color="warning">Unverified</Tag>;
};

const COMPATIBILITY_LABELS: Record<string, { label: string; color?: string }> = {
  IMPORTABLE: { label: 'Importable', color: 'success' },
  AID_INCOMPATIBLE: { label: 'Incompatible with SmartDrama', color: 'error' },
  UPGRADE_REQUIRED: { label: 'Upgrade required', color: 'warning' },
  PROTOCOL_UNSUPPORTED: { label: 'Protocol not supported', color: 'error' },
  CAPABILITY_UNSUPPORTED: { label: 'Capability not supported', color: 'error' },
  PRICING_INCOMPLETE: { label: 'SKU incomplete', color: 'warning' },
  CATALOG_UNVERIFIED: { label: 'Data to verify', color: 'warning' },
  DEPRECATED: { label: 'Disabled' },
  IMPORTED: { label: 'Imported', color: 'blue' },
  UPDATE_AVAILABLE: { label: 'Catalog update available', color: 'processing' }
};

const compatibilityTag = (compatibility?: TokenDanceCatalogCompatibility) => {
  if (!compatibility) return <Tag>Unknown</Tag>;
  const meta = COMPATIBILITY_LABELS[compatibility.status] || { label: compatibility.status };
  return <Space direction="vertical" size={2}>
    <Tooltip title={compatibility.reason}><Tag color={meta.color}>{meta.label}</Tag></Tooltip>
    {compatibility.status === 'AID_INCOMPATIBLE' && <Typography.Text type="secondary" style={{ fontSize: 12 }}>
      {compatibility.reason}; import forbidden, a catalog update will not lift this restriction
    </Typography.Text>}
  </Space>;
};

const compatibleProtocol = (model: TokenDanceCatalogSummary, protocol: string) =>
  model.compatibilityByProtocol?.[protocol];

const defaultProtocol = (model: TokenDanceCatalogSummary) =>
  model.supportedProtocols.find((protocol) => compatibleProtocol(model, protocol)?.selectable)
  || model.supportedProtocols.find((protocol) => compatibleProtocol(model, protocol)?.importable)
  || model.supportedProtocols[0];

const CATALOG_SOURCE_LABELS = {
  REMOTE: 'Online catalog',
  CACHE: 'Trusted cache',
  BUNDLED: 'Built-in catalog'
} as const;

const ACTIVATION_CHECK_LABELS: Record<string, string> = {
  PROTOCOL_RUNTIME_VERIFICATION_REQUIRED: 'Complete one real protocol integration with a valid TokenDance account',
  PRICING_COVERAGE_REQUIRED: 'Complete all cost billing combinations of the current protocol',
  CREDENTIAL_REQUIRED: 'Complete TokenDance authorization first',
  OFFICIAL_CAPABILITY_EVIDENCE_MISSING: 'Verifiable model capability data missing',
  OFFICIAL_CAPABILITY_DETAILS_MISSING: 'Model capability detail missing',
  OFFICIAL_PROTOCOL_CAPABILITY_MISSING: 'No capability definition for the current protocol',
  CHANNEL_VARIANT_HAS_NO_ORIGINAL_VENDOR_SPEC: 'This channel model has no dedicated vendor spec page',
  REFERENCE_IMAGE_FILE_LIMITS_MISSING: 'Reference image format, size or dimension limits not published',
  MEDIA_COUNT_AND_FILE_LIMITS_NOT_PUBLISHED: 'Input media count, format or file limits not published',
  EXACT_VENDOR_MODEL_PAGE_NOT_INDEXED: 'Vendor docs have not yet indexed this exact model',
  EXACT_ORIGINAL_VENDOR_MODEL_PAGE_NOT_FOUND: 'No vendor page found for this exact model yet',
  EXACT_VENDOR_MODEL_PAGE_NOT_FOUND: 'No vendor page found for this exact model yet',
  THINKING_DISABLE_BEHAVIOR_NOT_CONFIRMED: 'Behavior when thinking is disabled not yet confirmed by the vendor'
};

const activationCheckLabel = (value: string) => ACTIVATION_CHECK_LABELS[value] || value;

const protocolLabel = (value: string) => PROTOCOL_LABELS[value] || value;

const scalarText = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.map(scalarText).join(', ');
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, item]) => `${FIELD_LABELS[key] || key}: ${scalarText(item)}`)
      .join('; ');
  }
  return String(value);
};

const ConditionTags = ({ value }: { value?: Record<string, unknown> }) => {
  const entries = Object.entries(value || {});
  if (!entries.length) return <Typography.Text type="secondary">No extra conditions</Typography.Text>;
  return (
    <Space size={[4, 4]} wrap>
      {entries.map(([key, item]) => (
        <Tag key={key}>{FIELD_LABELS[key] || key}: {scalarText(item)}</Tag>
      ))}
    </Space>
  );
};

const costRows = (item: TokenDanceCatalogCostItem): CostRow[] => [
  ...(item.plans || []).map((plan, index) => ({
    key: `${item.id}-plan-${index}`,
    kind: 'Tier' as const,
    rate: plan.rate,
    unit: plan.unit,
    conditions: plan.range
  })),
  ...(item.skus || []).map((sku, index) => ({
    key: `${item.id}-sku-${index}`,
    kind: 'SKU' as const,
    rate: sku.rate,
    unit: sku.unit,
    description: sku.description,
    conditions: sku.specs
  }))
];

const COST_COLUMNS: ColumnsType<CostRow> = [
  { title: 'Type', dataIndex: 'kind', width: 70, render: (value) => <Tag>{value}</Tag> },
  { title: 'Applicable conditions', dataIndex: 'conditions', render: (value) => <ConditionTags value={value} /> },
  { title: 'Unit cost', dataIndex: 'rate', width: 120, render: (value) => <Typography.Text strong>¥{value}</Typography.Text> },
  { title: 'Billing unit', dataIndex: 'unit', width: 140, render: (value) => value || '-' },
  { title: 'Description', dataIndex: 'description', width: 150, render: (value) => value || '-' }
];

export default function TokenDanceCatalogModal({ open, provider, onClose, onImported }: Props) {
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState('');
  const [models, setModels] = useState<TokenDanceCatalogSummary[]>([]);
  const [catalogStatus, setCatalogStatus] = useState<TokenDanceCatalogStatus | null>(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogPageSize, setCatalogPageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [selectedProtocols, setSelectedProtocols] = useState<Record<string, string>>({});
  const [protocolChoices, setProtocolChoices] = useState<Record<string, string>>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [detail, setDetail] = useState<TokenDanceCatalogDetail | null>(null);
  const [preview, setPreview] = useState<TokenDanceCatalogPreview | null>(null);
  const scopeRef = useRef(0);
  // 按搜索词合并进行中的目录请求；切换搜索词不会遗失旧请求的去重键。
  const listRequestsRef = useRef<Map<string, Promise<any>>>(new Map());
  const listSequenceRef = useRef(0);
  const previewRequestsRef = useRef<Map<string, Promise<any[]>>>(new Map());
  const previewSequenceRef = useRef(0);
  const importConfirmRef = useRef(false);
  const importRequestRef = useRef(false);
  const repairPendingRef = useRef(false);
  const statusRequestRef = useRef<Promise<any> | null>(null);
  const refreshRequestRef = useRef<Promise<any> | null>(null);
  const [repairing, setRepairing] = useState(false);
  const providerId = provider?.id;

  const loadCatalog = async (search = keyword.trim(), scope = scopeRef.current) => {
    if (!providerId) return;
    const key = `${providerId}:${search.trim()}`;
    const sequence = ++listSequenceRef.current;
    let pending = listRequestsRef.current.get(key);
    if (!pending) {
      pending = listTokenDanceCatalog(providerId, search.trim() || undefined);
      listRequestsRef.current.set(key, pending);
    }
    setLoading(true);
    try {
      const response: any = await pending;
      if (scope === scopeRef.current && sequence === listSequenceRef.current) {
        setModels(response.data || []);
        setCatalogPage(1);
        void loadStatus(scope);
      }
    } catch (error: any) {
      if (scope === scopeRef.current && sequence === listSequenceRef.current) message.error(error?.message || 'Failed to load online model catalog');
    } finally {
      if (listRequestsRef.current.get(key) === pending) listRequestsRef.current.delete(key);
      if (scope === scopeRef.current && sequence === listSequenceRef.current) setLoading(false);
    }
  };

  const loadStatus = async (scope = scopeRef.current) => {
    let pending = statusRequestRef.current;
    if (!pending) {
      pending = getTokenDanceCatalogStatus();
      statusRequestRef.current = pending;
    }
    try {
      const response: any = await pending;
      if (scope === scopeRef.current) setCatalogStatus(response.data || null);
    } catch (error: any) {
      if (scope === scopeRef.current) message.error(error?.message || 'Failed to load catalog status');
    } finally {
      if (statusRequestRef.current === pending) statusRequestRef.current = null;
    }
  };

  const refreshCatalog = async () => {
    if (refreshRequestRef.current) return refreshRequestRef.current;
    const scope = scopeRef.current;
    setRefreshing(true);
    const pending = refreshTokenDanceCatalog();
    refreshRequestRef.current = pending;
    try {
      const response: any = await pending;
      if (scope !== scopeRef.current) return;
      const nextStatus = response.data || null;
      setCatalogStatus(nextStatus);
      await loadCatalog(keyword.trim(), scope);
      if (nextStatus?.checkError) message.warning(`Remote refresh failed; continuing to use ${nextStatus.source === 'CACHE' ? 'Trusted cache' : 'Built-in catalog'}`);
      else message.success('Online model catalog refreshed');
    } catch (error: any) {
      if (scope === scopeRef.current) message.error(error?.message || 'Failed to refresh online model catalog');
    } finally {
      if (refreshRequestRef.current === pending) refreshRequestRef.current = null;
      if (scope === scopeRef.current) setRefreshing(false);
    }
  };

  useEffect(() => {
    scopeRef.current += 1;
    const scope = scopeRef.current;
    setKeyword('');
    setModels([]);
    setCatalogStatus(null);
    setStatusFilter('ALL');
    setCatalogPage(1);
    setSelectedProtocols({});
    setProtocolChoices({});
    setPreviewOpen(false);
    setDetail(null);
    setPreview(null);
    // 目录加载成功后统一刷新状态，避免弹窗初始化重复查询状态。
    if (open && providerId) void loadCatalog('', scope);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, providerId]);

  const selectedKeys = useMemo(() => Object.keys(selectedProtocols), [selectedProtocols]);

  const filteredModels = useMemo(() => {
    if (statusFilter === 'ALL') return models;
    return models.filter((model) => Object.values(model.compatibilityByProtocol || {}).some((item) => {
      if (statusFilter === 'IMPORTABLE') return item.selectable;
      if (statusFilter === 'NEW') return item.status === 'IMPORTABLE';
      return item.status === statusFilter;
    }));
  }, [models, statusFilter]);

  const chooseRows = (keys: React.Key[]) => {
    const nextKeys = new Set(keys.map(String));
    setSelectedProtocols((current) => {
      const next: Record<string, string> = {};
      for (const model of filteredModels) {
        if (!nextKeys.has(model.modelId)) continue;
        const existing = current[model.modelId] || protocolChoices[model.modelId];
        const fallback = defaultProtocol(model);
        const selected = model.supportedProtocols.includes(existing) ? existing : fallback;
        if (selected && compatibleProtocol(model, selected)?.selectable) next[model.modelId] = selected;
      }
      return next;
    });
  };

  const chooseProtocol = (model: TokenDanceCatalogSummary, protocol: string) => {
    setProtocolChoices((current) => ({ ...current, [model.modelId]: protocol }));
    setSelectedProtocols((current) => {
      if (!Object.prototype.hasOwnProperty.call(current, model.modelId)) return current;
      const next = { ...current };
      if (compatibleProtocol(model, protocol)?.selectable) next[model.modelId] = protocol;
      else delete next[model.modelId];
      return next;
    });
  };

  const openPreview = async (model: TokenDanceCatalogSummary) => {
    if (!providerId) return;
    const protocol = selectedProtocols[model.modelId] || protocolChoices[model.modelId] || defaultProtocol(model);
    if (!protocol) {
      message.warning('This model has no usable access protocol');
      return;
    }
    const scope = scopeRef.current;
    const requestKey = `${providerId}:${model.modelId}:${protocol}`;
    const sequence = ++previewSequenceRef.current;
    let pending = previewRequestsRef.current.get(requestKey);
    if (!pending) {
      pending = Promise.all([
        getTokenDanceCatalogDetail(model.modelId),
        previewTokenDanceCatalogModel(providerId, model.modelId, protocol)
      ]);
      previewRequestsRef.current.set(requestKey, pending);
    }
    setPreviewOpen(true);
    setPreviewLoading(true);
    setDetail(null);
    setPreview(null);
    try {
      const [detailResponse, previewResponse]: any[] = await pending;
      if (scope !== scopeRef.current || sequence !== previewSequenceRef.current) return;
      setDetail(detailResponse.data || null);
      setPreview(previewResponse.data || null);
    } catch (error: any) {
      if (scope === scopeRef.current && sequence === previewSequenceRef.current) message.error(error?.message || 'Failed to load model import preview');
    } finally {
      if (previewRequestsRef.current.get(requestKey) === pending) previewRequestsRef.current.delete(requestKey);
      if (scope === scopeRef.current && sequence === previewSequenceRef.current) setPreviewLoading(false);
    }
  };

  const repairEmptyPricing = () => {
    if (!providerId || !preview?.canRepairEmptyPricing || preview.configVersion == null || repairPendingRef.current) return;
    repairPendingRef.current = true;
    const target = preview;
    const scope = scopeRef.current;
    let submitted = false;
    Modal.confirm({
      title: 'Repair SKUs with current catalog costs?',
      content: 'Repairs only when the catalog SKUs are empty, all disabled, or only all-zero priorities generated by early catalogs. Capability, multiplier and model enabled state are not changed, admin-modified prices or conditions are not overwritten, and past tasks still settle by their snapshot.',
      okText: 'Repair catalog SKUs',
      onCancel: () => { repairPendingRef.current = false; },
      onOk: async () => {
        if (submitted) return;
        submitted = true;
        setRepairing(true);
        try {
          await repairTokenDanceEmptyPricing(providerId, target.modelId, target.protocol, target.configVersion!);
          message.success('Catalog SKUs repaired; model enabled state unchanged');
          if (scope === scopeRef.current) {
            setPreviewOpen(false);
            try { await onImported?.(); }
            catch { message.warning('SKUs completed, but refreshing the model list failed. Refresh manually'); }
          }
        } catch (error: any) {
          message.error(error?.message || 'Completion failed. Reopen the preview and retry');
        } finally {
          repairPendingRef.current = false;
          setRepairing(false);
        }
      }
    });
  };

  const importSelected = () => {
    if (!providerId || !catalogStatus?.catalogVersion || importing || importConfirmRef.current
      || importRequestRef.current || !selectedKeys.length) return;
    const invalid = selectedKeys.filter((modelId) => {
      const model = models.find((item) => item.modelId === modelId);
      const protocol = selectedProtocols[modelId];
      return !model || !compatibleProtocol(model, protocol)?.selectable;
    });
    if (invalid.length) {
      message.warning('Catalog status changed. Refresh and select again');
      return;
    }
    importConfirmRef.current = true;
    Modal.confirm({
      title: `Import ${selectedKeys.length} model configurations?`,
      content: 'New models are created disabled; existing models and their capabilities, SKUs, multipliers and status are unchanged. Enable after verifying protocol, capability and cost coverage.',
      okText: 'Confirm import',
      cancelText: 'Cancel',
      onOk: async () => {
        if (importRequestRef.current) return;
        importRequestRef.current = true;
        setImporting(true);
        try {
          const selections = selectedKeys.map((modelId) => ({ modelId, protocol: selectedProtocols[modelId] }));
          const response: any = await importTokenDanceCatalogModels(providerId, catalogStatus.catalogVersion, selections);
          const results = response.data || [];
          const created = results.filter((item: any) => item.status === 'CREATED_DISABLED').length;
          const updated = results.filter((item: any) => item.status === 'PROTOCOL_ADDED').length;
          const unchanged = results.filter((item: any) => item.status === 'UNCHANGED').length;
          message.success(`Import complete: created and disabled ${created}, capabilities/protocols added ${updated}, existing config unchanged ${unchanged} `);
          setSelectedProtocols({});
          await loadCatalog(keyword.trim(), scopeRef.current);
          try {
            await onImported?.();
          } catch {
            message.warning('Models imported, but refreshing the list failed. Refresh manually');
          }
        } catch (error: any) {
          message.error(error?.message || 'Model catalog import failed');
          throw error;
        } finally {
          importRequestRef.current = false;
          importConfirmRef.current = false;
          setImporting(false);
        }
      },
      onCancel: () => { importConfirmRef.current = false; }
    });
  };

  const columns: ColumnsType<TokenDanceCatalogSummary> = [
    {
      title: 'Model', dataIndex: 'name', width: 250,
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>{row.name}</Typography.Text>
          <Typography.Text type="secondary" copyable={{ text: row.modelId }}>{row.modelId}</Typography.Text>
        </Space>
      )
    },
    {
      title: 'Input → output', dataIndex: 'architecture', width: 190,
      render: (_, row) => (
        <Space size={[4, 4]} wrap>
          {(row.architecture?.input_modalities || []).map((item) => <Tag key={`in-${item}`} color="blue">{item}</Tag>)}
          <span>→</span>
          {(row.architecture?.output_modalities || []).map((item) => <Tag key={`out-${item}`} color="purple">{item}</Tag>)}
        </Space>
      )
    },
    {
      title: 'Access protocol', dataIndex: 'supportedProtocols', width: 235,
      render: (_, row) => {
        const selected = selectedProtocols[row.modelId] || protocolChoices[row.modelId] || defaultProtocol(row);
        return (
          <Space direction="vertical" size={4} style={{ width: '100%' }}>
            <Select
              value={selected}
              options={row.supportedProtocols.map((value) => {
                const compatibility = compatibleProtocol(row, value);
                return {
                  value,
                  label: protocolLabel(value),
                  disabled: compatibility ? !compatibility.importable : true
                };
              })}
              onChange={(value) => chooseProtocol(row, value)}
              style={{ width: '100%' }}
              popupMatchSelectWidth={false}
            />
            {compatibilityTag(compatibleProtocol(row, selected))}
          </Space>
        );
      }
    },
    {
      title: 'Cost snapshot', dataIndex: 'costItemCount', width: 150,
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          <Typography.Text>{row.costItemCount}  billing items</Typography.Text>
          <Typography.Text type="secondary">{row.fetchedAt || '-'}</Typography.Text>
        </Space>
      )
    },
    {
      title: 'SKU coverage', key: 'pricing', width: 105,
      render: (_, row) => row.pricingCompleteByProtocol?.[
        selectedProtocols[row.modelId] || protocolChoices[row.modelId] || defaultProtocol(row)
      ] === true ? <Tag color="success">Complete</Tag> : <Tag color="warning">Unverified</Tag>
    },
    { title: 'Verification', dataIndex: 'verificationStatus', width: 90, render: statusTag },
    {
      title: 'Actions', key: 'action', width: 95, fixed: 'right',
      render: (_, row) => {
        const protocol = selectedProtocols[row.modelId] || protocolChoices[row.modelId] || defaultProtocol(row);
        const disabled = compatibleProtocol(row, protocol)?.status === 'PROTOCOL_UNSUPPORTED';
        return <Tooltip title={disabled ? 'This program does not implement this protocol yet. Upgrade first' : undefined}>
          <Button size="small" icon={<EyeOutlined />} disabled={disabled} onClick={() => openPreview(row)}>Preview</Button>
        </Tooltip>;
      }
    }
  ];

  const previewSkus = Array.isArray(preview?.billingRule?.skus) ? preview?.billingRule.skus : [];
  const allowedInputs = Array.isArray(preview?.capability?.allowedInputs)
    ? preview.capability.allowedInputs
      .filter((value) => ['string', 'number'].includes(typeof value)).map((value) => String(value)) : [];
  const capabilityEntries = CAPABILITY_DISPLAY_FIELDS
    .filter((key) => Object.prototype.hasOwnProperty.call(preview?.capability || {}, key))
    .map((key) => ({ key, value: preview?.capability?.[key] }));
  const evidence = preview?.capabilityEvidence;

  return (
    <>
      <Modal
        open={open}
        title={`${provider?.providerName || 'TokenDance'} · Online model catalog`}
        width={1220}
        footer={null}
        onCancel={onClose}
        destroyOnClose
        maskClosable={false}
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message="The catalog is verified by the server for signature, file digest and program compatibility; prices are model call costs, not revenue-share prices."
          description="New models are imported as disabled configurations only; the online catalog does not overwrite existing capabilities, SKUs, multipliers or enabled state."
        />
        {catalogStatus && (
          <div style={{ padding: 12, marginBottom: 12, border: '1px solid #f0f0f0', borderRadius: 8, background: '#fafafa' }}>
            <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 10 }} wrap>
              <Space wrap>
                <Typography.Text strong>Catalog {catalogStatus.catalogVersion}</Typography.Text>
                <Tag color={catalogStatus.source === 'REMOTE' ? 'success' : 'warning'}>
                  {CATALOG_SOURCE_LABELS[catalogStatus.source]}
                </Tag>
                {catalogStatus.stale && <Tag color="warning">Rolling back</Tag>}
              </Space>
              <Space>
                <Button icon={<ReloadOutlined />} loading={refreshing} onClick={refreshCatalog}>Refresh catalog</Button>
                <Button type="link" onClick={() => navigate('/system/upgrade')}>System upgrade</Button>
              </Space>
            </Space>
            <Descriptions size="small" column={4} items={[
              { key: 'app', label: 'Current program', children: catalogStatus.currentAppVersion },
              { key: 'minimum', label: 'Catalog minimum version', children: catalogStatus.minimumAppVersion },
              { key: 'count', label: 'Model count', children: catalogStatus.modelCount },
              { key: 'loaded', label: 'Loaded at', children: catalogStatus.loadedAt || '-' }
            ]} />
            {catalogStatus.checkError && <Alert style={{ marginTop: 8 }} type="warning" showIcon
              message="Online source unavailable; the current catalog can still be used safely" description={catalogStatus.checkError} />}
          </div>
        )}
        <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 12 }} wrap>
          <Space wrap>
            <Input.Search
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              onSearch={() => loadCatalog()}
              enterButton={<SearchOutlined />}
              allowClear
              placeholder="Search model name or model ID"
              style={{ width: 340 }}
              loading={loading}
            />
            <Select value={statusFilter} onChange={(value) => { setStatusFilter(value); setCatalogPage(1); }} style={{ width: 150 }} options={[
              { value: 'ALL', label: 'All models' },
              { value: 'IMPORTABLE', label: 'Importable only' },
              { value: 'NEW', label: 'Add model' },
              { value: 'IMPORTED', label: 'Imported' },
              { value: 'UPDATE_AVAILABLE', label: 'Catalog update available' },
              { value: 'UPGRADE_REQUIRED', label: 'Upgrade required' },
              { value: 'AID_INCOMPATIBLE', label: 'Incompatible with SmartDrama · import forbidden' },
              { value: 'DEPRECATED', label: 'Disabled' }
            ]} />
          </Space>
          <Space>
            <Typography.Text type="secondary">Selected  {selectedKeys.length}  models</Typography.Text>
            <Button
              type="primary"
              icon={<CloudDownloadOutlined />}
              loading={importing}
              disabled={!selectedKeys.length || !catalogStatus?.catalogVersion}
              onClick={importSelected}
            >Bulk import</Button>
          </Space>
        </Space>
        <Table<TokenDanceCatalogSummary>
          rowKey="modelId"
          loading={loading}
          dataSource={filteredModels}
          columns={columns}
          rowSelection={{
            selectedRowKeys: selectedKeys,
            onChange: chooseRows,
            getCheckboxProps: (row) => ({
              disabled: !row.supportedProtocols.some((protocol) => compatibleProtocol(row, protocol)?.selectable),
              title: row.supportedProtocols.some((protocol) => compatibleProtocol(row, protocol)?.selectable)
                ? undefined : 'No compatible protocol available to import'
            })
          }}
          onRow={(row) => ({
            style: row.supportedProtocols.some((protocol) => compatibleProtocol(row, protocol)?.status === 'AID_INCOMPATIBLE')
              ? undefined : row.supportedProtocols.some((protocol) => compatibleProtocol(row, protocol)?.importable)
              ? undefined : { opacity: 0.55, background: '#fafafa' }
          })}
          pagination={{
            current: Math.min(catalogPage, Math.max(1, Math.ceil(filteredModels.length / catalogPageSize))),
            pageSize: catalogPageSize,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            showTotal: (total) => `Total ${total} models`,
            onChange: (page, pageSize) => {
              setCatalogPage(pageSize === catalogPageSize ? page : 1);
              setCatalogPageSize(pageSize);
            }
          }}
          scroll={{ x: 1050, y: 'min(540px, 55vh)' }}
        />
      </Modal>

      <Modal
        open={previewOpen}
        title={detail ? `${detail.name} · Import preview` : 'Model import preview'}
        width={1060}
        footer={<Space>
          {preview?.canRepairEmptyPricing && <Button type="primary" loading={repairing} onClick={repairEmptyPricing}>Repair catalog SKUs</Button>}
          <Button onClick={() => setPreviewOpen(false)}>Close</Button>
        </Space>}
        onCancel={() => setPreviewOpen(false)}
        destroyOnClose
      >
        <Spin spinning={previewLoading}>
          {!previewLoading && (!detail || !preview) && <Empty description="No preview data" />}
          {detail && preview && (
            <>
              <Descriptions bordered size="small" column={3} items={[
                { key: 'id', label: 'Model ID', children: detail.modelId },
                { key: 'protocol', label: 'Access protocol', children: protocolLabel(preview.protocol) },
                { key: 'verified', label: 'Verification status', children: statusTag(preview.verificationStatus) },
                { key: 'compatibility', label: 'Program compatibility', children: compatibilityTag(preview.compatibility) },
                { key: 'action', label: 'Import action', children: preview.importAction === 'CREATE_DISABLED' ? 'Create as disabled model' : 'Keep existing model configuration' },
                { key: 'cost', label: 'Cost coverage', children: preview.pricingComplete
                  ? <Tag color="success">Complete; billing SKUs can be generated</Tag>
                  : <Tag color="warning">{preview.existingModelId ? 'Catalog cost unverified; existing SKUs unchanged' : 'Catalog cost unverified; new SKUs not enabled'}</Tag> },
                { key: 'context', label: 'Context length', children: detail.contextLength || '-' },
                { key: 'inputs', label: 'Input modalities', children: <Space wrap>{allowedInputs.map((item) => <Tag key={item}>{item}</Tag>)}</Space>, span: 2 },
                { key: 'skuCount', label: 'Generate SKU', children: `${previewSkus.length} items` },
                { key: 'code', label: 'Local model code', children: preview.localModelCode, span: 2 },
                { key: 'version', label: 'Existing config version', children: preview.configVersion ?? '-' },
                { key: 'catalogVersion', label: 'Catalog version', children: preview.catalogVersion || '-' },
                { key: 'abilityChanged', label: 'Capability differences', children: preview.existingModelId ? (preview.capabilityChanged ? <Tag color="warning">Catalog capability changed</Tag> : 'No change') : 'New model' },
                { key: 'billingChanged', label: 'SKU differences', children: preview.existingModelId ? (preview.billingChanged ? <Tag color="warning">Catalog cost changed</Tag> : 'No change') : 'New model' },
                { key: 'source', label: 'Cost source', children: detail.sourceUrl ? <Typography.Link href={detail.sourceUrl} target="_blank" rel="noreferrer">TokenDance model page</Typography.Link> : '-', span: 3 },
                { key: 'fetched', label: 'Snapshot time', children: detail.fetchedAt || '-', span: 3 }
              ]} />
              {!!preview.warnings?.length && (
                <Alert
                  type="warning"
                  showIcon
                  style={{ marginTop: 12 }}
                  message="Cost conversion check failed (reasons below)"
                  description={<ul style={{ margin: 0, paddingLeft: 20 }}>{preview.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
                />
              )}
              <Divider orientation="left">Capability and verification evidence</Divider>
              {capabilityEntries.length > 0 ? (
                <Descriptions bordered size="small" column={2} items={capabilityEntries.map(({ key, value }) => ({
                  key,
                  label: FIELD_LABELS[key] || key,
                  children: scalarText(value)
                }))} />
              ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="The catalog declares no capability that can be shown structurally" />}
              {evidence && (
                <div style={{ marginTop: 12 }}>
                  <Space wrap>
                    <Tag>Evidence: {evidence.evidenceStatus === 'VERIFIED' ? 'Verified' : 'To be added'}</Tag>
                    <Tag>Protocol coverage: {evidence.coverageStatus === 'COMPLETE' ? 'Complete' : 'To be added'}</Tag>
                    <Tag color={evidence.autoActivationAllowed ? 'success' : 'warning'}>
                      {evidence.autoActivationAllowed ? 'Auto enable allowed' : 'Auto enable forbidden'}
                    </Tag>
                  </Space>
                  {!!evidence.evidence?.length && <Space direction="vertical" size={2} style={{ width: '100%', marginTop: 8 }}>
                    {evidence.evidence.map((item) => <Typography.Link key={item.url} href={item.url} target="_blank" rel="noreferrer">{item.title}</Typography.Link>)}
                  </Space>}
                  {!!evidence.activationBlockers?.length && <Alert type="warning" showIcon style={{ marginTop: 8 }}
                    message="Pre-enable checks"
                    description={<ul style={{ margin: 0, paddingLeft: 20 }}>
                      {evidence.activationBlockers.map((item) => <li key={item}>{activationCheckLabel(item)}</li>)}
                    </ul>} />}
                  {!!evidence.requirements?.length && <div style={{ marginTop: 8 }}>
                    <Typography.Text strong>Official combination constraints</Typography.Text>
                    <Space direction="vertical" size={4} style={{ width: '100%', marginTop: 4 }}>
                      {evidence.requirements.map((requirement, index) => <ConditionTags key={index} value={requirement} />)}
                    </Space>
                  </div>}
                </div>
              )}
              <Divider orientation="left">Model call cost details (CNY)</Divider>
              {detail.items.map((item) => (
                <div key={item.id} style={{ marginBottom: 18 }}>
                  <Space style={{ marginBottom: 8 }}>
                    <Tooltip title={item.id}><Typography.Text strong>{item.id}</Typography.Text></Tooltip>
                    {item.mode && <Tag>{item.mode}</Tag>}
                  </Space>
                  <Table<CostRow>
                    size="small"
                    rowKey="key"
                    columns={COST_COLUMNS}
                    dataSource={costRows(item)}
                    pagination={false}
                  />
                </div>
              ))}
            </>
          )}
        </Spin>
      </Modal>
    </>
  );
}
