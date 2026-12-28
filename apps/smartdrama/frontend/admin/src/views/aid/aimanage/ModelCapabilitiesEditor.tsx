import ModelFieldMappingEditor from './ModelFieldMappingEditor';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Col, Collapse, Form, Input, InputNumber, Radio, Row, Select, Space, Switch, Tabs, Tag, Typography } from 'antd';
import { AppstoreOutlined, DeleteOutlined, DollarOutlined, PlusOutlined } from '@ant-design/icons';
import { request } from '@/utils/request';
import { sharedReadRequest } from '@/utils/sharedReadRequest';
import ModelParameterEditor from './ModelParameterEditor';
import ModelRouteCapabilityEditor from './ModelRouteCapabilityEditor';
import ModelRouteBillingEditor from './ModelRouteBillingEditor';
import ModelRuleEditor from './ModelRuleEditor';
import ModelParameterPreview from './ModelParameterPreview';
import StructuredValueEditor, { type ConfigValue } from './StructuredValueEditor';
import { CAPABILITY_OPTIONS, definitionErrors, parameterPaths, type ModelCapabilityDefinition, type ModelProtocolBinding } from './modelDefinition';
import { buildBillingRuleJson, makeEmptySku, parseBillingRuleJson } from './helpers';
import { inferMeterType } from './constants';
import type { Model, SkuEditData } from './types';
import { summarizeCapabilityBilling, summarizeRouteBilling } from './billingSummary';

const loadProtocols = (type: string) => sharedReadRequest('/aid/aidmodel/protocol-options', { modelType: type })
  .then((response) => response.data || []);

const newBinding = (index: number): ModelProtocolBinding => ({ code: `route_${index}`, protocol: '', enabled: true, defaultBinding: index === 1, billingMode: 'FIXED', capability: {}, fixedParameters: {}, mappings: [] });

