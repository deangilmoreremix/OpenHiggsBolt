import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Checkbox, Collapse, Descriptions, Drawer, Empty, Form, Input, InputNumber, Modal, Row, Col, Space, Spin, Switch, Table, Tag, Typography, message } from 'antd';
import { CheckCircleOutlined, ClockCircleOutlined, ExclamationCircleOutlined, FileTextOutlined, ReloadOutlined, SendOutlined, SettingOutlined } from '@ant-design/icons';
import { diagnostics, type DiagnosticApplication, type DiagnosticEvent, type DiagnosticSettings, type Verification } from '@/api/aid/diagnostics';
import { useAuth } from '@/hooks/useAuth';
import './style.less';

const { Text, Paragraph, Title } = Typography;
const stateLabels: Record<string, string> = { unknown: 'Verifying', unavailable: 'Status unavailable', none: 'Not applied', pending: 'Awaiting official review', approved: 'Authorized', rejected: 'Application rejected', revoked: 'Authorization revoked', expired: 'Authorization expired' };
const verificationLabels: Record<string, string> = { queued: 'Awaiting verification', pending: 'Awaiting verification', processing: 'Verifying', running: 'Verifying', verified: 'Verification successful', failed: 'Verification failed', timeout: 'Result not yet confirmed', unknown: 'Result not yet confirmed', expired: 'Verification expired', revoked: 'Authorization revoked' };
const deliveryLabels: Record<string, string> = { queued: 'Waiting to send', sending: 'Sending', received: 'Received', checking: 'Confirming delivery', delivered: 'Delivered', failed: 'Send failed', unknown: 'Delivery to be confirmed' };
const processingStatuses = ['queued', 'pending', 'running', 'processing'];
const verificationWaitMs = 60_000;

function verificationReason(value?: Verification) {
  if (value?.status === 'timeout') return 'No final result after more than 60 seconds. Refresh the current verification result.';
  if (value?.status === 'unknown') return value.message || 'Cannot confirm the current verification result yet. Refresh it.';
  const reason = value?.errorCode || value?.message || '';
  if (reason.includes('authentication_failed')) return 'SSH account or password authentication failed. Correct it and verify again.';
  if (reason.includes('connection_refused')) return 'The server refused the connection. Check the public address, SSH port and allowlist.';
  if (reason.includes('connection_timeout') || reason.includes('timed_out')) return 'Connection timed out. Check the server network and allowlist, then verify again.';
  return reason && !/^[a-z_]+$/.test(reason) ? reason : 'Check server address, port, allowlist and SSH authentication, then verify again.';
}

