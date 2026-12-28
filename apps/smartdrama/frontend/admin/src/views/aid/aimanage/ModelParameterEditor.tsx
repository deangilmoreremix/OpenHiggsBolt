import React from 'react';
import { Button, Card, Col, Collapse, Form, Input, InputNumber, Row, Select, Space, Switch } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import StructuredValueEditor from './StructuredValueEditor';
import type { ModelParameter } from './modelDefinition';
import { requestFieldDefinition, requestFieldOptions } from './modelRequestFields';

const types = [['string', 'Text'], ['number', 'Number'], ['integer', 'Integer'], ['boolean', 'Switch'], ['object', 'Group'], ['array', 'List']].map(([value, label]) => ({ value, label }));
export const emptyParameter = (name = 'parameter'): ModelParameter => ({ name, label: 'New parameter', type: 'string' });

export default function ModelParameterEditor({ value, onChange, depth = 0, single = false, modelType }: { value: ModelParameter[]; onChange: (value: ModelParameter[]) => void; depth?: number; single?: boolean; modelType?: string }) {
  const update = (index: number, patch: Partial<ModelParameter>) => onChange(value.map((field, i) => i === index ? { ...field, ...patch } : field));
  const sources = modelType ? requestFieldOptions(modelType) : [];
  const available = sources.filter((source) => !value.some((field) => field.name === source.value));
  return <Space direction="vertical" style={{ width: '100%' }}>
    {value.map((field, index) => <Card size="small" key={index} title={field.label || 'New parameter'} extra={!single && <Button aria-label={`Delete parameter ${field.label}`} icon={<DeleteOutlined />} onClick={() => onChange(value.filter((_, i) => i !== index))} />}>
      <Row gutter={12}>
        <Col span={8}><Form.Item label="Field name" validateStatus={!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(field.name) ? 'error' : undefined} help={!field.name ? 'Enter the field name' : undefined}>{modelType ? <Select showSearch value={field.name} options={sources} onChange={(name) => update(index, requestFieldDefinition(name))} /> : <Input value={field.name} onChange={(e) => update(index, { name: e.target.value })} />}</Form.Item></Col>
        <Col span={8}><Form.Item label="Display name"><Input value={field.label} onChange={(e) => update(index, { label: e.target.value })} /></Form.Item></Col>
        <Col span={8}><Form.Item label="Parameter type"><Select value={field.type} options={types} onChange={(type) => update(index, { type, widget: undefined, minimum: undefined, maximum: undefined, step: undefined, defaultValue: undefined, choices: undefined, materialRole: undefined, formats: undefined, minDurationSeconds: undefined, maxDurationSeconds: undefined, maxTotalDurationSeconds: undefined, maxFileSizeMb: undefined, maxFileSizeBytes: undefined, clipDurationSeconds: undefined, items: type === 'array' ? emptyParameter('item') : undefined, properties: type === 'object' ? [] : undefined })} /></Form.Item></Col>
        <Col span={8}><Form.Item label="Required"><Switch checked={field.required} onChange={(required) => update(index, { required })} /></Form.Item></Col>
        <Col span={8}><Form.Item label="Unit"><Input value={field.unit} onChange={(e) => update(index, { unit: e.target.value })} /></Form.Item></Col>
        <Col span={8}><Form.Item label="Input control"><Select allowClear value={field.widget} options={['input', 'textarea', 'number', 'switch', 'select', 'multiselect', 'image', 'video', 'audio'].map((value, i) => ({ value, label: ['Text input', 'Multiline text', 'Number input', 'Switch', 'Single select', 'Multi select', 'Image', 'Video', 'Audio'][i] }))} onChange={(widget) => update(index, { widget })} /></Form.Item></Col>
        <Col span={24}><Form.Item label="Instructions"><Input value={field.description} onChange={(e) => update(index, { description: e.target.value })} /></Form.Item></Col>
      </Row>
      {field.type === 'object' && <ModelParameterEditor value={field.properties || []} depth={depth + 1} onChange={(properties) => update(index, { properties })} />}
      {field.type === 'array' && <ModelParameterEditor single value={[field.items || emptyParameter('item')]} depth={depth + 1} onChange={(items) => update(index, { items: items[0] || emptyParameter('item') })} />}
      <Collapse size="small" items={[{ key: 'constraints', label: 'Range, default and material requirements', children: <>
        <Row gutter={12}>
          {!['boolean', 'object'].includes(field.type) && <><Col span={8}><Form.Item label={field.type === 'array' ? 'Min items' : field.type === 'string' ? 'Min characters' : 'Min value'}><InputNumber value={field.minimum} onChange={(minimum) => update(index, { minimum: minimum ?? undefined })} /></Form.Item></Col>
          <Col span={8}><Form.Item label={field.type === 'array' ? 'Max items' : field.type === 'string' ? 'Max characters' : 'Max value'}><InputNumber value={field.maximum} onChange={(maximum) => update(index, { maximum: maximum ?? undefined })} /></Form.Item></Col></>}
          {['number', 'integer'].includes(field.type) && <Col span={8}><Form.Item label="Step"><InputNumber value={field.step} min={0.000001} onChange={(step) => update(index, { step: step ?? undefined })} /></Form.Item></Col>}
          <Col span={12}><Form.Item label="Material role"><Select allowClear disabled={!['string', 'object', 'array'].includes(field.type)} value={field.materialRole} options={['first_frame', 'last_frame', 'reference_image', 'mask', 'reference_video', 'reference_audio'].map((value, i) => ({ value, label: ['First frame', 'Last frame', 'Reference image', 'Edit mask', 'Reference video', 'Reference audio'][i] }))} onChange={(materialRole) => update(index, { materialRole, minDurationSeconds: undefined, maxDurationSeconds: undefined, maxTotalDurationSeconds: undefined, clipDurationSeconds: undefined, ...(!materialRole ? { formats: undefined, maxFileSizeMb: undefined, maxFileSizeBytes: undefined } : {}) })} /></Form.Item></Col>
          <Col span={12}><Form.Item label="File format"><Select mode="tags" disabled={!field.materialRole} value={field.formats || []}
            options={['reference_image', 'mask', 'first_frame', 'last_frame'].includes(field.materialRole || '') ? ['png', 'jpeg', 'jpg', 'webp'].map((format) => ({ value: format, label: format.toUpperCase() })) : []}
            onChange={(formats) => update(index, { formats: Array.from(new Set(formats.map((format) => format.trim().toLowerCase()).filter(Boolean))) })} placeholder="Select or enter a format and press Enter" /></Form.Item></Col>
          {field.materialRole && ([['minDurationSeconds', 'Min duration per file (s)'], ['maxDurationSeconds', 'Max duration per file (s)'], ['maxTotalDurationSeconds', 'Max total duration (s)'], ['maxFileSizeMb', 'Max size per file (MB)']] as const).filter(([key]) => key === 'maxFileSizeMb' || ['reference_video', 'reference_audio'].includes(field.materialRole!)).map(([key, label]) => <Col span={12} key={key}><Form.Item label={label}><InputNumber min={0} value={field[key]} onChange={(next) => update(index, { [key]: next ?? undefined })} /></Form.Item></Col>)}
          {field.materialRole && <Col span={12}><Form.Item label="Exact file limit (bytes)"><InputNumber style={{ width: '100%' }} min={1} precision={0} value={field.maxFileSizeBytes} onChange={(maxFileSizeBytes) => update(index, { maxFileSizeBytes: maxFileSizeBytes ?? undefined })} /></Form.Item></Col>}
          {['reference_video', 'reference_audio'].includes(field.materialRole || '') && <Col span={12}><Form.Item label="If exceeded, take the first (s)"><InputNumber min={1} value={field.clipDurationSeconds} onChange={(clipDurationSeconds) => update(index, { clipDurationSeconds: clipDurationSeconds ?? undefined })} /></Form.Item></Col>}
        </Row>
        <Form.Item label="Default value"><Space direction="vertical" style={{ width: '100%' }}><Switch checked={field.defaultValue !== undefined} checkedChildren="Configured" unCheckedChildren="Not configured" onChange={(enabled) => update(index, { defaultValue: enabled ? field.type === 'boolean' ? false : ['number', 'integer'].includes(field.type) ? 0 : field.type === 'array' ? [] : field.type === 'object' ? {} : '' : undefined })} />
          {field.defaultValue !== undefined && <StructuredValueEditor value={field.defaultValue} fixedType={field.type === 'integer' ? 'number' : field.type} onChange={(defaultValue) => update(index, { defaultValue })} />}</Space></Form.Item>
        <Form.Item label="Allowed options"><StructuredValueEditor value={field.choices || []} fixedType="array" onChange={(choices) => update(index, { choices: Array.isArray(choices) ? choices : [] })} /></Form.Item>
      </> }]} />
    </Card>)}
    {!single && <Button icon={<PlusOutlined />} disabled={depth >= 16 || Boolean(modelType && !available.length)} onClick={() => { if (modelType) { if (available[0]) onChange([...value, requestFieldDefinition(available[0].value)]); return; } let index = value.length + 1; while (value.some((p) => p.name === `parameter_${index}`)) index++; onChange([...value, emptyParameter(`parameter_${index}`)]); }}>Add parameter</Button>}
  </Space>;
}
