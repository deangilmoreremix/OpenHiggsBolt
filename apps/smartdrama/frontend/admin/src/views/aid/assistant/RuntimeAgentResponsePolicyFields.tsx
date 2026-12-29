import React from 'react';
import { Alert, Form, InputNumber, Select } from 'antd';
import type { RuntimeAgentProtocolVersion } from '@/api/aid/assistantRuntimeAgent';

export default function RuntimeAgentResponsePolicyFields() {
  const form = Form.useFormInstance();
  const protocol = Form.useWatch('protocolVersion', form) as RuntimeAgentProtocolVersion | undefined;
  const legacy = protocol === 'assistant-loop/v1';
  return (
    <>
      <Form.Item name="protocolVersion" label="Chat protocol" rules={[{ required: true }]}>
        <Select options={[
          { value: 'assistant-loop/native-v1', label: 'Streaming chat with native tool calls' },
          ...(legacy ? [{ value: 'assistant-loop/v1', label: 'Legacy structured protocol' }] : [])
        ]} onChange={(value: RuntimeAgentProtocolVersion) => {
          form.setFieldValue(['responsePolicy', 'mode'], value === 'assistant-loop/v1' ? 'STRICT_LOCAL_JSON' : 'NATIVE_TOOL_STREAM');
        }} />
      </Form.Item>
      <Form.Item name={['responsePolicy', 'mode']} label="Response format policy" rules={[{ required: true }]}>
        <Select
          options={legacy ? [
            { value: 'STRICT_LOCAL_JSON', label: 'STRICT_LOCAL_JSON (prompt constraint with strict local validation)' },
            { value: 'NATIVE_JSON_SCHEMA', label: 'NATIVE_JSON_SCHEMA (model native schema)' }
          ] : [{ value: 'NATIVE_TOOL_STREAM', label: 'Natural-language streaming response with separate tool events' }]}
        />
      </Form.Item>
      <Form.Item name={['responsePolicy', 'maxRepairAttempts']} label="Auto-repair calls">
        <InputNumber min={0} max={0} disabled />
      </Form.Item>
      <Alert
        type="info"
        showIcon
        message="Response policy is validated by the server"
        description={legacy
          ? 'The current draft uses the legacy structured protocol. After switching to streaming, the server revalidates model, tools and schema. Auto-repair calls are fixed at 0.'
          : 'Chat text is pushed incrementally; tool arguments are parsed and validated via separate events. The model must support streaming responses and native tool calls; input/output schemas validate the runtime API and do not force chat text to return JSON. Auto-repair calls are fixed at 0.'}
      />
    </>
  );
}
