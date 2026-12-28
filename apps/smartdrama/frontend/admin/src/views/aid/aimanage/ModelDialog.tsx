import React, { useEffect, useRef, useState } from 'react';
import { Alert, Col, Form, Input, InputNumber, Modal, Row, Select, Space, Switch, Tabs, Tag, message } from 'antd';
import { MODEL_TYPE_OPTIONS, ENABLE_STATUS_OPTIONS } from '@/utils/enums';
import ImageUpload from '@/components/ImageUpload';
import { resolveProviderLogo } from '@/utils/builtinImages';
import { useAuth } from '@/hooks/useAuth';
import ModelCapabilitiesEditor from './ModelCapabilitiesEditor';
import ModelBusinessBindingEditor from './ModelBusinessBindingEditor';
import ModelTemplatePicker from './ModelTemplatePicker';
import { definitionErrors, type ModelCapabilityDefinition } from './modelDefinition';
import { mergeMaxConcurrency, parseMaxConcurrency } from './helpers';
import type { Model, Provider } from './types';
import { getModelBillingOverview, withEffectiveModelBilling } from './billingSummary';
import { newApiManualImageDefinition, newApiManualModelCode, newApiManualTextDefinition } from './newApiManualModel';
import { modelMediaCapabilityErrors } from './mediaCapabilityValidation';
import {
  existingModelUpdatePayload, modelEditChanged, modelEditableBaseline,
  modelEditSnapshot, type ModelEditableBaseline
} from './modelUpdatePayload';

interface Props {
  open: boolean;
  title: string;
  provider: Provider | null;
  data?: Partial<Model>;
  onCancel: () => void;
  onOk: (values: Model) => Promise<void>;
}

