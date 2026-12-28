import React, { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Col,
  Collapse,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  Tag,
  message
} from 'antd';
import {
  CheckCircleOutlined,
  ExperimentOutlined,
  LinkOutlined,
  ReloadOutlined,
  SaveOutlined,
  WarningOutlined
} from '@ant-design/icons';
import PageCard from '@/components/PageCard';
import SectionTitle from '@/components/SectionTitle';
import {
  getWechatNotifyConfig,
  getWechatNotifyStatus,
  getWechatNotifyTemplates,
  saveWechatNotifyConfig,
  testWechatNotifySend,
  type WechatNotifyConfig,
  type WechatNotifyStatus,
  type WechatNotifyTemplateConfig,
  type WechatTemplateSendResult
} from '@/api/aidconfig/aidconfig';
import './WechatNotifySection.less';

interface Props {
  onJumpToWxLogin?: () => void;
}

interface TemplateItem {
  templateId: string;
  title: string;
  content?: string;
  example?: string;
}

interface EventMeta {
  key: string;
  title: string;
  templateId: string;
  templateNo: string;
  scene: string;
  fields: Array<{ name: string; label: string; keyword: string; hint: string }>;
}

const EVENT_METAS: EventMeta[] = [
  {
    key: 'balance_insufficient',
    title: 'Balance check alert',
    templateId: 'uNI_iX6YcnDOLvsTB1trUeDOzaBK2rn9U3tpr89jzvU',
    templateNo: '72715',
    scene: 'A user gets one eligibility after a single top-up above the admin threshold; triggered when balance falls below the threshold or pre-charge is insufficient, consumed on success.',
    fields: [
      { name: 'accountName', label: 'Account name', keyword: 'thing4', hint: 'thing4.DATA, up to 20 characters' },
      { name: 'currentBalance', label: 'Current balance', keyword: 'amount3', hint: 'amount3.DATA, amount format' },
      { name: 'alarmTime', label: 'Alert time', keyword: 'time5', hint: 'time5.DATA' }
    ]
  },
  {
    key: 'batch_started',
    title: 'Order started notification',
    templateId: 'DgHb3Pb9B7H6jB5V3Ubm59sILsInKeIy7ewgV6wP6Yo',
    templateNo: '43122',
    scene: 'Triggered only for full batch generation or full tasks resumed after failure; not for single/partial IDs.',
    fields: [
      { name: 'serviceProject', label: 'Service item', keyword: 'thing10', hint: 'thing10.DATA, up to 20 characters' },
      { name: 'startTime', label: 'Start time', keyword: 'time4', hint: 'time4.DATA' }
    ]
  },
  {
    key: 'batch_succeeded',
    title: 'Order completed notification',
    templateId: 'bAcI90AOnIoCUamhy5hWZFYISJdYWqkgSU4lEBDB-To',
    templateNo: '44703',
    scene: 'Triggered when a full batch task completes. The official standard template includes only project name and completion time; see the system for details.',
    fields: [
      { name: 'projectName', label: 'Project name', keyword: 'thing19', hint: 'thing19.DATA, up to 20 characters' },
      { name: 'finishTime', label: 'Completed at', keyword: 'time18', hint: 'time18.DATA' }
    ]
  },
  {
    key: 'batch_failed',
    title: 'Transaction failed notification',
    templateId: 'hLaniNK4118iL8hKO1itKOssx1n1xgtGPhX8H1zT4q0',
    templateNo: '68442',
    scene: 'Triggered when a full batch task fails or partially fails. The official standard template includes only product name, order amount and failure time; see the system for the reason.',
    fields: [
      { name: 'productName', label: 'Product name', keyword: 'thing2', hint: 'thing2.DATA, up to 20 characters' },
      { name: 'orderAmount', label: 'Order amount', keyword: 'amount3', hint: 'amount3.DATA, amount format' },
      { name: 'failureTime', label: 'Failure time', keyword: 'time4', hint: 'time4.DATA' }
    ]
  },
  {
    key: 'audit_result',
    title: 'Project submission review result notification',
    templateId: '',
    templateNo: '56784',
    scene: 'Sends the review result when content is submitted, approved, rejected, published or withdrawn.',
    fields: [
      { name: 'projectName', label: 'Project name', keyword: 'thing1', hint: 'thing1.DATA, up to 20 characters' },
      { name: 'finishTime', label: 'Completed at', keyword: 'time2', hint: 'time2.DATA' },
      { name: 'auditResult', label: 'Submission review result', keyword: 'const3', hint: 'const3.DATA, uses template enum' }
    ]
  },
  {
    key: 'order_refund',
    title: 'Refund notification',
    templateId: 'XVkL-i8pVaz9LZT-fnmd-p9tRHJkLnUlQrx_GCImZPY',
    templateNo: '45802',
    scene: 'Triggered when a payment order is fully refunded and first updated to refunded status.',
    fields: [
      { name: 'orderName', label: 'Order name', keyword: 'thing8', hint: 'thing8.DATA, up to 20 characters' },
      { name: 'orderNo', label: 'Order no.', keyword: 'thing7', hint: 'thing7.DATA, up to 20 characters' },
      { name: 'refundReason', label: 'Refund reason', keyword: 'thing6', hint: 'thing6.DATA, up to 20 characters' },
      { name: 'refundAmount', label: 'Refund amount', keyword: 'amount2', hint: 'amount2.DATA, amount format' },
      { name: 'refundUser', label: 'Refunded user', keyword: 'thing10', hint: 'thing10.DATA, up to 20 characters' }
    ]
  }
];

