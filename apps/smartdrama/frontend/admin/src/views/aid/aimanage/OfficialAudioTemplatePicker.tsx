import React, { useRef, useState } from 'react';
import { Alert, Button, Modal, Table, Tag } from 'antd';
import { sharedReadRequest } from '@/utils/sharedReadRequest';
import type { ModelCapabilityDefinition } from './modelDefinition';

/** 预览后补充缺失能力，已有参数、价格和默认项保持由管理员维护。 */
export default function OfficialAudioTemplatePicker({ model, current, onChange }: { model?: string; current: ModelCapabilityDefinition[]; onChange: (value: ModelCapabilityDefinition[]) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState<ModelCapabilityDefinition[]>([]);
  const flight = useRef(false);
  const additions = items.filter((candidate) => !current.some((item) => item.code === candidate.code));
  return <><Button disabled={!model} onClick={async () => {
    if (flight.current) return;
    flight.current = true; setOpen(true); setBusy(true); setError(''); setItems([]);
    try { const result = await sharedReadRequest('/aid/officialAudio/template', { model }); setItems(result.data?.capabilities || []); }
    catch { setError('Failed to read official audio templates. Check the real model identifier'); }
    finally { flight.current = false; setBusy(false); }
  }}>Fill in official audio capability</Button>
    <Modal title="Official audio capability, parameters and SKUs" open={open} width={1000} confirmLoading={busy}
      styles={{ body: { maxHeight: '68vh', overflowY: 'auto' } }} okText="Add to form"
      okButtonProps={{ disabled: busy || !additions.length }} onCancel={() => setOpen(false)} onOk={() => {
        const hasDefault = current.some((item) => item.defaultCapability && item.enabled);
        onChange([...current, ...structuredClone(additions).map((item) => ({ ...item, defaultCapability: !hasDefault && item.defaultCapability }))]);
        setOpen(false);
      }}>
      <Alert showIcon type="info" message="Adds missing capabilities and all official parameters without overwriting existing configuration. Capabilities without published prices stay disabled; published template prices are entered in CNY. MiniMax API permissions and Sonilo actual versions must be verified per account." style={{ marginBottom: 16 }} />
      {error && <Alert role="alert" type="error" message={error} />}
      <Table size="small" pagination={false} rowKey="code" loading={busy} dataSource={items} columns={[
        { title: 'Capability', dataIndex: 'label' },
        { title: 'Parameter', render: (_, item) => item.parameters[0]?.properties?.map((field) => field.label || field.name).join(', ') },
        { title: 'Status', render: (_, item) => <Tag color={item.enabled ? 'blue' : 'default'}>{item.enabled ? 'Base pricing published' : 'Price or resource permission to verify'}</Tag> },
        { title: 'Apply', render: (_, item) => current.some((value) => value.code === item.code) ? 'Existing, kept' : 'Add' }
      ]} />
    </Modal></>;
}
