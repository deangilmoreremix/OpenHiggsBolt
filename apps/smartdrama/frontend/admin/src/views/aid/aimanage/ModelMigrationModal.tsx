import React, { useEffect, useRef, useState } from 'react';
import { Alert, Button, Checkbox, Collapse, Form, Input, Modal, Select, Space, Table, Tag, message } from 'antd';
import { request } from '@/utils/request';
import { sharedReadRequest, invalidateSharedReads } from '@/utils/sharedReadRequest';
import ModelCapabilitiesEditor from './ModelCapabilitiesEditor';
import ModelBusinessBindingEditor, { type BusinessModelBinding } from './ModelBusinessBindingEditor';
import { definitionErrors, type ModelCapabilityDefinition } from './modelDefinition';
import type { Model } from './types';
import StructuredValueEditor from './StructuredValueEditor';
import JsonObjectEditor from './JsonObjectEditor';

interface Group { identityNote?: string; providerId: number; upstreamIdentity: string; targetModelCode?: string; models: Model[]; conflicts: string[]; capabilities: ModelCapabilityDefinition[]; businessBindings: BusinessModelBinding[]; definitionSources?: Record<number, ModelCapabilityDefinition[]>; businessBindingSources?: Record<number, BusinessModelBinding[]>; capabilityConflicts?: string[]; businessDefaultsConflicts?: string[] }
interface Decision { selected: boolean; modelIds: number[]; expectedVersions: Record<number, number>; canonicalModelId?: number; operationalModelId?: number; modelName: string; targetModelCode?: string; identityVerified: boolean; capabilities: ModelCapabilityDefinition[]; businessBindings: BusinessModelBinding[]; capabilitySources?: Record<string, number>; businessDefaultSources?: Record<string, number> }
const fields: Record<string, string> = { status: 'Enabled state', billingMultiplier: 'Multiplier', priority: 'Priority', scheduleStrategyJson: 'Scheduling policy', isFree: 'Free status' };
const load = () => sharedReadRequest('/aid/aidmodel/migration-preview', undefined, true);

