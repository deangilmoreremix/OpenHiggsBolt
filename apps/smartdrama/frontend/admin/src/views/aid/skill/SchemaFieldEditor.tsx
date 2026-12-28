import React, { useMemo } from 'react';
import { Alert, Button, Card, Col, Collapse, Input, InputNumber, Row, Select, Space, Switch, Tag, Typography, message } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import StructuredValueEditor from './StructuredValueEditor';

type JsonObject = Record<string, unknown>;

interface SchemaFieldEditorProps {
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
}

const FIELD_TYPES = ['string', 'number', 'integer', 'boolean', 'object', 'array'].map((value) => ({
  value,
  label: value
}));

function isObject(value: unknown): value is JsonObject {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function parseSchema(value?: string): { root?: JsonObject; error?: string } {
  try {
    const parsed = JSON.parse(value?.trim() || '{}') as unknown;
    if (!isObject(parsed)) return { error: 'Schema root must be an object' };
    if (parsed.properties != null && !isObject(parsed.properties)) {
      return { error: 'Schema properties must be an object' };
    }
    return { root: parsed };
  } catch {
    return { error: 'The historical schema is not valid JSON. Fix the data before saving' };
  }
}

export function validateSkillSchema(value?: string): Promise<void> {
  const parsed = parseSchema(value);
  return parsed.error ? Promise.reject(new Error(parsed.error)) : Promise.resolve();
}

function cloneSchema(root: JsonObject): JsonObject {
  return JSON.parse(JSON.stringify(root)) as JsonObject;
}

function schemaProperties(root: JsonObject): JsonObject {
  return isObject(root.properties) ? root.properties : {};
}

function requiredNames(root: JsonObject): string[] {
  return Array.isArray(root.required)
    ? root.required.filter((item): item is string => typeof item === 'string')
    : [];
}

function initialValue(type: unknown): unknown {
  switch (type) {
    case 'number':
    case 'integer': return 0;
    case 'boolean': return false;
    case 'object': return {};
    case 'array': return [];
    default: return '';
  }
}

function ManagedValue({ label, fieldType, schema, propertyName, disabled, updateField }: {
  label: 'default' | 'example';
  fieldType: unknown;
  schema: JsonObject;
  propertyName: string;
  disabled?: boolean;
  updateField: (name: string, updater: (draft: JsonObject) => void) => void;
}) {
  const present = Object.prototype.hasOwnProperty.call(schema, label);
  const current = schema[label];
  const compatible = !present
    || fieldType === 'string' && typeof current === 'string'
    || (fieldType === 'number' || fieldType === 'integer') && typeof current === 'number'
    || fieldType === 'boolean' && typeof current === 'boolean'
    || fieldType === 'object' && isObject(current)
    || fieldType === 'array' && Array.isArray(current);

  const setPresent = (checked: boolean) => updateField(propertyName, (draft) => {
    if (checked) draft[label] = initialValue(fieldType);
    else delete draft[label];
  });
  const setValue = (next: unknown) => updateField(propertyName, (draft) => { draft[label] = next; });

  return <Space direction="vertical" size={4} style={{ width: '100%' }}>
    <Space size={6}>
      <Typography.Text type="secondary">{label === 'default' ? 'Default value' : 'Example'}</Typography.Text>
      <Switch size="small" checked={present} disabled={disabled} onChange={setPresent} />
    </Space>
    {present && !compatible && <Typography.Text type="warning">Value type differs from field type; kept read-only</Typography.Text>}
    {present && compatible && fieldType === 'string' && <Input disabled={disabled} value={current as string}
      onChange={(event) => setValue(event.target.value)} />}
    {present && compatible && (fieldType === 'number' || fieldType === 'integer') && <InputNumber
      disabled={disabled} value={current as number} precision={fieldType === 'integer' ? 0 : undefined}
      style={{ width: '100%' }} onChange={(next) => setValue(next ?? 0)} />}
    {present && compatible && fieldType === 'boolean' && <Select disabled={disabled} value={current as boolean}
      style={{ width: '100%' }} options={[{ label: 'true', value: true }, { label: 'false', value: false }]}
      onChange={setValue} />}
    {present && compatible && (fieldType === 'object' || fieldType === 'array') && <StructuredValueEditor
      objectOnly={fieldType === 'object'} arrayOnly={fieldType === 'array'} disabled={disabled}
      value={JSON.stringify(current)} onChange={(next) => setValue(JSON.parse(next))} />}
  </Space>;
}

function AdditionalConstraints({ schema, protectedKeys, disabled, onChange }: {
  schema: JsonObject; protectedKeys: readonly string[]; disabled?: boolean; onChange: (value: JsonObject) => void;
}) {
  const additional = Object.fromEntries(Object.entries(schema).filter(([key]) => !protectedKeys.includes(key)));
  return <Collapse size="small" items={[{ key: 'additional', label: 'Enum, range and other constraints',
    children: <StructuredValueEditor objectOnly value={JSON.stringify(additional)} disabled={disabled}
      onChange={(value) => {
        const updated = JSON.parse(value) as JsonObject;
        const entries = Object.entries(updated).filter(([key]) => !protectedKeys.includes(key));
        onChange(Object.fromEntries([
          ...Object.entries(schema).filter(([key]) => protectedKeys.includes(key)), ...entries
        ]));
      }} />
  }]} />;
}

/** JSON Schema 字段化编辑器，未受管属性按原对象无损回写。 */
export default function SchemaFieldEditor({ value, onChange, disabled }: SchemaFieldEditorProps) {
  const parsed = useMemo(() => parseSchema(value), [value]);
  if (!parsed.root) {
    return <Alert type="error" showIcon message={parsed.error}
      description="The current raw value is kept unchanged; this config cannot be saved until fixed." />;
  }

  const root = parsed.root;
  const properties = schemaProperties(root);
  const required = new Set(requiredNames(root));
  const commit = (mutator: (draft: JsonObject) => void) => {
    const draft = cloneSchema(root);
    mutator(draft);
    onChange?.(JSON.stringify(draft));
  };
  const updateField = (name: string, updater: (draft: JsonObject) => void) => commit((draftRoot) => {
    const draftProperties = schemaProperties(draftRoot);
    const field = draftProperties[name];
    if (!isObject(field)) return;
    updater(field);
    draftRoot.properties = draftProperties;
  });
  const renameField = (oldName: string, requestedName: string) => {
    const nextName = requestedName.trim();
    if (!nextName || nextName === oldName) return;
    if (Object.prototype.hasOwnProperty.call(properties, nextName)) {
      message.error(`Field ${nextName} already exists`);
      return;
    }
    commit((draftRoot) => {
      const draftProperties = schemaProperties(draftRoot);
      const field = draftProperties[oldName];
      delete draftProperties[oldName];
      draftProperties[nextName] = field;
      draftRoot.properties = draftProperties;
      if (Array.isArray(draftRoot.required)) {
        draftRoot.required = draftRoot.required.map((item) => item === oldName ? nextName : item);
      }
    });
  };
  const toggleRequired = (name: string, checked: boolean) => commit((draftRoot) => {
    const existing = Array.isArray(draftRoot.required) ? [...draftRoot.required] : [];
    const next = existing.filter((item) => item !== name);
    if (checked) next.push(name);
    if (next.length > 0 || Array.isArray(draftRoot.required)) draftRoot.required = next;
    else delete draftRoot.required;
  });
  const removeField = (name: string) => commit((draftRoot) => {
    const draftProperties = schemaProperties(draftRoot);
    delete draftProperties[name];
    draftRoot.properties = draftProperties;
    if (Array.isArray(draftRoot.required)) {
      draftRoot.required = draftRoot.required.filter((item) => item !== name);
    }
  });
  const addField = () => commit((draftRoot) => {
    const draftProperties = schemaProperties(draftRoot);
    let index = Object.keys(draftProperties).length + 1;
    let name = `field_${index}`;
    while (Object.prototype.hasOwnProperty.call(draftProperties, name)) {
      name = `field_${++index}`;
    }
    draftProperties[name] = { type: 'string', description: '' };
    draftRoot.properties = draftProperties;
  });

  return <Space direction="vertical" size={12} style={{ width: '100%' }}>
    {Object.entries(properties).map(([name, rawField]) => {
      if (!isObject(rawField)) {
        return <Card key={name} size="small" title={<Space><Typography.Text strong>{name}</Typography.Text>
          <Tag>Boolean schema</Tag></Space>} extra={!disabled && <Button danger type="text" icon={<DeleteOutlined />}
          onClick={() => removeField(name)} /> }>
          <Alert type="info" showIcon message="This field uses a complex declaration and is kept read-only" />
        </Card>;
      }
      const fieldType = rawField.type;
      const supportedType = typeof fieldType === 'string'
        && FIELD_TYPES.some((option) => option.value === fieldType);
      return <Card key={name} size="small" title={<Input disabled={disabled} defaultValue={name}
        aria-label="Field name" style={{ width: 240 }} onBlur={(event) => {
          const requested = event.target.value.trim();
          if (!requested || (requested !== name && Object.prototype.hasOwnProperty.call(properties, requested))) {
            event.target.value = name;
            if (!requested) message.error('Field name is required');
            else message.error(`Field ${requested} already exists`);
            return;
          }
          renameField(name, requested);
        }} />} extra={<Space>
          <Typography.Text type="secondary">Required</Typography.Text>
          <Switch size="small" disabled={disabled} checked={required.has(name)}
            onChange={(checked) => toggleRequired(name, checked)} />
          {!disabled && <Button danger type="text" icon={<DeleteOutlined />} onClick={() => removeField(name)} />}
        </Space>}>
        {!supportedType && <Alert style={{ marginBottom: 12 }} type="info" showIcon
          message="Field type is a complex declaration; type and sample value kept read-only" />}
        <Row gutter={[12, 12]}>
          <Col span={8}><Typography.Text type="secondary">Type</Typography.Text>
            <Select disabled={disabled || !supportedType} value={supportedType ? fieldType : undefined}
              placeholder={JSON.stringify(fieldType)} style={{ width: '100%', marginTop: 4 }} options={FIELD_TYPES}
              onChange={(next) => updateField(name, (draft) => { draft.type = next; })} />
          </Col>
          <Col span={16}><Typography.Text type="secondary">Description</Typography.Text>
            <Input disabled={disabled} value={typeof rawField.description === 'string' ? rawField.description : ''}
              style={{ marginTop: 4 }} onChange={(event) => updateField(name, (draft) => {
                if (event.target.value) draft.description = event.target.value;
                else delete draft.description;
              })} />
          </Col>
          <Col span={12}><ManagedValue label="default" fieldType={fieldType} schema={rawField}
            propertyName={name} disabled={disabled || !supportedType} updateField={updateField} /></Col>
          {Object.prototype.hasOwnProperty.call(rawField, 'example') && <Col span={12}>
            <ManagedValue label="example" fieldType={fieldType} schema={rawField}
              propertyName={name} disabled updateField={updateField} />
          </Col>}
          <Col span={24}><AdditionalConstraints schema={rawField}
            protectedKeys={['type', 'description', 'default', 'example']} disabled={disabled}
            onChange={(value) => commit((draftRoot) => { schemaProperties(draftRoot)[name] = value; })} /></Col>
        </Row>
      </Card>;
    })}
    {Object.keys(properties).length === 0 && <Alert type="info" showIcon message="No custom fields declared" />}
    {!disabled && <Button block type="dashed" icon={<PlusOutlined />} onClick={addField}>Add field</Button>}
    <AdditionalConstraints schema={root} protectedKeys={['properties', 'required', 'examples', 'x-aid-input-mode']}
      disabled={disabled} onChange={(value) => onChange?.(JSON.stringify(value))} />
  </Space>;
}
