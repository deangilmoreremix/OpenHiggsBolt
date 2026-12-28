import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Descriptions,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Result,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  message
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  ClockCircleOutlined,
  EyeOutlined,
  ReloadOutlined,
  SearchOutlined,
  SettingOutlined,
  StopOutlined,
  SyncOutlined,
  WarningOutlined
} from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';

import {
  confirmMediaTaskAnomalyFailure,
  continueWaitingMediaTaskAnomaly,
  EntityId,
  getMediaTaskAnomaly,
  getMediaTaskAnomalyConfig,
  listMediaTaskAnomalies,
  MEDIA_TASK_ANOMALY_PERMISSIONS,
  MediaTaskAnomalyConfig,
  MediaTaskAnomalyListQuery,
  MediaTaskAnomalyRow,
  recheckMediaTaskAnomaly,
  recheckMediaTaskById,
  updateMediaTaskAnomalyConfig
} from '@/api/system/mediaTaskAnomaly';
import Auth from '@/components/Auth';
import { formatWaitingTime, MediaTaskAnomalyPageSummary } from '@/components/MediaTaskAnomaly';
import PageHeader from '@/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { useMediaTaskAnomalySummaryStore } from '@/store/useMediaTaskAnomalySummaryStore';
import './style.less';
import { failureConfirmationFeedback, type MutationFeedback } from './feedback';

const { RangePicker } = DatePicker;
const { Paragraph, Text } = Typography;

const DEFAULT_QUERY: MediaTaskAnomalyListQuery = {
  pageNum: 1,
  pageSize: 20
};

const STATUS_META: Record<string, { text: string; color: string }> = {
  OBSERVING: { text: 'Observing', color: 'default' },
  PENDING: { text: 'Pending', color: 'orange' },
  WAITING: { text: 'Keep waiting', color: 'blue' },
  COMPENSATION_PENDING: { text: 'Compensating', color: 'red' },
  CLOSED: { text: 'Off', color: 'green' }
};

const MEDIA_TYPE_OPTIONS = [
  { label: 'Image', value: 'IMAGE' },
  { label: 'Video', value: 'VIDEO' },
  { label: 'Audio', value: 'AUDIO' }
];

interface SearchValues {
  taskId?: EntityId;
  userId?: EntityId;
  mediaType?: string;
  anomalyType?: string;
  anomalyStatus?: string;
  detectedRange?: [Dayjs, Dayjs];
}

interface ContinueWaitValues {
  reason: string;
  nextReviewTime: Dayjs;
}

function text(value?: React.ReactNode) {
  return value === null || value === undefined || value === '' ? '-' : value;
}

function anomalyStatusTag(status?: string | null) {
  if (!status) return '-';
  const meta = STATUS_META[status] || { text: status, color: 'default' };
  return <Tag color={meta.color}>{meta.text}</Tag>;
}

function taskStatusTag(status?: string | null) {
  if (!status) return '-';
  const color = status === 'SUCCEEDED' ? 'green'
    : status === 'FAILED' ? 'red'
      : status === 'PROCESSING' ? 'processing'
        : status === 'QUEUED' ? 'blue' : 'default';
  return <Tag color={color}>{status}</Tag>;
}

function readList(response: any) {
  const data = response?.data || {};
  return {
    items: Array.isArray(data.items) ? data.items as MediaTaskAnomalyRow[] : [],
    total: Math.max(0, Number(data.total) || 0)
  };
}

function isOpenAnomaly(row: MediaTaskAnomalyRow) {
  return row.anomalyStatus === 'PENDING' || row.anomalyStatus === 'WAITING';
}