export default function ModelCapabilitiesEditor({ value, modelType, upstreamModel, onChange: onDefinitionsChange }: { value: ModelCapabilityDefinition[]; modelType: string; upstreamModel?: string; onChange: (value: ModelCapabilityDefinition[]) => void }) {
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChange = (next: ModelCapabilityDefinition[]) => { valueRef.current = next; onDefinitionsChange(next); };
  const [selected, setSelected] = useState(0);
  const [protocols, setProtocols] = useState<Array<{ value: string; label: string }>>([]);
  const [loadError, setLoadError] = useState('');
  const [preview, setPreview] = useState<Record<string, ConfigValue>>({});
  const [previewResult, setPreviewResult] = useState('');
  const [previewErrors, setPreviewErrors] = useState<Record<string, string>>({});
  const [previewBusy, setPreviewBusy] = useState(false);
  const previewFlight = useRef(false);
  useEffect(() => {
    let active = true;
    if (!modelType) { setProtocols([]); return; }
    loadProtocols(modelType).then((options) => { if (active) { setProtocols(options); setLoadError(''); } })
      .catch(() => { if (active) setLoadError('Failed to read protocol list. Try again later'); });
    return () => { active = false; };
  }, [modelType]);
  const index = Math.min(selected, Math.max(0, value.length - 1));
  const definition = value[index];
  const update = (patch: Partial<ModelCapabilityDefinition>) => onChange(valueRef.current.map((d, i) => i === index ? { ...d, ...patch } : d));
  const routeUpdate = (routeIndex: number, patch: Partial<ModelProtocolBinding>) => update({ bindings: valueRef.current[index].bindings.map((r, i) => i === routeIndex ? { ...r, ...patch } : r) });
  const errors = definitionErrors(value);
  const selectBillingMode = (routeIndex: number, route: ModelProtocolBinding, billingMode: 'FIXED' | 'SKU') => {
    if (billingMode === 'FIXED') {
      routeUpdate(routeIndex, { billingMode });
      return;
    }
    const parsed = parseBillingRuleJson(JSON.stringify(route.billingRule || {}));
    // 模式切换不得重排或重建既有 SKU；只有规则可安全解析且确实没有 SKU 时才补一条空白规则。
    if (parsed.skuEditData.parseError || parsed.skuEditData.skuList.length > 0) {
      routeUpdate(routeIndex, { billingMode });
      return;
    }
    const meterType = parsed.meterType || inferMeterType(modelType);
    const skuEditData: SkuEditData = {
      ...parsed.skuEditData,
      skuList: [makeEmptySku(meterType === 'TOKEN', 1)]
    };
    const billingRule = JSON.parse(buildBillingRuleJson({
      modelType,
      meterType,
      billingMode: 'SKU'
    } as Model, skuEditData, meterType === 'TOKEN'));
    routeUpdate(routeIndex, { billingMode, billingRule });
  };
  const renderBillingEditor = (route: ModelProtocolBinding, routeIndex: number) => {
    const billingMode = route.billingMode === 'SKU' ? 'SKU' : 'FIXED';
    const summary = summarizeRouteBilling(route, '', inferMeterType(modelType));
    return <div className="route-billing-editor">
      <div className="billing-mode-selector" role="radiogroup" aria-label="Billing mode">
        <button type="button" role="radio" aria-checked={billingMode === 'FIXED'}
          className={billingMode === 'FIXED' ? 'billing-mode-selector__item active' : 'billing-mode-selector__item'}
          onClick={() => selectBillingMode(routeIndex, route, 'FIXED')}>
          <DollarOutlined aria-hidden />
          <span><strong>Fixed price</strong><small>All requests use one official list price</small></span>
        </button>
        <button type="button" role="radio" aria-checked={billingMode === 'SKU'}
          className={billingMode === 'SKU' ? 'billing-mode-selector__item active' : 'billing-mode-selector__item'}
          onClick={() => selectBillingMode(routeIndex, route, 'SKU')}>
          <AppstoreOutlined aria-hidden />
          <span><strong>SKU spec billing</strong><small>Different prices by spec, duration or usage</small></span>
        </button>
      </div>
      <div className={`billing-mode-status billing-mode-status--${billingMode.toLowerCase()}`} role="status">
        <div>
          <strong>{billingMode === 'SKU' ? 'SKU billing is currently enabled' : 'Fixed-price billing is currently used'}</strong>
          <span>{billingMode === 'SKU'
            ? `Total ${summary.skuCount} SKUs, ${summary.enabledSkuCount} enabled, ${summary.pricedSkuCount} priced`
            : summary.priceLabels[0] || 'Official list price not entered'}</span>
        </div>
        <Tag color={summary.priceMissing ? 'error' : billingMode === 'SKU' ? 'purple' : 'blue'}>
          {summary.priceMissing ? 'Pricing incomplete' : billingMode === 'SKU' ? `SKU ${summary.enabledSkuCount}` : 'Fixed price'}
        </Tag>
      </div>
      {billingMode === 'FIXED'
        ? <Form.Item label="Official list price (CNY/call)" extra="Final credits deducted are also multiplied by the system base multiplier and the model multiplier.">
            <InputNumber min={0} precision={8} value={route.costCredits} style={{ width: 240 }}
              onChange={(costCredits) => routeUpdate(routeIndex, { costCredits: costCredits ?? undefined })} />
          </Form.Item>
        : <ModelRouteBillingEditor route={route} modelType={modelType} onChange={(patch) => routeUpdate(routeIndex, patch)} />}
    </div>;
  };
  const testPreview = async () => {
    if (previewFlight.current || !definition) return;
    previewFlight.current = true; setPreviewBusy(true); setPreviewResult(''); setPreviewErrors({});
    const definitionSnapshot = JSON.stringify(definition);
    try {
      const result = await request({ url: '/aid/aidmodel/parameter-preview', method: 'post', data: { definition, parameters: preview } });
      if (JSON.stringify(valueRef.current[index]) !== definitionSnapshot) return;
      setPreview(result.data || {}); setPreviewResult('Parameter validation passed');
    } catch (error: any) {
      if (JSON.stringify(valueRef.current[index]) !== definitionSnapshot) return;
      const text = error?.message || 'Parameter validation failed. Check the conditions and values';
      setPreviewResult(text);
      const match = /^([^：]+)：(.+)$/.exec(text);
      if (match) setPreviewErrors({ [match[1]]: match[2] });
    }
    finally { previewFlight.current = false; setPreviewBusy(false); }
  };
  return <Space direction="vertical" style={{ width: '100%' }}>
    {loadError && <Alert type="error" message={loadError} />}
    {errors.length > 0 && <Alert type="warning" message="Configuration must be completed before saving" description={<ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul>} />}
    <div className="model-capability-picker" role="tablist" aria-label="Model capability">
      {value.map((item, itemIndex) => {
        const billing = summarizeCapabilityBilling(item, inferMeterType(modelType));
        const selectedItem = itemIndex === index;
        return <button key={`${item.code}-${itemIndex}`} type="button" role="tab" aria-selected={selectedItem}
          disabled={previewBusy} className={selectedItem ? 'model-capability-picker__item active' : 'model-capability-picker__item'}
          onClick={() => { setSelected(itemIndex); setPreview({}); setPreviewResult(''); setPreviewErrors({}); }}>
          <span className="model-capability-picker__title">{item.label || item.code}</span>
          <span className="model-capability-picker__meta">
            {item.enabled ? 'Enabled' : 'Disabled'}
            {billing.skuRouteCount > 0 ? ` · SKU ${billing.enabledSkuCount} items` : billing.fixedRouteCount > 0 ? ' · Fixed price' : ' · No protocol configured'}
            {billing.issueCount > 0 ? ' · Pricing incomplete' : ''}
          </span>
        </button>;
      })}
      <Button className="model-capability-picker__add" icon={<PlusOutlined />} onClick={() => { onChange([...value, { code: `capability_${value.length + 1}`, label: 'New capability', generateMode: '', enabled: true, defaultCapability: value.length === 0, parameters: [], rules: [], presentation: {}, bindings: [{ ...newBinding(1), upstreamModel }] }]); setSelected(value.length); }}>Add capability</Button>
    </div>
    {definition && <div className="model-capability-picker__actions">
      <span>Editing: <strong>{definition.label || definition.code}</strong></span>
      <Button danger size="small" icon={<DeleteOutlined />} onClick={() => onChange(value.filter((_, i) => i !== index))}>Delete current capability</Button>
    </div>}
    {definition && <>
      <Space wrap>
        <label>Capability available <Switch aria-label="Capability available" checkedChildren="Enabled" unCheckedChildren="Disabled" checked={definition.enabled} onChange={(enabled) => update({ enabled })} /></label>
        <Radio disabled={!definition.enabled} checked={definition.enabled && definition.defaultCapability} onClick={() => onChange(value.map((d, i) => ({ ...d, defaultCapability: i === index })))}>Default capability</Radio>
      </Space>
      <Collapse items={[{ key: 'identity', label: 'Capability name, code and verification info', children:
      <Row gutter={12}>
        <Col span={8}><Form.Item label="Capability type"><Select value={definition.generateMode || undefined} options={CAPABILITY_OPTIONS.filter((o) => modelType === 'video' ? o.value.includes('video') || o.value === 'lip_sync' : modelType === 'image' ? o.value.includes('image') : modelType === 'audio' ? ['audio', 'voice_clone', 'text_to_music', 'video_to_music', 'audio_stem_separation', 'lyrics', 'audio_resource'].includes(o.value) : o.value === 'text')} onChange={(generateMode) => update({ generateMode, code: generateMode, label: CAPABILITY_OPTIONS.find((o) => o.value === generateMode)?.label || generateMode })} /></Form.Item></Col>
        <Col span={8}><Form.Item label="Capability name"><Input value={definition.label} onChange={(e) => update({ label: e.target.value })} /></Form.Item></Col>
        <Col span={8}><Form.Item label="Capability code"><Input value={definition.code} onChange={(e) => update({ code: e.target.value })} /></Form.Item></Col>
        <Col span={8}><Form.Item label="Verification status"><Select value={definition.evidenceStatus || 'LEGACY_PENDING_REVIEW'} options={[{ value: 'LEGACY_PENDING_REVIEW', label: 'Unverified' }, { value: 'VERIFIED', label: 'Verified' }, { value: 'PARTIAL', label: 'Partially verified' }]} onChange={(evidenceStatus) => update({ evidenceStatus })} /></Form.Item></Col>
        <Col span={24}><Form.Item label="Reference doc links"><Select mode="tags" value={definition.sourceUrls || []} onChange={(sourceUrls) => update({ sourceUrls })} placeholder="Enter an official doc link and press Enter to add" /></Form.Item></Col>
      </Row>
      }]} />
      <Tabs defaultActiveKey="capability" items={[
        { key: 'capability', label: 'Capability switches and specs', children: <Space direction="vertical" style={{ width: '100%' }}>
          {definition.bindings.map((route, ri) => <Card key={ri} size="small"
            title={<Space wrap><span>{route.protocol || `Protocol ${ri + 1}`}</span><Tag>{route.code}</Tag><Tag color={route.enabled ? 'green' : 'default'}>{route.enabled ? 'Enabled' : 'Disabled'}</Tag></Space>}>
            <ModelRouteCapabilityEditor definition={definition} route={route} modelType={modelType} onChange={(patch) => routeUpdate(ri, patch)} />
          </Card>)}
          {!definition.bindings.length && <Alert type="info" message="Add a protocol under Call Protocols first, then configure capability and specs." />}
        </Space> },
        { key: 'billing', label: 'SKU and pricing', children: <Space direction="vertical" style={{ width: '100%' }}>
          {definition.bindings.map((route, ri) => <Card key={ri} size="small"
            title={<Space wrap><span>{route.protocol || `Protocol ${ri + 1}`}</span><Tag>{route.code}</Tag><Tag color={route.billingMode === 'SKU' ? 'purple' : 'blue'}>{route.billingMode === 'SKU' ? 'SKU billing' : 'Fixed price'}</Tag></Space>}>
            {renderBillingEditor(route, ri)}
          </Card>)}
          {!definition.bindings.length && <Alert type="info" message="Add a protocol under Call Protocols first, then configure SKUs and prices." />}
        </Space> },
        { key: 'parameters', label: 'Parameter form', children: <ModelParameterEditor modelType={modelType} value={definition.parameters || []} onChange={(parameters) => update({ parameters })} /> },
        { key: 'rules', label: 'Condition rules', children: <ModelRuleEditor statistics={modelType === 'video'} value={definition.rules || []} fields={parameterPaths(definition.parameters || [])} onChange={(rules) => update({ rules })} /> },
        { key: 'routes', label: 'Call protocols', children: <Space direction="vertical" style={{ width: '100%' }}>
          {definition.bindings.map((route, ri) => {
            const billing = summarizeRouteBilling(route, '', inferMeterType(modelType));
            return <Card key={ri} size="small" title={<Space size={6} wrap>
              <span>{`Protocol ${ri + 1}`}</span>
              <Tag color={billing.mode === 'SKU' ? 'purple' : 'blue'}>{billing.mode === 'SKU' ? `SKU ${billing.enabledSkuCount} items` : 'Fixed price'}</Tag>
              {billing.priceMissing && <Tag color="error">Pricing incomplete</Tag>}
            </Space>} extra={<Button aria-label={`Delete protocol ${ri + 1}`} icon={<DeleteOutlined />} onClick={() => update({ bindings: definition.bindings.filter((_, i) => i !== ri) })} />}>
            <Row gutter={12}>
              <Col span={12}><Form.Item label="Protocol"><Select showSearch value={route.protocol || undefined} options={protocols} onChange={(protocol) => routeUpdate(ri, { protocol })} /></Form.Item></Col>
              <Col span={12}><Form.Item label="Binding code"><Input value={route.code} onChange={(e) => routeUpdate(ri, { code: e.target.value })} /></Form.Item></Col>
              <Col span={12}><Form.Item label="Upstream call identifier" tooltip="Enter the model ID or Endpoint ID per channel; the real model identity is maintained in Basic Info."><Input value={route.upstreamModel} onChange={(e) => routeUpdate(ri, { upstreamModel: e.target.value })} /></Form.Item></Col>
              <Col span={12}><Form.Item label="API version"><Input value={route.apiVersion} onChange={(e) => routeUpdate(ri, { apiVersion: e.target.value })} /></Form.Item></Col>
              <Col span={12}><Form.Item label="Submit API path"><Input value={route.apiSuffix} onChange={(e) => routeUpdate(ri, { apiSuffix: e.target.value })} placeholder="e.g. /v1/chat/completions" /></Form.Item></Col>
              <Col span={12}><Form.Item label="Query API path"><Input value={route.taskQuerySuffix} onChange={(e) => routeUpdate(ri, { taskQuerySuffix: e.target.value })} /></Form.Item></Col>
              <Col span={6}><Form.Item label="Protocol available"><Switch checked={route.enabled} onChange={(enabled) => routeUpdate(ri, { enabled })} /></Form.Item></Col>
              <Col span={6}><Form.Item label="Default protocol"><Radio disabled={!route.enabled} checked={route.enabled && route.defaultBinding} onClick={() => update({ bindings: definition.bindings.map((r, i) => ({ ...r, defaultBinding: i === ri })) })}>Set as default</Radio></Form.Item></Col>
            </Row>
            <Tabs items={[
              { key: 'fixed', label: 'Fixed parameters', children: <StructuredValueEditor fixedType="object" value={route.fixedParameters || {}} onChange={(next) => routeUpdate(ri, { fixedParameters: next as Record<string, ConfigValue> })} /> },
              { key: 'mapping', label: 'Parameter mapping', children: <ModelFieldMappingEditor value={route.mappings || []} sources={parameterPaths(definition.parameters)} fixedParameters={route.fixedParameters} onChange={(mappings) => routeUpdate(ri, { mappings })} /> },
            ]} />
          </Card>;})}
          <Button icon={<PlusOutlined />} onClick={() => update({ bindings: [...definition.bindings, { ...newBinding(definition.bindings.length + 1), upstreamModel }] })}>Add call protocol</Button>
        </Space> },
        { key: 'preview', label: 'Form preview', children: <><ModelParameterPreview disabled={previewBusy} fields={definition.parameters || []} rules={definition.rules || []} value={preview} errors={previewErrors} onChange={(next) => { setPreview(next); setPreviewErrors({}); setPreviewResult(''); }} /><Button loading={previewBusy} onClick={testPreview}>Validate parameters</Button>{previewResult && <Typography.Paragraph role="status">{previewResult}</Typography.Paragraph>}</> }
      ]} />
    </>}
  </Space>;
}
