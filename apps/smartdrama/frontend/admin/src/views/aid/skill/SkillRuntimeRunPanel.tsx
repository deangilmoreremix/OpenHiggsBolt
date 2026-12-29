import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Descriptions, Drawer, Empty, Input, Select, Space, Table, Tag,
  Typography, message } from 'antd';
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { getSkillRuntimeRun, listSkillRuntimeRuns, type SkillId } from '@/api/aid/skill';
import type { RuntimeAgentRun } from '@/api/aid/legacyRuntimePlanAgent';
import { useAuth } from '@/hooks/useAuth';
import StructuredValueEditor from './StructuredValueEditor';
import RuntimeRunMedia from '@/views/aid/runtimeAgent/RuntimeRunMedia';

function displayValue(value: unknown) {
  if (typeof value === 'string') {
    try { JSON.parse(value); return value; } catch { return JSON.stringify(value); }
  }
  return JSON.stringify(value ?? {});
}

function billingStatusTag(value?: string) {
  if (!value) return '--';
  const descriptions: Record<string, string> = {
    INIT: 'Pre-freeze not finished', FROZEN: 'Cost pre-frozen; waiting for task to close',
    SETTLING: 'Settling', REFUNDING: 'Refunding pre-frozen cost',
    SUCCESS: 'Settlement successful', FAILED: 'Pre-freeze failed, or cost refunded after task failure'
  };
  const colors: Record<string, string> = {
    FROZEN: 'gold', SETTLING: 'processing', REFUNDING: 'warning',
    SUCCESS: 'success', FAILED: 'error'
  };
  return <Tag color={colors[value]} title={descriptions[value]}>{value}</Tag>;
}

