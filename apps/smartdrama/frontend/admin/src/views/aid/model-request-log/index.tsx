import { useEffect, useState } from 'react';
import { ReloadOutlined, SearchOutlined, SettingOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Checkbox, Descriptions, Drawer, Empty, Form, Input, InputNumber,
  Select, Space, Spin, Switch, Table, Tag, Typography, message, theme } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import {
  getModelLog, getModelLogSettings, listModelLogs, saveModelLogSettings,
  type ModelLogQuery, type ModelLogRecord, type ModelLogSettings, type ModelLogStatus,
} from '@/api/aid/modelRequestLog';
import { useAuth } from '@/hooks/useAuth';

const types = [
  { value: 'text', label: 'Text' }, { value: 'image', label: 'Image' },
  { value: 'video', label: 'Video' }, { value: 'audio', label: 'Voice' },
  { value: 'music', label: 'Music' }, { value: 'asr', label: 'Speech recognition' },
];
const operations: Record<string, string> = {
  submit: 'Submit', query: 'Query upstream task', chatSync: 'Sync chat', streamChat: 'Streaming chat',
};
const statuses: Record<string, { text: string; color?: string }> = {
  RESPONDED: { text: 'Responded', color: 'processing' },
  FAILED: { text: 'Request failed', color: 'error' },
  UNKNOWN: { text: 'Status not collected' },
};

function prettyBody(text?: string) {
  if (!text) return '';
  try { return JSON.stringify(JSON.parse(text), null, 2); }
  catch { return text; }
}