const DEFAULT_FIELDS: Record<string, Record<string, string>> = EVENT_METAS.reduce(
  (acc, meta) => {
    acc[meta.key] = meta.fields.reduce((fieldAcc, field) => {
      fieldAcc[field.name] = field.keyword;
      return fieldAcc;
    }, {} as Record<string, string>);
    return acc;
  },
  {} as Record<string, Record<string, string>>
);

function toBool(v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.trim().toLowerCase() === 'true';
  return Boolean(v);
}

function toNum(v: unknown, fallback: number): number {
  if (v === undefined || v === null || v === '') return fallback;
  const n = Number(v);
  return Number.isNaN(n) ? fallback : n;
}

function normalizeTemplate(meta: EventMeta): WechatNotifyTemplateConfig {
  return {
    enabled: true,
    title: meta.title,
    templateId: meta.templateId,
    fields: DEFAULT_FIELDS[meta.key]
  };
}

function normalizeConfig(input?: Partial<WechatNotifyConfig> | null): WechatNotifyConfig {
  const templates: Record<string, WechatNotifyTemplateConfig> = {};
  EVENT_METAS.forEach((meta) => {
    templates[meta.key] = input?.templates?.[meta.key] ?? normalizeTemplate(meta);
  });
  return {
    enabled: toBool(input?.enabled),
    jumpUrlBase: input?.jumpUrlBase || '',
    dailyUserLimit: toNum(input?.dailyUserLimit, 20),
    minuteUserLimit: toNum(input?.minuteUserLimit, 3),
    balanceReminderThreshold: toNum(input?.balanceReminderThreshold, 0),
    templates
  };
}

function templateValue(raw: any, camel: string, snake: string): string {
  return String(raw?.[camel] || raw?.[snake] || '');
}

function parseTemplates(raw: any): TemplateItem[] {
  const source = raw?.templateList || raw?.template_list || raw?.data?.templateList || raw?.data?.template_list || raw;
  const list = Array.isArray(source) ? source : [];
  return list
    .map((item) => ({
      templateId: templateValue(item, 'templateId', 'template_id'),
      title: templateValue(item, 'title', 'title'),
      content: templateValue(item, 'content', 'content'),
      example: templateValue(item, 'example', 'example')
    }))
    .filter((item) => item.templateId);
}

function statusTag(ok?: boolean) {
  return ok ? <Tag color="green">Completed</Tag> : <Tag color="red">To be configured</Tag>;
}