/** 新通用 Runtime 的 Skill 运行审计，与历史 SkillRun 记录分开。 */
export default function SkillRuntimeRunPanel({ skillId, initialRunId }: {
  skillId?: SkillId;
  initialRunId?: SkillId;
}) {
  const { hasPermi } = useAuth();
  const canQueryRun = hasPermi('aid:skill:run:query');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [rows, setRows] = useState<RuntimeAgentRun[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [userIdInput, setUserIdInput] = useState('');
  const [statusInput, setStatusInput] = useState<string>();
  const [filter, setFilter] = useState<{ userId?: SkillId; status?: string }>({});
  const [detail, setDetail] = useState<RuntimeAgentRun>();
  const [detailLoading, setDetailLoading] = useState<SkillId>();
  const sequence = useRef(0);
  const detailSequence = useRef(0);

  const load = useCallback(async (force = false) => {
    const current = ++sequence.current;
    setLoading(true); setError('');
    try {
      const response = await listSkillRuntimeRuns({ skillId, pageNum: page, pageSize: size,
        ...filter }, { force });
      if (current !== sequence.current) return;
      setRows(response.data || []);
      setTotal(Number(response.total || 0));
    } catch (cause: any) {
      if (current === sequence.current) setError(cause?.message || 'Failed to load general run records');
    } finally { if (current === sequence.current) setLoading(false); }
  }, [filter, page, size, skillId]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    detailSequence.current += 1;
    setDetailLoading(undefined);
    setDetail(undefined);
  }, [skillId]);

  const openDetail = useCallback(async (id: SkillId) => {
    if (!canQueryRun) return;
    const current = ++detailSequence.current;
    setDetailLoading(id);
    try {
      const response = await getSkillRuntimeRun(id);
      if (current === detailSequence.current) setDetail(response.data);
    } catch (cause: any) {
      if (current === detailSequence.current) message.error(cause?.message || 'Failed to load run details');
    } finally {
      if (current === detailSequence.current) setDetailLoading(undefined);
    }
  }, [canQueryRun]);

  useEffect(() => {
    if (initialRunId != null && canQueryRun) void openDetail(initialRunId);
  }, [canQueryRun, initialRunId, openDetail]);

  const closeDetail = () => {
    detailSequence.current += 1;
    setDetailLoading(undefined);
    setDetail(undefined);
  };

  return <>
    <Space wrap style={{ marginBottom: 14 }}>
      <Input aria-label="Paying user ID" placeholder="Paying user ID" inputMode="numeric"
        value={userIdInput} onChange={(event) => setUserIdInput(event.target.value)} />
      <Select aria-label="Run status" allowClear placeholder="All statuses" style={{ minWidth: 140 }}
        value={statusInput} onChange={setStatusInput} options={[
          { value: 'CREATED', label: 'Created' }, { value: 'RUNNING', label: 'Running' },
          { value: 'WAITING_INPUT', label: 'Waiting for input' }, { value: 'SUCCEEDED', label: 'Succeeded' },
          { value: 'FAILED', label: 'Failed' }, { value: 'CANCELED', label: 'Cancelled' }
        ]} />
      <Button icon={<SearchOutlined />} onClick={() => {
        if (userIdInput && !/^[1-9][0-9]*$/.test(userIdInput)) {
          message.error('Paying user ID must be a positive integer string'); return;
        }
        setPage(1); setFilter({ userId: userIdInput || undefined, status: statusInput });
      }}>Search</Button>
      <Button icon={<ReloadOutlined />} loading={loading} onClick={() => load(true)}>Refresh</Button>
    </Space>
    {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 12 }} />}
    <Table rowKey="id" dataSource={rows} loading={loading} scroll={{ x: 960 }}
      locale={{ emptyText: <Empty description="No general Runtime run records" /> }}
      pagination={{ current: page, pageSize: size, total, showSizeChanger: true,
        onChange: (nextPage, nextSize) => { setPage(nextPage); setSize(nextSize); } }}
      columns={[
        { title: 'Run ID', dataIndex: 'id', width: 100 },
        { title: 'Paying user ID', dataIndex: 'userId', width: 115 },
        { title: 'Draft/version ID', dataIndex: 'versionId', width: 120 },
        { title: 'Model', dataIndex: 'modelCode', width: 180, render: (value?: string) => value || '--' },
        { title: 'Output type', dataIndex: 'outputKind', width: 95 },
        { title: 'Status', dataIndex: 'status', width: 110,
          render: (value?: string) => <Tag>{value || '--'}</Tag> },
        { title: 'Error', dataIndex: 'errorMessage', ellipsis: true,
          render: (value?: string) => value || '--' },
        { title: 'Created at', dataIndex: 'createTime', width: 170 },
        { title: 'Actions', width: 90, fixed: 'right', render: (_: unknown, row: RuntimeAgentRun) =>
          canQueryRun && <Button type="link" loading={String(detailLoading) === String(row.id)}
            onClick={() => openDetail(row.id)}>Details</Button> }
      ]} />
    <Drawer open={!!detail} title={detail ? `General Run #${detail.id}` : 'Run details'}
      width="min(920px, 100vw)" onClose={closeDetail}>
      {detail && <>
        <Descriptions bordered size="small" column={1} items={[
          { key: 'payer', label: 'Paying user ID', children: detail.userId },
          { key: 'version', label: 'Draft/version ID', children: detail.versionId },
          { key: 'status', label: 'Status', children: detail.status },
          { key: 'stage', label: 'Stage', children: detail.stage || '--' },
          { key: 'task', label: 'Media task ID', children: detail.mediaTaskId || '--' },
          { key: 'billing', label: 'Run billing status', children: billingStatusTag(detail.billingStatus) },
          { key: 'cost', label: 'Actual run cost', children: detail.actualCost ?? '--' },
          { key: 'error', label: 'Error', children: detail.errorMessage || '--' },
          { key: 'errorReason', label: 'Error reason', children: detail.errorDetails?.reason || '--' },
          { key: 'allowedValues', label: 'Options', children: detail.errorDetails?.allowedValues?.join(', ') || '--' }
        ]} />
        <RuntimeRunMedia run={detail} />
        <Typography.Title level={5} style={{ marginTop: 22 }}>Execution steps</Typography.Title>
        <Table size="small" rowKey={(row, index) => `${row.stepKey}-${index}`}
          dataSource={detail.steps || []} pagination={false} scroll={{ x: 980 }} columns={[
            { title: 'Step', dataIndex: 'stepKey' }, { title: 'Method', dataIndex: 'stepKind' },
            { title: 'Status', dataIndex: 'status' }, { title: 'Tool', dataIndex: 'toolCode' },
            { title: 'Skill version', dataIndex: 'skillVersionId' },
            { title: 'Media tasks', dataIndex: 'mediaTaskId' },
            { title: 'Billing status', dataIndex: 'billingStatus',
              render: (value?: string) => billingStatusTag(value) },
            { title: 'Actual cost', dataIndex: 'actualCost',
              render: (value?: string | number) => value ?? '--' },
            { title: 'Error', dataIndex: 'errorMessage' }
          ]} />
        <Typography.Title level={5} style={{ marginTop: 22 }}>Input</Typography.Title>
        {detail.inputPreview !== undefined ? <StructuredValueEditor disabled value={displayValue(detail.inputPreview)} />
          : <Empty description="Server provided no input preview" />}
        <Typography.Title level={5} style={{ marginTop: 22 }}>Output</Typography.Title>
        {detail.resultPreview !== undefined ? <StructuredValueEditor disabled value={displayValue(detail.resultPreview)} />
          : <Empty description="No output yet" />}
      </>}
    </Drawer>
  </>;
}
