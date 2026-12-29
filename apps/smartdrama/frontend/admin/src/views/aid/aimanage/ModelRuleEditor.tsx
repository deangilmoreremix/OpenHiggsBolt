import React from 'react';
import { Button, Card, Form, Input, Select, Space } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import StructuredValueEditor from './StructuredValueEditor';
import type { ModelParameterRule, ModelRuleCondition } from './modelDefinition';
import { MATERIAL_STATISTICS } from './modelDefinition';

const conditions = [['present', 'Filled'], ['absent', 'Empty'], ['eq', 'Equals'], ['neq', 'Not equals'], ['in', 'Is one of'], ['gt', 'Greater than'], ['gte', 'Greater or equal'], ['lt', 'Less than'], ['lte', 'Less or equal'], ['count_gte', 'Count at least'], ['count_lte', 'Count at most']].map(([value, label]) => ({ value, label }));
const actions = [['required', 'Required'], ['forbidden', 'Forbidden'], ['fixed', 'Fixed to'], ['minimum', 'Min value'], ['maximum', 'Max value'], ['choices', 'Allowed options'], ['maximum_sum', 'Combined limit']].map(([value, label]) => ({ value, label }));
const matches = [{ value: 'all' as const, label: 'All match' }, { value: 'any' as const, label: 'Any match' }];

function RuleItems({ value, fields, onChange, part, statistics, depth = 0 }: { value: ModelRuleCondition[]; fields: string[]; onChange: (value: ModelRuleCondition[]) => void; part: 'conditions' | 'actions'; statistics: boolean; depth?: number }) {
  const update = (index: number, patch: Partial<ModelRuleCondition>) => onChange(value.map((item, i) => i === index ? { ...item, ...patch } : item));
  return <Space direction="vertical" style={{ width: '100%' }}>
    {value.map((item, index) => <Card key={index} size="small" extra={<Button aria-label="Delete rule item" icon={<DeleteOutlined />} onClick={() => onChange(value.filter((_, i) => i !== index))} />}>
      {item.match ? <>
        <Form.Item label="Sub-condition group"><Select value={item.match} options={matches} onChange={(match) => update(index, { match })} /></Form.Item>
        <RuleItems value={item.conditions || []} fields={fields} part="conditions" statistics={statistics} depth={depth + 1} onChange={(conditions) => update(index, { conditions })} />
      </> : <>
        <Space wrap>
          <Select aria-label="Rule field" value={item.field || undefined} placeholder="Select parameter or material statistic" options={[...fields.map((value) => ({ value, label: value })), ...(statistics ? MATERIAL_STATISTICS : [])]} style={{ minWidth: 180 }} onChange={(field) => update(index, { field })} />
          <Select aria-label="Rule operation" value={item.operator} options={part === 'conditions' ? conditions : actions.filter((action) => statistics || action.value !== 'maximum_sum')} style={{ width: 135 }} onChange={(operator) => update(index, { operator, value: ['in', 'choices'].includes(operator) ? [] : ['present', 'absent', 'required', 'forbidden'].includes(operator) ? undefined : 0 })} />
        </Space>
        {!['present', 'absent', 'required', 'forbidden'].includes(item.operator) && <StructuredValueEditor value={item.value ?? (['in', 'choices'].includes(item.operator) ? [] : 0)} onChange={(value) => update(index, { value })} />}
        {item.operator === 'maximum_sum' && <Form.Item label="Plus which material statistic"><Select value={item.valueField} options={MATERIAL_STATISTICS} onChange={(valueField) => update(index, { valueField })} /></Form.Item>}
      </>}
    </Card>)}
    <Space>
      <Button icon={<PlusOutlined />} onClick={() => onChange([...value, { field: fields[0] || '', operator: part === 'conditions' ? 'present' : 'required' }])}>{part === 'conditions' ? 'Add condition' : 'Add constraint'}</Button>
      {part === 'conditions' && depth < 8 && <Button onClick={() => onChange([...value, { match: 'all', field: '', operator: '', conditions: [{ field: fields[0] || '', operator: 'present' }] }])}>Add condition group</Button>}
    </Space>
  </Space>;
}

export default function ModelRuleEditor({ value, fields, onChange, statistics = false }: { statistics?: boolean; value: ModelParameterRule[]; fields: string[]; onChange: (value: ModelParameterRule[]) => void }) {
  const update = (index: number, patch: Partial<ModelParameterRule>) => onChange(value.map((rule, i) => i === index ? { ...rule, ...patch } : rule));
  return <Space direction="vertical" style={{ width: '100%' }}>
    {value.map((rule, index) => <Card key={index} size="small" title={rule.label || 'Condition rules'} extra={<Button aria-label={`Delete rule ${rule.label}`} icon={<DeleteOutlined />} onClick={() => onChange(value.filter((_, i) => i !== index))} />}>
      <Form.Item label="Rule name"><Input value={rule.label} onChange={(e) => update(index, { label: e.target.value })} /></Form.Item>
      <Form.Item label="When these conditions"><Select value={rule.match} options={matches} onChange={(match) => update(index, { match })} /></Form.Item>
      <Form.Item label="Condition"><RuleItems statistics={statistics} part="conditions" value={rule.conditions} fields={fields} onChange={(conditions) => update(index, { conditions })} /></Form.Item>
      <Form.Item label="Constraints to apply"><RuleItems statistics={statistics} part="actions" value={rule.actions} fields={fields} onChange={(actions) => update(index, { actions })} /></Form.Item>
    </Card>)}
    <Button icon={<PlusOutlined />} disabled={!fields.length} onClick={() => onChange([...value, { label: 'New rule', match: 'all', conditions: [{ field: fields[0] || '', operator: 'present' }], actions: [{ field: fields[0] || '', operator: 'required' }] }])}>Add rule</Button>
  </Space>;
}
