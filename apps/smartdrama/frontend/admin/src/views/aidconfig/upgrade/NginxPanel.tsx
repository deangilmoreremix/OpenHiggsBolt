import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Collapse,
  Descriptions,
  Form,
  Input,
  Modal,
  Row,
  Space,
  Tag,
  Typography,
  message
} from 'antd';
import {
  CheckCircleOutlined,
  CloudServerOutlined,
  HistoryOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined
} from '@ant-design/icons';
import { DeploymentConfig, UpdaterLastTask } from '@/api/aidconfig/upgrade';
import { NginxAction, NginxConfigParams, submitNginxTask } from '@/api/aidconfig/nginx';
import { useUserStore } from '@/store/useUserStore';

interface Props {
  config: DeploymentConfig | null;
  ready: boolean;
  busy: boolean;
  loading: boolean;
  lastTask?: UpdaterLastTask;
  onSubmitted: (action: string) => void;
  onRefresh: () => Promise<void>;
}

export default function NginxPanel({ config, ready, busy, loading, lastTask, onSubmitted, onRefresh }: Props) {
  const [form] = Form.useForm<NginxConfigParams>();
  const permissions = useUserStore((state) => state.permissions);
  const canManage = permissions.includes('*:*:*') || permissions.includes('aidconfig:upgrade:nginx');
  const [dirty, setDirty] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [taskId, setTaskId] = useState<string>();
  const lock = useRef(false);
  const revision = useRef('');
  const [modal, modalContext] = Modal.useModal();
  const values = config?.values || {};
  const available = ready && values.NGINX_MANAGEMENT_AVAILABLE === 'true';
  const stale = dirty && revision.current !== values.NGINX_REVISION;
  const disabled = !available || !canManage || busy || submitting || stale;

  useEffect(() => {
    if (!config || dirty) return;
    revision.current = config.values.NGINX_REVISION || '';
    form.setFieldsValue({
      backendOrigin: config.values.NGINX_BACKEND_ORIGIN,
      maxBodyMb: config.values.NGINX_MAX_BODY_MB,
      readTimeoutSeconds: config.values.NGINX_READ_TIMEOUT_SECONDS,
      connectTimeoutSeconds: config.values.NGINX_CONNECT_TIMEOUT_SECONDS,
      extraDirectives: config.values.NGINX_EXTRA_DIRECTIVES || ''
    });
  }, [config, dirty, form]);

  const submit = async (action: NginxAction) => {
    if (lock.current || disabled) return;
    lock.current = true;
    setSubmitting(true);
    try {
      const fields = action === 'NGINX_ROLLBACK' ? {} : await form.validateFields();
      if (action !== 'NGINX_VALIDATE') {
        const confirmed = await modal.confirm({
          title: action === 'NGINX_APPLY' ? 'Validate and apply the Nginx configuration?' : 'Restore the previous Nginx configuration?',
          content: 'Only operates on the managed site of this installation. The upgrader validates first, then reloads gracefully; on failure it tries to restore the previous config. Database and business services are not restarted.',
          okText: 'Confirm',
          cancelText: 'Cancel',
          okButtonProps: { danger: action === 'NGINX_ROLLBACK' }
        });
        if (!confirmed) return;
      }
      const result = await submitNginxTask(action, { ...fields, expectedRevision: revision.current });
      setTaskId(result.data);
      onSubmitted(action);
      message.success('Task accepted; wait for the result');
    } catch (error) {
      if (!(error && typeof error === 'object' && 'errorFields' in error))
        message.error('Task not submitted; check the message and retry');
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (
      taskId &&
      lastTask &&
      lastTask.taskId === taskId &&
      lastTask.state === 'SUCCESS' &&
      lastTask.action !== 'NGINX_VALIDATE'
    )
      setDirty(false);
  }, [lastTask, taskId]);

  const refresh = async () => {
    if (lock.current || busy || loading) return;
    lock.current = true;
    try {
      if (
        dirty &&
        !(await modal.confirm({ title: 'Discard unapplied edits?', okText: 'Reload', cancelText: 'Keep editing' }))
      )
        return;
      setDirty(false);
      await onRefresh();
    } finally {
      lock.current = false;
    }
  };
  const numberRules = (max: number) => [
    { required: true, message: 'Enter a number' },
    {
      validator: (_: unknown, value: string) =>
        /^[1-9]\d*$/.test(value || '') && Number(value) <= max
          ? Promise.resolve()
          : Promise.reject(new Error(`Enter an integer from 1 to ${max}`))
    }
  ];
  const task = lastTask?.action?.startsWith('NGINX_') ? lastTask : undefined;

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      {modalContext}
      <Row justify="space-between" align="middle" gutter={[12, 12]}>
        <Col>
          <Space>
            <CloudServerOutlined />
            <Typography.Title level={4} style={{ margin: 0 }}>
              Site gateway
            </Typography.Title>
            <Tag color={available ? 'green' : 'default'}>{available ? 'Managed configuration connected' : 'Not connected'}</Tag>
            {dirty && <Tag color="orange">Unapplied edits</Tag>}
          </Space>
        </Col>
        <Col>
          <Button icon={<ReloadOutlined />} onClick={refresh} loading={loading} disabled={busy}>
            Reload
          </Button>
        </Col>
      </Row>
      {!available && (
        <Alert
          type="warning"
          showIcon
          message="Requires the companion install script and upgrader"
          description="Old deployments or third-party Nginx are not taken over automatically. Upgrade deployment components and connect managed sites per the deployment docs; when not connected, this only shows information and performs no system operations."
        />
      )}
      {!canManage && <Alert type="info" showIcon message="This account is view-only; applying configuration requires the separate Nginx configuration permission." />}
      {stale && (
        <Alert type="warning" showIcon message="Server configuration changed; reload before editing to avoid overwriting other admins’ changes." />
      )}
      <Row gutter={[20, 20]}>
        <Col xs={24} xl={15}>
          <Card title="Connection & proxy parameters" extra={<Tag>{config?.mode === 'docker' ? 'Docker' : 'Native deployment'}</Tag>}>
            <Form
              form={form}
              layout="vertical"
              disabled={!available || !canManage || busy || submitting}
              onValuesChange={() => setDirty(true)}
            >
              <Form.Item
                name="backendOrigin"
                label="Backend service URL"
                extra="Enter an address reachable from the Nginx environment, without paths like /aid. Separate hosts supported; HTTPS verifies the upstream certificate."
                rules={[
                  { required: true, message: 'Enter the backend service URL' },
                  {
                    pattern: /^https?:\/\/([a-zA-Z0-9][a-zA-Z0-9.-]*|\[[0-9a-fA-F:]+\])(:\d+)?$/,
                    message: 'Only HTTP(S) host with optional port'
                  }
                ]}
              >
                <Input placeholder="https://api.example.com" maxLength={255} autoComplete="off" />
              </Form.Item>
              <Row gutter={16}>
                <Col xs={24} md={8}>
                  <Form.Item name="maxBodyMb" label="Upload limit (MB)" rules={numberRules(10240)}>
                    <Input inputMode="numeric" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name="readTimeoutSeconds" label="Read timeout (s)" rules={numberRules(3600)}>
                    <Input inputMode="numeric" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name="connectTimeoutSeconds" label="Connect timeout (s)" rules={numberRules(120)}>
                    <Input inputMode="numeric" />
                  </Form.Item>
                </Col>
              </Row>
              <Collapse
                items={[
                  {
                    key: 'advanced',
                    label: 'Advanced directives',
                    children: (
                      <>
                        <Typography.Paragraph type="secondary">
                          Only
                          gzip, gzip_min_length, keepalive_timeout, client_body_timeout, send_timeout are open. End each with a semicolon on one line; changing file paths, executing commands or overriding system routes is not allowed.
                        </Typography.Paragraph>
                        <Form.Item name="extraDirectives">
                          <Input.TextArea
                            rows={3}
                            maxLength={2048}
                            placeholder="gzip on; gzip_min_length 1024; keepalive_timeout 65s;"
                            style={{ fontFamily: 'monospace' }}
                          />
                        </Form.Item>
                      </>
                    )
                  }
                ]}
              />
              <Space wrap style={{ marginTop: 24 }}>
                <Button
                  icon={<CheckCircleOutlined />}
                  disabled={disabled}
                  loading={submitting}
                  onClick={() => submit('NGINX_VALIDATE')}
                >
                  Validate only
                </Button>
                <Button
                  type="primary"
                  icon={<SafetyCertificateOutlined />}
                  disabled={disabled}
                  loading={submitting}
                  onClick={() => submit('NGINX_APPLY')}
                >
                  Validate and apply
                </Button>
                <Button icon={<HistoryOutlined />} danger disabled={disabled} onClick={() => submit('NGINX_ROLLBACK')}>
                  Restore previous config
                </Button>
              </Space>
            </Form>
          </Card>
        </Col>
        <Col xs={24} xl={9}>
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Card title="Auto-maintained public entries">
              <Descriptions column={1} size="small">
                <Descriptions.Item label="Crawler rules">
                  <Typography.Text code copyable>
                    /robots.txt
                  </Typography.Text>
                </Descriptions.Item>
                <Descriptions.Item label="Sitemap">
                  <Typography.Text code copyable>
                    /sitemap.xml
                  </Typography.Text>
                </Descriptions.Item>
                <Descriptions.Item label="Backend origin">Same as the backend service URL on the left</Descriptions.Item>
                <Descriptions.Item label="Persistence location">
                  <Typography.Text copyable>
                    {config?.allowedConfigRoot ? `${config.allowedConfigRoot}/nginx-managed` : 'Not detected'}
                  </Typography.Text>
                </Descriptions.Item>
              </Descriptions>
              <Typography.Paragraph type="secondary" style={{ marginTop: 16, marginBottom: 0 }}>
                SEO content is still maintained in SEO management. This only handles access entry, proxy and applying config; upgrades keep parameters and do not overwrite other sites.
              </Typography.Paragraph>
            </Card>
            {task && (
              <Alert
                showIcon
                type={task.state === 'SUCCESS' ? 'success' : task.state === 'FAILED' ? 'error' : 'info'}
                message={`Latest task · ${task.state || 'Waiting to run'}`}
                description={task.message || 'Progress is shown in the upgrade task area'}
              />
            )}
          </Space>
        </Col>
      </Row>
      <Collapse
        items={[
          {
            key: 'preview',
            label: 'Currently saved managed configuration (read-only, copyable)',
            children: (
              <Row gutter={[16, 16]}>
                {(['PUBLIC', 'ADMIN'] as const).map((kind) => (
                  <Col xs={24} xl={12} key={kind}>
                    <Card size="small" title={kind === 'PUBLIC' ? 'Web entry' : 'Admin entry'}>
                      <Typography.Paragraph copyable={{ text: values[`NGINX_${kind}_PREVIEW`] || '' }}>
                        <pre style={{ maxHeight: 360, overflow: 'auto', fontSize: 12 }}>
                          {values[`NGINX_${kind}_PREVIEW`] || 'No managed configuration'}
                        </pre>
                      </Typography.Paragraph>
                    </Card>
                  </Col>
                ))}
              </Row>
            )
          }
        ]}
      />
    </Space>
  );
}
