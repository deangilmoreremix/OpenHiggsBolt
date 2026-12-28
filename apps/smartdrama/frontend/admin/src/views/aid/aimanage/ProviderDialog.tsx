import React, { useEffect, useState } from 'react';
import { Alert, Button, Col, Form, Input, InputNumber, Modal, Row, Select, Switch, Tabs } from 'antd';
import { LinkOutlined } from '@ant-design/icons';
import { ENABLE_STATUS_OPTIONS, DISPATCH_MODE_OPTIONS } from '@/utils/enums';
import { makeDefaultScheduleStrategy } from './constants';
import { isOfficialRelay, PROVIDER_CATEGORIES, providerCategory } from './providerCategory';
import type { Provider, ScheduleStrategy } from './types';
import JsonObjectEditor, { KvPreset } from './JsonObjectEditor';
import ImageUpload from '@/components/ImageUpload';
import { resolveProviderLogo } from '@/utils/builtinImages';
import { normalizeRelativeEndpoint, validateRelativeEndpoint } from './endpointPath';
import {
  normalizeCallbackProviderCode,
  resolveProviderCallbackPath,
  validateProviderCallbackUrl
} from './providerCallback';

interface Props {
  open: boolean;
  title: string;
  data?: Partial<Provider>;
  onCancel: () => void;
  onOk: (values: any) => Promise<void>;
}

/** extra_headers 常用预设（不同厂商的鉴权辅助 header） */
const EXTRA_HEADERS_PRESETS: KvPreset[] = [
  { key: 'api-version', value: '2024-02-01', label: 'api-version', tooltip: 'API version required by Azure OpenAI' },
  { key: 'OpenAI-Beta', value: 'assistants=v2', label: 'OpenAI-Beta', tooltip: 'OpenAI experimental feature switch' },
  { key: 'X-Project-Id', value: '', label: 'X-Project-Id', tooltip: 'Anthropic project isolation' }
];

/** extra_body 常用预设（除思考模式外的常见模型参数） */
const EXTRA_BODY_PRESETS: KvPreset[] = [
  { key: 'temperature', value: 0.7, label: 'temperature', tooltip: 'Sampling temperature, 0–2' },
  { key: 'top_p', value: 0.95, label: 'top_p', tooltip: 'Nucleus sampling threshold' },
  { key: 'frequency_penalty', value: 0, label: 'frequency_penalty', tooltip: 'Frequency penalty -2–2' },
  { key: 'presence_penalty', value: 0, label: 'presence_penalty', tooltip: 'Presence penalty -2–2' },
  { key: 'seed', value: 42, label: 'seed', tooltip: 'Random seed (supported by OpenAI/DeepSeek)' },
  { key: 'response_format', value: { type: 'json_object' }, label: 'response_format', tooltip: 'Force JSON response' }
];

/** extra_query 常用预设 */
const EXTRA_QUERY_PRESETS: KvPreset[] = [
  { key: 'api-version', value: '2024-02-01', label: 'api-version', tooltip: 'Some Azure APIs require it in the query' },
  { key: 'region', value: 'cn-beijing', label: 'region', tooltip: 'Alibaba Cloud region code' }
];

/** 服务商网关只允许协议、主机和可选端口，接口版本与路径由模型配置承载。 */
const validateBaseGatewayUrl = (_: unknown, value?: string) => {
  if (!value?.trim()) return Promise.resolve();
  try {
    const url = new URL(value.trim());
    const supportedProtocol = url.protocol === 'http:' || url.protocol === 'https:';
    const basePath = url.pathname === '/' || url.pathname === '';
    if (!supportedProtocol || !url.hostname || url.username || url.password || !basePath || url.search || url.hash) {
      return Promise.reject(new Error('Base gateway only, e.g. https://api.vidu.cn'));
    }
    return Promise.resolve();
  } catch {
    return Promise.reject(new Error('Enter a valid HTTP/HTTPS base gateway'));
  }
};

