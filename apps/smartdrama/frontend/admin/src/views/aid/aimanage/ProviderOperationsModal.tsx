import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, DatePicker, Descriptions, Input, Modal, Select, Space, Spin, Table, Tabs, Tag, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { getProviderBalance, listProviderUpstreamTasks } from '@/api/aid/aimanage';
import type { Provider, ProviderOperationCapabilities } from './types';
import ProviderBalanceSummary, { balanceNumber, type ProviderBalanceData } from './ProviderBalanceSummary';
import {
  buildProviderTaskSearchOptions,
  buildProviderTaskPayload,
  ProviderOperationRequestGate,
  resolveProviderTaskSearchType,
  type ProviderOperationRequestScope,
  type ProviderTaskQuerySnapshot
} from './providerOperations';

interface Props {
  open: boolean;
  provider: Provider | null;
  capabilities: ProviderOperationCapabilities;
  initialTab: 'balance' | 'tasks';
  onClose: () => void;
}

const statusColor: Record<string, string> = {
  submitted: 'default', processing: 'processing', succeeded: 'success', failed: 'error',
  queued: 'default', running: 'processing', cancelled: 'default'
};
const statusLabel: Record<string, string> = {
  submitted: 'Submitted', queued: 'Queued', processing: 'Processing', running: 'Running', succeeded: 'Succeeded', failed: 'Failed', cancelled: 'Cancelled'
};

