import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Button, Card, Checkbox, Col, Descriptions, Divider, Empty, Form, Input,
  InputNumber, Modal, Progress, Row, Select, Space, Spin, Steps, Table, Tag,
  Tooltip, Typography, Upload, message
} from 'antd';
import type { UploadFile, UploadProps } from 'antd';
import {
  AudioOutlined, CheckCircleOutlined, CloudUploadOutlined, DollarOutlined,
  ExperimentOutlined, SoundOutlined
} from '@ant-design/icons';
import {
  createVoiceWorkbenchTask,
  getVoiceWorkbenchCapabilities,
  getVoiceWorkbenchTask,
  publishVoiceWorkbenchResult,
  quoteVoiceWorkbench,
  uploadVoiceWorkbenchSample,
  type VoiceWorkbenchCapabilities,
  type VoiceWorkbenchOperation,
  type VoiceWorkbenchOperationCapability,
  type VoiceWorkbenchPublishResult,
  type VoiceWorkbenchQuote,
  type VoiceWorkbenchRequestFields,
  type VoiceWorkbenchSample,
  type VoiceWorkbenchTask
} from '@/api/aid/voicelibrary';
import { AGE_RANGE_OPTIONS, GENDER_OPTIONS, LANGUAGE_OPTIONS } from './constants';

interface Props {
  open: boolean;
  modelOptions: any[];
  onClose: () => void;
  onPublished?: () => void | Promise<void>;
}

interface WorkbenchForm {
  modelId: number;
  voiceCode?: string;
  text?: string;
  description?: string;
  rightsConfirmed?: boolean;
  audioFormat?: string;
  sampleRate?: number;
  speechRate?: number;
  loudnessRate?: number;
  pitch?: number;
  emotion?: string;
  optimizeTextPreview?: boolean;
}

const OPERATION_META: Record<VoiceWorkbenchOperation, { label: string; description: string; icon: React.ReactNode }> = {
  SYNTHESIZE: { label: 'Dubbing preview', description: 'Generate a site-owner preview audio with an existing voice', icon: <SoundOutlined /> },
  REFERENCE_CLONE: { label: 'Reference sample cloning', description: 'This request carries a reference recording for zero-shot cloning', icon: <AudioOutlined /> },
  DESIGN: { label: 'Voice design', description: 'Design a new voice from a text description and generate a preview', icon: <ExperimentOutlined /> }
};

const TASK_TERMINAL = new Set(['SUCCEEDED', 'FAILED', 'CANCELLED', 'CLOSED']);

const taskColor = (status?: string) => {
  if (status === 'SUCCEEDED') return 'success';
  if (status === 'FAILED' || status === 'CANCELLED' || status === 'CLOSED') return 'error';
  return 'processing';
};

const formatMoney = (value?: number, currency = 'CNY') => {
  if (value == null) return '-';
  return `${Number(value).toLocaleString('en-US', { maximumFractionDigits: 8 })} ${currency}`;
};

const formatDuration = (durationMs?: number) => {
  if (durationMs == null) return '-';
  return `${(durationMs / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 })} s`;
};

