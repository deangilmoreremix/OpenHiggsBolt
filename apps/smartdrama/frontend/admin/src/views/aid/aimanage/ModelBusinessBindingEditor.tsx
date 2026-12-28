import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Form, Radio, Select, Space } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { sharedReadRequest } from '@/utils/sharedReadRequest';
import ModelParameterPreview from './ModelParameterPreview';
import type { ModelCapabilityDefinition } from './modelDefinition';
import { ensureBusinessDefaults } from './businessBindingDefaults';

export interface BusinessModelBinding {
  modelId?: number;
  funcCode: string;
  capabilityCode: string;
  defaultCapability: boolean;
  defaultsJson?: string | null;
}
interface FunctionOption { funcCode: string; funcName: string; modelType: string; generateMode?: string | null }

const canvasOperationCapabilities: Record<string, readonly string[]> = {
  'canvas.image.erase': ['image_inpainting'],
  'canvas.image.expand': ['image_outpainting'],
  'canvas.image.layer_split': ['image_layer_decomposition'],
  'canvas.image.redraw': ['image_edit', 'image_inpainting'],
  'canvas.video.generate': ['video', 'text_to_video', 'image_to_video', 'start_end_to_video',
    'reference_to_video', 'last_frame_to_video', 'feature_video'],
  image_upscale: ['image_upscale', 'image_to_image'],
  video_depth_map: ['video_depth_map'],
  video_enhance: ['video_enhance'],
  'canvas.video.continue': ['video_extend'],
  'canvas.video.reshoot': ['video_edit'],
  'canvas.video.subject_edit': ['video_edit'],
};

function supportsFunction(f: FunctionOption, c: ModelCapabilityDefinition) {
  if (!c.enabled) return false;
  const operationCapabilities = canvasOperationCapabilities[f.funcCode];
  if (operationCapabilities) return operationCapabilities.includes(c.code);
  if (f.funcCode === 'previz_3dbox' || f.funcCode === 'canvas.text.image_describe') {
    return c.generateMode === 'text';
  }
  if (!f.funcCode.startsWith('canvas.') || !f.generateMode) {
    return true;
  }
  return f.generateMode === c.generateMode;
}

export function BusinessDefaults({ definition, value, onChange }: { definition?: ModelCapabilityDefinition; value?: string | null; onChange: (value: string | null) => void }) {
  if (!definition) return <Alert type="info" message="Select the model capability to use first" />;
  let defaults;
  try {
    defaults = value ? JSON.parse(value) : {};
    if (!defaults || Array.isArray(defaults) || typeof defaults !== 'object') throw new Error();
  } catch { return <Alert type="error" message="Existing default parameters cannot be read. Check the configuration source first" />; }
  const protocolBinding = defaults._protocolBinding as string | undefined;
  delete defaults._protocolBinding;
  const mergeProtocol = (next: Record<string, unknown>) =>
    protocolBinding ? { ...next, _protocolBinding: protocolBinding } : next;
  const defaultFields = (definition.parameters || []).filter((field) => !field.materialRole);
  return <>{defaultFields.length !== (definition.parameters || []).length && <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Source images and other materials are provided per call; configure only reusable default parameters here" />}
    <ModelParameterPreview showMaterialStatistics={false} fields={defaultFields} rules={definition.rules || []} value={defaults}
    onChange={(next) => onChange(JSON.stringify(mergeProtocol(next)))} /><Button onClick={() => onChange(protocolBinding ? JSON.stringify(mergeProtocol({})) : null)}>Restore model defaults</Button></>;
}
const loadFunctions = (): Promise<FunctionOption[]> => sharedReadRequest('/aid/funcconfig/list', { pageNum: 1, pageSize: 1000 })
  .then((result) => result.rows || result.data || []);

export default function ModelBusinessBindingEditor({ value, capabilities, modelType, onChange }: { value: BusinessModelBinding[]; capabilities: ModelCapabilityDefinition[]; modelType: string; onChange: (value: BusinessModelBinding[]) => void }) {
  const [functions, setFunctions] = useState<FunctionOption[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => { let active = true; loadFunctions().then((all) => { if (active) setFunctions(all); }).catch(() => { if (active) setFailed(true); }); return () => { active = false; }; }, []);
  const update = (index: number, patch: Partial<BusinessModelBinding>) => onChange(ensureBusinessDefaults(value.map((b, i) => i === index ? { ...b, ...patch } : b)));
  const visibleFunctions = functions.filter(f => f.modelType === modelType);
  return <Space direction="vertical" style={{ width: '100%' }}>
    {failed && <Alert type="error" message="Failed to read business list. Reopen and retry" />}
    {value.map((binding, index) => {
      const selectedFunction = visibleFunctions.find(f => f.funcCode === binding.funcCode);
      const allowedCapabilities = capabilities.filter(c => c.enabled && (!selectedFunction || supportsFunction(selectedFunction, c)));
      const availableFunctions = visibleFunctions.filter(f => f.funcCode === binding.funcCode
        || capabilities.some(c => supportsFunction(f, c)));
      return <Card key={index} size="small" title={`Business binding ${index + 1}`} extra={<Button aria-label="Delete business binding" icon={<DeleteOutlined />} onClick={() => onChange(ensureBusinessDefaults(value.filter((_, i) => i !== index)))} />}>
        <Form.Item label="Business function"><Select showSearch optionFilterProp="label" value={binding.funcCode || undefined}
          options={availableFunctions.map(f => ({ value: f.funcCode, label: f.funcName }))}
          onChange={funcCode => {
            const target = availableFunctions.find(f => f.funcCode === funcCode);
            const retainCapability = target && capabilities.some(c => c.code === binding.capabilityCode && supportsFunction(target, c));
            update(index, { funcCode, capabilityCode: retainCapability ? binding.capabilityCode : '',
              defaultsJson: retainCapability ? binding.defaultsJson : null });
          }} /></Form.Item>
        <Form.Item label="Model capability used" extra={binding.funcCode === 'previz_3dbox'
          ? 'The scene assistant also validates the published Agent’s model range and tool-call capability.' : undefined}>
          <Select value={binding.capabilityCode || undefined}
            options={allowedCapabilities.map(c => ({ value: c.code, label: c.label }))}
            onChange={capabilityCode => update(index, { capabilityCode, defaultsJson: null })} />
        </Form.Item>
        <Form.Item label="Business default capability"><Radio checked={binding.defaultCapability} onChange={() => onChange(ensureBusinessDefaults(value.map((b, i) => b.funcCode === binding.funcCode ? { ...b, defaultCapability: i === index } : b)))}>Use as this business’s default capability</Radio></Form.Item>
        <Form.Item label="Business default parameters"><BusinessDefaults definition={capabilities.find(capability => capability.code === binding.capabilityCode)} value={binding.defaultsJson} onChange={defaultsJson => update(index, { defaultsJson })} /></Form.Item>
      </Card>;
    })}
    <Button icon={<PlusOutlined />} onClick={() => onChange([...value, { funcCode: '', capabilityCode: '', defaultCapability: false }])}>Add business binding</Button>
  </Space>;
}
