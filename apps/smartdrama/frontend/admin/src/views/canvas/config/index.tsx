import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Form, InputNumber, Space, Spin, Switch, message } from 'antd';
import { ReloadOutlined, SaveOutlined } from '@ant-design/icons';
import Auth from '@/components/Auth';
import PageHeader from '@/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import {
  getCanvasConfig,
  updateCanvasConfig,
  type CanvasCollaborationConfig
} from '@/api/canvas';
import { readData } from '../common';
import '../style.less';

const positiveRule = { required: true, type: 'number' as const, min: 1, message: 'Enter an integer greater than 0' };

export default function CanvasConfigPage() {
  const { hasPermi } = useAuth();
  const canEdit = hasPermi('aid:canvas:config:edit');
  const [form] = Form.useForm<CanvasCollaborationConfig>();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const loadSequence = useRef(0);
  const savingRef = useRef(false);

  const load = useCallback(async (force = false) => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    try {
      const response = await getCanvasConfig(force);
      if (sequence !== loadSequence.current) return;
      form.setFieldsValue(readData<CanvasCollaborationConfig>(response));
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, [form]);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const values = await form.validateFields();
      await updateCanvasConfig(values);
      message.success('Collaboration configuration saved');
      await load(true);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="canvas-admin-page">
      <PageHeader
        title="Free canvas collaboration settings"
        desc="Maintain system default capacity and collaboration safety limits; changes are validated by the server and apply to online sessions promptly"
        extra={(
          <Space>
            <Button icon={<ReloadOutlined />} onClick={() => load(true)} loading={loading}>Refresh</Button>
            <Auth permission="aid:canvas:config:edit">
              <Button type="primary" icon={<SaveOutlined />} onClick={submit} loading={saving}>Save configuration</Button>
            </Auth>
          </Space>
        )}
      />

      <Alert
        className="canvas-readonly-alert"
        type="info"
        showIcon
        message="Configuration is a business default; system resource safety limits and project permissions are still enforced by the server."
      />

      <Spin spinning={loading}>
        <Form form={form} layout="vertical" requiredMark="optional" disabled={!canEdit}>
          <Card bordered={false} className="page-card" title="Features & capacity">
            <div className="canvas-form-grid">
              <Form.Item
                name="collaborationEnabled"
                label="Enable real-time collaboration"
                valuePropName="checked"
                tooltip="When off, no new collaboration connections; existing canvas content is kept."
              >
                <Switch checkedChildren="Enabled" unCheckedChildren="Disabled" />
              </Form.Item>
              <Form.Item name="maxProjectsPerOwner" label="Project limit per user" rules={[positiveRule]}>
                <InputNumber min={1} precision={0} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="maxNodesPerWorkspace" label="Node limit per workspace" rules={[positiveRule]}>
                <InputNumber min={1} precision={0} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="maxMembersPerProject" label="Member limit per project" rules={[positiveRule]}>
                <InputNumber min={1} precision={0} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item
                name="maxOnlineEditors"
                label="Online editors per canvas"
                dependencies={['maxMembersPerProject']}
                rules={[
                  positiveRule,
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      const members = Number(getFieldValue('maxMembersPerProject'));
                      if (!value || !members || Number(value) <= members) return Promise.resolve();
                      return Promise.reject(new Error('Online editors cannot exceed the project member limit'));
                    }
                  })
                ]}
              >
                <InputNumber min={1} precision={0} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="maxConnectionsPerUser" label="Connection limit per user" rules={[positiveRule]}>
                <InputNumber min={1} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </div>
          </Card>

          <Card bordered={false} className="page-card" title="Incremental commits and messages">
            <div className="canvas-form-grid">
              <Form.Item name="operationBatchMax" label="Max operations per batch" rules={[{ ...positiveRule, max: 100, message: 'Enter an integer from 1 to 100' }]}>
                <InputNumber min={1} max={100} precision={0} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item
                name="operationPayloadMaxBytes"
                label="Max message size per batch (bytes)"
                rules={[{ required: true, type: 'number', min: 1024, max: 1024 * 1024, message: 'Enter an integer from 1024 to 1048576' }]}
                tooltip="Limits the JSON message body a client submits at once."
              >
                <InputNumber min={1024} max={1024 * 1024} precision={0} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item
                name="textMergeMillis"
                label="Text merge interval (ms)"
                rules={[{ required: true, type: 'number', min: 100, message: 'Enter an integer of at least 100' }]}
              >
                <InputNumber min={100} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </div>
          </Card>

          <Card bordered={false} className="page-card" title="Edit leases and invites">
            <div className="canvas-form-grid">
              <Form.Item name="lockLeaseSeconds" label="Edit lease duration (s)" rules={[{ required: true, type: 'number', min: 10, message: 'Enter an integer of at least 10' }]}>
                <InputNumber min={10} precision={0} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item
                name="lockRenewSeconds"
                label="Lease renewal interval (s)"
                dependencies={['lockLeaseSeconds']}
                rules={[
                  { required: true, type: 'number', min: 5, message: 'Enter an integer of at least 5' },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      const lease = Number(getFieldValue('lockLeaseSeconds'));
                      if (!value || !lease || Number(value) < lease) return Promise.resolve();
                      return Promise.reject(new Error('Renewal interval must be less than lease duration'));
                    }
                  })
                ]}
              >
                <InputNumber min={5} precision={0} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="inviteDefaultDays" label="Default invite validity (days)" rules={[{ ...positiveRule, max: 365, message: 'Enter an integer from 1 to 365' }]}>
                <InputNumber min={1} max={365} precision={0} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="inviteDefaultUses" label="Default invite uses" rules={[{ ...positiveRule, max: 1000, message: 'Enter an integer from 1 to 1000' }]}>
                <InputNumber min={1} max={1000} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </div>
          </Card>
        </Form>
      </Spin>
    </div>
  );
}