const makeIdempotencyKey = () => typeof crypto.randomUUID === 'function'
  ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function VoiceWorkbenchWizard({ open, modelOptions, onClose, onPublished }: Props) {
  const [form] = Form.useForm<WorkbenchForm>();
  const [publishForm] = Form.useForm();
  const [step, setStep] = useState(0);
  const [operation, setOperation] = useState<VoiceWorkbenchOperation | null>(null);
  const [capabilities, setCapabilities] = useState<VoiceWorkbenchCapabilities | null>(null);
  const [capabilityLoading, setCapabilityLoading] = useState(false);
  const [sample, setSample] = useState<VoiceWorkbenchSample | null>(null);
  const [sampleFiles, setSampleFiles] = useState<UploadFile[]>([]);
  const [sampleUploading, setSampleUploading] = useState(false);
  const [quote, setQuote] = useState<VoiceWorkbenchQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [chargeConfirmed, setChargeConfirmed] = useState(false);
  const [task, setTask] = useState<VoiceWorkbenchTask | null>(null);
  const [taskCreating, setTaskCreating] = useState(false);
  const [publishResult, setPublishResult] = useState<VoiceWorkbenchPublishResult | null>(null);
  const [publishing, setPublishing] = useState(false);
  const scopeRef = useRef(0);
  const capabilityRequestsRef = useRef<Map<number, Promise<any>>>(new Map());
  const capabilitySequenceRef = useRef(0);
  const sampleRequestRef = useRef(false);
  const quoteRequestRef = useRef(false);
  const createRequestRef = useRef(false);
  const publishRequestRef = useRef(false);
  const pollTimerRef = useRef<number | null>(null);
  const pollRequestRef = useRef(false);
  const taskFlowRef = useRef(0);
  const sampleFlowRef = useRef(0);
  const quoteFlowRef = useRef(0);
  const idempotencyKeyRef = useRef('');
  const selectedModelId = Form.useWatch('modelId', form);
  const rightsConfirmed = Form.useWatch('rightsConfirmed', form) === true;
  const selectedAudioFormat = Form.useWatch('audioFormat', form);
  const optimizeTextPreview = Form.useWatch('optimizeTextPreview', form) === true;

  const clearPoll = () => {
    if (pollTimerRef.current != null) window.clearTimeout(pollTimerRef.current);
    pollTimerRef.current = null;
    pollRequestRef.current = false;
  };

  useEffect(() => {
    scopeRef.current += 1;
    taskFlowRef.current += 1;
    sampleFlowRef.current += 1;
    quoteFlowRef.current += 1;
    clearPoll();
    form.resetFields();
    publishForm.resetFields();
    setStep(0);
    setOperation(null);
    setCapabilities(null);
    setCapabilityLoading(false);
    setSample(null);
    setSampleFiles([]);
    setSampleUploading(false);
    setQuote(null);
    setQuoteLoading(false);
    setChargeConfirmed(false);
    setTask(null);
    setTaskCreating(false);
    setPublishResult(null);
    setPublishing(false);
    idempotencyKeyRef.current = '';
    if (open) form.setFieldsValue({ rightsConfirmed: false });
    return clearPoll;
  }, [form, open, publishForm]);

  const invalidateQuote = () => {
    quoteFlowRef.current += 1;
    setQuote(null);
    setChargeConfirmed(false);
    idempotencyKeyRef.current = '';
    if (step > 1 && !task) setStep(1);
  };

  const selectModel = async (modelId: number) => {
    form.setFieldValue('modelId', modelId);
    setOperation(null);
    sampleFlowRef.current += 1;
    setCapabilities(null);
    setSample(null);
    setSampleFiles([]);
    invalidateQuote();
    const scope = scopeRef.current;
    const sequence = ++capabilitySequenceRef.current;
    let pending = capabilityRequestsRef.current.get(modelId);
    if (!pending) {
      pending = getVoiceWorkbenchCapabilities(modelId);
      capabilityRequestsRef.current.set(modelId, pending);
    }
    setCapabilityLoading(true);
    try {
      const response: any = await pending;
      if (scope === scopeRef.current && sequence === capabilitySequenceRef.current
        && form.getFieldValue('modelId') === modelId) {
        setCapabilities(response.data || null);
      }
    } catch (error: any) {
      if (scope === scopeRef.current && sequence === capabilitySequenceRef.current) {
        message.error(error?.message || 'Failed to load model voice capability');
      }
    } finally {
      if (capabilityRequestsRef.current.get(modelId) === pending) capabilityRequestsRef.current.delete(modelId);
      if (scope === scopeRef.current && sequence === capabilitySequenceRef.current) setCapabilityLoading(false);
    }
  };

  const operationCapability = useMemo(() => capabilities?.operations?.find(
    (item) => item.operation === operation
  ) || null, [capabilities, operation]);

  const selectOperation = (item: VoiceWorkbenchOperationCapability) => {
    if (!item.supported) return;
    setOperation(item.operation);
    sampleFlowRef.current += 1;
    setSample(null);
    setSampleFiles([]);
    invalidateQuote();
    form.setFieldsValue({
      voiceCode: undefined, text: undefined, description: undefined,
      audioFormat: item.audioFormats?.[0], sampleRate: item.sampleRates?.[0],
      speechRate: undefined, loudnessRate: undefined, pitch: undefined, emotion: undefined,
      optimizeTextPreview: false,
      rightsConfirmed: false
    });
  };

  const required = (field: string) => operationCapability?.requiredFields?.includes(field) === true;
  const supported = (field: string) => required(field)
    || operationCapability?.optionalFields?.includes(field) === true;
  const needsSample = required('sourceFileId')
    || operation === 'REFERENCE_CLONE';
  const showVoiceCode = required('voiceCode') || supported('voiceCode')
    || operation === 'SYNTHESIZE';
  const showText = required('text') || supported('text')
    || operation === 'SYNTHESIZE' || operation === 'REFERENCE_CLONE' || operation === 'DESIGN';
  const showDescription = required('description') || supported('description') || operation === 'DESIGN';

  const buildRequest = (values: WorkbenchForm): VoiceWorkbenchRequestFields => ({
    modelId: values.modelId,
    operation: operation!,
    voiceCode: values.voiceCode?.trim() || undefined,
    text: values.text?.trim() || undefined,
    sourceFileId: sample?.fileId,
    description: values.description?.trim() || undefined,
    rightsConfirmed: values.rightsConfirmed === true,
    audioFormat: values.audioFormat,
    sampleRate: values.sampleRate,
    speechRate: values.speechRate,
    loudnessRate: values.loudnessRate,
    pitch: values.pitch,
    emotion: values.emotion?.trim() || undefined,
    optimizeTextPreview: operation === 'DESIGN' ? values.optimizeTextPreview === true : undefined
  });

  const validateForQuote = async () => {
    const values = await form.validateFields();
    if (!operation || !operationCapability?.supported) throw new Error('Select an operation the model supports');
    if (needsSample && (!sample?.verified || !sample.fileId)) throw new Error('Upload reference audio that passes server validation first');
    if (values.rightsConfirmed !== true) throw new Error('Confirm you hold the legal license for the text, voice and reference audio');
    return buildRequest(values);
  };

  const requestQuote = async () => {
    if (quoteRequestRef.current) return;
    let requestFields: VoiceWorkbenchRequestFields;
    try {
      requestFields = await validateForQuote();
    } catch (error: any) {
      message.warning(error?.message || 'Complete the operation parameters');
      return;
    }
    const scope = scopeRef.current;
    const flow = quoteFlowRef.current;
    quoteRequestRef.current = true;
    setQuoteLoading(true);
    try {
      const response: any = await quoteVoiceWorkbench(requestFields);
      if (scope !== scopeRef.current || flow !== quoteFlowRef.current) return;
      const next = response.data as VoiceWorkbenchQuote;
      setQuote(next);
      setChargeConfirmed(false);
      idempotencyKeyRef.current = makeIdempotencyKey();
      setStep(2);
    } catch (error: any) {
      if (scope === scopeRef.current && flow === quoteFlowRef.current) message.error(error?.message || 'Cost quote failed');
    } finally {
      quoteRequestRef.current = false;
      if (scope === scopeRef.current && flow === quoteFlowRef.current) setQuoteLoading(false);
    }
  };

  const pollTask = (view: VoiceWorkbenchTask, scope: number, flow: number) => {
    if (scope !== scopeRef.current || flow !== taskFlowRef.current || TASK_TERMINAL.has(view.status)) return;
    pollTimerRef.current = window.setTimeout(async () => {
      if (pollRequestRef.current || scope !== scopeRef.current || flow !== taskFlowRef.current) return;
      pollRequestRef.current = true;
      try {
        const response: any = await getVoiceWorkbenchTask(view.taskId);
        if (scope !== scopeRef.current || flow !== taskFlowRef.current) return;
        const next = response.data as VoiceWorkbenchTask;
        setTask(next);
        pollTask(next, scope, flow);
      } catch {
        if (scope === scopeRef.current && flow === taskFlowRef.current) pollTask(view, scope, flow);
      } finally {
        pollRequestRef.current = false;
      }
    }, 2500);
  };

  const createTask = async () => {
    if (!quote?.quoteRef || !['READY', 'FREE'].includes(quote.pricingStatus) || !chargeConfirmed || createRequestRef.current) return;
    let requestFields: VoiceWorkbenchRequestFields;
    try {
      requestFields = await validateForQuote();
    } catch (error: any) {
      message.warning(error?.message || 'Parameters changed. Quote again');
      invalidateQuote();
      setStep(1);
      return;
    }
    const scope = scopeRef.current;
    const flow = ++taskFlowRef.current;
    createRequestRef.current = true;
    setTaskCreating(true);
    try {
      const response: any = await createVoiceWorkbenchTask({
        ...requestFields,
        quoteRef: quote.quoteRef,
        chargeConfirmed: true,
        idempotencyKey: idempotencyKeyRef.current
      });
      if (scope !== scopeRef.current || flow !== taskFlowRef.current) return;
      const next = response.data as VoiceWorkbenchTask;
      setTask(next);
      setStep(3);
      pollTask(next, scope, flow);
    } catch (error: any) {
      if (scope === scopeRef.current && flow === taskFlowRef.current) message.error(error?.message || 'Failed to create voice task');
    } finally {
      createRequestRef.current = false;
      if (scope === scopeRef.current && flow === taskFlowRef.current) setTaskCreating(false);
    }
  };

  const saveVoice = async (publishStatus: 'DRAFT' | 'PUBLISHED') => {
    if (!task || task.status !== 'SUCCEEDED' || publishRequestRef.current) return;
    let values: any;
    try {
      values = await publishForm.validateFields();
    } catch {
      return;
    }
    publishRequestRef.current = true;
    setPublishing(true);
    const scope = scopeRef.current;
    const flow = taskFlowRef.current;
    try {
      const response: any = await publishVoiceWorkbenchResult({
        taskId: task.taskId,
        targetModelId: values.targetModelId,
        name: values.name.trim(),
        publishStatus,
        language: values.language,
        gender: values.gender,
        ageRange: values.ageRange
      });
      if (scope !== scopeRef.current || flow !== taskFlowRef.current) return;
      const next = response.data as VoiceWorkbenchPublishResult;
      setPublishResult(next);
      message.success(publishStatus === 'DRAFT' ? 'Voice draft saved' : 'Voice officially published');
      await onPublished?.();
    } catch (error: any) {
      if (scope === scopeRef.current && flow === taskFlowRef.current) message.error(error?.message || 'Failed to save voice');
    } finally {
      publishRequestRef.current = false;
      if (scope === scopeRef.current && flow === taskFlowRef.current) setPublishing(false);
    }
  };

  const sampleUploadProps: UploadProps = {
    accept: operationCapability?.sampleLimit?.formats?.map((item) => `.${item.replace(/^\./, '')}`).join(',') || 'audio/*',
    maxCount: 1,
    fileList: sampleFiles,
    disabled: !selectedModelId || !operationCapability?.supported || !rightsConfirmed,
    beforeUpload: (file) => {
      const limit = operationCapability?.sampleLimit;
      const extension = file.name.split('.').pop()?.toLowerCase();
      if (limit?.formats?.length && (!extension || !limit.formats.map((item) => item.replace(/^\./, '').toLowerCase()).includes(extension))) {
        message.error(`Only ${limit.formats.join(', ')} format supported`);
        return Upload.LIST_IGNORE;
      }
      if (limit?.maxBytes && file.size > limit.maxBytes) {
        message.error(`Sample file cannot exceed ${(limit.maxBytes / 1024 / 1024).toLocaleString('en-US', { maximumFractionDigits: 2 })}MiB`);
        return Upload.LIST_IGNORE;
      }
      return true;
    },
    customRequest: async ({ file, onError, onSuccess }) => {
      if (!selectedModelId || !rightsConfirmed || sampleRequestRef.current) {
        onError?.(new Error('Confirm voice authorization first'));
        return;
      }
      sampleRequestRef.current = true;
      const flow = ++sampleFlowRef.current;
      const scope = scopeRef.current;
      const requestedModelId = selectedModelId;
      const requestedOperation = operation;
      setSampleUploading(true);
      try {
        const response: any = await uploadVoiceWorkbenchSample(selectedModelId, file as File, true);
        const next = response.data as VoiceWorkbenchSample;
        if (!next?.verified) throw new Error('The server could not verify sample metadata');
        if (scope !== scopeRef.current || flow !== sampleFlowRef.current
          || requestedModelId !== form.getFieldValue('modelId') || requestedOperation !== operation) return;
        setSample(next);
        invalidateQuote();
        onSuccess?.(next);
      } catch (error: any) {
        if (scope === scopeRef.current && flow === sampleFlowRef.current
          && requestedModelId === form.getFieldValue('modelId') && requestedOperation === operation) {
          setSample(null);
          onError?.(error);
        }
      } finally {
        sampleRequestRef.current = false;
        if (scope === scopeRef.current && flow === sampleFlowRef.current) setSampleUploading(false);
      }
    },
    onChange: ({ fileList }) => setSampleFiles(fileList.slice(-1)),
    onRemove: () => {
      sampleFlowRef.current += 1;
      setSample(null);
      setSampleFiles([]);
      invalidateQuote();
      return true;
    }
  };

  const operationStep = (
    <Spin spinning={capabilityLoading}>
      <Form.Item name="modelId" label="Audio model" rules={[{ required: true, message: 'Select an audio model' }]}>
        <Select
          showSearch
          optionFilterProp="label"
          placeholder="Select a model to read its real voice capability"
          options={modelOptions.map((model) => ({
            value: model.id,
            label: `${model.modelName} (${model.modelCode})`
          }))}
          onChange={selectModel}
        />
      </Form.Item>
      {selectedModelId && capabilities && (
        <Row gutter={[12, 12]}>
          {capabilities.operations.map((item) => {
            const meta = OPERATION_META[item.operation];
            const active = operation === item.operation;
            return (
              <Col span={12} key={item.operation}>
                <Tooltip title={!item.supported ? item.disabledReason || 'Not supported by the current model' : undefined}>
                  <Card
                    size="small"
                    hoverable={item.supported}
                    onClick={() => selectOperation(item)}
                    style={{
                      cursor: item.supported ? 'pointer' : 'not-allowed',
                      opacity: item.supported ? 1 : 0.55,
                      borderColor: active ? '#1677ff' : undefined,
                      background: active ? '#f0f7ff' : undefined
                    }}
                  >
                    <Space align="start">
                      <span style={{ color: active ? '#1677ff' : undefined, fontSize: 18 }}>{meta?.icon}</span>
                      <div>
                        <Space><Typography.Text strong>{meta?.label || item.operation}</Typography.Text>
                          {item.supported ? <Tag color="success">Supported</Tag> : <Tag>Not supported</Tag>}
                        </Space>
                        <div style={{ color: '#64748b', fontSize: 12, marginTop: 3 }}>{meta?.description}</div>
                        {!item.supported && item.disabledReason && <div style={{ color: '#b45309', fontSize: 12 }}>{item.disabledReason}</div>}
                      </div>
                    </Space>
                  </Card>
                </Tooltip>
              </Col>
            );
          })}
        </Row>
      )}
      {selectedModelId && capabilities && capabilities.operations.every((item) => !item.supported) && (
        <Empty description="No voice workbench operation is connected for this model yet" />
      )}
    </Spin>
  );

  const parameterStep = operationCapability && (
    <>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        message={`${OPERATION_META[operationCapability.operation].label} · shows only parameters and hard limits declared by the current model`}
      />
      <Row gutter={16}>
        {showVoiceCode && (
          <Col span={12}><Form.Item name="voiceCode" label="Voice code" rules={[
            ...(required('voiceCode') ? [{ required: true, message: 'Enter a voice code' }] : [])
          ]}>
            <Input maxLength={128} placeholder={operation === 'SYNTHESIZE' ? 'Existing voice_code' : 'Specify a vendor code for the new voice'} />
          </Form.Item></Col>
        )}
        {showText && (
          <Col span={24}><Form.Item name="text" label={operation === 'SYNTHESIZE' ? 'Preview text' : 'Verification text'} rules={[
            ...(required('text') && !optimizeTextPreview ? [{ required: true, message: 'Enter text, or enable auto-optimized preview text' }] : []),
            ...(operationCapability.textLimit ? [{ max: operationCapability.textLimit }] : [])
          ]}>
            <Input.TextArea rows={3} showCount disabled={operation === 'DESIGN' && optimizeTextPreview}
              placeholder={operation === 'DESIGN' && optimizeTextPreview ? 'The vendor generates preview text from the voice description' : undefined}
              maxLength={operationCapability.textLimit || undefined} />
          </Form.Item></Col>
        )}
        {showDescription && (
          <Col span={24}><Form.Item name="description" label="Voice design description" rules={required('description') ? [{ required: true, message: 'Enter a voice design description' }] : []}>
            <Input.TextArea rows={3} showCount maxLength={2000} placeholder="Describe age, timbre, speaking style, emotion and use cases" />
          </Form.Item></Col>
        )}
      </Row>
      {operation === 'DESIGN' && supported('optimizeTextPreview') && (
        <Form.Item name="optimizeTextPreview" valuePropName="checked">
          <Checkbox>Vendor auto-optimizes and generates preview text (verification text may then be empty)</Checkbox>
        </Form.Item>
      )}
      <Form.Item name="rightsConfirmed" valuePropName="checked" rules={[{
        validator: (_, value) => value === true ? Promise.resolve() : Promise.reject(new Error('You must confirm legal usage authorization'))
      }]}>
        <Checkbox>
          I confirm I hold legal authorization to use, process and clone the text, voice and reference recording (if any), and accept responsibility.
        </Checkbox>
      </Form.Item>
      {needsSample && (
        <Card size="small" title="Reference voice sample" style={{ marginBottom: 14 }}>
          <Upload.Dragger {...sampleUploadProps}>
            <p><CloudUploadOutlined style={{ fontSize: 28, color: '#1677ff' }} /></p>
            <p>{rightsConfirmed ? 'Click or drop one reference audio' : 'Check the authorization statement above first'}</p>
            <p style={{ color: '#94a3b8', fontSize: 12 }}>
              Format: {operationCapability.sampleLimit?.formats?.join(', ') || 'per server rules'};
              size: {operationCapability.sampleLimit?.maxBytes
                ? `≤ ${(operationCapability.sampleLimit.maxBytes / 1024 / 1024).toLocaleString('en-US', { maximumFractionDigits: 2 })}MiB`
                : 'per server rules'};{' '}
              {operationCapability.sampleLimit?.maxEncodedBytes
                ? ` encoded ≤ ${(operationCapability.sampleLimit.maxEncodedBytes / 1024 / 1024).toLocaleString('en-US', { maximumFractionDigits: 2 })}MiB;`
                : ''}
              duration: {operationCapability.sampleLimit?.minDurationMs != null
                ? operationCapability.sampleLimit.minDurationMs / 1000 : '-'}–{operationCapability.sampleLimit?.maxDurationMs != null
                ? operationCapability.sampleLimit.maxDurationMs / 1000 : '-'} s;
              sample rate ≥ {operationCapability.sampleLimit?.minSampleRate || '-'} Hz;
              channels {operationCapability.sampleLimit?.channels || '-'}
            </p>
          </Upload.Dragger>
          {sampleUploading && <Progress percent={99} status="active" showInfo={false} style={{ marginTop: 8 }} />}
          {sample && (
            <Descriptions size="small" bordered column={3} style={{ marginTop: 10 }} items={[
              { key: 'verified', label: 'Server validation', children: sample.verified ? <Tag color="success">Approved</Tag> : <Tag color="error">Failed</Tag> },
              { key: 'name', label: 'Sample file', children: sample.name || '-' },
              { key: 'duration', label: 'Trusted duration', children: formatDuration(sample.durationMs) },
              { key: 'size', label: 'File size', children: `${(sample.sizeBytes / 1024 / 1024).toFixed(2)} MiB` },
              { key: 'rate', label: 'Sample rate', children: sample.sampleRate || '-' },
              { key: 'channel', label: 'Channels', children: sample.channels || '-' },
              { key: 'mime', label: 'Format', children: sample.mime || '-' }
            ]} />
          )}
        </Card>
      )}
      <Divider orientation="left">Output and speech parameters</Divider>
      <Row gutter={16}>
        {(operationCapability.audioFormats?.length || supported('audioFormat')) && (
          <Col span={8}><Form.Item name="audioFormat" label="Audio formats">
            <Select allowClear options={(operationCapability.audioFormats || []).map((value) => ({ value, label: value }))} />
          </Form.Item></Col>
        )}
        {(operationCapability.sampleRates?.length || supported('sampleRate')) && (
          <Col span={8}><Form.Item name="sampleRate" label="Sample rate">
            <Select allowClear options={(operationCapability.sampleRates || []).map((value) => ({ value, label: `${value} Hz` }))} />
          </Form.Item></Col>
        )}
        {supported('speechRate') && <Col span={8}><Form.Item name="speechRate" label="Speed"><InputNumber min={-50} max={100} style={{ width: '100%' }} /></Form.Item></Col>}
        {supported('loudnessRate') && <Col span={8}><Form.Item name="loudnessRate" label="Volume"><InputNumber min={-50} max={100} style={{ width: '100%' }} /></Form.Item></Col>}
        {supported('pitch') && <Col span={8}><Form.Item name="pitch" label="Pitch"><InputNumber min={-12} max={12} style={{ width: '100%' }} /></Form.Item></Col>}
        {supported('emotion') && <Col span={8}><Form.Item name="emotion" label="Emotion"><Input maxLength={64} /></Form.Item></Col>}
      </Row>
    </>
  );

  const quoteStep = quote ? (
    <>
      <Alert
        type={quote.pricingStatus === 'MISSING' ? 'error' : quote.pricingStatus === 'FREE' ? 'success' : 'info'}
        showIcon
        message={quote.pricingStatus === 'MISSING' ? 'Missing fee configuration; submission forbidden'
          : quote.pricingStatus === 'FREE' ? 'This authoritative quote is free' : `Estimated upstream cost ${formatMoney(quote.totalCost, quote.currency)}`}
        description="The site owner account bears the TokenDance/provider cost of this operation; no client user credits are deducted. Final cost is as settled by the task."
      />
      <Table
        style={{ marginTop: 12 }}
        size="small"
        rowKey={(row: any, index) => `${row.label}-${index}`}
        dataSource={quote.breakdown || []}
        pagination={false}
        columns={[
          { title: 'Cost item', dataIndex: 'label' },
          { title: 'Count', dataIndex: 'quantity', render: (value: any) => value ?? '-' },
          { title: 'Unit', dataIndex: 'unit', render: (value: any) => value || '-' },
          { title: 'Amount', dataIndex: 'amount', render: (value: any) => formatMoney(value, quote.currency) },
          { title: 'Nature', dataIndex: 'estimated', render: (value: any) => value ? <Tag color="warning">Estimate</Tag> : <Tag>OK</Tag> }
        ]}
      />
      {!!quote.warnings?.length && <Alert type="warning" showIcon style={{ marginTop: 12 }} message="Quote notes"
        description={<ul style={{ margin: 0, paddingLeft: 20 }}>{quote.warnings.map((item) => <li key={item}>{item}</li>)}</ul>} />}
      <Descriptions bordered size="small" column={2} style={{ marginTop: 12 }} items={[
        { key: 'payer', label: 'Payer', children: 'Site owner account' },
        { key: 'expire', label: 'Quote valid until', children: quote.expiresAt || '-' }
      ]} />
      <Checkbox checked={chargeConfirmed} disabled={quote.pricingStatus === 'MISSING'}
        onChange={(event) => setChargeConfirmed(event.target.checked)} style={{ marginTop: 14 }}>
        I checked the parameters and quote and confirm the site owner account bears this upstream cost.
      </Checkbox>
    </>
  ) : <Empty description="Get an authoritative quote again" />;

  const resultAudioUrl = task?.result?.audioUrl;
  const publishTargetIds = new Set(operationCapability?.publishTargetModelIds || []);
  const publishTargetModels = modelOptions.filter((model) => publishTargetIds.has(Number(model.id)));
  const publishFormatSupported = !task || !['REFERENCE_CLONE', 'DESIGN'].includes(task.operation)
    || ['wav', 'mp3'].includes(String(selectedAudioFormat || '').toLowerCase());
  const publishTargetAvailable = publishTargetModels.length > 0;
  const taskStep = task ? (
    <>
      <Descriptions bordered size="small" column={3} items={[
        { key: 'id', label: 'Task ID', children: task.taskId },
        { key: 'op', label: 'Actions', children: OPERATION_META[task.operation]?.label || task.operation },
        { key: 'status', label: 'Status', children: <Tag color={taskColor(task.status)}>{task.status}</Tag> },
        { key: 'quote', label: 'Estimated cost', children: formatMoney(task.quotedCost, task.currency) },
        { key: 'final', label: 'Final cost', children: formatMoney(task.finalCost, task.currency) },
        { key: 'voice', label: 'Result voice code', children: task.result?.voiceCode || '-' }
      ]} />
      {!TASK_TERMINAL.has(task.status) && <Progress percent={Math.max(0, Math.min(99, task.progress || 0))} status="active" style={{ marginTop: 14 }} />}
      {task.status === 'FAILED' && <Alert type="error" showIcon style={{ marginTop: 12 }} message="Task failed"
        description={<div>
          <div>{task.failureReason || 'Upstream returned no failure reason'}</div>
          <div style={{ marginTop: 4 }}>
            The task may already be submitted upstream and incurred cost; it is not regenerated automatically. To redo, close the workbench, get a new quote and confirm the cost again.
          </div>
        </div>} />}
      {task.status === 'SUCCEEDED' && (
        <>
          <Alert type="success" showIcon style={{ marginTop: 12 }} message="Voice task completed" />
          {resultAudioUrl && <div style={{ marginTop: 12 }}><audio controls src={resultAudioUrl} style={{ width: '100%' }} /></div>}
          {operationCapability?.canPublish && (
            <Card size="small" title="Save to voice library" style={{ marginTop: 14 }}>
              {!publishFormatSupported && <Alert type="warning" showIcon style={{ marginBottom: 12 }}
                message="The current output format cannot be saved as a reusable reference voice"
                description="Publishing reference cloning and voice design to the voice library requires WAV or MP3; go back to parameters, choose a reusable format, quote again and create the task." />}
              {!publishTargetAvailable && <Alert type="warning" showIcon style={{ marginBottom: 12 }}
                message="No bindable dubbing model"
                description="Enable a dubbing model with the same provider and real model and a matching protocol, then save to the voice library." />}
              <Form form={publishForm} layout="vertical" initialValues={{
                language: 'zh-CN', gender: 'female', ageRange: 'young',
                name: task.result?.voiceCode || ''
              }}>
                <Row gutter={16}>
                  <Col span={12}><Form.Item name="name" label="Display name" rules={[{ required: true }, { max: 100 }]}><Input /></Form.Item></Col>
                  <Col span={12}><Form.Item name="targetModelId" label="Dubbing model bound on publish"
                    rules={publishTargetModels.length > 1 ? [{ required: true, message: 'Multiple models match; choose explicitly' }] : []}
                    tooltip="Cloning protocol models cannot be used directly for later dubbing; if empty, the server matches the unique enabled TTS model of the same provider.">
                    <Select allowClear showSearch optionFilterProp="label" placeholder="Empty = server matches uniquely"
                      options={publishTargetModels.map((model) => ({ value: model.id, label: `${model.modelName} (${model.modelCode})` }))} />
                  </Form.Item></Col>
                  <Col span={6}><Form.Item name="language" label="Language" rules={[{ required: true }]}><Select options={LANGUAGE_OPTIONS.map((item) => ({ value: item.code, label: item.name }))} /></Form.Item></Col>
                  <Col span={6}><Form.Item name="gender" label="Gender" rules={[{ required: true }]}><Select options={GENDER_OPTIONS.map((item) => ({ value: item.code, label: item.name }))} /></Form.Item></Col>
                  <Col span={6}><Form.Item name="ageRange" label="Age group" rules={[{ required: true }]}><Select options={AGE_RANGE_OPTIONS.map((item) => ({ value: item.code, label: item.name }))} /></Form.Item></Col>
                </Row>
              </Form>
              {publishResult && <Alert type="success" showIcon style={{ marginBottom: 10 }}
                message={`Voice library record ${publishResult.voiceId}: ${publishResult.status === 'PUBLISHED' ? 'Published' : 'Draft'}`} />}
              <Space>
                <Button loading={publishing} disabled={!publishFormatSupported || !publishTargetAvailable || publishResult?.status === 'PUBLISHED'} onClick={() => saveVoice('DRAFT')}>Save draft</Button>
                <Button type="primary" icon={<CheckCircleOutlined />} loading={publishing}
                  disabled={!publishFormatSupported || !publishTargetAvailable || publishResult?.status === 'PUBLISHED'} onClick={() => saveVoice('PUBLISHED')}>Publish officially</Button>
              </Space>
            </Card>
          )}
        </>
      )}
    </>
  ) : <Empty description="Task not created yet" />;

  const footer = (
    <Space>
      {step > 0 && step < 3 && <Button onClick={() => setStep(step - 1)}>Previous</Button>}
      {step === 0 && <Button type="primary" disabled={!operationCapability?.supported} onClick={() => setStep(1)}>Fill parameters</Button>}
      {step === 1 && <Button type="primary" icon={<DollarOutlined />} loading={quoteLoading} onClick={requestQuote}>Get cost quote</Button>}
      {step === 2 && <Button type="primary" loading={taskCreating}
        disabled={!quote?.quoteRef || !['READY', 'FREE'].includes(quote.pricingStatus) || !chargeConfirmed}
        onClick={createTask}>Confirm cost and create task</Button>}
      {step === 3 && <Button onClick={onClose}>Close</Button>}
    </Space>
  );

  return (
    <Modal
      open={open}
      title="Site owner voice workbench"
      width={1000}
      onCancel={onClose}
      footer={footer}
      destroyOnClose
      maskClosable={false}
    >
      <Alert type="warning" showIcon style={{ marginBottom: 14 }}
        message="The site owner bears the upstream cost of this workbench; no client user credits are deducted." />
      <Steps current={step} size="small" style={{ marginBottom: 20 }} items={[
        { title: 'Model and operation' }, { title: 'Parameters and samples' }, { title: 'Cost confirmation' }, { title: 'Task and publish' }
      ]} />
      <Form form={form} layout="vertical" onValuesChange={invalidateQuote}>
        {step === 0 && operationStep}
        {step === 1 && parameterStep}
      </Form>
      {step === 2 && quoteStep}
      {step === 3 && taskStep}
    </Modal>
  );
}