export default function ModelRequestLogPage() {
  const { token } = theme.useToken();
  const { hasPermi } = useAuth();
  const [filters] = Form.useForm<ModelLogQuery>();
  const [settingsForm] = Form.useForm<ModelLogSettings>();
  const customStorage = Form.useWatch('customStorage', settingsForm);
  const [query, setQuery] = useState<ModelLogQuery>({});
  const [refresh, setRefresh] = useState(0);
  const [cursors, setCursors] = useState<string[]>([]);
  const [nextCursor, setNextCursor] = useState<string>();
  const [rows, setRows] = useState<ModelLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState(false);
  const [selected, setSelected] = useState<ModelLogRecord>();
  const [detail, setDetail] = useState<string>();
  const [detailState, setDetailState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsStatus, setSettingsStatus] = useState<ModelLogStatus>();
  const [settingsError, setSettingsError] = useState(false);
  const [saving, setSaving] = useState(false);
  const before = cursors[cursors.length - 1];

  useEffect(() => {
    let current = true;
    setLoading(true);
    setListError(false);
    listModelLogs({ ...query, before, size: 30 }).then(({ data }) => {
      if (!current) return;
      setRows(data.records);
      setNextCursor(data.nextCursor || undefined);
    }).catch(() => {
      if (!current) return;
      setRows([]);
      setNextCursor(undefined);
      setListError(true);
    }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [query, before, refresh]);

  useEffect(() => {
    if (!selected) return;
    let current = true;
    setDetail(undefined);
    setDetailState('loading');
    getModelLog(selected.id).then(({ data }) => {
      if (!current) return;
      setDetail(prettyBody(data));
      setDetailState('ready');
    }).catch(() => { if (current) setDetailState('error'); });
    return () => { current = false; };
  }, [selected]);

  useEffect(() => {
    if (!settingsOpen) return;
    let current = true;
    setSettingsStatus(undefined);
    setSettingsError(false);
    getModelLogSettings().then(({ data }) => {
      if (!current) return;
      setSettingsStatus(data);
      settingsForm.setFieldsValue(data.settings);
    }).catch(() => { if (current) setSettingsError(true); });
    return () => { current = false; };
  }, [settingsOpen, settingsForm]);

  async function saveSettings(values: ModelLogSettings) {
    setSaving(true);
    try {
      const { data } = await saveModelLogSettings(values);
      setSettingsStatus(data);
      settingsForm.setFieldsValue(data.settings);
      message.success('Log settings saved');
    } catch {
      // The common request handler shows the server's validation message.
    } finally { setSaving(false); }
  }

  const columns: ColumnsType<ModelLogRecord> = [
    { title: 'Request time', dataIndex: 'startedAt', width: 178,
      render: (value: string) => value ? dayjs(value).format('YYYY-MM-DD HH:mm:ss') : '—' },
    { title: 'Model', dataIndex: 'modelCode', width: 180, ellipsis: true },
    { title: 'Provider', dataIndex: 'providerCode', width: 135, ellipsis: true },
    { title: 'Type', dataIndex: 'modelType', width: 96,
      render: (value: string) => <Tag>{types.find(item => item.value === value)?.label ?? value}</Tag> },
    { title: 'Actions', dataIndex: 'operation', width: 115, render: (value: string) => operations[value] ?? value },
    { title: 'Related business', key: 'business', width: 175, render: (_, row) => row.businessId
      ? <Space size={4}>{row.businessType && <Tag>{row.businessType}</Tag>}<Typography.Text copyable>{row.businessId}</Typography.Text></Space>
      : row.taskId ? <Typography.Text copyable>{row.taskId}</Typography.Text> : '—' },
    { title: 'Duration', dataIndex: 'elapsedMs', width: 85, render: (value: number) => `${value} ms` },
    { title: 'Status', dataIndex: 'status', width: 112,
      render: (value: string) => <Tag color={statuses[value]?.color}>{statuses[value]?.text ?? value}</Tag> },
  ];
  if (hasPermi('system:model-request-log:detail')) {
    columns.push({ title: 'Details', width: 95, key: 'detail',
      render: (_, row) => <Button type="link" onClick={() => setSelected(row)}>View</Button> });
  }

  function search(values: ModelLogQuery) {
    setCursors([]);
    setQuery({ type: values.type, model: values.model?.trim(), provider: values.provider?.trim() });
  }

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Card title="Model request logs" extra={hasPermi('system:model-request-log:manage') &&
        <Button icon={<SettingOutlined />} onClick={() => setSettingsOpen(true)}>Log settings</Button>}>
        <Form form={filters} layout="inline" onFinish={search} style={{ marginBottom: 16, rowGap: 8 }}>
          <Form.Item name="type" label="Model type">
            <Select options={types} placeholder="All types" allowClear style={{ width: 128 }} />
          </Form.Item>
          <Form.Item name="model" label="Model"><Input allowClear placeholder="Model code" maxLength={191} /></Form.Item>
          <Form.Item name="provider" label="Provider"><Input allowClear placeholder="Provider code" maxLength={100} /></Form.Item>
          <Space>
            <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>Search</Button>
            <Button icon={<ReloadOutlined />} onClick={() => setRefresh(value => value + 1)}>Refresh</Button>
          </Space>
        </Form>
        {listError && <Alert type="error" showIcon message="Failed to load log list. Refresh and retry." style={{ marginBottom: 12 }} />}
        <Table rowKey="id" size="middle" loading={loading} columns={columns} dataSource={rows}
          scroll={{ x: 1090 }} pagination={false}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No matching model request logs" /> }} />
        <Space style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
          <Typography.Text type="secondary">Page  {cursors.length + 1}  page</Typography.Text>
          <Button disabled={loading || cursors.length === 0} onClick={() => setCursors(current => current.slice(0, -1))}>Previous page</Button>
          <Button disabled={loading || !nextCursor} onClick={() => nextCursor && setCursors(current => [...current, nextCursor])}>Next page</Button>
        </Space>
      </Card>

      <Drawer open={!!selected} title={selected ? `Request details · ${selected.id}` : 'Request details'}
        width={720} onClose={() => setSelected(undefined)}>
        {selected && <Descriptions size="small" column={2} style={{ marginBottom: 16 }} items={[
          { key: 'model', label: 'Model', children: selected.modelCode },
          { key: 'provider', label: 'Provider', children: selected.providerCode ?? '—' },
          { key: 'task', label: 'Media task ID', children: selected.taskId ? <Typography.Text copyable>{selected.taskId}</Typography.Text> : '—' },
          { key: 'business', label: 'Business ID', children: selected.businessId ? <Typography.Text copyable>{selected.businessId}</Typography.Text> : '—' },
        ]} />}
        {detailState === 'loading' && <Spin />}
        {detailState === 'error' && <Alert type="warning" showIcon message="Log body has been cleared or cannot be read for now." />}
        {detailState === 'ready' && detail && <pre style={{
          background: token.colorFillQuaternary, padding: 16, borderRadius: token.borderRadius,
          whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: 0,
        }}>{detail}</pre>}
      </Drawer>

      <Drawer open={settingsOpen} title="Log settings" width={520} onClose={() => { if (!saving) setSettingsOpen(false); }}
        extra={<Button type="primary" disabled={!settingsStatus} loading={saving} onClick={settingsForm.submit}>Save settings</Button>}>
        {settingsError && <Alert type="error" showIcon message="Failed to load settings. Close and retry." />}
        {!settingsError && !settingsStatus && <Spin />}
        {settingsStatus && (
          <Form form={settingsForm} layout="vertical" onFinish={saveSettings} disabled={saving}>
            <Form.Item label="Model types to log" name="enabledTypes" help="Only new requests of checked types are logged.">
              <Checkbox.Group options={types} />
            </Form.Item>
            <Form.Item label="Retention days" name="retentionDays" extra="Expired logs are cleaned up automatically in the background."
              rules={[{ required: true, message: 'Enter retention days' }]}>
              <InputNumber min={1} max={90} precision={0} addonAfter="days" />
            </Form.Item>
            <Form.Item label="Capacity limit" name="maxMiB" extra="When exceeded, the oldest records are cleared first."
              rules={[{ required: true, message: 'Enter a capacity limit' }]}>
              <InputNumber min={32} max={16384} precision={0} addonAfter="MiB" />
            </Form.Item>
            <Form.Item label="Dedicated storage directory" name="customStorage" valuePropName="checked">
              <Switch checkedChildren="Dedicated" unCheckedChildren="Default" />
            </Form.Item>
            {customStorage && <Form.Item label="Server directory" name="storageDirectory"
              rules={[{ required: true, whitespace: true, message: 'Enter an absolute directory on the server' }]}>
              <Input maxLength={512} placeholder="/var/lib/aid/private" />
            </Form.Item>}
            <Descriptions size="small" column={1} items={[
              { key: 'directory', label: 'Current write directory', children: <Typography.Text style={{ overflowWrap: 'anywhere' }}>{settingsStatus.effectiveDirectory}</Typography.Text> },
              { key: 'dropped', label: 'Dropped from queue this run', children: settingsStatus.dropped },
              { key: 'failed', label: 'Write failures this run', children: settingsStatus.failed },
            ]} />
          </Form>
        )}
      </Drawer>
    </Space>
  );
}