export default function ModelMigrationModal({ open, onClose, onComplete }: { open: boolean; onClose: () => void; onComplete: () => void }) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const flight = useRef(false);
  const submission = useRef<{ body: string; key: string }>();
  useEffect(() => {
    let active = true;
    if (!open) return;
    setBusy(true); setError('');
    load().then((result) => {
      if (!active) return;
      const incoming: Group[] = result.data || [];
      setGroups(incoming);
      setDecisions(incoming.map((group) => ({ selected: false, canonicalModelId: group.models.length === 1 ? group.models[0].id : undefined, operationalModelId: group.models.length === 1 ? group.models[0].id : undefined, modelIds: group.models.map((m) => m.id!), expectedVersions: Object.fromEntries(group.models.map((m) => [m.id!, m.configVersion || 0])), modelName: group.models.length === 1 ? group.models[0].modelName : '', identityVerified: false, targetModelCode: group.targetModelCode, capabilities: group.capabilities, businessBindings: group.businessBindings })));
    }).catch(() => { if (active) setError('Precheck read failed. Reopen and retry'); }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [open]);
  const update = (index: number, patch: Partial<Decision>) => setDecisions((all) => all.map((item, i) => i === index ? { ...item, ...patch } : item));
  const apply = async () => {
    if (flight.current) return;
    const selected = decisions.filter((d) => d.selected);
    if (!selected.length) { setError('Select models to migrate'); return; }
    for (const decision of selected) {
      if (!decision.identityVerified || !decision.canonicalModelId || !decision.operationalModelId || !decision.modelName.trim()) { setError('Verify the selected models’ identity, and choose the primary record, unified config source and model name'); return; }
      const issues = definitionErrors(decision.capabilities);
      if (issues.length) { setError(issues[0]); return; }
      const group = groups.find((item) => item.models.some((model) => model.id === decision.canonicalModelId));
      if (group?.capabilityConflicts?.some((code) => !decision.capabilitySources?.[code]) || group?.businessDefaultsConflicts?.some((key) => !decision.businessDefaultSources?.[key])) {
        setError('Choose a source for each conflicting parameter; existing configuration is not overwritten automatically'); return;
      }
    }
    flight.current = true; setBusy(true); setError('');
    const body = JSON.stringify(selected);
    if (submission.current?.body !== body) submission.current = { body, key: crypto.randomUUID() };
    try { await request({ url: '/aid/aidmodel/migrate', method: 'post', data: { decisions: selected, requestKey: submission.current.key } }); invalidateSharedReads('/aid/'); message.success('Model migration complete'); onComplete(); onClose(); }
    catch (error: any) { setError(error?.message || 'Migration incomplete; verify and retry the same configuration'); }
    finally { flight.current = false; setBusy(false); }
  };
  return <Modal open={open} title="Unified model migration precheck" width={1120} onCancel={() => { if (!flight.current) onClose(); }} onOk={apply} okText="Apply verified migration" confirmLoading={busy} destroyOnClose maskClosable={false}>
    <Space direction="vertical" style={{ width: '100%' }}>
      <Alert type="info" showIcon message="Identical upstream identifiers are only candidate groups; verify the actual model and version. Different providers always stay separate." description="After choosing a unified config source, that record’s enabled state, multiplier, priority, scheduling and free status apply to the merged model. Protocols, capabilities and billing rules are kept separately; default capability and protocol must be chosen explicitly." />
      {error && <Alert type="error" message={error} />}
      <Collapse items={groups.map((group, index) => ({ key: String(index), label: <Space><Checkbox checked={decisions[index]?.selected} onClick={(e) => e.stopPropagation()} onChange={(e) => update(index, { selected: e.target.checked })} /><span>{group.upstreamIdentity || group.models[0].modelCode}</span><Tag>Provider  {group.providerId}</Tag><Tag>{group.models.length}  records</Tag>{group.conflicts.length > 0 && <Tag color="warning">Configuration differs</Tag>}</Space>, children: <>
        {group.identityNote && <Alert type="info" message={group.identityNote} />}
        <Table size="small" rowKey="id" pagination={false} dataSource={group.models} columns={[{ title: 'ID', dataIndex: 'id' }, { title: 'Existing names', dataIndex: 'modelName' }, { title: 'Call codes', dataIndex: 'modelCode' }, { title: 'Status', dataIndex: 'status', render: (s) => s === '0' ? 'Enabled' : 'Disabled' }, { title: 'Multiplier', dataIndex: 'billingMultiplier' }, { title: 'Priority', dataIndex: 'priority' }]} />
        {group.conflicts.length > 0 && <Alert type="warning" message={`Needs unifying: ${group.conflicts.map((field) => fields[field] || field).join(', ')}`} />}
        <Collapse items={[{ key: 'source-operations', label: 'View each record’s scheduling and free configuration', children: group.models.map((model) => <Form.Item key={model.id} label={`${model.id} · ${model.modelName} (${model.isFree ? 'Free' : 'Normal charging'})`}><JsonObjectEditor disabled value={model.scheduleStrategyJson} onChange={() => {}} /></Form.Item>) }]} />
        {(group.capabilityConflicts || []).map((code) => <Form.Item key={code} label={`${code}: parameter and condition rule source`} required>
          <Select value={decisions[index]?.capabilitySources?.[code]} options={group.models.filter((model) => group.definitionSources?.[model.id!]?.some((cap) => cap.code === code)).map((model) => ({ value: model.id, label: `${model.id} · ${model.modelName}` }))} onChange={(id) => {
            const source = group.definitionSources?.[id]?.find((cap) => cap.code === code);
            if (source) update(index, { capabilitySources: { ...decisions[index]?.capabilitySources, [code]: id }, capabilities: decisions[index].capabilities.map((cap) => cap.code === code ? { ...cap, parameters: structuredClone(source.parameters), rules: structuredClone(source.rules) } : cap) });
          }} />
          <Collapse items={group.models.filter((model) => group.definitionSources?.[model.id!]?.some((cap) => cap.code === code)).map((model) => { const source = group.definitionSources![model.id!]!.find((cap) => cap.code === code)!; return { key: String(model.id), label: `View original parameters of ${model.modelName} `, children: <StructuredValueEditor disabled value={JSON.parse(JSON.stringify({ parameters: source.parameters, rules: source.rules }))} onChange={() => {}} /> }; })} />
        </Form.Item>)}
        {(group.businessDefaultsConflicts || []).map((key) => <Form.Item key={key} label={`${key}: business default parameter source`} required>
          <Select value={decisions[index]?.businessDefaultSources?.[key]} options={group.models.filter((model) => group.businessBindingSources?.[model.id!]?.some((row) => `${row.funcCode}/${row.capabilityCode}` === key)).map((model) => ({ value: model.id, label: `${model.id} · ${model.modelName}` }))} onChange={(id) => {
            const source = group.businessBindingSources?.[id]?.find((row) => `${row.funcCode}/${row.capabilityCode}` === key);
            if (source) update(index, { businessDefaultSources: { ...decisions[index]?.businessDefaultSources, [key]: id }, businessBindings: decisions[index].businessBindings.map((row) => `${row.funcCode}/${row.capabilityCode}` === key ? { ...row, defaultsJson: source.defaultsJson } : row) });
          }} />
          <Collapse items={group.models.filter((model) => group.businessBindingSources?.[model.id!]?.some((row) => `${row.funcCode}/${row.capabilityCode}` === key)).map((model) => { const source = group.businessBindingSources![model.id!]!.find((row) => `${row.funcCode}/${row.capabilityCode}` === key)!; return { key: String(model.id), label: `View original parameters of ${model.modelName} original defaults`, children: <JsonObjectEditor disabled value={source.defaultsJson} onChange={() => {}} /> }; })} />
        </Form.Item>)}
        <Form.Item label="Primary model record to keep"><Select value={decisions[index]?.canonicalModelId} options={group.models.map((m) => ({ value: m.id, label: `${m.id} · ${m.modelName}` }))} onChange={(canonicalModelId) => update(index, { canonicalModelId })} /></Form.Item>
        <Form.Item label="Unified operations config source"><Select value={decisions[index]?.operationalModelId} options={group.models.map((m) => ({ value: m.id, label: `${m.id} · ${m.modelName}` }))} onChange={(operationalModelId) => update(index, { operationalModelId })} /></Form.Item>
        <Form.Item label="Merged model name"><Input value={decisions[index]?.modelName} onChange={(e) => update(index, { modelName: e.target.value })} placeholder="Enter the model name without business capability names" /></Form.Item>
        {group.targetModelCode !== undefined && <Form.Item label="Official model number (model code and real model number)">
          <Input value={decisions[index]?.targetModelCode ?? group.targetModelCode}
            onChange={(e) => update(index, { targetModelCode: e.target.value })} />
        </Form.Item>}
        <Checkbox checked={decisions[index]?.identityVerified} onChange={(e) => update(index, { identityVerified: e.target.checked })}>Checked against official sources: these records are the same real model and version</Checkbox>
        <ModelCapabilitiesEditor value={decisions[index]?.capabilities || []} modelType={group.models[0].modelType} upstreamModel={group.upstreamIdentity} onChange={(capabilities) => update(index, { capabilities })} />
        <Collapse items={[{ key: 'business', label: 'Confirm business capabilities and default parameters', children: <ModelBusinessBindingEditor value={decisions[index]?.businessBindings || []} capabilities={decisions[index]?.capabilities || []} modelType={group.models[0].modelType} onChange={(businessBindings) => update(index, { businessBindings })} /> }]} />
      </> }))} />
    </Space>
  </Modal>;
}