function requestTimestamp(value?: string) {
  if (!value) return 0;
  // Java 时间可能带纳秒。截到毫秒以兼容只接受三位小数的浏览器。
  const normalized = value.replace(/(\.\d{3})\d+(?=Z|[+-]\d{2}:?\d{2}$)/, '$1');
  const timestamp = new Date(normalized).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function localTime(value?: string) {
  if (!value) return '—';
  const timestamp = requestTimestamp(value);
  if (!timestamp) return '—';
  const date = new Date(timestamp);
  const parts = new Intl.DateTimeFormat('en-US', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

function retentionLabel(days: number) {
  return days === 1 ? '24 hours' : `${days} days`;
}

function deliveryTag(row: DiagnosticEvent) {
  if (!row.reportId) return <Tag>Not sent</Tag>;
  const status = row.deliveryStatus || 'unknown';
  const color = ['delivered', 'received'].includes(status) ? 'success' : status === 'failed' ? 'error' : ['unknown', 'queued'].includes(status) ? 'warning' : 'processing';
  const icon = ['delivered', 'received'].includes(status) ? <CheckCircleOutlined /> : status === 'failed' ? <ExclamationCircleOutlined /> : <ClockCircleOutlined />;
  return <Tag color={color} icon={icon} title={row.deliveryMessage}>{deliveryLabels[status] || 'Submitted'}</Tag>;
}

function handlingTag(row: DiagnosticEvent) {
  if (!row.reportId) return <Tag>Not submitted</Tag>;
  const status = row.handlingStatus;
  if (!status) return <Tag>Awaiting official receipt</Tag>;
  const states: Record<string, { label: string; color: string }> = {
    loading: { label: 'Syncing', color: 'processing' },
    pending: { label: 'Pending', color: 'warning' },
    processing: { label: 'Processing', color: 'processing' },
    done: { label: 'Processed', color: 'success' },
    refused: { label: 'Declined', color: 'error' },
    unable: { label: 'Unable to handle', color: 'error' },
    unknown: { label: 'Progress to be confirmed', color: 'warning' },
  };
  const state = states[status] || states.unknown;
  const hint = [row.handlingNote, row.handlingUpdatedAt && `Updated at ${localTime(row.handlingUpdatedAt)}`].filter(Boolean).join(' · ');
  return <Tag color={state.color} title={hint || undefined}>{state.label}</Tag>;
}

export default function ErrorHandlingPage() {
  const { hasPermi } = useAuth();
  const manage = hasPermi('aid:diagnostics:manage');
  const canSend = hasPermi('aid:diagnostics:send');
  const [settings, setSettings] = useState<DiagnosticSettings>();
  const [access, setAccess] = useState<DiagnosticApplication>({ status: 'unknown', canOperate: false, canApply: false });
  const [accessLoading, setAccessLoading] = useState(true);
  const authorizedRef = useRef(false);
  const requestEpoch = useRef(0);
  const accessEpoch = useRef(0);
  const diagnosticRequests = useRef(new Set<AbortController>());
  const [busy, setBusy] = useState('');
  const activeAction = useRef(false);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<DiagnosticEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [pageVisible, setPageVisible] = useState(() => document.visibilityState === 'visible');
  const pollRunRef = useRef(0);
  const [detail, setDetail] = useState<Record<string, unknown>>();
  const [detailRow, setDetailRow] = useState<DiagnosticEvent>();
  const [detailOpen, setDetailOpen] = useState(false);
  const [sendRow, setSendRow] = useState<DiagnosticEvent>();
  const [accessExpanded, setAccessExpanded] = useState(true);
  const [verification, setVerification] = useState<Verification>();
  const verificationStartedAt = useRef(0);
  const [consent, setConsent] = useState(false);
  const [applicationForm] = Form.useForm();
  const [supportForm] = Form.useForm();
  const enabled = settings?.enabled === true;
  const approved = access.status === 'approved' && access.authorized === true && access.canOperate === true && !!access.observedIp && !accessLoading;
  const verifying = busy === 'verify' || processingStatuses.includes(verification?.status || '');
  const includeServer = consent && verification?.status === 'verified';
  const officialIps = settings?.metadataError ? [] : (settings?.metadata?.supportEgressIps || []).filter(Boolean);
  const supportIpNotice = <Alert className="diagnostics-page__ip-notice" type={officialIps.length ? 'error' : 'warning'} showIcon
    message={officialIps.length ? 'Remote read-only troubleshooting requires configuring the server allowlist first' : 'Official configuration unavailable'}
    description={officialIps.length ? <Space wrap>Add the official jump server egress IP  {officialIps.map((ip) => <Text code copyable key={ip}>{ip}</Text>)}  to the target server’s allowlist, otherwise the official team cannot connect for read-only troubleshooting.</Space> : 'The verified official egress IP is not available yet; refresh configuration later.'} />;

  useEffect(() => { setAccessExpanded(!approved); }, [approved]);

  const clearDiagnostics = useCallback(() => {
    requestEpoch.current += 1;
    pollRunRef.current = 0;
    diagnosticRequests.current.forEach((controller) => controller.abort());
    diagnosticRequests.current.clear();
    setRows([]); setTotal(0); setDetail(undefined); setDetailRow(undefined); setDetailOpen(false); setSendRow(undefined);
    supportForm.resetFields(); setVerification(undefined); verificationStartedAt.current = 0; setConsent(false);
  }, [supportForm]);

  const loadRows = useCallback(async () => {
    if (!authorizedRef.current) return;
    const epoch = requestEpoch.current;
    const controller = new AbortController(); diagnosticRequests.current.add(controller);
    try {
      const result = await diagnostics.events(page, controller.signal);
      if (authorizedRef.current && epoch === requestEpoch.current) {
        setRows([...result.rows].sort((left, right) => requestTimestamp(right.requestTime) - requestTimestamp(left.requestTime)));
        setTotal(result.total);
      }
    } catch (error) {
      if (!controller.signal.aborted && authorizedRef.current && epoch === requestEpoch.current) {
        authorizedRef.current = false;
        clearDiagnostics();
        setAccess((old) => ({ ...old, status: 'unavailable', authorized: false, canOperate: false, canApply: false, reason: 'Diagnostics status unavailable. Refresh authorization status.' }));
      }
      throw error;
    } finally { diagnosticRequests.current.delete(controller); }
  }, [page, clearDiagnostics]);

  const refreshAccess = useCallback(async () => {
    const epoch = ++accessEpoch.current;
    authorizedRef.current = false;
    clearDiagnostics(); setAccessLoading(true);
    setAccess((old) => ({ ...old, authorized: false, canOperate: false }));
    try {
      const result = await diagnostics.access(true);
      if (epoch !== accessEpoch.current) return;
      // 强制核验会刷新签名配置；随后重读 settings，避免展示旧缓存中的出口 IP。
      const refreshedSettings = await diagnostics.settings();
      if (epoch !== accessEpoch.current) return;
      setSettings(refreshedSettings);
      const allowed = result.status === 'approved' && result.authorized === true && result.canOperate === true && !!result.observedIp;
      authorizedRef.current = allowed;
      setAccess({ ...result, authorized: allowed, canOperate: allowed });
    } catch {
      if (epoch === accessEpoch.current) setAccess((old) => ({ ...old, status: 'unavailable', authorized: false, canOperate: false, canApply: false, reason: 'Failed to query authorization status. Refresh later.' }));
    } finally { if (epoch === accessEpoch.current) setAccessLoading(false); }
  }, [clearDiagnostics]);

  useEffect(() => {
    void refreshAccess();
    return () => { accessEpoch.current += 1; authorizedRef.current = false; clearDiagnostics(); };
  }, [clearDiagnostics, refreshAccess]);

  useEffect(() => {
    if (enabled && approved) void loadRows().catch(() => {});
    else if (!enabled) clearDiagnostics();
  }, [enabled, approved, loadRows, clearDiagnostics]);

  useEffect(() => {
    const onVisibility = () => setPageVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!approved || !enabled || !pageVisible || !rows.some((row) => row.reportId)) return;
    const timer = window.setTimeout(() => {
      pollRunRef.current += 1;
      void loadRows().catch(() => {});
    }, pollRunRef.current === 0 ? 2000 : 30000);
    return () => window.clearTimeout(timer);
  }, [approved, enabled, pageVisible, rows, loadRows]);

  useEffect(() => {
    if (!approved || !enabled || !sendRow || !verification || !processingStatuses.includes(verification.status)) return;
    let alive = true;
    let controller: AbortController | undefined;
    const epoch = requestEpoch.current;
    const timer = window.setTimeout(() => {
      if (!authorizedRef.current) return;
      if (Date.now() - verificationStartedAt.current >= verificationWaitMs) {
        setVerification({ status: 'timeout' });
        return;
      }
      controller = new AbortController(); diagnosticRequests.current.add(controller);
      void diagnostics.verification(controller.signal).then((value) => {
        if (alive && authorizedRef.current && epoch === requestEpoch.current) setVerification(value);
      }).catch(() => {
        if (alive && authorizedRef.current && epoch === requestEpoch.current) setVerification({ status: 'unknown', message: 'Failed to query verification status. Check the network and refresh the current result.' });
      }).finally(() => { if (controller) diagnosticRequests.current.delete(controller); });
    }, 2000);
    return () => { alive = false; window.clearTimeout(timer); controller?.abort(); };
  }, [verification, approved, enabled, sendRow]);

  const action = async (name: string, run: () => Promise<void>) => {
    if (activeAction.current) return;
    activeAction.current = true;
    setBusy(name);
    try { await run(); } catch {
      if (['events', 'detail'].includes(name)) await refreshAccess();
      if (['verify', 'send', 'retry'].includes(name)) {
        // 普通发送失败保留表单；确实失去授权时才清除已输入的诊断资料。
        try {
          const current = await diagnostics.access(true);
          if (current.status !== 'approved' || current.authorized !== true || current.canOperate !== true || !current.observedIp) await refreshAccess();
        } catch { /* 网络故障时保留本次草稿，等待用户重试 */ }
      }
    } finally { activeAction.current = false; setBusy(''); }
  };

  const closeSend = () => {
    if (busy) return;
    setSendRow(undefined); supportForm.resetFields(); setVerification(undefined); verificationStartedAt.current = 0; setConsent(false);
  };

  const submit = () => action('send', async () => {
    if (!authorizedRef.current || !sendRow) return;
    if (sendRow.reportId) {
      await diagnostics.retry(sendRow.reportId);
    } else {
      const values = supportForm.getFieldsValue(true);
      const serverDetailsEntered = [values.host, values.username, values.password].some((value) => typeof value === 'string' && value.length > 0)
        || (values.port !== undefined && Number(values.port) !== 22);
      if ((consent || serverDetailsEntered) && !includeServer) {
        message.error(verification?.status === 'failed'
          ? 'Server connection verification failed. Fix SSH authentication and verify again; to send logs only, clear the server details and withdraw consent.'
          : 'Complete server connection verification first; to send logs only, clear the server details and withdraw consent.');
        return;
      }
      const optionalSupport = {
        testAccount: { username: values.testAccount, password: values.testPassword },
        adminAccount: { username: values.adminAccount, password: values.adminPassword },
        notes: values.supportDescription,
      };
      await diagnostics.send({ eventIds: [sendRow.eventId], requestId: sendRow.requestId, optionalSupport, includeServer });
    }
    if (authorizedRef.current) {
      message.success(sendRow.reportId ? 'Original report reconfirmed' : 'Report submitted; send status updates in the list');
      setSendRow(undefined); supportForm.resetFields(); setVerification(undefined); verificationStartedAt.current = 0; setConsent(false);
      await loadRows();
      void diagnostics.settings().then((value) => { if (authorizedRef.current) setSettings(value); }).catch(() => {});
    }
  });

  if (!settings) return <Card>{accessLoading ? <Spin tip="Reading error handling configuration" /> : <Alert type="error" showIcon message={access.reason || 'Failed to read configuration'} action={<Button onClick={() => window.location.reload()}>Retry</Button>} />}</Card>;

  return <div className="diagnostics-page">
    <div className="diagnostics-page__header">
      <div><Title level={3}>Error handling</Title><Text type="secondary">Collect exceptions automatically and submit them one by one to the official team for troubleshooting.</Text></div>
      <Space><Text>Error collection</Text><Switch aria-label="Enable error collection" checked={enabled} disabled={!manage || !!busy} loading={busy === 'settings'}
        onChange={(value) => void action('settings', async () => { const result = await diagnostics.save(value); setSettings((old) => ({ ...old!, ...result })); if (value) await refreshAccess(); })} /></Space>
    </div>

    <Row gutter={[16, 16]} className="diagnostics-page__overview">
      <Col xs={24} sm={12} lg={8}><Card size="small"><Text type="secondary">Collection status</Text><div className="diagnostics-page__metric"><Tag color={enabled ? 'success' : 'default'}>{enabled ? 'On' : 'Off'}</Tag></div><Text type="secondary">Exceptions are kept locally only and sent only after you submit each one</Text></Card></Col>
      <Col xs={24} sm={12} lg={8}><Card size="small"><Text type="secondary">Official authorization</Text><div className="diagnostics-page__metric"><Tag color={approved ? 'success' : access.status === 'pending' ? 'processing' : 'warning'}>{stateLabels[access.status] || access.status}</Tag></div><Text type="secondary">Verified by the current server egress IP</Text></Card></Col>
      <Col xs={24} sm={12} lg={8}><Card size="small"><Text type="secondary">Local error retention</Text><div className="diagnostics-page__metric">{retentionLabel(settings.retentionDays)}</div><Text type="secondary">Local errors and submitted data are cleaned up automatically on expiry</Text></Card></Col>
    </Row>
    {approved && !!settings.captureFailures && <Alert type="warning" showIcon message={`There are ${settings.captureFailures} diagnostics could not be saved completely; check storage capacity and database status.`} />}

    <Card className="diagnostics-page__access" size="small">
      <Collapse ghost activeKey={accessExpanded ? ['authorization'] : []} onChange={(keys) => setAccessExpanded(keys.includes('authorization'))} items={[{
        key: 'authorization',
        label: <Space wrap><strong>Official allowlist application</strong><Tag color={approved ? 'success' : 'warning'}>{stateLabels[access.status] || access.status}</Tag>{approved && <Text type="secondary">Approved; no need to apply again</Text>}</Space>,
        extra: <Button size="small" icon={<ReloadOutlined />} loading={accessLoading} disabled={accessLoading || !!busy} onClick={(event) => { event.stopPropagation(); void refreshAccess(); }}>Refresh status</Button>,
        children: <div className="diagnostics-page__access-body">
          <Space wrap><Text>Actual server egress IP: {access.observedIp || 'Not yet identified'}</Text>{access.applicationId && <Text>Application no.: <Text copyable>{access.applicationId}</Text></Text>}{access.queryCredentialSaved && <Text type="secondary">Query credential saved securely</Text>}</Space>
          {access.reason && <Alert type="warning" showIcon message={access.reason} />}
          {settings.metadataError && <Alert type="warning" showIcon message={settings.metadataError} />}
          {!approved && <><Paragraph type="secondary">The official team reviews by the server’s actual egress IP. Once authorized you can view errors, verify connections and send reports.</Paragraph>
            {access.canApply && <Form form={applicationForm} layout="vertical" disabled={!manage || accessLoading || !!busy} onFinish={(values) => void action('apply', async () => { const result = await diagnostics.apply(values); setAccess(result); message.success('Application submitted; awaiting official review'); await refreshAccess(); })}>
              <Row gutter={16}><Col xs={24} md={12}><Form.Item name="platformName" label="Platform name" rules={[{ required: true, whitespace: true, message: 'Enter the platform name' }]}><Input maxLength={100} /></Form.Item></Col>
                <Col xs={24} md={12}><Form.Item name="contact" label="Contact" rules={[{ required: true, whitespace: true, message: 'Enter contact information' }]}><Input maxLength={250} /></Form.Item></Col></Row>
              <Form.Item name="description" label="Application note" rules={[{ required: true, whitespace: true, message: 'Briefly describe the purpose' }]}><Input.TextArea rows={2} maxLength={2000} showCount /></Form.Item>
              <Button htmlType="submit" type="primary" loading={busy === 'apply'} disabled={!manage || !!busy}>{['rejected', 'revoked', 'expired'].includes(access.status) ? 'Reapply for authorization' : 'Submit allowlist application'}</Button>
            </Form>}</>}
        </div>,
      }]} />
    </Card>

    {approved && enabled && supportIpNotice}

    {!approved ? <Card><Alert type="warning" showIcon message="Diagnostics awaiting authorization" description={accessLoading ? 'Verifying authorization status of the current server.' : 'Once the current server egress IP is authorized, you can view error records and send data.'} /></Card>
      : !enabled ? <Card><Alert type="info" showIcon message="Error collection is off" description="Turn on the collection switch above to view error records and send reports." /></Card>
      : <Card className="diagnostics-page__events" title={<Space><FileTextOutlined /><span>Recent  {retentionLabel(settings.retentionDays)} errors</span><Text type="secondary">Total  {total}  items</Text></Space>}
          extra={<Button icon={<ReloadOutlined />} disabled={!approved || !!busy} onClick={() => void action('events', loadRows)}>Refresh</Button>}>
          <Table<DiagnosticEvent> rowKey="eventId" size="middle" dataSource={rows} scroll={{ x: 880 }}
            pagination={{ current: page, total, pageSize: 20, showSizeChanger: false, onChange: (next) => {
              requestEpoch.current += 1;
              diagnosticRequests.current.forEach((controller) => controller.abort());
              diagnosticRequests.current.clear();
              pollRunRef.current = 0;
              setRows([]); setPage(next);
            } }}
            locale={{ emptyText: <Empty description={`Recent ${retentionLabel(settings.retentionDays)} no error records`} /> }} columns={[
              { title: 'Request time', dataIndex: 'requestTime', width: 190, render: (value: string) => <time dateTime={value}>{localTime(value)}</time> },
              { title: 'Request code', dataIndex: 'requestId', ellipsis: true, render: (value: string) => <Text copyable ellipsis={{ tooltip: value }}>{value || '—'}</Text> },
              { title: 'Send status', dataIndex: 'reportId', width: 150, render: (_: unknown, row: DiagnosticEvent) => deliveryTag(row) },
              { title: 'Official handling progress', dataIndex: 'handlingStatus', width: 160, render: (_: unknown, row: DiagnosticEvent) => handlingTag(row) },
              { title: 'Actions', key: 'actions', width: 190, render: (_: unknown, row: DiagnosticEvent) => <Space><Button type="link" disabled={!!busy} onClick={() => void action('detail', async () => { if (!authorizedRef.current) return; const epoch = requestEpoch.current; const controller = new AbortController(); diagnosticRequests.current.add(controller); try { const result = await diagnostics.detail(row.eventId, controller.signal); if (authorizedRef.current && epoch === requestEpoch.current) { setDetail(result); setDetailRow(row); setDetailOpen(true); } } finally { diagnosticRequests.current.delete(controller); } })}>View details</Button>
                {(!row.reportId || ['failed', 'unknown'].includes(row.deliveryStatus || '')) && <Button type="link" disabled={!canSend || !!busy || !!sendRow} onClick={() => { supportForm.resetFields(); setVerification(undefined); verificationStartedAt.current = 0; setConsent(false); setSendRow(row); }}>{row.reportId ? 'Resubmit' : 'Submit'}</Button>}</Space> },
            ]} />
          <Text type="secondary">Each error is submitted separately; optional data is sent only with that report. Report status and official progress update in the list.</Text>
        </Card>}

    <Drawer title="Error details" width="min(840px, 96vw)" open={detailOpen} onClose={() => setDetailOpen(false)} destroyOnClose>
      {detailRow && <Descriptions size="small" column={1} bordered items={[
        { key: 'time', label: 'Request time', children: localTime(detailRow.requestTime) },
        { key: 'id', label: 'Request code', children: <Text copyable>{detailRow.requestId}</Text> },
        { key: 'status', label: 'Send status', children: <Space>{deliveryTag(detailRow)}{detailRow.deliveryMessage && <Text type="secondary">{detailRow.deliveryMessage}</Text>}</Space> },
        { key: 'handling', label: 'Official handling progress', children: <Space wrap>{handlingTag(detailRow)}{detailRow.handlingUpdatedAt && <Text type="secondary">Updated at  {localTime(detailRow.handlingUpdatedAt)}</Text>}</Space> },
        ...(detailRow.handlingNote ? [{ key: 'handlingNote', label: 'Official handling notes', children: detailRow.handlingNote }] : []),
      ]} />}
      <Title level={5} style={{ marginTop: 24 }}>Diagnostic content</Title>
      <pre className="diagnostics-page__json">{detail ? JSON.stringify(detail, null, 2) : ''}</pre>
    </Drawer>

    <Modal className="diagnostics-page__send" title={sendRow?.reportId ? 'Resubmit original report' : 'Submit error report'} width="min(720px, 96vw)"
      open={!!sendRow && approved && enabled} closable={false} maskClosable={false} keyboard={false} onCancel={() => {}} destroyOnClose
      styles={{ body: { maxHeight: 'calc(100vh - 230px)', overflowY: 'auto' } }}
      footer={<Space wrap><Button disabled={!!busy} onClick={closeSend}>Cancel</Button><Button type="primary" icon={<SendOutlined />} loading={busy === 'send'} disabled={!sendRow || !canSend || !!busy} onClick={() => void submit()}>{sendRow?.reportId ? 'Confirm resubmission' : 'Confirm submission'}</Button></Space>}>
      <Descriptions size="small" column={1} items={[{ key: 'requestId', label: 'This request', children: <Text copyable>{sendRow?.requestId || '—'}</Text> }]} />
      {sendRow?.reportId ? <Alert type="warning" showIcon message="Retry original report" description="The official team may already have received this report. Resubmitting reuses the diagnostics and data of the first submission and only reconfirms the send result; data cannot be changed here." /> : <>
      <Alert type="info" showIcon message="Optional data is submitted only with this error" description={`All supplementary data may be left empty. Local errors and submitted diagnostics are each kept for ${retentionLabel(settings.retentionDays)}, then cleaned up automatically. The system prepares encryption keys automatically when sending.`} />
      <Form form={supportForm} layout="vertical" className="diagnostics-page__support-form" disabled={!enabled || verifying}
        onValuesChange={(changed) => { if (['host', 'port', 'username', 'password'].some((field) => field in changed)) setVerification(undefined); }}>
        <Collapse defaultActiveKey={['notes']} items={[
          { key: 'notes', label: <Space><FileTextOutlined />Problem description</Space>, children: <Form.Item name="supportDescription" label="Additional notes (optional)" extra="Describe reproduction steps, impact or expected result."><Input.TextArea rows={4} maxLength={4000} showCount /></Form.Item> },
          { key: 'accounts', label: <Space><SettingOutlined />Test and admin accounts <Text type="secondary">Optional</Text></Space>, children: <>
            <Text strong>Test account</Text><Row gutter={16}><Col xs={24} sm={12}><Form.Item name="testAccount" label="Account"><Input autoComplete="off" /></Form.Item></Col><Col xs={24} sm={12}><Form.Item name="testPassword" label="Password"><Input.Password autoComplete="new-password" /></Form.Item></Col></Row>
            <Text strong>Admin account</Text><Row gutter={16}><Col xs={24} sm={12}><Form.Item name="adminAccount" label="Account"><Input autoComplete="off" /></Form.Item></Col><Col xs={24} sm={12}><Form.Item name="adminPassword" label="Password"><Input.Password autoComplete="new-password" /></Form.Item></Col></Row>
            <Text type="secondary">If filled, account details appear in the official report details.</Text>
          </> },
          { key: 'server', label: <Space><SettingOutlined />Read-only server troubleshooting <Text type="secondary">Optional; requires separate authorization</Text></Space>, children: <>
            {supportIpNotice}
            <Paragraph type="secondary" style={{ marginTop: 12 }}>Logs and diagnostics are read only within this authorization; business data is not modified, nothing is installed, services are not restarted and no paid model calls run. Connection and authentication may create system audit records.</Paragraph>
            <Row gutter={16}><Col xs={24} sm={12}><Form.Item name="host" label="Server public address"><Input autoComplete="off" /></Form.Item></Col><Col xs={24} sm={12}><Form.Item name="port" label="SSH port" initialValue={22}><InputNumber min={1} max={65535} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={24} sm={12}><Form.Item name="username" label="Server account"><Input autoComplete="off" /></Form.Item></Col><Col xs={24} sm={12}><Form.Item name="password" label="Server password"><Input.Password autoComplete="new-password" /></Form.Item></Col></Row>
            <div className="diagnostics-page__verify"><Text type="secondary">After entering server details and consenting, click the button below to verify; a successful verification is attached to this report automatically. The result is usable for this submission only within 15 minutes; data retention time is not the verification validity. To send logs only, clear the server details and withdraw consent.</Text>
              <Checkbox checked={consent} disabled={verifying} onChange={(event) => { setConsent(event.target.checked); if (!event.target.checked) setVerification(undefined); }}>I consent to this connection verification and read-only troubleshooting</Checkbox>
              <Space wrap><Button disabled={!approved || !consent || !manage || !!busy || verifying || ['verified', 'timeout', 'unknown'].includes(verification?.status || '')} loading={busy === 'verify'} onClick={() => void action('verify', async () => { if (!authorizedRef.current) return; const values = supportForm.getFieldsValue(true); if (!values.host || !values.username || !values.password) { message.warning('Enter server address, account and password, then verify'); return; } verificationStartedAt.current = Date.now(); setVerification(undefined); try { const result = await diagnostics.verify({ server: { host: values.host, port: values.port, username: values.username, password: values.password }, consent }); if (authorizedRef.current) setVerification(result); } catch { if (authorizedRef.current) setVerification({ status: 'unknown', message: 'The verification request result cannot be confirmed yet. Refresh the current result.' }); throw new Error('verification request result unknown'); } })}>Verify server connection</Button>
                {verification && ['timeout', 'unknown'].includes(verification.status) && <Button loading={busy === 'verification-status'} disabled={!!busy} onClick={() => void action('verification-status', async () => { try { const result = await diagnostics.verification(); if (!authorizedRef.current) return; if (processingStatuses.includes(result.status)) verificationStartedAt.current = Date.now(); setVerification(result); } catch { if (authorizedRef.current) setVerification({ status: 'unknown', message: 'Cannot query the current verification result yet. Refresh later.' }); } })}>Refresh verification result</Button>}
                {verification && <Tag color={verification.status === 'verified' ? 'success' : ['failed', 'expired', 'revoked'].includes(verification.status) ? 'error' : ['timeout', 'unknown'].includes(verification.status) ? 'warning' : 'processing'}>{verificationLabels[verification.status] || 'Result to be confirmed'}</Tag>}</Space>
              {busy === 'verify' && <Alert type="info" showIcon message="Starting connection verification" description="Request submitted; waiting for the official side to confirm acceptance." />}
              {verification && processingStatuses.includes(verification.status) && <Alert type="info" showIcon message={verificationLabels[verification.status]} description="Waiting for official connection and authentication result, up to 60 seconds. Closing the dialog stops the query." />}
              {verification && ['failed', 'expired', 'revoked', 'timeout', 'unknown'].includes(verification.status) && <Alert type={['timeout', 'unknown'].includes(verification.status) ? 'warning' : 'error'} showIcon message={verificationLabels[verification.status]} description={<>{verificationReason(verification)} To send logs only, clear the server details and withdraw consent.</>} />}
              {includeServer && <Alert type="success" showIcon message="Verified. Server details (including connection password) will be attached on submit" description="To submit logs only, clear the server details and withdraw consent." />}
              <Button size="small" disabled={verifying} onClick={() => { supportForm.setFieldsValue({ host: undefined, port: 22, username: undefined, password: undefined }); setConsent(false); setVerification(undefined); verificationStartedAt.current = 0; }}>Clear server details, submit logs only</Button>
            </div>
          </> },
        ]} />
      </Form>
      <Paragraph type="secondary" style={{ marginTop: 16 }}>Diagnostic logs and the data you chose to fill in are submitted with this report. It is sent asynchronously in the background; no need to click again.</Paragraph>
      </>}
    </Modal>
  </div>;
}
