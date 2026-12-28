import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Space,
  Table,
  Tabs,
  Tag,
  message
} from 'antd';
import { DisconnectOutlined, ReloadOutlined } from '@ant-design/icons';
import Auth from '@/components/Auth';
import PageHeader from '@/components/PageHeader';
import Pagination from '@/components/Pagination';
import {
  listCanvasLocks,
  listCanvasSessions,
  terminateCanvasSession,
  type CanvasLockRow,
  type CanvasSessionRow
} from '@/api/canvas';
import { displayText, displayTime, readPage } from '../common';
import Identifier from '../Identifier';
import StatusTag from '../StatusTag';
import '../style.less';

type TabKey = 'sessions' | 'locks';

export default function CanvasSessionPage() {
  const [searchForm] = Form.useForm();
  const [terminateForm] = Form.useForm();
  const [activeTab, setActiveTab] = useState<TabKey>('sessions');
  const [query, setQuery] = useState<Record<string, unknown>>({ pageNum: 1, pageSize: 20 });
  const [sessions, setSessions] = useState<CanvasSessionRow[]>([]);
  const [locks, setLocks] = useState<CanvasLockRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [terminateTarget, setTerminateTarget] = useState<CanvasSessionRow | null>(null);
  const loadSequence = useRef(0);
  const submittingRef = useRef(false);

  const load = useCallback(async (force = false) => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    try {
      const response = activeTab === 'sessions'
        ? await listCanvasSessions(query, force)
        : await listCanvasLocks(query, force);
      if (activeTab === 'sessions') {
        const page = readPage<CanvasSessionRow>(response);
        if (sequence !== loadSequence.current) return;
        setSessions(page.rows);
        setTotal(page.total);
      } else {
        const page = readPage<CanvasLockRow>(response);
        if (sequence !== loadSequence.current) return;
        setLocks(page.rows);
        setTotal(page.total);
      }
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, [activeTab, query]);

  useEffect(() => {
    load();
  }, [load]);

  const submitTerminate = async () => {
    if (!terminateTarget) return;
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const values = await terminateForm.validateFields();
      await terminateCanvasSession({ sessionId: terminateTarget.sessionId, reason: values.reason });
      message.success('Collaboration session terminated');
      setTerminateTarget(null);
      terminateForm.resetFields();
      await load(true);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const sessionColumns = [
    { title: 'Session ID', dataIndex: 'sessionId', width: 220, render: (value: unknown) => <Identifier value={value} /> },
    {
      title: 'Projects', dataIndex: 'projectName', width: 180,
      render: (value: unknown, row: CanvasSessionRow) => (
        <div><div>{displayText(value)}</div><Identifier value={row.projectId} /></div>
      )
    },
    {
      title: 'User', dataIndex: 'userName', width: 160,
      render: (value: unknown, row: CanvasSessionRow) => (
        <div><div>{displayText(value)}</div><Identifier value={row.userId} /></div>
      )
    },
    { title: 'Workspace ID', dataIndex: 'workspaceId', width: 140, render: (value: unknown) => <Identifier value={value} /> },
    { title: 'Client IP', dataIndex: 'clientIp', width: 140, render: displayText },
    { title: 'Status', dataIndex: 'status', width: 100, render: (value: unknown) => <StatusTag status={value} /> },
    { title: 'Connected at', dataIndex: 'connectedAt', width: 170, render: displayTime },
    { title: 'Last heartbeat', dataIndex: 'lastHeartbeatAt', width: 170, render: displayTime },
    {
      title: 'Actions', key: 'actions', fixed: 'right' as const, width: 110,
      render: (_: unknown, row: CanvasSessionRow) => (
        <Auth permission="aid:canvas:session:terminate">
          <Button
            type="link"
            danger
            size="small"
            icon={<DisconnectOutlined />}
            disabled={String(row.status).toUpperCase() !== 'ONLINE'}
            onClick={() => {
              terminateForm.resetFields();
              setTerminateTarget(row);
            }}
          >
            Terminate session
          </Button>
        </Auth>
      )
    }
  ];

  const lockColumns = [
    {
      title: 'Projects', dataIndex: 'projectName', width: 180,
      render: (value: unknown, row: CanvasLockRow) => (
        <div><div>{displayText(value)}</div><Identifier value={row.projectId} /></div>
      )
    },
    { title: 'Workspace ID', dataIndex: 'workspaceId', width: 140, render: (value: unknown) => <Identifier value={value} /> },
    { title: 'Object ID', dataIndex: 'objectId', width: 200, render: (value: unknown) => <Identifier value={value} /> },
    {
      title: 'Occupancy type', dataIndex: 'lockType', width: 110,
      render: (value: CanvasLockRow['lockType']) => (
        <Tag color={value === 'TASK' ? 'purple' : 'blue'}>{value === 'TASK' ? 'Generation task' : 'Edit lease'}</Tag>
      )
    },
    {
      title: 'Holding user', dataIndex: 'userName', width: 160,
      render: (value: unknown, row: CanvasLockRow) => (
        <div><div>{displayText(value)}</div><Identifier value={row.userId} /></div>
      )
    },
    { title: 'Session ID', dataIndex: 'sessionId', width: 220, render: (value: unknown) => <Identifier value={value} /> },
    { title: 'Task ID', dataIndex: 'taskId', width: 150, render: (value: unknown) => <Identifier value={value} /> },
    { title: 'Acquired at', dataIndex: 'acquiredAt', width: 170, render: displayTime },
    { title: 'Lease expiry', dataIndex: 'expireAt', width: 170, render: displayTime }
  ];

  const table = activeTab === 'sessions' ? (
    <Table
      rowKey="sessionId"
      loading={loading}
      dataSource={sessions}
      columns={sessionColumns as any}
      pagination={false}
      scroll={{ x: 'max-content' }}
    />
  ) : (
    <Table
      rowKey={(row) => `${row.workspaceId}:${row.objectId}:${row.lockType}`}
      loading={loading}
      dataSource={locks}
      columns={lockColumns as any}
      pagination={false}
      scroll={{ x: 'max-content' }}
    />
  );

  return (
    <div className="canvas-admin-page">
      <PageHeader
        title="Free canvas collaboration sessions"
        desc="View online connections and node occupancy; terminating a session only releases its normal edit leases"
      />
      <Alert
        className="canvas-readonly-alert"
        type="warning"
        showIcon
        message="Generation task occupancy is managed by the authoritative task final state; the admin cannot force-unlock tasks."
      />
      <Card bordered={false} className="page-card">
        <Form
          form={searchForm}
          layout="inline"
          onFinish={(values) => setQuery((current) => ({ ...current, ...values, pageNum: 1 }))}
        >
          <Form.Item name="projectId" label="Project ID"><Input allowClear placeholder="Enter the project ID" /></Form.Item>
          <Form.Item name="userId" label="User ID"><Input allowClear placeholder="Enter a user ID" /></Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" htmlType="submit">Search</Button>
              <Button onClick={() => { searchForm.resetFields(); setQuery({ pageNum: 1, pageSize: query.pageSize }); }}>Reset</Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>
      <Card bordered={false} className="page-card">
        <Tabs
          activeKey={activeTab}
          onChange={(key) => {
            setActiveTab(key as TabKey);
            setQuery((current) => ({ ...current, pageNum: 1 }));
          }}
          tabBarExtraContent={<Button icon={<ReloadOutlined />} onClick={() => load(true)} loading={loading}>Refresh</Button>}
          items={[
            { key: 'sessions', label: 'Online sessions' },
            { key: 'locks', label: 'Node occupancy' }
          ]}
        />
        {table}
        <Pagination
          total={total}
          page={Number(query.pageNum)}
          limit={Number(query.pageSize)}
          onChange={(pageNum, pageSize) => setQuery((current) => ({ ...current, pageNum, pageSize }))}
        />
      </Card>

      <Modal
        title="Terminate collaboration session"
        open={Boolean(terminateTarget)}
        okText="Confirm termination"
        okButtonProps={{ danger: true }}
        confirmLoading={submitting}
        maskClosable={false}
        destroyOnClose
        onCancel={() => setTerminateTarget(null)}
        onOk={submitTerminate}
      >
        <Alert
          type="warning"
          showIcon
          message="The user is disconnected immediately; uncommitted local changes are not saved by the admin."
          style={{ marginBottom: 16 }}
        />
        <Form form={terminateForm} layout="vertical">
          <Form.Item label="Session ID"><Identifier value={terminateTarget?.sessionId} /></Form.Item>
          <Form.Item name="reason" label="Termination reason" rules={[{ required: true, whitespace: true, max: 500, message: 'Enter the termination reason' }]}>
            <Input.TextArea rows={3} maxLength={500} showCount autoFocus />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
