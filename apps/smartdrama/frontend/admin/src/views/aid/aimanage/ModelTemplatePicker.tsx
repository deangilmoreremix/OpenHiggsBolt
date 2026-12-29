import React, { useState } from 'react';
import { Alert, Button, Modal, Select, Space, Table, Tag, Typography } from 'antd';
import { sharedReadRequest } from '@/utils/sharedReadRequest';
import type { Model } from './types';
import { parameterPaths, type ModelCapabilityDefinition, type ModelParameter } from './modelDefinition';
import OfficialAudioTemplatePicker from './OfficialAudioTemplatePicker';

function addMissingFields(current: ModelParameter[], incoming: ModelParameter[]): ModelParameter[] {
  return [...current.map((field) => {
    const source = incoming.find((item) => item.name === field.name && item.type === field.type);
    return source && field.type === 'object' ? { ...field, properties: addMissingFields(field.properties || [], source.properties || []) } : field;
  }), ...incoming.filter((field) => !current.some((item) => item.name === field.name)).map((field) => structuredClone(field))];
}

interface OfficialImageTemplate {
  supported: boolean;
  modelId: number;
  capabilities: ModelCapabilityDefinition[];
  addedCapabilityCodes: string[];
  sourceUrls: string[];
}

/** 复用已配置模型的结构，价格和业务绑定由新模型单独确认。 */
export default function ModelTemplatePicker({ modelId, modelType, upstreamModel, current, onChange }: { modelId?: number; modelType: string; upstreamModel?: string; current: ModelCapabilityDefinition[]; onChange: (value: ModelCapabilityDefinition[]) => void }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [models, setModels] = useState<Model[]>([]);
  const [selected, setSelected] = useState<number>();
  const [error, setError] = useState('');
  const [officialOpen, setOfficialOpen] = useState(false);
  const [officialLoading, setOfficialLoading] = useState(false);
  const [officialError, setOfficialError] = useState('');
  const [officialTemplate, setOfficialTemplate] = useState<OfficialImageTemplate>();
  const template = models.find((model) => model.id === selected);
  const incoming = template?.capabilities || [];
  const additions = incoming.filter((capability) => !current.some((existing) => existing.code === capability.code));
  const differences = incoming.map((capability) => {
    const existing = current.find((item) => item.code === capability.code);
    return { capability, existing, fields: parameterPaths(capability.parameters || []).filter((path) => !parameterPaths(existing?.parameters || []).includes(path)),
      routes: capability.bindings.filter((route) => !existing?.bindings.some((item) => item.protocol === route.protocol)) };
  });
  const canApply = differences.some((difference) => !difference.existing || difference.fields.length || difference.routes.length);
  const officialCanApply = Boolean(officialTemplate?.capabilities?.some((capability) => {
    const existing = current.find((item) => item.code === capability.code);
    return !existing || parameterPaths(capability.parameters || []).some((path) => !parameterPaths(existing.parameters || []).includes(path));
  }));
  const newRoute = (route: ModelCapabilityDefinition['bindings'][number]) => ({ ...structuredClone(route), upstreamModel, enabled: false, billingMode: 'FIXED', costCredits: undefined, billingRule: undefined,
    fixedParameters: Object.fromEntries(Object.entries(route.fixedParameters || {}).filter(([key]) => !['model', 'model_name', 'api_key', 'apiKey', 'Authorization', 'authorization'].includes(key))) });
  return <>
    <Space wrap style={{ marginBottom: 16 }}>
    {modelType === 'audio' && <OfficialAudioTemplatePicker model={upstreamModel} current={current} onChange={onChange} />}
    <Button disabled={!modelType} onClick={async () => {
      setOpen(true); setLoading(true); setError(''); setSelected(undefined);
      try { const result = await sharedReadRequest('/aid/aidmodel/list', { modelType, pageNum: 1, pageSize: 1000 }); setModels((result.rows || []).filter((model: Model) => model.capabilities?.length)); }
      catch { setError('Failed to read model templates. Please retry'); }
      finally { setLoading(false); }
    }}>Choose an existing model template</Button>
    {modelType === 'image' && <Button disabled={!modelId} onClick={async () => {
      if (!modelId) return;
      setOfficialOpen(true); setOfficialLoading(true); setOfficialError(''); setOfficialTemplate(undefined);
      try {
        const result = await sharedReadRequest(`/aid/aidmodel/image-capability-template/${modelId}`);
        setOfficialTemplate(result.data || result);
      } catch { setOfficialError('Failed to read official image capability. Check the real model identifier and call protocol, then retry'); }
      finally { setOfficialLoading(false); }
    }}>Fill in official image capability</Button>}
    {modelType === 'image' && !modelId && <Typography.Text type="secondary">Save the model first, then fill in official capability from its real identifier</Typography.Text>}
    </Space>
    <Modal open={open} title="Preview model template" confirmLoading={loading} okButtonProps={{ disabled: !template || !canApply }} onCancel={() => setOpen(false)} onOk={() => {
      const next = additions.map((capability) => ({ ...structuredClone(capability), defaultCapability: current.length === 0 && capability.defaultCapability,
        bindings: capability.bindings.map(newRoute) }));
      const updated = current.map((capability) => {
        const difference = differences.find((item) => item.capability.code === capability.code);
        if (!difference) return capability;
        const codes = new Set(capability.bindings.map((route) => route.code));
        const routes = difference.routes.map((route) => {
          let code = route.code, suffix = 2;
          while (codes.has(code)) code = `${route.code.slice(0, 85)}_${suffix++}`;
          codes.add(code);
          return { ...newRoute(route), code, defaultBinding: false, enabled: false };
        });
        return { ...capability, parameters: addMissingFields(capability.parameters || [], difference.capability.parameters || []), bindings: [...capability.bindings, ...routes] };
      });
      onChange([...updated, ...next]); setOpen(false);
    }}>
      <Space direction="vertical" style={{ width: '100%' }}>
        <Alert type="info" message="Adds missing fields and protocols while keeping existing parameters, rules, prices and business bindings. New protocols are disabled by default; verify the model identifier, fixed route parameters and prices one by one." />
        {error && <Alert type="error" message={error} />}
        <Select style={{ width: '100%' }} loading={loading} showSearch optionFilterProp="label" value={selected} placeholder="Choose a template model" options={models.map((model) => ({ value: model.id, label: model.modelName }))} onChange={setSelected} />
        <Table rowKey="code" size="small" pagination={false} dataSource={incoming} columns={[
          { title: 'Capability', dataIndex: 'label' },
          { title: 'Parameter', render: (_, capability) => parameterPaths(capability.parameters || []).join(', ') || 'Inherit protocol parameter' },
          { title: 'Protocol', render: (_, capability) => capability.bindings.map((route) => route.protocol).join(', ') },
          { title: 'Change preview', render: (_, capability) => { const difference = differences.find((item) => item.capability.code === capability.code)!; return difference.existing ? `Add ${difference.fields.length} fields, ${difference.routes.length} protocols; existing configuration kept` : 'New capability'; } }
        ]} />
      </Space>
    </Modal>
    <Modal open={officialOpen} title="Preview official image capability" confirmLoading={officialLoading} width={960}
      styles={{ body: { maxHeight: '68vh', overflowY: 'auto', paddingRight: 8 } }}
      okText="Apply to form" okButtonProps={{ disabled: !officialTemplate?.supported || !officialCanApply }}
      onCancel={() => setOfficialOpen(false)} onOk={() => {
        if (!officialTemplate?.supported) return;
        const updated = current.map((capability) => {
          const candidate = officialTemplate.capabilities.find((item) => item.code === capability.code);
          return candidate ? { ...capability, parameters: addMissingFields(capability.parameters || [], candidate.parameters || []) } : capability;
        });
        const additions = officialTemplate.capabilities
          .filter((capability) => !current.some((item) => item.code === capability.code))
          .map((capability) => structuredClone(capability));
        onChange([...updated, ...additions]);
        setOfficialOpen(false);
      }}>
      <Space direction="vertical" style={{ width: '100%' }}>
        <Alert type="info" showIcon message="Candidate capabilities are determined from the real model identifier and configured protocols. Applying only adds missing capabilities and parameters to the current form, without overwriting unsaved edits, prices or call settings. New capabilities are disabled by default; verify and save manually." />
        {officialError && <Alert type="error" showIcon message={officialError} />}
        {officialTemplate && !officialTemplate.supported && <Alert type="warning" showIcon message="The model’s real identifier or protocol does not match a verified official image capability; the form is not modified." />}
        <Table rowKey="code" size="small" pagination={false} loading={officialLoading}
          dataSource={officialTemplate?.capabilities || []} columns={[
            { title: 'Capability', render: (_, capability) => <Space wrap><span>{capability.label}</span><code>{capability.code}</code>{officialTemplate?.addedCapabilityCodes?.includes(capability.code) && <Tag color="blue">Added this time</Tag>}</Space> },
            { title: 'Status', render: (_, capability) => <Tag color={capability.enabled ? 'green' : 'default'}>{capability.enabled ? 'Enabled' : 'To verify'}</Tag> },
            { title: 'Parameter', render: (_, capability) => parameterPaths(capability.parameters || []).join(', ') || 'None' }
          ]} />
        {Boolean(officialTemplate?.sourceUrls?.length) && <div>
          <Typography.Text type="secondary">Official reference: </Typography.Text>
          <Space direction="vertical" size={2} style={{ width: '100%', marginTop: 4 }}>
            {officialTemplate!.sourceUrls.map((url) => <Typography.Link key={url} href={url} target="_blank" rel="noreferrer">{url}</Typography.Link>)}
          </Space>
        </div>}
      </Space>
    </Modal>
  </>;
}