export default function WechatNotifySection({ onJumpToWxLogin }: Props) {
  const [form] = Form.useForm<WechatNotifyConfig>();
  const [testForm] = Form.useForm<{ openid: string; eventType: string }>();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [templateLoading, setTemplateLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<WechatNotifyStatus | null>(null);
  const [templateList, setTemplateList] = useState<TemplateItem[]>([]);
  const [testResult, setTestResult] = useState<WechatTemplateSendResult | null>(null);

  const loadStatus = async () => {
    const res: any = await getWechatNotifyStatus();
    setStatus(res.data || {});
  };

  const loadTemplates = async () => {
    setTemplateLoading(true);
    try {
      const res: any = await getWechatNotifyTemplates();
      setTemplateList(parseTemplates(res.data || res));
    } catch {
      setTemplateList([]);
    } finally {
      setTemplateLoading(false);
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const [configRes] = await Promise.all([getWechatNotifyConfig(), loadStatus()]);
      form.setFieldsValue(normalizeConfig((configRes as any).data));
      testForm.setFieldsValue({ eventType: 'batch_started' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async () => {
    const values = await form.validateFields();
    const payload = normalizeConfig({ ...values, templates: form.getFieldValue('templates') });
    setSaving(true);
    try {
      await saveWechatNotifyConfig(payload);
      message.success('Saved successfully');
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    const values = await testForm.validateFields();
    setTesting(true);
    setTestResult(null);
    try {
      const res: any = await testWechatNotifySend(values);
      const data = res.data || {};
      setTestResult(data);
      if (data.errcode === 0) {
        message.success('Template message sent');
      } else {
        message.warning(data.errmsg || 'WeChat returned failure');
      }
    } finally {
      setTesting(false);
    }
  };

  const checklist = [
    { label: 'WeChat Official Account login enabled', ok: status?.wxLoginEnabled },
    { label: 'AppId configured', ok: status?.appIdConfigured },
    { label: 'AppSecret configured', ok: status?.secretConfigured },
    { label: 'Token configured', ok: status?.tokenConfigured },
    { label: 'EncodingAESKey configured', ok: status?.encodingAesKeyConfigured },
    { label: 'Official standard template enabled', ok: status?.templateConfigured }
  ];

  return (
    <div className="wechat-notify-section">
      <Spin spinning={loading}>
        <PageCard
          title="WeChat Official Account push"
          extra={
            <Space wrap>
              <Button icon={<LinkOutlined />} onClick={onJumpToWxLogin}>
                WeChat Official Account settings
              </Button>
              <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
                Refresh status
              </Button>
              <Button type="primary" icon={<SaveOutlined />} onClick={handleSave} loading={saving}>
                Save configuration
              </Button>
            </Space>
          }
        >
          <Alert
            type={status?.ready ? 'success' : 'warning'}
            showIcon
            icon={status?.ready ? <CheckCircleOutlined /> : <WarningOutlined />}
            message={status?.ready ? 'Push configuration usable' : 'Push configuration not ready'}
            description={
              status?.missingItems?.length
                ? status.missingItems.join('; ')
                : 'No WeChat push is sent when the admin master switch is off. Complete official account and template configuration first.'
            }
            style={{ marginBottom: 16 }}
          />

          <Row gutter={[16, 16]} style={{ marginBottom: 12 }}>
            {checklist.map((item) => (
              <Col span={8} key={item.label}>
                <div className="wechat-notify-section__check-item">
                  {statusTag(item.ok)}
                  <span>{item.label}</span>
                </div>
              </Col>
            ))}
          </Row>

          <SectionTitle title="Basic settings" />
          <Form
            form={form}
            layout="horizontal"
            labelCol={{ flex: '150px' }}
            wrapperCol={{ flex: 'auto' }}
            labelAlign="right"
            style={{ maxWidth: 920 }}
          >
            <Form.Item label="Push master switch" name="enabled" valuePropName="checked">
              <Switch checkedChildren="On" unCheckedChildren="Close" />
            </Form.Item>
            <Form.Item label="Redirect base URL" name="jumpUrlBase" extra="H5 URL opened on template message click; empty = no redirect">
              <Input placeholder="https://your-domain/app/tasks" allowClear />
            </Form.Item>
            <Form.Item label="Daily limit per user" name="dailyUserLimit" extra="App-side rate limit to avoid disturbing users">
              <InputNumber min={1} max={1000} style={{ width: 180 }} addonAfter="per day" />
            </Form.Item>
            <Form.Item label="Per-minute limit per user" name="minuteUserLimit">
              <InputNumber min={1} max={20} style={{ width: 180 }} addonAfter="per minute" />
            </Form.Item>
            <Form.Item
              label="Balance alert threshold"
              name="balanceReminderThreshold"
              extra="A single top-up must exceed this to gain one low-balance alert eligibility"
            >
              <InputNumber min={0} precision={2} style={{ width: 180 }} addonAfter="credits" />
            </Form.Item>

            <SectionTitle title="Template settings" />
            <div style={{ marginBottom: 12 }}>
              <Space wrap>
                <Button icon={<ReloadOutlined />} loading={templateLoading} onClick={loadTemplates}>
                  Refresh selected templates
                </Button>
                <span className="help-text">
                  Currently fixed to the official WeChat standard templates; template ID and keyword mapping are maintained by the system.
                </span>
              </Space>
            </div>

            <Collapse
              defaultActiveKey={EVENT_METAS.map((meta) => meta.key)}
              items={EVENT_METAS.map((meta) => ({
                key: meta.key,
                label: (
                  <Space>
                    <span>{meta.title}</span>
                    <Tag bordered={false}>{meta.key}</Tag>
                    <Tag bordered={false}>No. {meta.templateNo}</Tag>
                  </Space>
                ),
                children: (
                  <div>
                    <div className="help-text wechat-notify-section__scene">{meta.scene}</div>
                    <Descriptions
                      size="small"
                      bordered
                      column={2}
                      items={[
                        {
                          key: 'templateId',
                          label: 'Template ID',
                          children: <span className="code-text">{meta.templateId || 'Configured by server'}</span>
                        },
                        ...meta.fields.map((field) => ({
                          key: field.name,
                          label: field.label,
                          children: (
                            <>
                              <span className="code-text">{field.keyword}</span>
                              <div className="help-text">{field.hint}</div>
                            </>
                          )
                        }))
                      ]}
                    />
                  </div>
                )
              }))}
            />
          </Form>
        </PageCard>
      </Spin>

      <PageCard
        title="Push rule"
        extra={
          <Button icon={<ReloadOutlined />} loading={templateLoading} onClick={loadTemplates}>
            Selected templates
          </Button>
        }
      >
        <ul className="wechat-notify-section__rules">
          {(status?.rules || []).map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        {templateList.length > 0 && (
          <Collapse
            ghost
            style={{ marginTop: 8 }}
            items={[
              {
                key: 'templates',
                label: `Read ${templateList.length} WeChat templates`,
                children: (
                  <div className="wechat-notify-section__template-list">
                    {templateList.map((item) => (
                      <div key={item.templateId} className="wechat-notify-section__template-item">
                        <Space wrap>
                          <strong>{item.title || 'Unnamed template'}</strong>
                          <Tag>{item.templateId}</Tag>
                        </Space>
                        {item.content && (
                          <div className="help-text wechat-notify-section__template-content">
                            {item.content}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )
              }
            ]}
          />
        )}
      </PageCard>

      <PageCard
        title="Test send"
        extra={
          <Button type="primary" ghost icon={<ExperimentOutlined />} onClick={handleTest} loading={testing}>
            Send test
          </Button>
        }
      >
        <Form form={testForm} layout="inline" initialValues={{ eventType: 'batch_started' }}>
          <Form.Item
            label="OpenID"
            name="openid"
            rules={[{ required: true, message: 'Enter the recipient’s OpenID' }]}
          >
            <Input style={{ width: 320 }} placeholder="Official account OpenID to receive the test message" allowClear />
          </Form.Item>
          <Form.Item label="Template type" name="eventType">
            <Select
              style={{ width: 220 }}
              options={EVENT_METAS.map((meta) => ({ label: meta.title, value: meta.key }))}
            />
          </Form.Item>
        </Form>
        {testResult && (
          <div className="wechat-notify-section__test-result">
            <Space wrap>
              <span>errcode: <Tag color={testResult.errcode === 0 ? 'green' : 'red'}>{testResult.errcode}</Tag></span>
              <span>errmsg: {testResult.errmsg || '-'}</span>
              {testResult.msgid ? <span>msgid: {testResult.msgid}</span> : null}
            </Space>
          </div>
        )}
      </PageCard>
    </div>
  );
}
