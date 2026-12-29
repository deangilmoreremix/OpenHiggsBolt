import React, { useMemo, useState } from 'react';
import { Button, Card, Form, Input, Select, Space, TreeSelect, message } from 'antd';
import type { ModelProtocolBinding } from './modelDefinition';
import type { ConfigValue } from './StructuredValueEditor';

type Mapping = NonNullable<ModelProtocolBinding['mappings']>[number];
type Node = { title: string; value: string; children: Node[] };
const types = [['preserve', 'Keep source type'], ['string', 'Text'], ['number', 'Number'], ['integer', 'Integer'], ['boolean', 'Switch'], ['object', 'Object'], ['array', 'List']].map(([value, label]) => ({ value, label }));

export default function ModelFieldMappingEditor({ value, sources, fixedParameters, onChange }: { value: Mapping[]; sources: string[]; fixedParameters?: Record<string, ConfigValue>; onChange: (next: Mapping[]) => void }) {
  const [paths, setPaths] = useState<string[]>([]);
  const [parent, setParent] = useState<string>();
  const [name, setName] = useState('');
  const tree = useMemo(() => {
    const targets = new Set([...paths, ...value.map((mapping) => mapping.target).filter(Boolean)]);
    const collect = (object: Record<string, ConfigValue>, prefix = '') => Object.entries(object).forEach(([key, item]) => {
      const path = prefix + key; targets.add(path);
      if (item && typeof item === 'object' && !Array.isArray(item)) collect(item, path + '.');
    });
    collect(fixedParameters || {});
    const roots: Node[] = [];
    [...targets].sort().forEach((target) => {
      let nodes = roots; let path = '';
      target.split('.').forEach((part) => {
        path = path ? `${path}.${part}` : part;
        let node = nodes.find((item) => item.value === path);
        if (!node) { node = { title: part, value: path, children: [] }; nodes.push(node); }
        nodes = node.children;
      });
    });
    return roots;
  }, [paths, value, fixedParameters]);
  const update = (index: number, patch: Partial<Mapping>) => onChange(value.map((mapping, i) => i === index ? { ...mapping, ...patch } : mapping));
  return <Space direction="vertical" style={{ width: '100%' }}>
    <Card size="small" title="Upstream field tree">
      <Form.Item label="Parent group"><TreeSelect allowClear treeDefaultExpandAll value={parent} treeData={tree} placeholder="Empty means request body root" onChange={setParent} /></Form.Item>
      <Space.Compact style={{ width: '100%' }}><Input aria-label="Upstream field name" value={name} placeholder="Enter the official parameter name, e.g. duration" onChange={(event) => setName(event.target.value)} /><Button onClick={() => {
        if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(name) || ['constructor', 'prototype', '__proto__'].includes(name)) { message.error('Enter a valid single field name'); return; }
        const path = parent ? `${parent}.${name}` : name;
        setPaths((previous) => [...new Set([...previous, path])]); setName('');
      }}>Add field or group</Button></Space.Compact>
    </Card>
    {value.map((mapping, index) => <Card key={index} size="small" title={`Mapping ${index + 1}`} extra={<Button onClick={() => onChange(value.filter((_, i) => i !== index))}>Delete mapping</Button>}>
      <Form.Item label="Parameter source"><Select value={mapping.source || undefined} options={sources.map((value) => ({ value, label: value }))} onChange={(source) => update(index, { source })} /></Form.Item>
      <Form.Item label="Upstream target field"><TreeSelect treeDefaultExpandAll value={mapping.target || undefined} treeData={tree} onChange={(target) => update(index, { target })} /></Form.Item>
      <Form.Item label="Target type"><Select value={mapping.type || 'preserve'} options={types} onChange={(type) => update(index, { type })} /></Form.Item>
    </Card>)}
    <Button onClick={() => onChange([...value, { source: '', target: '', type: 'preserve' }])}>Add parameter mapping</Button>
  </Space>;
}