export default function MediaTaskAnomalyPage() {
  const { hasPermi } = useAuth();
  const canView = hasPermi(MEDIA_TASK_ANOMALY_PERMISSIONS.list);
  const [searchForm] = Form.useForm<SearchValues>();
  const [continueForm] = Form.useForm<ContinueWaitValues>();
  const [failureForm] = Form.useForm<{ reason: string }>();
  const [configForm] = Form.useForm<MediaTaskAnomalyConfig>();
  const [taskRecheckForm] = Form.useForm<{ taskId: string; reason: string }>();
  const [taskRecheckOpen, setTaskRecheckOpen] = useState(false);
  const [taskRecheckSaving, setTaskRecheckSaving] = useState(false);
  const [taskRecheckError, setTaskRecheckError] = useState<string>();
  const taskRecheckGuard = useRef(false);
  const [query, setQuery] = useState<MediaTaskAnomalyListQuery>(DEFAULT_QUERY);
  const [rows, setRows] = useState<MediaTaskAnomalyRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [detailId, setDetailId] = useState<EntityId>();
  const [detail, setDetail] = useState<MediaTaskAnomalyRow>();
  const [detailLoading, setDetailLoading] = useState(false);
  const [continueTarget, setContinueTarget] = useState<MediaTaskAnomalyRow>();
  const [failureTarget, setFailureTarget] = useState<MediaTaskAnomalyRow>();
  const [mutationKey, setMutationKey] = useState<string>();
  const mutationGuard = useRef(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [configLoading, setConfigLoading] = useState(false);
  const [configSaving, setConfigSaving] = useState(false);
  const configSavingGuard = useRef(false);
  const listRequestSequence = useRef(0);
  const detailRequestSequence = useRef(0);
  const continueSubmitGuard = useRef(false);
  const failurePrepareGuard = useRef(false);
  const recheckDialogGuard = useRef(false);
  const refreshSummary = useMediaTaskAnomalySummaryStore((state) => state.refresh);

  const loadList = useCallback(async (force = false) => {
    if (!canView) return;
    const sequence = ++listRequestSequence.current;
    setLoading(true);
    try {
      const result = readList(await listMediaTaskAnomalies(query, force));
      if (sequence !== listRequestSequence.current) return;
      setRows(result.items);
      setTotal(result.total);
    } finally {
      if (sequence === listRequestSequence.current) setLoading(false);
    }
  }, [canView, query]);

  useEffect(() => {
    loadList().catch(() => undefined);
  }, [loadList]);

  const loadDetail = useCallback(async (id: EntityId, force = false) => {
    if (!canView) return;
    const sequence = ++detailRequestSequence.current;
    setDetailId(id);
    setDetail(undefined);
    setDetailLoading(true);
    try {
      const response: any = await getMediaTaskAnomaly(id, force);
      if (sequence !== detailRequestSequence.current) return;
      setDetail(response?.data);
    } finally {
      if (sequence === detailRequestSequence.current) setDetailLoading(false);
    }
  }, [canView]);

  const refreshAfterMutation = useCallback(async (id: EntityId) => {
    const tasks: Promise<unknown>[] = [loadList(true), refreshSummary(true)];
    if (detailId === id) tasks.push(loadDetail(id, true));
    await Promise.allSettled(tasks);
  }, [detailId, loadDetail, loadList, refreshSummary]);

  const runMutation = useCallback(async (
    key: string,
    id: EntityId,
    operation: () => Promise<unknown>,
    successMessage: string | ((response: unknown) => MutationFeedback)
  ) => {
    if (mutationGuard.current) return;
    mutationGuard.current = true;
    setMutationKey(key);
    try {
      const response = await operation();
      const feedback: MutationFeedback = typeof successMessage === 'function'
        ? successMessage(response) : { type: 'success', message: successMessage, completed: true };
      message[feedback.type](feedback.message, feedback.type === 'warning' ? 6 : 3);
      await refreshAfterMutation(id);
      return feedback.completed;
    } finally {
      mutationGuard.current = false;
      setMutationKey(undefined);
    }
  }, [refreshAfterMutation]);

  const handleSearch = (values: SearchValues) => {
    const [start, end] = values.detectedRange || [];
    setQuery((current) => ({
      ...current,
      pageNum: 1,
      taskId: values.taskId,
      userId: values.userId,
      mediaType: values.mediaType,
      anomalyType: values.anomalyType?.trim() || undefined,
      anomalyStatus: values.anomalyStatus,
      detectedStartTime: start?.startOf('day').format('YYYY-MM-DD HH:mm:ss'),
      detectedEndTime: end?.endOf('day').format('YYYY-MM-DD HH:mm:ss')
    }));
  };

  const handleReset = () => {
    searchForm.resetFields();
    setQuery((current) => ({ ...DEFAULT_QUERY, pageSize: current.pageSize }));
  };

  const handleTaskRecheck = async () => {
    if (taskRecheckGuard.current || mutationGuard.current) return;
    taskRecheckGuard.current = true;
    try {
      const values = await taskRecheckForm.validateFields();
      setTaskRecheckSaving(true);
      setTaskRecheckError(undefined);
      const response: any = await recheckMediaTaskById(values.taskId.trim(), { reason: values.reason.trim() });
      const data = response?.data || {};
      const result = data.result || {};
      setTaskRecheckOpen(false);
      searchForm.resetFields();
      searchForm.setFieldsValue({ taskId: values.taskId.trim() });
      setQuery({ ...DEFAULT_QUERY, taskId: values.taskId.trim() });
      await refreshSummary(true);
      Modal.info({
        title: `Recheck result · Task ${values.taskId.trim()}`,
        content: (
          <Space direction="vertical">
            <Text>{result.terminal ? 'Task has reached a final state' : result.querySuccessful ? 'Upstream still processing' : 'Upstream status not yet confirmed'}</Text>
            <Text type="secondary">{result.message || result.taskStatus || 'See task details'}</Text>
            {data.anomaly && <Text>Linked to an anomaly record; view details in the list and continue handling by evidence.</Text>}
          </Space>
        )
      });
    } catch (error: any) {
      if (!error?.errorFields) setTaskRecheckError('Recheck incomplete; check the page error, correct and retry.');
    } finally {
      taskRecheckGuard.current = false;
      setTaskRecheckSaving(false);
    }
  };

  const handleContinueWait = async () => {
    if (!continueTarget || mutationGuard.current || continueSubmitGuard.current) return;
    continueSubmitGuard.current = true;
    try {
      const values = await continueForm.validateFields();
      const target = continueTarget;
      await runMutation(
        `continue:${target.id}`,
        target.id,
        () => continueWaitingMediaTaskAnomaly(target.id, {
          reason: values.reason.trim(),
          nextReviewTime: values.nextReviewTime.format('YYYY-MM-DD HH:mm:ss')
        }),
        'Continuing to wait; next recheck scheduled'
      );
      setContinueTarget(undefined);
      continueForm.resetFields();
    } finally {
      continueSubmitGuard.current = false;
    }
  };

  const prepareConfirmFailure = async () => {
    if (!failureTarget || mutationGuard.current || failurePrepareGuard.current) return;
    failurePrepareGuard.current = true;
    try {
      const values = await failureForm.validateFields();
      const target = failureTarget;
      setFailureTarget(undefined);
      Modal.confirm({
      title: 'Confirm task failure again',
      icon: <StopOutlined style={{ color: '#dc2626' }} />,
      width: 520,
      okText: 'Confirm failure and run final handling',
      cancelText: 'Back',
      okButtonProps: { danger: true },
      content: (
        <div className="media-task-anomaly-confirm">
          <Alert
            type="error"
            showIcon
            message={`Confirm terminating task ${target.taskId}?`}
            description="The server rechecks upstream first; tasks still processing are not confirmed failed. When closable, the original account’s accounting, resource occupation and business status are handled together, per actual results. Final handling cannot be undone on this page."
          />
          <Paragraph><Text type="secondary">Handling reason: </Text>{values.reason.trim()}</Paragraph>
        </div>
      ),
      onOk: () => runMutation(
        `failure:${target.id}`,
        target.id,
        () => confirmMediaTaskAnomalyFailure(target.id, { reason: values.reason.trim(), confirmed: true }),
        failureConfirmationFeedback
      ).then((completed) => { if (completed) failureForm.resetFields(); })
      });
    } finally {
      failurePrepareGuard.current = false;
    }
  };

  const openConfig = async () => {
    setConfigOpen(true);
    setConfigLoading(true);
    try {
      const response: any = await getMediaTaskAnomalyConfig();
      configForm.setFieldsValue(response?.data || {});
    } finally {
      setConfigLoading(false);
    }
  };

  const saveConfig = async () => {
    if (configSavingGuard.current) return;
    configSavingGuard.current = true;
    setConfigSaving(true);
    try {
      const values = await configForm.validateFields();
      await updateMediaTaskAnomalyConfig(values);
      message.success('Anomaly governance settings saved');
      setConfigOpen(false);
      await Promise.allSettled([loadList(true), refreshSummary(true)]);
    } finally {
      configSavingGuard.current = false;
      setConfigSaving(false);
    }
  };

  const openRecheckDialog = useCallback((row: MediaTaskAnomalyRow) => {
    if (recheckDialogGuard.current || mutationGuard.current) return;
    recheckDialogGuard.current = true;
    Modal.confirm({
      title: 'Query task status again',
      content: `Query the authoritative status of task ${row.taskId} again now?`,
      okText: 'Query again',
      cancelText: 'Cancel',
      onOk: () => runMutation(
        `recheck:${row.id}`,
        row.id,
        () => recheckMediaTaskAnomaly(row.id),
        'Task status recheck done'
      ),
      afterClose: () => {
        recheckDialogGuard.current = false;
      }
    });
  }, [runMutation]);

  const columns = useMemo<ColumnsType<MediaTaskAnomalyRow>>(() => [
    {
      title: 'Tasks',
      dataIndex: 'taskId',
      width: 150,
      fixed: 'left',
      render: (value: EntityId, row) => (
        <Space direction="vertical" size={0}>
          <Text strong>{text(value)}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>Anomaly #{row.id}</Text>
        </Space>
      )
    },
    {
      title: 'Media / model',
      key: 'media',
      width: 180,
      render: (_, row) => (
        <Space direction="vertical" size={2}>
          <Space size={4}>
            {row.mediaType && <Tag color="geekblue">{row.mediaType}</Tag>}
            <Text>{text(row.providerCode)}</Text>
          </Space>
          <Text type="secondary" ellipsis style={{ maxWidth: 165, fontSize: 12 }}>
            {text(row.modelCode)}
          </Text>
        </Space>
      )
    },
    { title: 'User ID', dataIndex: 'userId', width: 110, render: text },
    {
      title: 'Anomaly type',
      dataIndex: 'anomalyType',
      width: 150,
      render: (value) => value ? <Tag color="volcano">{value}</Tag> : '-'
    },
    { title: 'Task status', dataIndex: 'taskStatus', width: 120, render: taskStatusTag },
    { title: 'Handling status', dataIndex: 'anomalyStatus', width: 120, render: anomalyStatusTag },
    {
      title: 'Wait time',
      dataIndex: 'waitingSeconds',
      width: 130,
      render: (value) => <Text type={(Number(value) || 0) > 3600 ? 'danger' : undefined}>{formatWaitingTime(value)}</Text>
    },
    { title: 'Detected at', dataIndex: 'detectedAt', width: 170, render: text },
    { title: 'Next recheck', dataIndex: 'nextReviewTime', width: 170, render: text },
    {
      title: 'Anomaly reason',
      dataIndex: 'anomalyReason',
      width: 240,
      ellipsis: true,
      render: (value) => <Tooltip title={value}><span>{text(value)}</span></Tooltip>
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 300,
      fixed: 'right',
      render: (_, row) => {
        const open = isOpenAnomaly(row);
        return (
          <Space size={0}>
            <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => loadDetail(row.id)}>
              Details
            </Button>
            {open && (
              <Auth permission={MEDIA_TASK_ANOMALY_PERMISSIONS.recheck}>
                <Button
                  type="link"
                  size="small"
                  icon={<SyncOutlined />}
                  loading={mutationKey === `recheck:${row.id}`}
                  disabled={!!mutationKey && mutationKey !== `recheck:${row.id}`}
                  onClick={() => openRecheckDialog(row)}
                >
                  Query again
                </Button>
              </Auth>
            )}
            {open && (
              <Auth permission={MEDIA_TASK_ANOMALY_PERMISSIONS.continueWait}>
                <Button
                  type="link"
                  size="small"
                  icon={<ClockCircleOutlined />}
                  disabled={!!mutationKey}
                  onClick={() => {
                    continueForm.resetFields();
                    setContinueTarget(row);
                  }}
                >
                  Keep waiting
                </Button>
              </Auth>
            )}
            {open && (
              <Auth permission={MEDIA_TASK_ANOMALY_PERMISSIONS.confirmFailure}>
                <Button
                  danger
                  type="link"
                  size="small"
                  icon={<StopOutlined />}
                  disabled={!!mutationKey}
                  onClick={() => {
                    failureForm.resetFields();
                    setFailureTarget(row);
                  }}
                >
                  Confirm failure
                </Button>
              </Auth>
            )}
          </Space>
        );
      }
    }
  ], [continueForm, failureForm, loadDetail, mutationKey, openRecheckDialog]);

  if (!canView) {
    return <Result status="403" title="No permission to view abnormal tasks" subTitle="Ask an administrator to grant abnormal task query permission." />;
  }

  return (
    <div className="crud-page media-task-anomaly-page">
      <PageHeader
        title={<><WarningOutlined />Abnormal tasks</>}
        desc="Handle media tasks that stay without a final state or in uncertain state; all final-state operations are settled by the server."
        extra={(
          <Space>
            <Auth permission={MEDIA_TASK_ANOMALY_PERMISSIONS.recheck}>
              <Button icon={<SyncOutlined />} disabled={!!mutationKey} onClick={() => {
                taskRecheckForm.resetFields();
                setTaskRecheckError(undefined);
                setTaskRecheckOpen(true);
              }}>Recheck by task ID</Button>
            </Auth>
            <Auth permission={MEDIA_TASK_ANOMALY_PERMISSIONS.config}>
              <Button icon={<SettingOutlined />} onClick={openConfig}>Anomaly governance settings</Button>
            </Auth>
            <Button icon={<ReloadOutlined />} loading={loading} onClick={() => loadList(true)}>Refresh list</Button>
          </Space>
        )}
      />

      <MediaTaskAnomalyPageSummary />

      <Card className="page-card" bordered={false}>
        <Form<SearchValues> name="media-task-anomaly-search"
          form={searchForm}
          layout="inline"
          onFinish={handleSearch}
        >
          <Row gutter={[8, 8]} style={{ width: '100%' }}>
            <Col><Form.Item name="taskId" label="Task ID"><Input allowClear placeholder="Enter task ID" style={{ width: 150 }} /></Form.Item></Col>
            <Col><Form.Item name="userId" label="User ID"><Input allowClear placeholder="Enter user ID" style={{ width: 140 }} /></Form.Item></Col>
            <Col>
              <Form.Item name="mediaType" label="Media type">
                <Select allowClear placeholder="All types" options={MEDIA_TYPE_OPTIONS} style={{ width: 130 }} />
              </Form.Item>
            </Col>
            <Col><Form.Item name="anomalyType" label="Anomaly type"><Input allowClear placeholder="Enter anomaly type" style={{ width: 160 }} /></Form.Item></Col>
            <Col>
              <Form.Item name="anomalyStatus" label="Handling status">
                <Select
                  allowClear
                  placeholder="All statuses"
                  style={{ width: 140 }}
                  options={Object.entries(STATUS_META).map(([value, meta]) => ({ value, label: meta.text }))}
                />
              </Form.Item>
            </Col>
            <Col>
              <Form.Item name="detectedRange" label="Detected at">
                <RangePicker allowClear style={{ width: 250 }} />
              </Form.Item>
            </Col>
            <Col>
              <Space>
                <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>Search</Button>
                <Button icon={<ReloadOutlined />} onClick={handleReset}>Reset</Button>
              </Space>
            </Col>
          </Row>
        </Form>
      </Card>

      <Card className="page-card" bordered={false}>
        <Table<MediaTaskAnomalyRow>
          rowKey="id"
          size="middle"
          loading={loading}
          dataSource={rows}
          columns={columns}
          scroll={{ x: 1900 }}
          pagination={{
            current: query.pageNum,
            pageSize: query.pageSize,
            total,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (value) => `Total ${value} items`,
            onChange: (pageNum, pageSize) => setQuery((current) => ({ ...current, pageNum, pageSize }))
          }}
        />
      </Card>

      <Drawer
        title={`Abnormal task details${detail?.taskId ? ` · ${detail.taskId}` : ''}`}
        open={detailId !== undefined}
        width={680}
        loading={detailLoading}
        onClose={() => {
          detailRequestSequence.current++;
          setDetailId(undefined);
          setDetail(undefined);
        }}
      >
        {detail && (
          <div className="media-task-anomaly-detail">
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="Anomaly record">{text(detail.id)}</Descriptions.Item>
              <Descriptions.Item label="Media tasks">{text(detail.taskId)}</Descriptions.Item>
              <Descriptions.Item label="User ID">{text(detail.userId)}</Descriptions.Item>
              <Descriptions.Item label="Username">{text(detail.userName)}</Descriptions.Item>
              <Descriptions.Item label="Project ID">{text(detail.projectId)}</Descriptions.Item>
              <Descriptions.Item label="Node ID">{text(detail.nodeId)}</Descriptions.Item>
              <Descriptions.Item label="Business type">{text(detail.bizType)}</Descriptions.Item>
              <Descriptions.Item label="Media type">{text(detail.mediaType)}</Descriptions.Item>
              <Descriptions.Item label="Provider">{text(detail.providerCode)}</Descriptions.Item>
              <Descriptions.Item label="Model">{text(detail.modelCode)}</Descriptions.Item>
              <Descriptions.Item label="Task status">{taskStatusTag(detail.taskStatus)}</Descriptions.Item>
              <Descriptions.Item label="Handling status">{anomalyStatusTag(detail.anomalyStatus)}</Descriptions.Item>
              <Descriptions.Item label="Wait time">{formatWaitingTime(detail.waitingSeconds)}</Descriptions.Item>
              <Descriptions.Item label="Detected at">{text(detail.detectedAt)}</Descriptions.Item>
              <Descriptions.Item label="Last recheck">{text(detail.lastCheckedAt)}</Descriptions.Item>
              <Descriptions.Item label="Next recheck">{text(detail.nextReviewTime)}</Descriptions.Item>
              <Descriptions.Item label="Handled by">{text(detail.handler)}</Descriptions.Item>
              <Descriptions.Item label="Handled at">{text(detail.handledAt)}</Descriptions.Item>
              <Descriptions.Item label="Upstream task no." span={2}>{text(detail.providerTaskId)}</Descriptions.Item>
              <Descriptions.Item label="Upstream latest status">{text(detail.lastProviderStatus)}</Descriptions.Item>
              <Descriptions.Item label="Close reason">{text(detail.resolutionType)}</Descriptions.Item>
              <Descriptions.Item label="Upstream accepted at">{text(detail.upstreamAcceptTime)}</Descriptions.Item>
              <Descriptions.Item label="Latest progress at">{text(detail.lastProgressTime)}</Descriptions.Item>
              <Descriptions.Item label="Task final state at">{text(detail.terminalTime)}</Descriptions.Item>
              <Descriptions.Item label="Accounting status">{text(detail.billingStatus)}</Descriptions.Item>
              <Descriptions.Item label="Frozen amount">{text(detail.frozenAmount)}</Descriptions.Item>
              <Descriptions.Item label="Actual consumption">{text(detail.actualCost)}</Descriptions.Item>
              <Descriptions.Item label="Ledger entry" span={2}>{text(detail.billingTraceId)}</Descriptions.Item>
              <Descriptions.Item label="Compensation status" span={2}>
                {detail.compensationPending ? <Tag color="red">Compensation not finished</Tag> : <Tag color="green">No compensation needed</Tag>}
              </Descriptions.Item>
            </Descriptions>
            <div className="form-section-title">Anomaly reason</div>
            <Paragraph className="readonly-preview">{text(detail.anomalyReason)}</Paragraph>
            <div className="form-section-title">Latest query result</div>
            <Paragraph className="readonly-preview">{text(detail.lastCheckMessage)}</Paragraph>
            {detail.handlingReason && (
              <>
                <div className="form-section-title">Manual handling reason</div>
                <Paragraph className="readonly-preview">{detail.handlingReason}</Paragraph>
              </>
            )}
            <div className="form-section-title">Operation audit</div>
            <Table
              size="small"
              rowKey="id"
              pagination={false}
              dataSource={detail.audits || []}
              columns={[
                { title: 'Time', dataIndex: 'createTime', width: 170, render: text },
                { title: 'Action', dataIndex: 'action', width: 150, render: text },
                { title: 'Operator', dataIndex: 'operatorName', width: 120, render: text },
                { title: 'Status change', key: 'statusChange', width: 180, render: (_, row: any) => `${text(row.beforeStatus)} → ${text(row.afterStatus)}` },
                { title: 'Reason', dataIndex: 'reason', render: text }
              ]}
              scroll={{ x: 760 }}
            />
          </div>
        )}
      </Drawer>

      <Modal
        title={`Keep waiting · Task ${continueTarget?.taskId || ''}`}
        open={!!continueTarget}
        okText="Confirm keep waiting"
        cancelText="Cancel"
        confirmLoading={mutationKey === `continue:${continueTarget?.id}`}
        onOk={handleContinueWait}
        onCancel={() => !mutationKey && setContinueTarget(undefined)}
      >
        <Alert
          type="info"
          showIcon
          message="Waiting does not change the task’s final state"
          description="Record the basis and next recheck time; the system returns it to the pending queue after that time."
          style={{ marginBottom: 18 }}
        />
        <Form name="media-task-anomaly-wait" form={continueForm} layout="vertical">
          <Form.Item
            name="reason"
            label="Reason to keep waiting"
            rules={[{ required: true, whitespace: true, message: 'Enter the reason to keep waiting' }, { max: 500, message: 'Reason cannot exceed 500 characters' }]}
          >
            <Input.TextArea rows={4} maxLength={500} showCount placeholder="e.g. upstream task still running; final state expected later" />
          </Form.Item>
          <Form.Item
            name="nextReviewTime"
            label="Next recheck time"
            rules={[
              { required: true, message: 'Select next recheck time' },
              { validator: (_, value) => !value || value.isAfter(dayjs()) ? Promise.resolve() : Promise.reject(new Error('Recheck time must be later than now')) }
            ]}
          >
            <DatePicker showTime format="YYYY-MM-DD HH:mm:ss" style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`Confirm task failure · ${failureTarget?.taskId || ''}`}
        open={!!failureTarget}
        okText="Next"
        cancelText="Cancel"
        okButtonProps={{ danger: true }}
        onOk={prepareConfirmFailure}
        onCancel={() => !mutationKey && setFailureTarget(undefined)}
      >
        <Alert
          type="warning"
          showIcon
          message="This leads to a second confirmation"
          description="Confirming failure must be done by the server, which sets the final state, refunds and releases resources; this page does not modify task or accounting data directly."
          style={{ marginBottom: 18 }}
        />
        <Form name="media-task-anomaly-failure" form={failureForm} layout="vertical">
          <Form.Item
            name="reason"
            label="Failure confirmation reason"
            rules={[{ required: true, whitespace: true, message: 'Enter the failure confirmation reason' }, { max: 500, message: 'Reason cannot exceed 500 characters' }]}
          >
            <Input.TextArea rows={4} maxLength={500} showCount placeholder="Enter verified grounds for failure, for audit trail" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Anomaly governance settings"
        open={configOpen}
        okText="Save configuration"
        cancelText="Cancel"
        confirmLoading={configSaving}
        onOk={saveConfig}
        onCancel={() => !configSaving && setConfigOpen(false)}
      >
        <Alert
          type="info"
          showIcon
          message="Settings for anomaly detection and background refresh of all media tasks"
          description="The server applies new settings immediately; tasks already being handled still follow the authoritative task status."
          style={{ marginBottom: 18 }}
        />
        <Form name="media-task-anomaly-config" form={configForm} layout="vertical" disabled={configLoading}>
          <Form.Item name="enabled" label="Enable anomaly governance" valuePropName="checked" rules={[{ required: true }]}>
            <Switch checkedChildren="Enabled" unCheckedChildren="Disabled" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="anomalyThresholdSeconds"
                label="Anomaly threshold (s)"
                rules={[{ required: true, message: 'Enter the anomaly threshold' }]}
              >
                <InputNumber min={60} max={604800} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="autoRecheckIntervalSeconds"
                label="Auto recheck interval (s)"
                rules={[{ required: true, message: 'Enter the auto recheck interval' }]}
              >
                <InputNumber min={60} max={86400} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="adminRefreshSeconds"
            label="Admin summary refresh interval (s)"
            extra="Shared by the header, home and abnormal tasks pages; paused when the page is hidden."
            rules={[{ required: true, message: 'Enter the summary refresh interval' }]}
          >
            <InputNumber min={10} max={3600} precision={0} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
      <Modal
        title="Recheck by task ID"
        open={taskRecheckOpen}
        okText="Start recheck"
        cancelText="Cancel"
        confirmLoading={taskRecheckSaving}
        onOk={handleTaskRecheck}
        onCancel={() => !taskRecheckSaving && setTaskRecheckOpen(false)}
      >
        <Alert type="info" showIcon message="Query media tasks submitted upstream"
          description="For stuck tasks not yet in the anomaly list. Queries the real upstream status first; unclear status goes to pending, and confirming failure still needs separate review."
          style={{ marginBottom: 18 }} />
        {taskRecheckError && <Alert type="error" showIcon message={taskRecheckError} style={{ marginBottom: 18 }} />}
        <Form name="media-task-anomaly-recheck" form={taskRecheckForm} layout="vertical" disabled={taskRecheckSaving}>
          <Form.Item name="taskId" label="Task ID" rules={[
            { required: true, whitespace: true, message: 'Enter the task ID' },
            { validator: (_, value) => {
              const id = String(value || '').trim();
              return !id || (/^[1-9][0-9]{0,18}$/.test(id) && (id.length < 19 || id <= '9223372036854775807'))
                ? Promise.resolve() : Promise.reject(new Error('Enter a valid task ID'));
            } }
          ]}>
            <Input placeholder="Enter task ID" maxLength={19} />
          </Form.Item>
          <Form.Item name="reason" label="Recheck reason" rules={[
            { required: true, whitespace: true, message: 'Enter the recheck reason' },
            { validator: (_, value) => !value || String(value).trim().length >= 2 ? Promise.resolve() : Promise.reject(new Error('Recheck reason needs at least 2 characters')) },
            { max: 500, message: 'Reason cannot exceed 500 characters' }
          ]}>
            <Input.TextArea rows={3} maxLength={500} showCount placeholder="Describe the stuck behavior and verified grounds" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
