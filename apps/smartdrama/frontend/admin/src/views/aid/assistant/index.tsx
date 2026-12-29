import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Button, Card, Descriptions, Drawer, Empty, Form, Input, Select, Space,
  Table, Tabs, Tag, Typography, message
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { EyeOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';

import {
  ASSISTANT_ADMIN_PERMISSIONS, getAssistantBudgetDetail, getAssistantInputDetail,
  getAssistantRunDetail, listAssistantBudgets, listAssistantInputs, listAssistantRuns,
  listAssistantTools, type AssistantEventSummary, type AssistantRunDetail,
  type AssistantRunSummary, type AssistantToolCatalogItem, type BudgetAuthorizationDetail,
  type BudgetAuthorizationSummary, type BudgetReservationSummary, type EntityId,
  type InputQuestionTrace, type InputRequestDetail, type InputRequestSummary
} from '@/api/aid/assistantAdmin';
import PageHeader from '@/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import AgentVersionPanel from './AgentVersionPanel';
import './style.less';

const { Text } = Typography;

function textId(value: EntityId | null | undefined) {
  return value === null || value === undefined || value === '' ? '—' : String(value);
}

function statusColor(status?: string) {
  if (!status) return 'default';
  if (['SUCCEEDED', 'ACTIVE', 'SETTLED', 'SUBMITTED', 'CONSUMED', 'ANSWERED'].includes(status)) return 'success';
  if (['FAILED', 'REVOKED', 'EXPIRED', 'STALE', 'WITHDRAWN'].includes(status)) return 'error';
  if (['RUNNING', 'INFLIGHT', 'RESERVED', 'DRAFTING', 'OPEN'].includes(status)) return 'processing';
  if (['WAITING_APPROVAL', 'WAITING_INPUT', 'PAUSING', 'RECONCILING', 'RESERVING'].includes(status)) return 'warning';
  return 'default';
}

function StatusTag({ value }: { value?: string | null }) {
  return value ? <Tag color={statusColor(value)}>{value}</Tag> : <Text type="secondary">—</Text>;
}

function Denied({ label }: { label: string }) {
  return <Alert type="warning" showIcon message={`No ${label} permission`}
    description="This account will not issue background queries for this area. Ask an administrator to grant the read-only permission." />;
}

function ListError({ error, retry }: { error: string; retry: () => void }) {
  return error ? <Alert type="error" showIcon message="Read failed" description={error}
    action={<Button onClick={retry}>Retry</Button>} /> : null;
}

function SearchActions({ loading, onReset }: { loading: boolean; onReset: () => void }) {
  return <Space>
    <Button type="primary" htmlType="submit" icon={<SearchOutlined />} loading={loading}>Search</Button>
    <Button htmlType="button" onClick={onReset}>Reset</Button>
  </Space>;
}

function RunPanel({ active }: { active: boolean }) {
  const { hasPermi } = useAuth();
  const canList = hasPermi(ASSISTANT_ADMIN_PERMISSIONS.runList);
  const canQuery = hasPermi(ASSISTANT_ADMIN_PERMISSIONS.runQuery);
  const [form] = Form.useForm();
  const [query, setQuery] = useState<Record<string, unknown>>({});
  const [items, setItems] = useState<AssistantRunSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<AssistantRunDetail>();
  const [detailLoading, setDetailLoading] = useState(false);
  const sequence = useRef(0);

  const load = useCallback(async (force = false) => {
    if (!canList) return;
    const current = ++sequence.current;
    setLoading(true); setError('');
    try {
      const response = await listAssistantRuns({ pageNum, pageSize, ...query }, force);
      if (current !== sequence.current) return;
      setItems(response.data?.items || []);
      setTotal(response.data?.total || 0);
    } catch (cause: any) {
      if (current === sequence.current) setError(cause?.message || 'Failed to read run records');
    } finally {
      if (current === sequence.current) setLoading(false);
    }
  }, [canList, pageNum, pageSize, query]);

  useEffect(() => { if (active) void load(); }, [active, load]);

  const openDetail = async (id: EntityId) => {
    setDetailLoading(true);
    try {
      const response = await getAssistantRunDetail(id, true);
      setDetail(response.data);
    } catch (cause: any) {
      message.error(cause?.message || 'Failed to read run details');
    } finally { setDetailLoading(false); }
  };

  const columns: ColumnsType<AssistantRunSummary> = [
    { title: 'Run ID', dataIndex: 'id', width: 165, render: textId },
    { title: 'Session / turn', width: 220, render: (_, row) => <Space direction="vertical" size={0}>
      <Text>Session {textId(row.sessionId)}</Text><Text type="secondary">Turn {textId(row.turnId)}</Text>
    </Space> },
    { title: 'User', dataIndex: 'userId', width: 150, render: textId },
    { title: 'Module', width: 150, render: (_, row) => <Space size={4} wrap>
      {row.moduleCode && <Tag>{row.moduleCode}</Tag>}{row.mode && <Tag>{row.mode}</Tag>}
    </Space> },
    { title: 'Status', dataIndex: 'status', width: 170, render: (value) => <StatusTag value={value} /> },
    { title: 'Version', width: 110, render: (_, row) => <Text>Status {row.stateRevision}<br />Plan {row.planRevision}</Text> },
    { title: 'Next action', dataIndex: 'nextAction', width: 190, render: (value) => value || '—' },
    { title: 'Updated at', dataIndex: 'updateTime', width: 175, render: (value) => value || '—' },
    { title: 'Actions', fixed: 'right', width: 86, render: (_, row) => <Button type="link" icon={<EyeOutlined />}
      disabled={!canQuery} loading={detailLoading && detail?.run.id === row.id}
      onClick={() => void openDetail(row.id)}>Details</Button> }
  ];

  if (!canList) return <Denied label="Run audit list" />;
  return <div className="assistant-admin__panel">
    <Card size="small">
      <Form form={form} layout="inline" onFinish={(values) => { setPageNum(1); setQuery(values); }}>
        <Form.Item name="runId" label="Run ID"><Input allowClear /></Form.Item>
        <Form.Item name="sessionId" label="Session ID"><Input allowClear /></Form.Item>
        <Form.Item name="userId" label="User ID"><Input allowClear /></Form.Item>
        <Form.Item name="moduleCode" label="Module"><Select allowClear style={{ width: 150 }} options={[
          { value: 'UNIVERSAL', label: 'UNIVERSAL' }, { value: 'SCREENWRITER', label: 'SCREENWRITER' }
        ]} /></Form.Item>
        <Form.Item name="status" label="Status"><Input allowClear /></Form.Item>
        <SearchActions loading={loading} onReset={() => { form.resetFields(); setPageNum(1); setQuery({}); }} />
      </Form>
    </Card>
    <ListError error={error} retry={() => void load(true)} />
    <Card size="small" title="Persisted run records" extra={<Button icon={<ReloadOutlined />} onClick={() => void load(true)}>Refresh</Button>}>
      <Table rowKey={(row) => String(row.id)} columns={columns} dataSource={items} loading={loading}
        scroll={{ x: 1400 }} pagination={{ current: pageNum, pageSize, total, showSizeChanger: true,
          showTotal: (count) => `Total ${count} items`, onChange: (page, size) => { setPageNum(page); setPageSize(size); } }} />
    </Card>
    <Drawer title={`Run details · ${textId(detail?.run.id)}`} width="min(920px, 100vw)" open={Boolean(detail)}
      onClose={() => setDetail(undefined)} destroyOnClose loading={detailLoading}>
      {detail && <Space direction="vertical" size={16} className="assistant-admin__drawer-body">
        <Alert type="info" showIcon message="Reading details is written to the sensitive query audit; event payloads, request bodies and model results are not returned." />
        <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
          <Descriptions.Item label="Run ID">{textId(detail.run.id)}</Descriptions.Item>
          <Descriptions.Item label="User ID">{textId(detail.run.userId)}</Descriptions.Item>
          <Descriptions.Item label="Session ID">{textId(detail.run.sessionId)}</Descriptions.Item>
          <Descriptions.Item label="Turn ID">{textId(detail.run.turnId)}</Descriptions.Item>
          <Descriptions.Item label="Execution strategy">{detail.run.executorStrategy || '—'}</Descriptions.Item>
          <Descriptions.Item label="Status"><StatusTag value={detail.run.status} /></Descriptions.Item>
          <Descriptions.Item label="Pause reason">{detail.run.pauseReason || '—'}</Descriptions.Item>
          <Descriptions.Item label="Resume status">{detail.run.resumeStatus || '—'}</Descriptions.Item>
          <Descriptions.Item label="Stop request">{detail.run.stopRequested ? 'Yes' : 'No'}</Descriptions.Item>
          <Descriptions.Item label="Next retry">{detail.run.nextRetryAt || '—'}</Descriptions.Item>
        </Descriptions>
        <section aria-labelledby="assistant-run-events"><Typography.Title id="assistant-run-events" level={5}>Latest event</Typography.Title>
          <Table size="small" pagination={false} rowKey={(row) => String(row.id)} dataSource={detail.recentEvents}
            columns={eventColumns} scroll={{ x: 700 }} /></section>
        <section aria-labelledby="assistant-run-inputs"><Typography.Title id="assistant-run-inputs" level={5}>Input request</Typography.Title>
          <Table size="small" pagination={false} rowKey={(row) => String(row.id)} dataSource={detail.inputRequests}
            columns={inputSummaryColumns} scroll={{ x: 850 }} /></section>
      </Space>}
    </Drawer>
  </div>;
}

const eventColumns: ColumnsType<AssistantEventSummary> = [
  { title: 'Seq', dataIndex: 'seq', width: 90 },
  { title: 'Type', dataIndex: 'type', width: 190 },
  { title: 'Entity', dataIndex: 'entityId', width: 150, render: textId },
  { title: 'Entity version', dataIndex: 'entityRevision', width: 100, render: (value) => value ?? '—' },
  { title: 'Causation ID', dataIndex: 'causationId', width: 180, render: (value) => value || '—' },
  { title: 'Occurred at', dataIndex: 'createTime', width: 175, render: (value) => value || '—' }
];

const inputSummaryColumns: ColumnsType<InputRequestSummary> = [
  { title: 'Request ID', dataIndex: 'id', width: 150, render: textId },
  { title: 'Request key', dataIndex: 'requestKey', width: 160 },
  { title: 'Round', dataIndex: 'roundNo', width: 70 },
  { title: 'Status', dataIndex: 'status', width: 130, render: (value) => <StatusTag value={value} /> },
  { title: 'Question', width: 150, render: (_, row) => `${row.answeredCount}/${row.questionCount} answered` },
  { title: 'Plan version', dataIndex: 'planRevision', width: 100 },
  { title: 'Updated at', dataIndex: 'updateTime', width: 175, render: (value) => value || '—' }
];

function ToolPanel({ active }: { active: boolean }) {
  const { hasPermi } = useAuth();
  const allowed = hasPermi(ASSISTANT_ADMIN_PERMISSIONS.toolQuery);
  const [form] = Form.useForm();
  const [query, setQuery] = useState<Record<string, unknown>>({});
  const [items, setItems] = useState<AssistantToolCatalogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const load = useCallback(async (force = false) => {
    if (!allowed) return;
    const current = ++sequence.current; setLoading(true); setError('');
    try {
      const response = await listAssistantTools({ pageNum, pageSize, ...query }, force);
      if (current !== sequence.current) return;
      setItems(response.data?.items || []); setTotal(response.data?.total || 0);
    } catch (cause: any) { if (current === sequence.current) setError(cause?.message || 'Failed to read Tool catalog'); }
    finally { if (current === sequence.current) setLoading(false); }
  }, [allowed, pageNum, pageSize, query]);
  useEffect(() => { if (active) void load(); }, [active, load]);
  if (!allowed) return <Denied label="Tool catalog query" />;
  const columns: ColumnsType<AssistantToolCatalogItem> = [
    { title: 'Tool', width: 250, render: (_, row) => <Space direction="vertical" size={0}><Text strong>{row.name}</Text><Text code>{row.code}</Text></Space> },
    { title: 'Contract version', width: 130, render: (_, row) => `${row.contractVersion} / schema v${row.schemaVersion}` },
    { title: 'Scope level', dataIndex: 'sideEffectLevel', width: 115, render: (value) => <Tag>{value}</Tag> },
    { title: 'Permissions and scope', width: 220, render: (_, row) => <Space direction="vertical" size={0}><Text>{row.requiredPermission || 'No extra permission needed'}</Text><Text type="secondary">{row.objectScopes.join(', ') || 'No object scope'}</Text></Space> },
    { title: 'Execution constraints', width: 220, render: (_, row) => <Space wrap size={[4, 4]}><Tag>{row.idempotencyLevel}</Tag><Tag>{row.recoveryPolicy}</Tag>{row.cancellable && <Tag>Cancelable</Tag>}{row.billable && <Tag color="warning">Billing</Tag>}</Space> },
    { title: 'Capability dependencies', dataIndex: 'requiredCapabilities', width: 190, render: (values: string[]) => values?.join(', ') || '—' },
    { title: 'Status', width: 220, render: (_, row) => <Space direction="vertical" size={0}><Tag color={row.enabled ? 'success' : 'default'}>{row.enabled ? 'Enabled' : 'Disabled'}</Tag>{!row.enabled && <Text type="secondary">{row.disabledReason || 'Not open at runtime'}</Text>}</Space> }
  ];
  return <div className="assistant-admin__panel">
    <Alert type="info" showIcon message="The catalog shows only controlled Tools registered on the server; this page offers no script upload or execution." />
    <Card size="small"><Form form={form} layout="inline" onFinish={(values) => { setPageNum(1); setQuery(values); }}>
      <Form.Item name="keyword" label="Keyword"><Input allowClear /></Form.Item>
      <Form.Item name="sideEffectLevel" label="Scope level"><Select allowClear style={{ width: 180 }} options={['PURE', 'READ', 'DATABASE_WRITE', 'BILLABLE'].map((value) => ({ value, label: value }))} /></Form.Item>
      <Form.Item name="enabled" label="Enabled state"><Select allowClear style={{ width: 130 }} options={[{ value: true, label: 'Enabled' }, { value: false, label: 'Disabled' }]} /></Form.Item>
      <SearchActions loading={loading} onReset={() => { form.resetFields(); setPageNum(1); setQuery({}); }} />
    </Form></Card>
    <ListError error={error} retry={() => void load(true)} />
    <Card size="small" title="Server registry catalog" extra={<Button icon={<ReloadOutlined />} onClick={() => void load(true)}>Refresh</Button>}>
      <Table rowKey="code" columns={columns} dataSource={items} loading={loading} scroll={{ x: 1320 }}
        pagination={{ current: pageNum, pageSize, total, showSizeChanger: true, showTotal: (count) => `Total ${count} `, onChange: (page, size) => { setPageNum(page); setPageSize(size); } }} />
    </Card>
  </div>;
}

function BudgetPanel({ active }: { active: boolean }) {
  const { hasPermi } = useAuth();
  const canList = hasPermi(ASSISTANT_ADMIN_PERMISSIONS.budgetList);
  const canQuery = hasPermi(ASSISTANT_ADMIN_PERMISSIONS.budgetQuery);
  const [form] = Form.useForm();
  const [query, setQuery] = useState<Record<string, unknown>>({});
  const [items, setItems] = useState<BudgetAuthorizationSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<BudgetAuthorizationDetail>();
  const [detailLoading, setDetailLoading] = useState(false);
  const sequence = useRef(0);
  const load = useCallback(async (force = false) => {
    if (!canList) return;
    const current = ++sequence.current; setLoading(true); setError('');
    try {
      const response = await listAssistantBudgets({ pageNum, pageSize, ...query }, force);
      if (current !== sequence.current) return;
      setItems(response.data?.items || []); setTotal(response.data?.total || 0);
    } catch (cause: any) { if (current === sequence.current) setError(cause?.message || 'Failed to read budget authorizations'); }
    finally { if (current === sequence.current) setLoading(false); }
  }, [canList, pageNum, pageSize, query]);
  useEffect(() => { if (active) void load(); }, [active, load]);
  const openDetail = async (id: EntityId) => {
    setDetailLoading(true);
    try { const response = await getAssistantBudgetDetail(id, true); setDetail(response.data); }
    catch (cause: any) { message.error(cause?.message || 'Failed to read budget details'); }
    finally { setDetailLoading(false); }
  };
  if (!canList) return <Denied label="Budget authorization list" />;
  const columns: ColumnsType<BudgetAuthorizationSummary> = [
    { title: 'Authorization ID', dataIndex: 'id', width: 160, render: textId },
    { title: 'Run ID', dataIndex: 'runId', width: 160, render: textId },
    { title: 'Paying user', dataIndex: 'payerUserId', width: 150, render: textId },
    { title: 'Status', dataIndex: 'status', width: 120, render: (value) => <StatusTag value={value} /> },
    { title: 'Approved total', dataIndex: 'approvedTotal', width: 130 },
    { title: 'Reserved / settled', width: 170, render: (_, row) => `${row.reservedAmount} / ${row.settledAmount}` },
    { title: 'Unit', dataIndex: 'currencyUnit', width: 100 },
    { title: 'Version', dataIndex: 'revision', width: 80 },
    { title: 'Expires at', dataIndex: 'expiresAt', width: 175, render: (value) => value || '—' },
    { title: 'Actions', fixed: 'right', width: 86, render: (_, row) => <Button type="link" icon={<EyeOutlined />} disabled={!canQuery} onClick={() => void openDetail(row.id)}>Details</Button> }
  ];
  return <div className="assistant-admin__panel">
    <Alert type="info" showIcon message="Amounts come from the authoritative Billing projection with string precision; this page does not modify accounts, authorizations or reservations." />
    <Card size="small"><Form form={form} layout="inline" onFinish={(values) => { setPageNum(1); setQuery(values); }}>
      <Form.Item name="authorizationId" label="Authorization ID"><Input allowClear /></Form.Item>
      <Form.Item name="runId" label="Run ID"><Input allowClear /></Form.Item>
      <Form.Item name="payerUserId" label="Paying user"><Input allowClear /></Form.Item>
      <Form.Item name="status" label="Status"><Input allowClear /></Form.Item>
      <SearchActions loading={loading} onReset={() => { form.resetFields(); setPageNum(1); setQuery({}); }} />
    </Form></Card>
    <ListError error={error} retry={() => void load(true)} />
    <Card size="small" title="Budget authorization" extra={<Button icon={<ReloadOutlined />} onClick={() => void load(true)}>Refresh</Button>}>
      <Table rowKey={(row) => String(row.id)} columns={columns} dataSource={items} loading={loading} scroll={{ x: 1280 }}
        pagination={{ current: pageNum, pageSize, total, showSizeChanger: true, showTotal: (count) => `Total ${count} items`, onChange: (page, size) => { setPageNum(page); setPageSize(size); } }} />
    </Card>
    <Drawer title={`Budget details · ${textId(detail?.authorization.id)}`} width="min(960px, 100vw)" open={Boolean(detail)}
      onClose={() => setDetail(undefined)} destroyOnClose loading={detailLoading}>
      {detail && <Space direction="vertical" size={16} className="assistant-admin__drawer-body">
        <Alert type="info" showIcon message="Reading details is written to the sensitive query audit; policy bodies, request bodies and private ledger data are not returned." />
        <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
          <Descriptions.Item label="Authorization ID">{textId(detail.authorization.id)}</Descriptions.Item>
          <Descriptions.Item label="Run ID">{textId(detail.authorization.runId)}</Descriptions.Item>
          <Descriptions.Item label="Paying user">{textId(detail.authorization.payerUserId)}</Descriptions.Item>
          <Descriptions.Item label="Status"><StatusTag value={detail.authorization.status} /></Descriptions.Item>
          <Descriptions.Item label="Approved total">{detail.authorization.approvedTotal} {detail.authorization.currencyUnit}</Descriptions.Item>
          <Descriptions.Item label="Reserved amount">{detail.authorization.reservedAmount}</Descriptions.Item>
          <Descriptions.Item label="Settled amount">{detail.authorization.settledAmount}</Descriptions.Item>
          <Descriptions.Item label="Authorization version">{detail.authorization.revision}</Descriptions.Item>
          <Descriptions.Item label="Policy digest" span={2}><Text code>{detail.authorization.policyDigest || '—'}</Text></Descriptions.Item>
        </Descriptions>
        <Typography.Title level={5}>Reservation and settlement trace</Typography.Title>
        <Table size="small" rowKey={(row) => String(row.id)} dataSource={detail.reservations}
          columns={reservationColumns} scroll={{ x: 1350 }} pagination={false} />
      </Space>}
    </Drawer>
  </div>;
}

const reservationColumns: ColumnsType<BudgetReservationSummary> = [
  { title: 'Reservation ID', dataIndex: 'id', width: 150, render: textId },
  { title: 'Logical call key', dataIndex: 'logicalCallKey', width: 190 },
  { title: 'Operation / attempt', width: 150, render: (_, row) => `${row.operationKind} #${row.attemptNo}` },
  { title: 'Status', dataIndex: 'state', width: 130, render: (value) => <StatusTag value={value} /> },
  { title: 'Quote cap', dataIndex: 'quotedUpperBound', width: 120 },
  { title: 'Budget reserve / release', width: 190, render: (_, row) => `${row.reservedAmount} / ${row.releasedAmount}` },
  { title: 'Wallet freeze / consume / refund', width: 230, render: (_, row) => `${row.walletFrozenAmount} / ${row.settledAmount} / ${row.walletRefundedAmount}` },
  { title: 'Step / media task', width: 220, render: (_, row) => `${textId(row.runtimeStepId)} / ${textId(row.mediaTaskId)}` },
  { title: 'Bill trace', dataIndex: 'billingTraceId', width: 170, render: (value) => value || '—' },
  { title: 'Settlement key', dataIndex: 'settlementKey', width: 180, render: (value) => value || '—' }
];

function InputPanel({ active }: { active: boolean }) {
  const { hasPermi } = useAuth();
  const canList = hasPermi(ASSISTANT_ADMIN_PERMISSIONS.inputList);
  const canQuery = hasPermi(ASSISTANT_ADMIN_PERMISSIONS.inputQuery);
  const [form] = Form.useForm();
  const [query, setQuery] = useState<Record<string, unknown>>({});
  const [items, setItems] = useState<InputRequestSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<InputRequestDetail>();
  const [detailLoading, setDetailLoading] = useState(false);
  const sequence = useRef(0);
  const load = useCallback(async (force = false) => {
    if (!canList) return;
    const current = ++sequence.current; setLoading(true); setError('');
    try {
      const response = await listAssistantInputs({ pageNum, pageSize, ...query }, force);
      if (current !== sequence.current) return;
      setItems(response.data?.items || []); setTotal(response.data?.total || 0);
    } catch (cause: any) { if (current === sequence.current) setError(cause?.message || 'Failed to read input trace'); }
    finally { if (current === sequence.current) setLoading(false); }
  }, [canList, pageNum, pageSize, query]);
  useEffect(() => { if (active) void load(); }, [active, load]);
  const openDetail = async (id: EntityId) => {
    setDetailLoading(true);
    try { const response = await getAssistantInputDetail(id, true); setDetail(response.data); }
    catch (cause: any) { message.error(cause?.message || 'Failed to read input details'); }
    finally { setDetailLoading(false); }
  };
  if (!canList) return <Denied label="Input trace list" />;
  const columns: ColumnsType<InputRequestSummary> = [
    ...inputSummaryColumns.slice(0, 4),
    { title: 'Run ID', dataIndex: 'runId', width: 150, render: textId },
    { title: 'User ID', dataIndex: 'userId', width: 150, render: textId },
    ...inputSummaryColumns.slice(4),
    { title: 'Actions', fixed: 'right', width: 86, render: (_, row) => <Button type="link" icon={<EyeOutlined />} disabled={!canQuery} onClick={() => void openDetail(row.id)}>Details</Button> }
  ];
  if (!active && !items.length) return <Empty description="Loads when you switch to this tab" />;
  return <div className="assistant-admin__panel">
    <Alert type="info" showIcon message="Shows only question and draft status, revision and length; selected answers and free text are not returned." />
    <Card size="small"><Form form={form} layout="inline" onFinish={(values) => { setPageNum(1); setQuery(values); }}>
      <Form.Item name="requestId" label="Request ID"><Input allowClear /></Form.Item>
      <Form.Item name="runId" label="Run ID"><Input allowClear /></Form.Item>
      <Form.Item name="userId" label="User ID"><Input allowClear /></Form.Item>
      <Form.Item name="requestKey" label="Request key"><Input allowClear /></Form.Item>
      <Form.Item name="status" label="Status"><Input allowClear /></Form.Item>
      <SearchActions loading={loading} onReset={() => { form.resetFields(); setPageNum(1); setQuery({}); }} />
    </Form></Card>
    <ListError error={error} retry={() => void load(true)} />
    <Card size="small" title="Structured input trace" extra={<Button icon={<ReloadOutlined />} onClick={() => void load(true)}>Refresh</Button>}>
      <Table rowKey={(row) => String(row.id)} columns={columns} dataSource={items} loading={loading} scroll={{ x: 1300 }}
        pagination={{ current: pageNum, pageSize, total, showSizeChanger: true, showTotal: (count) => `Total ${count} items`, onChange: (page, size) => { setPageNum(page); setPageSize(size); } }} />
    </Card>
    <Drawer title={`Input details · ${textId(detail?.request.id)}`} width="min(900px, 100vw)" open={Boolean(detail)}
      onClose={() => setDetail(undefined)} destroyOnClose loading={detailLoading}>
      {detail && <Space direction="vertical" size={16} className="assistant-admin__drawer-body">
        <Alert type="info" showIcon message="Reading details is written to the sensitive query audit; original options, selected answers and free text are not returned." />
        <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
          <Descriptions.Item label="Request ID">{textId(detail.request.id)}</Descriptions.Item>
          <Descriptions.Item label="Run ID">{textId(detail.request.runId)}</Descriptions.Item>
          <Descriptions.Item label="Request key">{detail.request.requestKey}</Descriptions.Item>
          <Descriptions.Item label="Status"><StatusTag value={detail.request.status} /></Descriptions.Item>
          <Descriptions.Item label="Schema digest"><Text code>{detail.request.schemaDigest}</Text></Descriptions.Item>
          <Descriptions.Item label="Context digest"><Text code>{detail.request.contextDigest}</Text></Descriptions.Item>
          <Descriptions.Item label="Round">{detail.request.roundNo}</Descriptions.Item>
          <Descriptions.Item label="Plan version">{detail.request.planRevision}</Descriptions.Item>
        </Descriptions>
        <Typography.Title level={5}>Question draft status</Typography.Title>
        <Table size="small" rowKey="questionId" dataSource={detail.questions} columns={questionColumns}
          scroll={{ x: 850 }} pagination={false} />
      </Space>}
    </Drawer>
  </div>;
}

const questionColumns: ColumnsType<InputQuestionTrace> = [
  { title: 'Question ID', dataIndex: 'questionId', width: 170 },
  { title: 'Type', dataIndex: 'kind', width: 110, render: (value) => value || '—' },
  { title: 'Required', dataIndex: 'required', width: 80, render: (value) => value ? 'Yes' : 'No' },
  { title: 'Answer status', dataIndex: 'answerState', width: 130, render: (value) => <StatusTag value={value} /> },
  { title: 'Draft version', dataIndex: 'draftRevision', width: 100 },
  { title: 'Selections', dataIndex: 'selectedCount', width: 90 },
  { title: 'Text length', dataIndex: 'freeTextLength', width: 100 },
  { title: 'Text preview', dataIndex: 'freeTextPreviewRedacted', width: 160, render: (value) => value || 'Redacted' }
];

export default function AssistantGovernancePage() {
  const { hasPermi } = useAuth();
  const firstAllowed = useMemo(() => {
    if (hasPermi(ASSISTANT_ADMIN_PERMISSIONS.runList)) return 'runs';
    if (hasPermi('aid:assistant:agent:list')) return 'agents';
    if (hasPermi(ASSISTANT_ADMIN_PERMISSIONS.toolQuery)) return 'tools';
    if (hasPermi(ASSISTANT_ADMIN_PERMISSIONS.budgetList)) return 'budgets';
    if (hasPermi(ASSISTANT_ADMIN_PERMISSIONS.inputList)) return 'inputs';
    return 'runs';
  }, [hasPermi]);
  const [activeKey, setActiveKey] = useState(firstAllowed);
  return <div className="app-container assistant-admin">
    <PageHeader title="Assistant run governance"
      desc="Configure and publish main Agents, view run audit, tool catalog, budget and input records; actions follow this account’s permissions." />
    <Tabs activeKey={activeKey} onChange={setActiveKey} destroyInactiveTabPane items={[
      { key: 'agents', label: 'Agent versions', children: <AgentVersionPanel active={activeKey === 'agents'} /> },
      { key: 'runs', label: 'Run audit', children: <RunPanel active={activeKey === 'runs'} /> },
      { key: 'tools', label: 'Tool catalog', children: <ToolPanel active={activeKey === 'tools'} /> },
      { key: 'budgets', label: 'Budget trace', children: <BudgetPanel active={activeKey === 'budgets'} /> },
      { key: 'inputs', label: 'Input trace', children: <InputPanel active={activeKey === 'inputs'} /> }
    ]} />
  </div>;
}