/** 模型层维护统一身份与运营设置，能力和调用参数只有一个编辑入口。 */
export default function ModelDialog({ open, title, provider, data, onCancel, onOk }: Props) {
  const [form] = Form.useForm();
  const { hasPermi } = useAuth();
  const canEditBindings = hasPermi('aid:funcconfig:edit');
  const [model, setModel] = useState<Model>({} as Model);
  const [definitions, setDefinitions] = useState<ModelCapabilityDefinition[]>([]);
  const [tab, setTab] = useState('basic');
  const [saving, setSaving] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const errorSummary = useRef<HTMLDivElement>(null);
  const savingRef = useRef(false);
  const initialDraft = useRef('');
  const initialDefinitionsRef = useRef(modelEditSnapshot([]));
  const initialBusinessBindingsRef = useRef(modelEditSnapshot(undefined));
  const initialEditableFieldsRef = useRef<ModelEditableBaseline>({} as ModelEditableBaseline);
  const manualNewApi = provider?.integrationType === 'NEW_API' && !data?.id;
  const officialModel = provider?.providerCategory === 'OFFICIAL';
  const newOfficialModel = officialModel && !data?.id && !manualNewApi;
  const manualNewApiImage = manualNewApi && model.modelType === 'image';

  useEffect(() => {
    if (!open) return;
    setValidationErrors([]);
    const next = { modelType: manualNewApi ? 'text' : '', priority: 1, status: '0', billingMultiplier: 1,
      ...(manualNewApi ? { newApiInputPrice: 1, newApiOutputPrice: 1, newApiImagePrice: 1 } : {}),
      ...data, isFree: data?.isFree === true } as Model;
    const normalizedDefinitions = withEffectiveModelBilling(next);
    setModel(next);
    setDefinitions(normalizedDefinitions);
    initialDraft.current = JSON.stringify([next, normalizedDefinitions]);
    initialDefinitionsRef.current = modelEditSnapshot(normalizedDefinitions);
    initialBusinessBindingsRef.current = modelEditSnapshot(next.businessBindings);
    initialEditableFieldsRef.current = modelEditableBaseline({
      ...next,
      scheduleStrategyJson: mergeMaxConcurrency(next.scheduleStrategyJson,
        parseMaxConcurrency(next.scheduleStrategyJson))
    });
    form.resetFields();
    form.setFieldsValue({ ...next, dedicatedConnectionEnabled: next.dedicatedConnectionEnabled === true,
      maxConcurrency: parseMaxConcurrency(next.scheduleStrategyJson) });
    setTab(data?.id ? 'capabilities' : 'basic');
  }, [open, data, form, manualNewApi]);

  const save = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setValidationErrors([]);
    setSaving(true);
    try {
      if (data?.id && initialDraft.current === JSON.stringify([model, definitions])) {
        // 原样保存发送服务器快照，避免把展示时派生的默认值写回存量模型。
        const { modelCode, modelName, modelType } = data;
        if (modelCode == null || modelName == null || modelType == null) {
          message.error('Model details are incomplete. Reopen before saving');
          return;
        }
        const snapshot: Model = { ...data, modelCode, modelName, modelType };
        if (!canEditBindings) delete snapshot.businessBindings;
        await onOk(snapshot);
        return;
      }
      let values;
      try { values = await form.validateFields(); }
      catch (error: any) {
        const field = error?.errorFields?.[0]?.name?.[0];
        setTab(['billingMultiplier', 'maxConcurrency', 'priority', 'status', 'isFree'].includes(field) ? 'operations' : 'basic');
        return;
      }
      const effectiveDefinitions = manualNewApi
        ? [values.modelType === 'image'
          ? newApiManualImageDefinition(String(values.realModelCode).trim(), Number(values.newApiImagePrice))
          : newApiManualTextDefinition(String(values.realModelCode).trim(), Number(values.newApiInputPrice), Number(values.newApiOutputPrice))]
        : definitions;
      const errors = [...definitionErrors(effectiveDefinitions), ...modelMediaCapabilityErrors(effectiveDefinitions)];
      if (errors.length) { setValidationErrors(errors); setTab('capabilities'); requestAnimationFrame(() => errorSummary.current?.focus()); return; }
      const invalidOutputRange = effectiveDefinitions.some((definition) => definition.bindings.some((binding) => {
        const capability = binding.capability || {};
        const invalid = (minimum: unknown, maximum: unknown) => typeof minimum === 'number'
          && typeof maximum === 'number' && minimum > maximum;
        return invalid(capability.minOutputPixels, capability.maxOutputPixels)
          || invalid(capability.minOutputAspectRatio, capability.maxOutputAspectRatio);
      }));
      if (invalidOutputRange) {
        message.error('Min output frame value cannot exceed max');
        setTab('capabilities');
        return;
      }
      const capability = effectiveDefinitions.find((item) => item.enabled && item.defaultCapability)!;
      const route = capability.bindings.find((item) => item.enabled && item.defaultBinding)!;
      let inheritedRuleJson = '';
      try { inheritedRuleJson = JSON.stringify(JSON.parse(model.billingRuleJson || '')); }
      catch { /* Invalid source pricing remains visible for correction. */ }
      const savedDefinitions = effectiveDefinitions.map((definition) => ({
        ...definition,
        bindings: definition.bindings.map((binding) => {
          const original = data?.capabilities?.find((item) => item.code === definition.code)
            ?.bindings.find((item) => item.code === binding.code);
          if (!original || (Array.isArray(original.billingRule?.skus) && original.billingRule.skus.length > 0)
            || !inheritedRuleJson || JSON.stringify(binding.billingRule) !== inheritedRuleJson) {
            return binding;
          }
          return { ...binding, billingRule: original.billingRule };
        })
      }));
      if (manualNewApi) {
        values.realModelCode = String(values.realModelCode).trim();
        values.modelName = values.realModelCode.slice(0, 100);
        values.modelCode = newApiManualModelCode(provider!.id, values.realModelCode);
        values.modelType = values.modelType === 'image' ? 'image' : 'text';
      }
      if (newOfficialModel) values.modelCode = values.realModelCode;
      const result: Model = {
        ...model, ...values, providerId: provider?.id,
        ...capability.presentation, ...route.presentation,
        capabilities: savedDefinitions,
        generateMode: capability.generateMode,
        protocol: route.protocol, apiVersion: route.apiVersion, apiSuffix: route.apiSuffix,
        capabilityJson: JSON.stringify(route.capability || {}),
        paramMappingJson: JSON.stringify(route.parameterMapping || {}),
        extraBody: JSON.stringify(route.fixedParameters || {}),
        billingMode: route.billingMode || 'FIXED',
        billingRuleJson: JSON.stringify(route.billingRule || { mode: 'FIXED', preHold: true }),
        costCredits: route.billingMode === 'SKU' ? null : route.costCredits ?? null,
        scheduleStrategyJson: mergeMaxConcurrency(model.scheduleStrategyJson, values.maxConcurrency)
      };
      delete (result as any).maxConcurrency;
      delete (result as any).newApiInputPrice;
      delete (result as any).newApiOutputPrice;
      delete (result as any).newApiImagePrice;
      if (!canEditBindings) delete result.businessBindings;
      const submitted = data?.id ? existingModelUpdatePayload(result, {
        capabilitiesChanged: modelEditChanged(initialDefinitionsRef.current, effectiveDefinitions),
        businessBindingsChanged: canEditBindings
          && modelEditChanged(initialBusinessBindingsRef.current, model.businessBindings),
        editableBaseline: initialEditableFieldsRef.current
      }) : result;
      await onOk(submitted);
    } finally { savingRef.current = false; setSaving(false); }
  };

  const bodyStyle: React.CSSProperties = { maxHeight: '72vh', overflowY: 'auto', paddingRight: 8, paddingTop: 8 };
  const billingOverview = getModelBillingOverview({ ...model, capabilities: definitions });
  const billingTabLabel = <Space size={4}>
    <span>Capability, calls & billing</span>
    {billingOverview.skuRouteCount > 0
      ? <Tag color="purple">SKU {billingOverview.enabledSkuCount}</Tag>
      : billingOverview.fixedRouteCount > 0 ? <Tag color="blue">Fixed price</Tag> : null}
    {billingOverview.issueCount > 0 && <Tag color="error">Price missing</Tag>}
  </Space>;
  return <Modal open={open} title={title} width={1280} style={{ top: 24 }} destroyOnClose maskClosable={false}
    confirmLoading={saving} onOk={save} onCancel={() => { if (!savingRef.current) onCancel(); }}>
    <Form form={form} layout="vertical" onValuesChange={(changed) => setModel((current) => ({ ...current, ...changed }))}>
      {validationErrors.length > 0 && <div ref={errorSummary} tabIndex={-1} role="alert" style={{ marginBottom: 16 }}><Alert type="error" showIcon message="Fix the following configuration before saving" description={<ul>{validationErrors.map((error) => <li key={error}>{error}</li>)}</ul>} /></div>}
      <Tabs activeKey={tab} onChange={setTab} items={[
        { key: 'basic', label: 'Basic info', forceRender: true, children: <div style={bodyStyle}>
          <Alert type="info" showIcon message={manualNewApi ? 'Enter the real model identifier and choose text or image. Missing prices default to CNY 1 per million tokens (text) and CNY 1 per image; both are editable. Protocol, capability and SKU are initialized automatically, and a real call is made before saving.' : 'Keep one row per real model; first/last frame, multi-reference and similar usages are configured in capabilities. Different providers and actual versions stay separate.'} style={{ marginBottom: 16 }} />
          <Row gutter={16}>
            {manualNewApi ? <>
              <Col span={24}><Form.Item name="modelType" label="Model type" rules={[{ required: true }]}><Select options={[{ value: 'text', label: 'Text generation' }, { value: 'image', label: 'Image generation' }]} /></Form.Item></Col>
              <Col span={24}><Form.Item name="realModelCode" label="Upstream model identifier" rules={[{ required: true, whitespace: true }]}><Input maxLength={255} placeholder="Matches the id returned by upstream /v1/models" /></Form.Item></Col>
              {manualNewApiImage
                ? <Col span={12}><Form.Item name="newApiImagePrice" label="Image price (CNY/image)" rules={[{ required: true }]}><InputNumber min={0} max={1000000} precision={6} style={{ width: '100%' }} /></Form.Item></Col>
                : <><Col span={12}><Form.Item name="newApiInputPrice" label="Input price (CNY/million tokens)" rules={[{ required: true }]}><InputNumber min={0} max={1000000} precision={6} style={{ width: '100%' }} /></Form.Item></Col>
                  <Col span={12}><Form.Item name="newApiOutputPrice" label="Output price (CNY/million tokens)" rules={[{ required: true }]}><InputNumber min={0} max={1000000} precision={6} style={{ width: '100%' }} /></Form.Item></Col></>}
            </> : <>
            <Col span={12}><Form.Item name="modelName" label="Model name" rules={[{ required: true, whitespace: true }]}><Input placeholder="e.g. Kling 3.0 Omni" maxLength={100} /></Form.Item></Col>
            <Col span={12}><Form.Item name="modelType" label="Model category" rules={[{ required: true }]}><Select disabled={Boolean(data?.id)} options={MODEL_TYPE_OPTIONS.map((item) => ({ value: item.value, label: item.label }))} /></Form.Item></Col>
            {!newOfficialModel && <Col span={12}><Form.Item name="modelCode" label="Platform model code" rules={[{ required: true, whitespace: true }]} tooltip="A unique stable reference in the system; do not add capability suffixes."><Input disabled={Boolean(data?.id)} maxLength={100} placeholder="e.g. kling-3-omni" /></Form.Item></Col>}
            <Col span={12}><Form.Item name="realModelCode" label={newOfficialModel ? 'Official model number' : 'Real model identifier'}
              rules={[{ required: true, whitespace: true }, { validator: (_, value) => !newOfficialModel || !value || value === value.trim()
                ? Promise.resolve() : Promise.reject(new Error('Keep the official model number and trim spaces')) }]}
              tooltip={officialModel ? 'The official model number is used as both model code and real model number. Change identity of existing records via “Unified model migration”.' : 'Enter the model number the upstream actually receives. Route parameters such as Endpoint ID are maintained in call configuration.'}>
              <Input disabled={officialModel && Boolean(data?.id)} maxLength={newOfficialModel ? 100 : 255} placeholder="e.g. kling-3.0-omni" /></Form.Item></Col>
            </>}
            <Col span={24}><Form.Item name="logoUrl" label="Model icon" extra="Optional. Without an upload, the provider icon is used; if the provider has none, a built-in icon."><ImageUpload maxCount={1} maxSize={5} accept="image/*" /></Form.Item>{!model.logoUrl && resolveProviderLogo(provider?.providerCode, provider?.logoUrl) && <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: -16, marginBottom: 12, color: '#64748b' }}><img src={resolveProviderLogo(provider?.providerCode, provider?.logoUrl)} width={24} height={24} alt="Default model icon" style={{ objectFit: 'contain' }} />Current default icon</div>}</Col>
            <Col span={24}><Form.Item name="dedicatedConnectionEnabled" label="Use a dedicated model connection" valuePropName="checked"
              tooltip="When enabled, uses this model’s base URL and API Key.">
              <Switch />
            </Form.Item></Col>
            <Form.Item noStyle shouldUpdate={(previous, current) => previous.dedicatedConnectionEnabled !== current.dedicatedConnectionEnabled}>
              {({ getFieldValue }) => getFieldValue('dedicatedConnectionEnabled') && <>
                <Col span={24}><Form.Item name="dedicatedBaseUrl" label="Base URL"
                  rules={[{ required: true, whitespace: true }]}>
                  <Input maxLength={1024} placeholder="https://gateway.example.com" />
                </Form.Item></Col>
                <Col span={24}><Form.Item name="dedicatedApiKey" label="API Key"
                  rules={[{ required: !data?.dedicatedConnectionRevision, whitespace: true }]}>
                  <Input.Password maxLength={2048} autoComplete="new-password"
                    placeholder={data?.dedicatedConnectionRevision ? 'Configured; leave empty to keep the current key' : 'Enter the model-specific API Key'} />
                </Form.Item></Col>
              </>}
            </Form.Item>
            <Col span={24}><Form.Item name="remark" label="Remarks"><Input.TextArea rows={2} /></Form.Item></Col>
          </Row>
        </div> },
        ...(!manualNewApi ? [{ key: 'capabilities', label: billingTabLabel, children: <div style={bodyStyle}><ModelTemplatePicker modelId={model.id} current={definitions} modelType={model.modelType || ''} upstreamModel={model.realModelCode || model.modelCode} onChange={setDefinitions} /><ModelCapabilitiesEditor value={definitions} modelType={model.modelType || ''} upstreamModel={model.realModelCode || model.modelCode} onChange={setDefinitions} /></div> }] : []),
        { key: 'operations', label: 'Unified operations settings', forceRender: true, children: <div style={bodyStyle}><Row gutter={16}>
          <Col span={12}><Form.Item name="status" label="Model status"><Select options={ENABLE_STATUS_OPTIONS.map((item) => ({ value: item.value, label: item.label }))} /></Form.Item></Col>
          <Col span={12}><Form.Item name="priority" label="Scheduling priority"><InputNumber min={1} max={999} style={{ width: '100%' }} /></Form.Item></Col>
          <Col span={12}><Form.Item name="billingMultiplier" label="Model multiplier" rules={[{ required: true }]} tooltip="Applies to all capabilities of this model; list prices per spec are maintained in the capability SKUs."><InputNumber min={0.01} precision={4} style={{ width: '100%' }} /></Form.Item></Col>
          <Col span={12}><Form.Item name="isFree" label="Free to use" valuePropName="checked"><Switch checkedChildren="Free" unCheckedChildren="Normal charging" /></Form.Item></Col>
          <Col span={12}><Form.Item name="maxConcurrency" label="Model concurrency limit" tooltip="Shared by all capabilities. Empty uses provider and global limits."><InputNumber min={1} max={1000} style={{ width: '100%' }} /></Form.Item></Col>
        </Row></div> },
        ...(canEditBindings && !manualNewApi ? [{ key: 'business', label: 'Business bindings', children: <div style={bodyStyle}><ModelBusinessBindingEditor value={model.businessBindings || []} capabilities={definitions} modelType={model.modelType || ''} onChange={(businessBindings) => setModel((current) => ({ ...current, businessBindings }))} /></div> }] : [])
      ]} />
    </Form>
  </Modal>;
}