export default function ProviderOperationsModal({ open, provider, capabilities, initialTab, onClose }: Props) {
  const [tab, setTab] = useState<'balance' | 'tasks'>(initialTab);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [taskLoading, setTaskLoading] = useState(false);
  const [balanceError, setBalanceError] = useState('');
  const [taskError, setTaskError] = useState('');
  const [balance, setBalance] = useState<ProviderBalanceData | null>(null);
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(30, 'day'), dayjs()]);
  const [packName, setPackName] = useState('');
  const [tasks, setTasks] = useState<any[]>([]);
  const [statusScope, setStatusScope] = useState<'running' | 'all'>('all');
  const [productType, setProductType] = useState('video');
  const [searchType, setSearchType] = useState('task_ids');
  const [searchValue, setSearchValue] = useState('');
  const [nextCursor, setNextCursor] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const taskSearchOptions = useMemo(
    () => buildProviderTaskSearchOptions(capabilities.taskSearchTypes),
    [capabilities.taskSearchTypes]
  );
  const requestGateRef = useRef(new ProviderOperationRequestGate());
  const balanceGateRef = useRef(new ProviderOperationRequestGate());
  const tasksLoadedRef = useRef(false);
  const resourcePackages = capabilities.balanceKind === 'resourcePackages' || provider?.providerCode?.toLowerCase() === 'kling';
  const taskQueryRef = useRef<ProviderTaskQuerySnapshot | null>(null);
  const pendingTaskQueryRef = useRef<ProviderTaskQuerySnapshot | null>(null);
  const providerId = provider?.id ?? null;
  const requestScopeRef = useRef<ProviderOperationRequestScope>({ open, providerId });
  if (requestScopeRef.current.open !== open || requestScopeRef.current.providerId !== providerId) {
    requestScopeRef.current = { open, providerId };
    requestGateRef.current.invalidate();
    balanceGateRef.current.invalidate();
    pendingTaskQueryRef.current = null;
  }

  useEffect(() => () => { requestGateRef.current.invalidate(); balanceGateRef.current.invalidate(); }, []);

  useEffect(() => {
    setSearchType((current) => resolveProviderTaskSearchType(current, taskSearchOptions));
  }, [providerId, taskSearchOptions]);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setBalance(null);
    setBalanceError('');
    setTaskError('');
    setBalanceLoading(false);
    setTaskLoading(false);
    setTasks([]);
    setCursorStack([]);
    setNextCursor('');
    setHasMore(false);
    taskQueryRef.current = null;
    tasksLoadedRef.current = false;
    setStatusScope('all');
    setProductType('video');
    setSearchValue('');
    if (initialTab === 'balance') void loadBalance();
    else void loadTasks('', true, [], false, true);
    // 弹窗每次打开以最新供应商为准。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, provider?.id, initialTab]);

  const loadBalance = async (force = false) => {
    if (!provider) return;
    const token = balanceGateRef.current.begin(provider.id);
    setBalanceLoading(true);
    setBalanceError('');
    try {
      const res: any = await getProviderBalance(provider.id, resourcePackages ? {
        startTime: range[0].valueOf(), endTime: range[1].valueOf(),
        resourcePackName: packName || undefined
      } : {}, force);
      if (!balanceGateRef.current.isCurrent(token, requestScopeRef.current)) return;
      setBalance(res.data || {});
    } catch (e: any) {
      if (balanceGateRef.current.isCurrent(token, requestScopeRef.current)) {
        setBalanceError(e?.message || 'Balance query failed. Check the provider credentials and retry');
      }
    } finally {
      if (balanceGateRef.current.isCurrent(token, requestScopeRef.current)) setBalanceLoading(false);
    }
  };

  const loadTasks = async (cursor: string, resetQuery = false, targetStack = cursorStack, force = false, initial = false) => {
    if (!provider) return;
    let snapshot = taskQueryRef.current;
    if (resetQuery || !taskQueryRef.current) {
      const supportedSearchType = resolveProviderTaskSearchType(searchType, taskSearchOptions);
      const exactSearch = !initial && supportedSearchType ? searchValue.trim() : '';
      const endTime = Math.floor(Date.now() / 1000) * 1000;
      snapshot = {
        startTime: endTime - (capabilities.recentDays || 30) * 86400000,
        endTime,
        limit: 100,
        status: !initial && statusScope === 'running'
          ? (capabilities.taskStatuses || ['submitted', 'processing']).filter((value) => ['submitted', 'processing', 'queued', 'running'].includes(value)).join(',') : undefined,
        productType: initial ? 'video' : productType || undefined,
        searchType: supportedSearchType || undefined,
        searchValue: exactSearch || undefined
      };
      const pending = pendingTaskQueryRef.current;
      if (pending && JSON.stringify({ ...pending, startTime: 0, endTime: 0 })
          === JSON.stringify({ ...snapshot, startTime: 0, endTime: 0 })) snapshot = pending;
    }
    if (!snapshot) return;
    pendingTaskQueryRef.current = snapshot;
    const token = requestGateRef.current.begin(provider.id);
    setTaskLoading(true);
    setTaskError('');
    try {
      const exactSearch = snapshot.searchValue || '';
      const payload = buildProviderTaskPayload({
        cursor,
        exactSearch,
        searchType: snapshot.searchType || '',
        snapshot
      });
      const res: any = await listProviderUpstreamTasks(provider.id, payload, force);
      if (!requestGateRef.current.isCurrent(token, requestScopeRef.current)) return;
      const data = res.data || {};
      taskQueryRef.current = snapshot;
      setTasks(Array.isArray(data.result) ? data.result : []);
      tasksLoadedRef.current = true;
      setCursorStack(targetStack);
      const pageHasMore = Boolean(data.hasMore);
      setHasMore(pageHasMore);
      setNextCursor(pageHasMore && data.nextCursor ? data.nextCursor : '');
    } catch (e: any) {
      if (requestGateRef.current.isCurrent(token, requestScopeRef.current)) {
        setTaskError(e?.message || 'Upstream task query failed. Please retry');
      }
    } finally {
      if (requestGateRef.current.isCurrent(token, requestScopeRef.current)) {
        pendingTaskQueryRef.current = null;
        setTaskLoading(false);
      }
    }
  };

  const balanceRows = useMemo(() => {
    const rows = balance?.resource_pack_subscribe_infos;
    return Array.isArray(rows) ? rows : [];
  }, [balance]);

  const taskColumns = [
    { title: 'Task ID', dataIndex: 'id', width: 210, ellipsis: true },
    { title: 'External ID', dataIndex: 'external_id', width: 160, ellipsis: true },
    { title: 'Status', dataIndex: 'status', width: 100, render: (v: string) => <Tag color={statusColor[v] || 'default'}>{statusLabel[v] || v || '-'}</Tag> },
    { title: 'Created at', dataIndex: 'create_time', width: 170, render: (v: number) => v ? dayjs(v).format('YYYY-MM-DD HH:mm:ss') : '-' },
    { title: 'Updated at', dataIndex: 'update_time', width: 170, render: (v: number) => v ? dayjs(v).format('YYYY-MM-DD HH:mm:ss') : '-' },
    { title: 'Messages', dataIndex: 'message', ellipsis: true }
  ];

  const tabs: any[] = [];
  if (capabilities.balance) tabs.push({
    key: 'balance', label: resourcePackages ? 'Resource pack balance' : capabilities.balanceKind === 'characters' ? 'Character quota' : 'Account quota', children: (
      <>
        <Alert type="info" showIcon message={capabilities.balanceDelayNotice || balance?.delayNotice || 'Upstream balance statistics may be delayed'} style={{ marginBottom: 12 }} />
        {balanceError && <Alert role="alert" type="error" showIcon message={balanceError} description={balance ? 'The previous result is kept below and is not the latest balance.' : 'No valid balance obtained; a failed query is not treated as zero balance.'} style={{ marginBottom: 12 }} />}
        <Space wrap style={{ marginBottom: 12 }}>
          {resourcePackages && <>
          <DatePicker.RangePicker value={range} onChange={(v) => v?.[0] && v?.[1] && setRange([v[0], v[1]])} />
          <Input allowClear placeholder="Resource pack name (exact)" value={packName} onChange={(e) => setPackName(e.target.value)} style={{ width: 220 }} />
          </>}
          <Button type="primary" loading={balanceLoading} onClick={() => void loadBalance(true)}>Refresh account</Button>
          {balance?.queriedAt && <Typography.Text type="secondary">Queried at: {dayjs(balance.queriedAt).format('YYYY-MM-DD HH:mm:ss')}</Typography.Text>}
        </Space>
        {resourcePackages ? <Table rowKey={(r) => r.resource_pack_id} loading={balanceLoading} dataSource={balanceRows} pagination={false} size="small" scroll={{ x: 900 }}
          locale={{ emptyText: balanceError ? 'No valid resource pack data obtained' : 'No resource packs returned for this time range; widen the range and retry. This does not mean the balance is zero.' }} columns={[
          { title: 'Resource pack', dataIndex: 'resource_pack_name', width: 220 },
          { title: 'Type', dataIndex: 'resource_pack_type', width: 150, render: (v: string) => ({ decreasing_total: 'Total decreasing', constant_period: 'Periodic constant' }[v] || v) },
          { title: 'Total', dataIndex: 'total_quantity', width: 100, render: balanceNumber },
          { title: 'Remaining', dataIndex: 'remaining_quantity', width: 100, render: balanceNumber },
          { title: 'Status', dataIndex: 'status', width: 100, render: (v: string) => ({ online: 'Active', toBeOnline: 'Pending', expired: 'Expired', runOut: 'Used up' }[v] || v) },
          { title: 'Effective time', dataIndex: 'effective_time', width: 170, render: (v: number) => v ? dayjs(v).format('YYYY-MM-DD HH:mm:ss') : '-' },
          { title: 'Expiry time', dataIndex: 'invalid_time', width: 170, render: (v: number) => v ? dayjs(v).format('YYYY-MM-DD HH:mm:ss') : '-' }
        ]} /> : <Spin spinning={balanceLoading}><ProviderBalanceSummary data={balance} /></Spin>}
      </>
    )
  });
  if (capabilities.upstreamTasks) tabs.push({
    key: 'tasks', label: 'Upstream tasks', children: (
      <>
        <Alert type="info" showIcon message={capabilities.recentDays
          ? `The vendor only provides video tasks of the last ${capabilities.recentDays} days, not earlier history.`
          : 'Queries upstream tasks of the last 30 days; all statuses by default, or search exactly by task ID.'} style={{ marginBottom: 12 }} />
        {taskError && <Alert role="alert" type="error" showIcon message={taskError} description="This query failed; any data below is from the last successful query." style={{ marginBottom: 12 }} />}
        <Space wrap style={{ marginBottom: 12 }}>
          <Select value={statusScope} onChange={setStatusScope} options={[{ value: 'running', label: 'Running' }, { value: 'all', label: 'All' }]} style={{ width: 110 }} />
          <Select allowClear value={productType || undefined} onChange={(v) => setProductType(v || '')} placeholder="Function type" style={{ width: 120 }} options={(capabilities.productTypes || []).map((v) => ({ value: v, label: v }))} />
          <Select value={searchType || undefined} onChange={setSearchType} disabled={!taskSearchOptions.length}
            style={{ width: 155 }} options={taskSearchOptions} />
          <Input allowClear value={searchValue} onChange={(e) => setSearchValue(e.target.value)}
            disabled={!taskSearchOptions.length} placeholder="Exact IDs, comma separated" style={{ width: 260 }} />
          <Button type="primary" loading={taskLoading} onClick={() => void loadTasks('', true, [], true)}>Search</Button>
        </Space>
        <Table rowKey="id" loading={taskLoading} dataSource={tasks} columns={taskColumns} pagination={false} size="small" scroll={{ x: 980 }}
          locale={{ emptyText: taskError ? 'Task query failed. Please retry' : 'No matching tasks in this range. Switch to all statuses or search by task ID.' }} />
        <Space style={{ marginTop: 12 }}>
          <Button disabled={!cursorStack.length || taskLoading} onClick={() => {
            const stack = cursorStack.slice(0, -1); void loadTasks(stack.at(-1) || '', false, stack);
          }}>Previous page</Button>
          <Button disabled={!hasMore || !nextCursor || taskLoading} onClick={() => {
            void loadTasks(nextCursor, false, [...cursorStack, nextCursor]);
          }}>Next page</Button>
          <Typography.Text type="secondary">Page  {cursorStack.length + 1}  · this page  {tasks.length}  items{hasMore && !tasks.length ? '; later pages may contain more matching tasks' : ''}</Typography.Text>
        </Space>
      </>
    )
  });

  return (
    <Modal open={open} title={`${provider?.providerName || ''} · Upstream operations`} onCancel={onClose} footer={null} width={1100} destroyOnClose
      styles={{ body: { maxHeight: '74vh', overflowY: 'auto' } }}>
      <Descriptions size="small" column={2} style={{ marginBottom: 8 }} items={[
        { key: 'code', label: 'Provider code', children: provider?.providerCode || '-' },
        { key: 'base', label: 'Base gateway', children: provider?.baseUrl || '-' }
      ]} />
      <Tabs activeKey={tab} onChange={(key) => {
        setTab(key as 'balance' | 'tasks');
        if (key === 'balance' && !balance && !balanceLoading) void loadBalance();
        if (key === 'tasks' && !tasksLoadedRef.current && !taskLoading) void loadTasks('', true, []);
      }} items={tabs} />
    </Modal>
  );
}