/** 表单字段 → 所在 Tab，用于校验失败时自动切换到出错的页签 */
const FIELD_TAB_MAP: Record<string, string> = {
  providerName: 'basic', providerCode: 'basic', logoUrl: 'basic', status: 'basic',
  baseUrl: 'basic', apiKey: 'basic', apiSecret: 'basic', apiKeyApplyUrl: 'basic',
  officialDocUrl: 'basic', remark: 'basic', providerCategory: 'basic', displayOrder: 'basic',
  integrationType: 'basic', newApiAccessToken: 'basic', newApiUserId: 'basic',
  taskQuerySuffix: 'schedule',
  callbackBaseUrl: 'schedule',
  authHeader: 'advanced', authPrefix: 'advanced', extraHeaders: 'advanced',
  extraBody: 'advanced', extraQuery: 'advanced'
};

export default function ProviderDialog({ open, title, data, onCancel, onOk }: Props) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [strategy, setStrategy] = useState<ScheduleStrategy>(makeDefaultScheduleStrategy());
  /** 思考模式控制（默认 auto 关闭） */
  const [activeTab, setActiveTab] = useState('basic');

  // 监听 providerCode 让 thinking 自动预览
  const providerCode = Form.useWatch('providerCode', form);
  const uploadedLogo = Form.useWatch('logoUrl', form);
  const normalizedProviderCode = normalizeCallbackProviderCode(providerCode);
  const isTokenDance = normalizedProviderCode === 'tokendance';
  const isRelay = isOfficialRelay(data);
  const isNewApi = Form.useWatch('integrationType', form) === 'NEW_API';
  const useSystemToken = Form.useWatch('newApiSystemTokenEnabled', form);
  const callbackPath = resolveProviderCallbackPath(providerCode);
  const callbackExample = `https://api.example.com${callbackPath}`;
  // 监听服务商名 / 文档链接 / 申请链接（用于头部展示与按钮）
  const providerName = Form.useWatch('providerName', form);
  const officialDocUrl = Form.useWatch('officialDocUrl', form);
  const apiKeyApplyUrl = Form.useWatch('apiKeyApplyUrl', form);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue({ providerCategory: providerCategory(data), displayOrder: data?.displayOrder ?? 100,
      integrationType: data?.integrationType || 'NATIVE', newApiSystemTokenEnabled: !!data?.newApiSystemTokenEnabled });
    const s = makeDefaultScheduleStrategy();
    if (data) {
      const { apiKey: _ak, apiSecret: _as, newApiAccessToken: _nt, ...safeData } = data;
      form.setFieldsValue(safeData);
      if (data.scheduleStrategyJson) {
        try { Object.assign(s, JSON.parse(data.scheduleStrategyJson)); } catch {}
      }
      s.supportsCallback = !!data.supportsCallback;
      if (isRelay) {
        s.supportsCallback = false;
        s.dispatchMode = 'POLL_ONLY';
        delete s.callbackBaseUrl;
      }
      form.setFieldValue('callbackBaseUrl', s.callbackBaseUrl || undefined);
    }
    setStrategy(s);
    setActiveTab('basic');
  }, [open, data, form, isRelay]);

  const handleOk = async () => {
    if (loading) return;
    let values: any;
    try {
      values = await form.validateFields();
    } catch (e: any) {
      // 校验失败：自动切换到包含首个错误字段的页签，行为与原先一致（阻断提交）
      const firstErr = e?.errorFields?.[0];
      const name = Array.isArray(firstErr?.name) ? firstErr.name[0] : null;
      if (name && FIELD_TAB_MAP[name]) setActiveTab(FIELD_TAB_MAP[name]);
      return;
    }
    setLoading(true);
    try {
      values.baseUrl = String(values.baseUrl || '').trim().replace(/\/$/, '');
      if (values.taskQuerySuffix) {
        values.taskQuerySuffix = normalizeRelativeEndpoint(values.taskQuerySuffix, true);
      } else {
        values.taskQuerySuffix = '';
      }
      values.supportsCallback = strategy.supportsCallback;
      const strategyToSave: any = { ...strategy };
      const callbackBaseUrl = String(values.callbackBaseUrl || '').trim();
      if (callbackBaseUrl) {
        strategyToSave.callbackBaseUrl = callbackBaseUrl;
      } else {
        delete strategyToSave.callbackBaseUrl;
      }
      delete values.callbackBaseUrl;
      // 并发上限留空/<=0 视为不限制，不写入 JSON，避免持久化 null
      if (strategyToSave.maxConcurrency == null || Number(strategyToSave.maxConcurrency) <= 0) {
        delete strategyToSave.maxConcurrency;
      } else {
        strategyToSave.maxConcurrency = Number(strategyToSave.maxConcurrency);
      }
      // 无进展超时留空/<=0 不写入 JSON，由后端回落最大存活（等价于拆分前的单时钟）
      if (strategyToSave.progressTimeoutSeconds == null || Number(strategyToSave.progressTimeoutSeconds) <= 0) {
        delete strategyToSave.progressTimeoutSeconds;
      } else {
        strategyToSave.progressTimeoutSeconds = Number(strategyToSave.progressTimeoutSeconds);
      }
      // 清除已废弃的并发键：并发上限统一收口到 maxConcurrency，
      // 若不删则历史 JSON 里的旧键会被原样回写，留下"看着有配置但没人读"的死数据
      delete strategyToSave.providerConcurrency;
      delete strategyToSave.modelConcurrency;
      values.scheduleStrategyJson = JSON.stringify(strategyToSave);

      // 校验 JSON 字段：JsonObjectEditor 输出的已是合法 JSON 字符串或 null
      // 这里只做空值兜底（为防御性兼容外部传入异常值，仍保留 try）
      for (const k of ['extraHeaders', 'extraBody', 'extraQuery', 'accountOperationsJson'] as const) {
        const v = values[k];
        if (!v || !String(v).trim()) {
          values[k] = null;
          continue;
        }
        try {
          const p = JSON.parse(v);
          if (typeof p !== 'object' || Array.isArray(p) || p === null) {
            values[k] = null;
          }
        } catch {
          values[k] = null;
        }
      }

      // 编辑场景下，若用户未输入新的 apiKey/apiSecret，则不传该字段
      const isEdit = !!data?.id;
      if (isEdit) {
        if (!values.apiKey) delete values.apiKey;
        if (!values.apiSecret) delete values.apiSecret;
        if (!values.newApiAccessToken) delete values.newApiAccessToken;
      }
      if (isNewApi) {
        values.providerCategory = 'AGGREGATOR';
        values.authHeader = 'Authorization';
        values.authPrefix = 'Bearer ';
      }
      const { apiKey: _ak, apiSecret: _as, extraHeaders: _xh, newApiAccessToken: _nt, ...safeOriginal } = (data || {}) as any;
      await onOk({ ...safeOriginal, ...values });
    } finally { setLoading(false); }
  };

  const S = (key: keyof ScheduleStrategy, val: any) => setStrategy((p) => ({ ...p, [key]: val }));

  /** 各页签内容统一滚动容器，避免弹窗整体过高 */
  const tabBodyStyle: React.CSSProperties = { maxHeight: '56vh', overflowY: 'auto', paddingRight: 8, paddingTop: 4 };

  return (
    <Modal open={open} title={title} onCancel={onCancel} onOk={handleOk} confirmLoading={loading} width={920} destroyOnClose maskClosable={false}>
      {/* 头部：服务商名（大字号）+ 官方文档链接 */}
      {(providerName || officialDocUrl) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            gap: 16,
            padding: '2px 0 12px',
            borderBottom: '1px solid rgba(15, 23, 42, 0.06)',
            marginBottom: 4
          }}
        >
          {providerName && (
            <span style={{ fontSize: 18, fontWeight: 600, color: '#1f2937' }}>
              {providerName}
            </span>
          )}
          {officialDocUrl && (
            <Button
              type="link"
              size="small"
              icon={<LinkOutlined />}
              href={officialDocUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ padding: 0 }}
            >
              Official docs
            </Button>
          )}
        </div>
      )}
      <Form form={form} layout="vertical" style={{ marginTop: 4 }}>
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'basic',
              label: 'Basic info',
              forceRender: true,
              children: (
                <div style={tabBodyStyle}>
                  {isTokenDance && (
                    <Alert
                      type="success"
                      showIcon
                      style={{ marginBottom: 16 }}
                      message="TokenDance official provider configuration"
                      description="The API Key is securely authorized via S256 PKCE from the “Account” entry after saving; protocols are shown and selected per model from the local catalog, no manual protocol or JSON needed here."
                    />
                  )}
                  <Row gutter={16}>
                    <Col span={24}><Form.Item name="integrationType" label="Access method"><Select disabled={isTokenDance || isRelay} options={[{ value: 'NATIVE', label: isRelay ? 'Relay official relay' : 'Original provider protocol' }, { value: 'NEW_API', label: 'New API site' }]} onChange={(value) => { if (value === 'NEW_API') form.setFieldValue('providerCategory', 'AGGREGATOR'); }} /></Form.Item></Col>
                    <Col span={12}><Form.Item name="providerCategory" label="Provider category" rules={[{ required: true }]}><Select disabled={isNewApi || isRelay} options={PROVIDER_CATEGORIES.filter(category => category.value !== 'AID').map(({ value, label }) => ({ value, label }))} /></Form.Item></Col>
                    <Col span={12}><Form.Item name="displayOrder" label="Display order" tooltip="Lower numbers come first; affects only the order among providers of the same kind."><InputNumber min={0} max={9999} precision={0} style={{ width: '100%' }} /></Form.Item></Col>
                    <Col span={12}><Form.Item name="providerName" label="Provider name" rules={[{ required: true }]}><Input placeholder="e.g. ByteDance Volcano Engine" /></Form.Item></Col>
                    <Col span={12}><Form.Item name="providerCode" label="Provider code" rules={[{ required: true }]} tooltip="Internal routing identifier"><Input disabled={!!data?.id && (isTokenDance || isRelay)} placeholder="e.g. bytedance" /></Form.Item></Col>
                    <Col span={24}>
                      <Form.Item
                        name="logoUrl"
                        label="Provider logo"
                        extra={!uploadedLogo && resolveProviderLogo(providerCode) ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><img src={resolveProviderLogo(providerCode)} alt="Built-in provider icon" width={24} height={24} style={{ objectFit: 'contain' }} />Built-in icon used when none uploaded</span> : 'Uses your custom icon after upload; clearing restores the built-in one.'}
                        tooltip="Vendor brand icon, shown in the provider list and model-related APIs. Upload method (local/OSS/COS) is determined by system configuration."
                      >
                        <ImageUpload
                          maxCount={1}
                          maxSize={5}
                          accept="image/*"
                        />
                      </Form.Item>
                    </Col>
                    <Col span={12}><Form.Item name="status" label="Status"><Select options={ENABLE_STATUS_OPTIONS.map((o) => ({ label: o.label, value: o.value }))} /></Form.Item></Col>
                    <Col span={24}>
                      <Form.Item
                        name="baseUrl"
                        label="API gateway URL"
                        tooltip={isRelay ? 'Supports a public HTTPS site URL or /v1 URL. After changing sites, connect the site under “Manage keys”.' : 'Only protocol, domain and optional port; put version paths in the model’s API path.'}
                        rules={[
                          { required: true, message: 'Enter the API base gateway URL' },
                          { validator: (rule, value) => {
                            if (isRelay && value && !/^https:\/\//i.test(value.trim())) {
                              return Promise.reject(new Error('Enter a public HTTPS URL'));
                            }
                            return validateBaseGatewayUrl(rule, isRelay ? value?.trim().replace(/\/v1\/?$/, '') : value);
                          } }
                        ]}
                      >
                        <Input placeholder="https://api.vidu.cn" />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      {isRelay ? (
                        <Form.Item label="API Key"><Input disabled value="Configured under “Manage keys” in the Relay list" /></Form.Item>
                      ) : isTokenDance ? (
                        <Form.Item label="API Key">
                          <Input disabled value="After saving the provider, authorize via OAuth from the “Account” entry" />
                        </Form.Item>
                      ) : (
                        <>
                          <Form.Item name="apiKey" label="API Key" rules={[{ required: (!data?.id && !(isNewApi && useSystemToken))
                            || (isNewApi && !useSystemToken && !!data?.newApiSystemTokenEnabled && !data?.newApiTokenId), message: 'Enter the model API Key' }]}
                            extra={isNewApi && useSystemToken ? 'May be left empty; after saving, select or create an API Key for this site under “Account & models”.' : undefined}>
                            <Input.Password placeholder={data?.id ? 'Configured (hidden; empty keeps it)' : isNewApi && useSystemToken ? 'Optional; can be bound from the upstream account after saving' : 'Official API Key (stored encrypted)'} visibilityToggle={false} />
                          </Form.Item>
                          {apiKeyApplyUrl && (
                            <Button
                              type="link"
                              size="small"
                              style={{ padding: 0, marginTop: -12, marginBottom: 8 }}
                              onClick={() => window.open(apiKeyApplyUrl, '_blank', 'noopener,noreferrer')}
                            >
                              Apply →
                            </Button>
                          )}
                        </>
                      )}
                    </Col>
                    {!isRelay && <Col span={12}><Form.Item name="apiSecret" label="Extended key" tooltip={normalizedProviderCode === 'kling' ? 'A whsec_ Webhook Secret is required when Kling callback-preferred is enabled; during rotation separate multiple with commas or newlines.' : 'Fill in per provider protocol. Webhook providers can enter the signing secret here.'} rules={[{ required: !data?.id && normalizedProviderCode === 'kling' && strategy.supportsCallback && strategy.dispatchMode === 'CALLBACK_FIRST', message: 'Kling callback-preferred mode requires a whsec_ signing secret' }]}><Input.Password placeholder={data?.id ? 'If configured, leave empty to keep' : 'Extended key (optional)'} visibilityToggle={false} /></Form.Item></Col>}
                    <Col span={12}>
                      <Form.Item
                        name="apiKeyApplyUrl"
                        label="API Key application page"
                        rules={[{ type: 'url', message: 'Enter a valid URL' }]}
                        tooltip="If filled, an “Apply →” button appears below the API Key"
                      >
                        <Input placeholder="https://console.example.com/apikey" allowClear />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item
                        name="officialDocUrl"
                        label="Official docs URL"
                        rules={[{ type: 'url', message: 'Enter a valid URL' }]}
                        tooltip="If filled, an “Official docs” link appears in the dialog header"
                      >
                        <Input placeholder="https://docs.example.com" allowClear />
                      </Form.Item>
                    </Col>
                    {isNewApi && <>
                      <Col span={24}><Form.Item name="newApiSystemTokenEnabled" label="Use system access token" valuePropName="checked" extra="Off: only the model API Key is used and models are added manually. On: account groups and the dynamic model catalog of this site can be read."><Switch /></Form.Item></Col>
                      {useSystemToken && <>
                        <Col span={24}><Alert type="info" showIcon message="A normal user access token is enough; no account password needed" description="First sign in on the upstream site (GitHub etc.), then generate an access token in personal or security settings. This token differs from the API Key used to call models." style={{ marginBottom: 16 }} /></Col>
                        <Col span={16}><Form.Item name="newApiAccessToken" label="System access token" rules={[{ required: !data?.newApiSystemTokenEnabled, message: 'Enter the upstream access token' }]}><Input.Password autoComplete="new-password" visibilityToggle={false} placeholder={data?.newApiSystemTokenEnabled ? 'Empty keeps it; re-enter if the site URL changes' : 'Access token from upstream personal settings'} /></Form.Item></Col>
                        <Col span={8}><Form.Item name="newApiUserId" label="Upstream user ID" tooltip="Required only by older sites; newer versions detect it automatically."><InputNumber min={1} precision={0} style={{ width: '100%' }} /></Form.Item></Col>
                      </>}
                    </>}
                    <Col span={24}><Form.Item name="remark" label="Remarks"><Input.TextArea rows={2} placeholder="Remarks (optional)" /></Form.Item></Col>
                  </Row>
                </div>
              )
            },
            {
              key: 'schedule',
              label: 'Scheduling policy',
              forceRender: true,
              children: (
                <div style={tabBodyStyle}>
                  <Row gutter={16}>
                    <Col span={8}><Form.Item label="Callback supported"><Switch disabled={isRelay} checked={strategy.supportsCallback} onChange={(v) => S('supportsCallback', v)} /></Form.Item></Col>
                    <Col span={8}><Form.Item label="Scheduling mode"><Select disabled={isRelay} value={strategy.dispatchMode} onChange={(v) => S('dispatchMode', v)} options={DISPATCH_MODE_OPTIONS.map((o) => ({ label: o.label, value: o.value }))} /></Form.Item></Col>
                  </Row>
                  {strategy.supportsCallback && (
                    <Row gutter={16}>
                      <Col span={24}>
                        <Form.Item
                          name="callbackBaseUrl"
                          label="Callback URL"
                          tooltip={normalizedProviderCode === 'kling'
                            ? `Kling accepts only public HTTPS callback URLs, e.g.: ${callbackExample}`
                            : normalizedProviderCode === 'minimax'
                              ? `MiniMax H3 accepts only public HTTPS callback URLs; may be empty to poll automatically. E.g.: ${callbackExample}`
                              : `Enter the full public callback URL reachable by the vendor, e.g.: ${callbackExample}`}
                          rules={[
                            {
                              required: normalizedProviderCode === 'vidu'
                                || (normalizedProviderCode === 'kling'
                                  && strategy.supportsCallback && strategy.dispatchMode === 'CALLBACK_FIRST'),
                              message: normalizedProviderCode === 'kling'
                                ? 'Kling callback-preferred mode requires a callback URL'
                                : 'Vidu requires a callback URL when callback is enabled'
                            },
                            {
                              type: 'url',
                              transform: (value) => (typeof value === 'string' ? value.trim() : value),
                              message: normalizedProviderCode === 'kling' || normalizedProviderCode === 'minimax'
                                ? 'Enter a full HTTPS URL'
                                : 'Enter a full HTTP/HTTPS URL'
                            },
                            {
                              validator: async (_, value) => {
                                const validationError = validateProviderCallbackUrl(normalizedProviderCode, value);
                                if (validationError) throw new Error(validationError);
                              }
                            }
                          ]}
                        >
                          <Input
                            prefix={<LinkOutlined />}
                            placeholder={callbackExample}
                            allowClear
                          />
                        </Form.Item>
                      </Col>
                    </Row>
                  )}
                  <Row gutter={16}>
                    {!isRelay && <Col span={24}>
                      <Form.Item
                        name="taskQuerySuffix"
                        label="Task query path template"
                        tooltip="Relative read-only query path for async models, including the full version prefix, with a single %s for the task number. Sync models may leave it empty."
                        rules={[{ validator: validateRelativeEndpoint(true) }]}
                      >
                        <Input placeholder="e.g. /api/v3/contents/generations/tasks/%s" maxLength={500} allowClear />
                      </Form.Item>
                    </Col>}
                    <Col span={6}><Form.Item label="First delay (s)"><InputNumber value={strategy.firstPollDelaySeconds} onChange={(v) => S('firstPollDelaySeconds', v)} min={1} max={600} style={{ width: '100%' }} /></Form.Item></Col>
                    <Col span={6}><Form.Item label="Base interval (s)"><InputNumber value={strategy.baseIntervalSeconds} onChange={(v) => S('baseIntervalSeconds', v)} min={1} max={600} style={{ width: '100%' }} /></Form.Item></Col>
                    <Col span={6}><Form.Item label="Max interval (s)"><InputNumber value={strategy.maxIntervalSeconds} onChange={(v) => S('maxIntervalSeconds', v)} min={1} max={600} style={{ width: '100%' }} /></Form.Item></Col>
                    <Col span={6}><Form.Item label="Backoff factor"><InputNumber value={strategy.backoffFactor} onChange={(v) => S('backoffFactor', v)} min={1} max={5} step={0.1} style={{ width: '100%' }} /></Form.Item></Col>
                  </Row>
                  <Row gutter={16}>
                    <Col span={6}>
                      <Form.Item
                        label="Backoff count limit"
                        tooltip="Only controls polling interval growth; after the limit, polling continues at the max interval and tasks are not declared dead."
                      >
                        <InputNumber value={strategy.maxRetryCount} onChange={(v) => S('maxRetryCount', v)} min={1} max={999} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col span={6}>
                      <Form.Item label="Consecutive query failure limit" tooltip="Reset after successfully reading queued, processing or final status; once consecutive access failures reach this count, the task ends and frozen credits are refunded. Normal polls are not counted.">
                        <InputNumber value={strategy.maxConsecutiveQueryFailures ?? 3} onChange={(v) => S('maxConsecutiveQueryFailures', v)} min={1} max={100} precision={0} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col span={6}>
                      <Form.Item
                        label="Max lifetime (s)"
                        tooltip="Liveness recheck threshold counted from upstream acceptance. When reached, upstream is queried; if still queued or processing, waiting continues and it is not failed for waiting."
                      >
                        <InputNumber value={strategy.maxLifeSeconds} onChange={(v) => S('maxLifeSeconds', v)} min={60} max={7200} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col span={6}>
                      <Form.Item
                        label="No-progress timeout (s)"
                        tooltip="Recheck threshold counted from the last real progress; upstream is queried after timeout and there is no refund on time alone. It ends as a local failure only when consecutive query failures hit their own limit."
                      >
                        <InputNumber
                          value={strategy.progressTimeoutSeconds ?? undefined}
                          onChange={(v) => S('progressTimeoutSeconds', v)}
                          min={60}
                          max={7200}
                          style={{ width: '100%' }}
                          placeholder="Empty = fall back to max lifetime"
                        />
                      </Form.Item>
                    </Col>
                    <Col span={6}>
                      <Form.Item
                        label="Provider concurrency limit"
                        tooltip="Max in-flight upstream requests across all models under this provider (same API Key), i.e. tasks processing at once in the vendor task list. Empty = unlimited (still bounded by the global limit). Validated on save: must not exceed the global limit nor be below any model limit under it."
                      >
                        <InputNumber
                          value={strategy.maxConcurrency ?? undefined}
                          onChange={(v) => S('maxConcurrency', v)}
                          min={1}
                          max={1000}
                          controls={false}
                          style={{ width: '100%' }}
                          placeholder="Empty = unlimited"
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                </div>
              )
            },
            {
              key: 'advanced',
              label: 'Advanced settings',
              forceRender: true,
              children: isRelay ? (
                <div style={tabBodyStyle}>
                  <Alert type="info" showIcon message="Relay authentication"
                    description="Relay uses Authorization: Bearer. The call key is configured under “Manage keys”; model requests keep the original protocol." />
                </div>
              ) : (
                <div style={tabBodyStyle}>
                  <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="Authentication & extra parameters"
                    description="Normal vendors need nothing here. Add entries with the key-value editor below only if the vendor requires special auth headers or extra request parameters."
                  />
                  <Row gutter={16}>
                    <Col span={12}>
                      <Form.Item
                        name="authHeader"
                        label="Auth header name"
                        tooltip="OpenAI / most vendors: Authorization; Azure OpenAI: api-key"
                      >
                        <Input placeholder="Authorization (default)" />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item
                        name="authPrefix"
                        label="Auth prefix"
                        tooltip='OpenAI: "Bearer "; Azure: empty (raw token)'
                      >
                        <Input placeholder='"Bearer " (default; empty string = no prefix)' />
                      </Form.Item>
                    </Col>
                    <Col span={24}>
                      <Form.Item
                        name="extraHeaders"
                        label="Custom headers"
                        tooltip="e.g. Azure OpenAI needs api-version; stored as a JSON object, not echoed by list APIs"
                      >
                        <JsonObjectEditor
                          presets={EXTRA_HEADERS_PRESETS}
                          stringOnly
                          emptyText="No custom headers configured"
                        />
                      </Form.Item>
                    </Col>
                    <Col span={24}>
                      <Form.Item
                        name="extraBody"
                        label="Extra request body parameters"
                        tooltip='Use the switch on the “Thinking mode” tab for thinking control, do not write it manually. Put other vendor-specific parameters here.'
                      >
                        <JsonObjectEditor
                          presets={EXTRA_BODY_PRESETS}
                          emptyText="No extra request body parameters configured"
                        />
                      </Form.Item>
                    </Col>
                    <Col span={24}>
                      <Form.Item
                        name="extraQuery"
                        label="Custom query string"
                        tooltip="Some vendors require query parameters on the URL (e.g. early Baidu Qianfan versions)"
                      >
                        <JsonObjectEditor
                          presets={EXTRA_QUERY_PRESETS}
                          stringOnly
                          emptyText="No query parameters configured"
                        />
                      </Form.Item>
                    </Col>
                    <Col span={24}>
                      <Form.Item name="accountOperationsJson" label="Official account query path" extra="Used only for admin account quota queries. balancePath, servicesPath and usagePath take relative paths, not keys.">
                        <JsonObjectEditor stringOnly emptyText="Official account query not configured" />
                      </Form.Item>
                    </Col>
                  </Row>
                </div>
              )
            }
          ]}
        />
      </Form>
    </Modal>
  );
}
