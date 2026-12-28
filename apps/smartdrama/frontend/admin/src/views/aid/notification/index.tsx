import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Avatar,
  Button,
  Card,
  DatePicker,
  Descriptions,
  Empty,
  Form,
  Input,
  Modal,
  Radio,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  message
} from 'antd';
import type { ColumnsType, TableRowSelection } from 'antd/es/table/interface';
import {
  ClockCircleOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  SendOutlined,
  StopOutlined,
  TeamOutlined,
  UserOutlined
} from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';

import {
  cancelScheduledNotification,
  getNotificationDetail,
  listNotificationRecipients,
  listNotifications,
  NOTIFICATION_PERMISSIONS,
  type NotificationActionRequest,
  type NotificationContentFormat,
  type NotificationDetail,
  type NotificationId,
  type NotificationListQuery,
  type NotificationRecipient,
  type NotificationSaveRequest,
  type NotificationStatus,
  type NotificationSummary,
  publishNotification,
  saveNotification,
  withdrawNotification
} from '@/api/aid/notification';
import Auth from '@/components/Auth';
import PageHeader from '@/components/PageHeader';
import Pagination from '@/components/Pagination';
import { useAuth } from '@/hooks/useAuth';
import { ApiBusinessError } from '@/utils/apiErrorDetails';
import './style.less';

const { Paragraph, Text, Title } = Typography;

type RecipientMode = 'ALL' | 'SINGLE' | 'USERS';
type DeliveryMode = 'NOW' | 'SCHEDULED';

interface EditorValues {
  title: string;
  summary?: string;
  content: string;
  contentFormat: NotificationContentFormat;
  recipientMode: RecipientMode;
  deliveryMode: DeliveryMode;
  scheduledTime?: Dayjs | null;
}

interface PreviewState {
  open: boolean;
  loading: boolean;
  detail?: NotificationDetail;
  error?: string;
  sourceId?: NotificationId;
}

interface PendingPublish {
  semanticKey: string;
  notification: NotificationDetail;
}

interface FrozenEditorOperation {
  stage: 'SAVE' | 'PUBLISH';
  intent: 'SAVE' | 'PUBLISH';
  semanticKey: string;
  savePayload?: NotificationSaveRequest;
  publishPayload?: NotificationActionRequest;
  notification?: NotificationDetail;
}

interface FrozenRowOperation {
  row: NotificationSummary;
  action: 'publish' | 'cancel' | 'withdraw';
  actionKey: string;
  payload: NotificationActionRequest;
}

const DEFAULT_QUERY: NotificationListQuery = { pageNum: 1, pageSize: 20 };
const DEFAULT_RECIPIENT_QUERY = { pageNum: 1, pageSize: 20, keyword: '' };

const STATUS_META: Record<NotificationStatus, { label: string; color: string }> = {
  DRAFT: { label: 'Draft', color: 'default' },
  SCHEDULED: { label: 'Awaiting scheduled publish', color: 'blue' },
  PUBLISHED: { label: 'Published', color: 'green' },
  WITHDRAWN: { label: 'Withdrawn', color: 'red' }
};

const STATUS_OPTIONS = (Object.keys(STATUS_META) as NotificationStatus[]).map((value) => ({
  value,
  label: STATUS_META[value].label
}));

const BEIJING_TIME_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
});

function errorText(error: unknown, fallback = 'Operation failed. Please try again later') {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return fallback;
}

function displayTime(value?: string | null) {
  if (!value) return '—';
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format('YYYY-MM-DD HH:mm:ss') : value;
}

function uniqueIds(ids: NotificationId[]) {
  return Array.from(new Set(ids.filter(Boolean))).sort((left, right) => left.localeCompare(right));
}

function positiveInteger(value: unknown, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function createClientRequestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `notification-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function beijingWallClockNow(now = new Date()) {
  const parts = Object.fromEntries(
    BEIJING_TIME_FORMATTER
      .formatToParts(now)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value])
  );
  return dayjs(`${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`);
}

function isFutureBeijingWallClock(value?: string | Dayjs | null) {
  const parsed = value ? dayjs(value) : null;
  return Boolean(parsed?.isValid() && parsed.isAfter(beijingWallClockNow()));
}

function isFutureTime(value?: string | null) {
  return isFutureBeijingWallClock(value);
}

function placeholderRecipient(userId: NotificationId): NotificationRecipient {
  return { userId, userName: `User ${userId}`, nickName: null, avatar: null, status: '0' };
}

function RecipientPicker({
  open,
  mode,
  selectedIds,
  selectedUsers,
  onCancel,
  onConfirm
}: {
  open: boolean;
  mode: Exclude<RecipientMode, 'ALL'>;
  selectedIds: NotificationId[];
  selectedUsers: Map<NotificationId, NotificationRecipient>;
  onCancel: () => void;
  onConfirm: (ids: NotificationId[], users: Map<NotificationId, NotificationRecipient>) => void;
}) {
  const [searchForm] = Form.useForm();
  const [query, setQuery] = useState(DEFAULT_RECIPIENT_QUERY);
  const [pageMeta, setPageMeta] = useState({
    pageNum: DEFAULT_RECIPIENT_QUERY.pageNum,
    pageSize: DEFAULT_RECIPIENT_QUERY.pageSize
  });
  const [rows, setRows] = useState<NotificationRecipient[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [draftIds, setDraftIds] = useState<NotificationId[]>([]);
  const [draftUsers, setDraftUsers] = useState<Map<NotificationId, NotificationRecipient>>(new Map());
  const loadSequence = useRef(0);

  const loadRecipients = useCallback(async (force = false) => {
    if (!open) return;
    const sequence = ++loadSequence.current;
    setLoading(true);
    setError('');
    try {
      const response = await listNotificationRecipients({
        keyword: query.keyword?.trim() || undefined,
        pageNum: query.pageNum,
        pageSize: query.pageSize
      }, force);
      if (sequence !== loadSequence.current) return;
      setRows(Array.isArray(response.data) ? response.data : []);
      setTotal(Number(response.total || 0));
      setPageMeta({
        pageNum: positiveInteger(response.pageNum, query.pageNum),
        pageSize: positiveInteger(response.pageSize, query.pageSize)
      });
    } catch (error) {
      if (sequence === loadSequence.current) setError(errorText(error, 'Failed to load user list'));
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, [open, query]);

  useEffect(() => {
    if (!open) {
      setQuery(DEFAULT_RECIPIENT_QUERY);
      setPageMeta({
        pageNum: DEFAULT_RECIPIENT_QUERY.pageNum,
        pageSize: DEFAULT_RECIPIENT_QUERY.pageSize
      });
      searchForm.resetFields();
      return;
    }
    const initialIds = mode === 'SINGLE' ? selectedIds.slice(0, 1) : selectedIds;
    setDraftIds(initialIds);
    setDraftUsers(new Map(initialIds.map((id) => [id, selectedUsers.get(id) || placeholderRecipient(id)])));
  }, [mode, open, searchForm, selectedIds, selectedUsers]);

  useEffect(() => {
    loadRecipients();
  }, [loadRecipients]);

  const rowSelection: TableRowSelection<NotificationRecipient> = {
    type: mode === 'SINGLE' ? 'radio' : 'checkbox',
    selectedRowKeys: draftIds,
    preserveSelectedRowKeys: true,
    getCheckboxProps: (row) => ({ disabled: String(row.status) !== '0', name: row.userName }),
    onSelect: (row, selected) => {
      if (mode === 'SINGLE') {
        setDraftIds(selected ? [row.userId] : []);
        setDraftUsers(selected ? new Map([[row.userId, row]]) : new Map());
        return;
      }
      setDraftIds((current) => selected
        ? uniqueIds([...current, row.userId])
        : current.filter((id) => id !== row.userId));
      setDraftUsers((current) => {
        const next = new Map(current);
        if (selected) next.set(row.userId, row);
        else next.delete(row.userId);
        return next;
      });
    },
    onSelectAll: (selected, _selectedRows, changedRows) => {
      const selectable = changedRows.filter((row) => String(row.status) === '0');
      setDraftIds((current) => selected
        ? uniqueIds([...current, ...selectable.map((row) => row.userId)])
        : current.filter((id) => !selectable.some((row) => row.userId === id)));
      setDraftUsers((current) => {
        const next = new Map(current);
        for (const row of selectable) {
          if (selected) next.set(row.userId, row);
          else next.delete(row.userId);
        }
        return next;
      });
    }
  };

  const columns: ColumnsType<NotificationRecipient> = [
    {
      title: 'User',
      dataIndex: 'userName',
      width: 240,
      render: (_value, row) => (
        <Space>
          <Avatar size={34} src={row.avatar || undefined} icon={<UserOutlined />} />
          <div>
            <div className="notification-user-name">{row.nickName || row.userName || 'Unnamed user'}</div>
            <div className="notification-secondary-text">Account: {row.userName || '—'}</div>
          </div>
        </Space>
      )
    },
    {
      title: 'User ID',
      dataIndex: 'userId',
      width: 190,
      render: (value: NotificationId) => <Text copyable={{ text: value }}>{value}</Text>
    },
    {
      title: 'Status',
      dataIndex: 'status',
      width: 100,
      render: (value: string) => String(value) === '0'
        ? <Tag color="green">Active</Tag>
        : <Tag>Disabled (not selectable)</Tag>
    },
    { title: 'Registered at', dataIndex: 'createTime', width: 170, render: displayTime }
  ];

  return (
    <Modal
      open={open}
      title={mode === 'SINGLE' ? 'Select one recipient' : 'Select recipients in bulk'}
      width={860}
      maskClosable={false}
      destroyOnClose
      okText={`Confirm selection (${draftIds.length})`}
      okButtonProps={{ disabled: mode === 'SINGLE' ? draftIds.length !== 1 : draftIds.length === 0 }}
      onCancel={onCancel}
      onOk={() => onConfirm(draftIds, draftUsers)}
    >
      <Form
        form={searchForm}
        layout="inline"
        className="notification-picker-search"
        onFinish={(values) => setQuery((current) => ({
          ...current,
          keyword: String(values.keyword || '').trim(),
          pageNum: 1
        }))}
      >
        <Form.Item name="keyword" label="User keyword">
          <Input allowClear placeholder="Search account or nickname" maxLength={50} prefix={<SearchOutlined />} />
        </Form.Item>
        <Form.Item>
          <Space>
            <Button type="primary" htmlType="submit">Search</Button>
            <Button onClick={() => {
              searchForm.resetFields();
              setQuery((current) => ({ ...current, keyword: '', pageNum: 1 }));
            }}>Reset</Button>
            <Button icon={<ReloadOutlined />} loading={loading} onClick={() => loadRecipients(true)}>Refresh</Button>
          </Space>
        </Form.Item>
      </Form>
      {error && (
        <Alert
          type="error"
          showIcon
          className="notification-inline-alert"
          message="Failed to load user list"
          description={error}
          action={<Button size="small" onClick={() => loadRecipients(true)}>Retry</Button>}
        />
      )}
      <Table
        rowKey="userId"
        size="middle"
        loading={loading}
        dataSource={rows}
        columns={columns}
        rowSelection={rowSelection}
        pagination={false}
        scroll={{ x: 720, y: 360 }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No matching real client users found" /> }}
      />
      <Pagination
        total={total}
        page={pageMeta.pageNum}
        limit={pageMeta.pageSize}
        pageSizes={[10, 20, 50, 100]}
        onChange={(pageNum, pageSize) => setQuery((current) => ({ ...current, pageNum, pageSize }))}
      />
    </Modal>
  );
}

function NotificationPreview({ state, onCancel, onRetry }: {
  state: PreviewState;
  onCancel: () => void;
  onRetry: () => void;
}) {
  const detail = state.detail;
  const statusMeta = detail ? STATUS_META[detail.status] : null;
  return (
    <Modal open={state.open} title="Notification preview" footer={null} width={760} destroyOnClose onCancel={onCancel}>
      <Spin spinning={state.loading} tip="Reading notification details…">
        {state.error ? (
          <Alert
            type="error"
            showIcon
            message="Failed to load notification details"
            description={state.error}
            action={<Button size="small" onClick={onRetry}>Retry</Button>}
          />
        ) : detail ? (
          <article className="notification-preview">
            <div className="notification-preview__meta">
              {statusMeta && <Tag color={statusMeta.color}>{statusMeta.label}</Tag>}
              <Tag>{detail.contentFormat === 'MARKDOWN' ? 'Markdown' : 'Text only'}</Tag>
              <Text type="secondary">
                {detail.recipientType === 'ALL'
                  ? `Visible to everyone (currently ${detail.recipientCount || 0} people)`
                  : `Specified ${detail.recipientCount || detail.recipientUserIds?.length || 0} people`}
              </Text>
            </div>
            <Title level={3}>{detail.title || 'No title'}</Title>
            {detail.summary && <Paragraph type="secondary" className="notification-preview__summary">{detail.summary}</Paragraph>}
            <div className="notification-preview__content" aria-label="Notification body preview">{detail.content || 'No body'}</div>
            <Descriptions size="small" column={{ xs: 1, sm: 2 }} className="notification-preview__times">
              <Descriptions.Item label="Scheduled time">{displayTime(detail.scheduledTime)}</Descriptions.Item>
              <Descriptions.Item label="Published at">{displayTime(detail.publishTime)}</Descriptions.Item>
            </Descriptions>
          </article>
        ) : <div className="notification-preview__placeholder" />}
      </Spin>
    </Modal>
  );
}

export default function NotificationPage() {
  const [modal, modalContextHolder] = Modal.useModal();
  const [queryForm] = Form.useForm();
  const [editorForm] = Form.useForm<EditorValues>();
  const { hasPermi } = useAuth();
  const canSave = hasPermi(NOTIFICATION_PERMISSIONS.save);
  const canPublish = hasPermi(NOTIFICATION_PERMISSIONS.publish);
  const canChooseRecipients = hasPermi(NOTIFICATION_PERMISSIONS.recipients);

  const [query, setQuery] = useState<NotificationListQuery>(DEFAULT_QUERY);
  const [pageMeta, setPageMeta] = useState({
    pageNum: DEFAULT_QUERY.pageNum,
    pageSize: DEFAULT_QUERY.pageSize
  });
  const [rows, setRows] = useState<NotificationSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState('');
  const [actionError, setActionError] = useState('');
  const [runningActionKey, setRunningActionKey] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorLoading, setEditorLoading] = useState(false);
  const [editorBusy, setEditorBusy] = useState(false);
  const [editorDirty, setEditorDirty] = useState(false);
  const [editorError, setEditorError] = useState('');
  const [editorTargetId, setEditorTargetId] = useState<NotificationId>();
  const [editorDetail, setEditorDetail] = useState<NotificationDetail>();
  const [recipientIds, setRecipientIds] = useState<NotificationId[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<Map<NotificationId, NotificationRecipient>>(new Map());
  const [recipientPickerOpen, setRecipientPickerOpen] = useState(false);
  const [preview, setPreview] = useState<PreviewState>({ open: false, loading: false });

  const listSequence = useRef(0);
  const editorSequence = useRef(0);
  const previewSequence = useRef(0);
  const editorBusyRef = useRef(false);
  const editorIntentRef = useRef(false);
  const runningActionsRef = useRef(new Set<string>());
  const requestIdsRef = useRef(new Map<string, string>());
  const pendingPublishRef = useRef<PendingPublish>();
  const frozenEditorOperationRef = useRef<FrozenEditorOperation>();
  const frozenRowOperationRef = useRef<FrozenRowOperation>();

  const getClientRequestId = useCallback((businessKey: string) => {
    const existing = requestIdsRef.current.get(businessKey);
    if (existing) return existing;
    if (requestIdsRef.current.size > 100) requestIdsRef.current.clear();
    const value = createClientRequestId();
    requestIdsRef.current.set(businessKey, value);
    return value;
  }, []);

  const forgetClientRequestId = useCallback((clientRequestId: string) => {
    for (const [key, value] of requestIdsRef.current) {
      if (value === clientRequestId) requestIdsRef.current.delete(key);
    }
  }, []);

  const loadList = useCallback(async (force = false) => {
    const sequence = ++listSequence.current;
    setListLoading(true);
    setListError('');
    try {
      const response = await listNotifications({
        pageNum: query.pageNum,
        pageSize: query.pageSize,
        status: query.status,
        keyword: query.keyword?.trim() || undefined
      }, force);
      if (sequence !== listSequence.current) return;
      setRows(Array.isArray(response.data) ? response.data : []);
      setTotal(Number(response.total || 0));
      setPageMeta({
        pageNum: positiveInteger(response.pageNum, query.pageNum),
        pageSize: positiveInteger(response.pageSize, query.pageSize)
      });
    } catch (error) {
      if (sequence === listSequence.current) setListError(errorText(error, 'Failed to load notification list'));
    } finally {
      if (sequence === listSequence.current) setListLoading(false);
    }
  }, [query]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const closeEditor = useCallback(() => {
    if (frozenEditorOperationRef.current) return;
    setEditorOpen(false);
    setEditorTargetId(undefined);
    setEditorDetail(undefined);
    setEditorError('');
    setRecipientIds([]);
    setSelectedUsers(new Map());
    pendingPublishRef.current = undefined;
    frozenEditorOperationRef.current = undefined;
    editorIntentRef.current = false;
    editorForm.resetFields();
  }, [editorForm]);

  const requestCloseEditor = () => {
    if (editorBusyRef.current) return;
    if (frozenEditorOperationRef.current) {
      setEditorError('The last write result is still unknown. Resume the original operation to confirm the server result; you can close only after success or explicit server rejection.');
      message.warning('Resume the original operation with unknown result first');
      return;
    }
    if (!editorDirty) {
      closeEditor();
      return;
    }
    modal.confirm({
      title: 'Discard unsaved changes?',
      content: 'Closing discards the notification content and recipients entered.',
      okText: 'Discard changes',
      okButtonProps: { danger: true },
      cancelText: 'Keep editing',
      onOk: closeEditor
    });
  };

  const openCreate = () => {
    if (frozenRowOperationRef.current) {
      const unresolved = frozenRowOperationRef.current;
      setActionError(`Notification “${unresolved.row.title}”’s last operation result is still unknown. Resume the original operation first.`);
      message.warning('Resume the original operation with unknown result first');
      return;
    }
    if (frozenEditorOperationRef.current) {
      setEditorOpen(true);
      setEditorError('The last write result is still unknown; resume the original operation first. You cannot start a new notification.');
      return;
    }
    ++editorSequence.current;
    editorForm.resetFields();
    editorForm.setFieldsValue({
      title: '',
      summary: '',
      content: '',
      contentFormat: 'MARKDOWN',
      recipientMode: 'ALL',
      deliveryMode: 'NOW',
      scheduledTime: null
    });
    setEditorTargetId(undefined);
    setEditorDetail(undefined);
    setRecipientIds([]);
    setSelectedUsers(new Map());
    setEditorError('');
    setEditorDirty(false);
    setEditorLoading(false);
    pendingPublishRef.current = undefined;
    frozenEditorOperationRef.current = undefined;
    setEditorOpen(true);
  };

  const openEdit = async (row: NotificationSummary) => {
    if (frozenRowOperationRef.current) {
      const unresolved = frozenRowOperationRef.current;
      setActionError(`Notification “${unresolved.row.title}”’s last operation result is still unknown. Resume the original operation first.`);
      message.warning('Resume the original operation with unknown result first');
      return;
    }
    if (frozenEditorOperationRef.current) {
      setEditorOpen(true);
      setEditorError('The last write result is still unknown; resume the original operation first. You cannot switch to another notification.');
      return;
    }
    const sequence = ++editorSequence.current;
    setEditorOpen(true);
    setEditorLoading(true);
    setEditorError('');
    setEditorTargetId(row.id);
    setEditorDetail(undefined);
    setRecipientIds([]);
    setSelectedUsers(new Map());
    setEditorDirty(false);
    pendingPublishRef.current = undefined;
    frozenEditorOperationRef.current = undefined;
    editorForm.resetFields();
    try {
      const response = await getNotificationDetail({ id: row.id });
      if (sequence !== editorSequence.current) return;
      const detail = response.data;
      const ids = uniqueIds(detail.recipientUserIds || []);
      setEditorDetail(detail);
      setRecipientIds(ids);
      setSelectedUsers(new Map(ids.map((id) => [id, placeholderRecipient(id)])));
      editorForm.setFieldsValue({
        title: detail.title,
        summary: detail.summary || '',
        content: detail.content,
        contentFormat: detail.contentFormat || 'MARKDOWN',
        recipientMode: detail.recipientType === 'ALL' ? 'ALL' : ids.length === 1 ? 'SINGLE' : 'USERS',
        deliveryMode: detail.scheduledTime ? 'SCHEDULED' : 'NOW',
        scheduledTime: detail.scheduledTime ? dayjs(detail.scheduledTime) : null
      });
    } catch (error) {
      if (sequence === editorSequence.current) setEditorError(errorText(error, 'Failed to load notification details'));
    } finally {
      if (sequence === editorSequence.current) setEditorLoading(false);
    }
  };

  const recipientMode = Form.useWatch('recipientMode', editorForm) || 'ALL';
  const deliveryMode = Form.useWatch('deliveryMode', editorForm) || 'NOW';
  const editorHasFrozenOperation = Boolean(frozenEditorOperationRef.current);
  const rowHasFrozenOperation = Boolean(frozenRowOperationRef.current);
  const hasUnresolvedWrite = editorHasFrozenOperation || rowHasFrozenOperation;
  const editorIsDraft = editorTargetId ? editorDetail?.status === 'DRAFT' : true;
  const editorReady = !editorTargetId || Boolean(editorDetail);

  useEffect(() => {
    if (!hasUnresolvedWrite) return undefined;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnresolvedWrite]);

  const removeRecipient = (userId: NotificationId) => {
    setRecipientIds((current) => current.filter((id) => id !== userId));
    setSelectedUsers((current) => {
      const next = new Map(current);
      next.delete(userId);
      return next;
    });
    setEditorDirty(true);
  };

  const semanticKey = (values: EditorValues) => JSON.stringify({
    id: editorDetail?.id || null,
    title: values.title.trim(),
    summary: values.summary?.trim() || '',
    content: values.content,
    contentFormat: values.contentFormat,
    recipientMode: values.recipientMode,
    recipientIds: values.recipientMode === 'ALL' ? [] : uniqueIds(recipientIds),
    deliveryMode: values.deliveryMode,
    scheduledTime: values.deliveryMode === 'SCHEDULED' && values.scheduledTime
      ? values.scheduledTime.format('YYYY-MM-DD HH:mm:ss')
      : null
  });

  const validateEditor = async () => {
    const values = await editorForm.validateFields();
    const ids = uniqueIds(recipientIds);
    if (values.recipientMode === 'SINGLE' && ids.length !== 1) {
      editorForm.setFields([{ name: 'recipientMode', errors: ['Select exactly one recipient'] }]);
      throw new Error('Select exactly one recipient');
    }
    if (values.recipientMode === 'USERS' && ids.length === 0) {
      editorForm.setFields([{ name: 'recipientMode', errors: ['Select at least one recipient'] }]);
      throw new Error('Select at least one recipient');
    }
    if (ids.length > 5000) {
      editorForm.setFields([{ name: 'recipientMode', errors: ['Up to 5000 recipients at a time'] }]);
      throw new Error('Up to 5000 recipients at a time');
    }
    return values;
  };

  const executeFrozenEditorOperation = async (initialOperation: FrozenEditorOperation) => {
    if (editorBusyRef.current) return;
    editorBusyRef.current = true;
    setEditorBusy(true);
    setEditorError('');
    try {
      let operation = initialOperation;
      let saved = operation.notification;
      if (operation.stage === 'SAVE') {
        if (!operation.savePayload) throw new Error('Missing draft request to resume');
        const response = await saveNotification(operation.savePayload);
        saved = response.data;
        forgetClientRequestId(operation.savePayload.clientRequestId);
        setEditorDetail(saved);
        setEditorTargetId(saved.id);
        setEditorDirty(false);
        if (saved.status !== 'DRAFT') {
          pendingPublishRef.current = undefined;
          frozenEditorOperationRef.current = undefined;
          setEditorError(`The original save request was answered, but the notification is now “${STATUS_META[saved.status]?.label || saved.status}”. Further publishing stopped; refresh the list to verify status.`);
          await loadList(true);
          return;
        }
        if (operation.intent === 'SAVE') {
          pendingPublishRef.current = undefined;
          frozenEditorOperationRef.current = undefined;
          message.success('Notification draft saved');
          closeEditor();
          await loadList(true);
          return;
        }
        const publishKey = `publish:${saved.id}:${saved.version}`;
        const publishPayload: NotificationActionRequest = {
          id: saved.id,
          expectedVersion: saved.version,
          clientRequestId: getClientRequestId(publishKey)
        };
        operation = {
          stage: 'PUBLISH',
          intent: 'PUBLISH',
          semanticKey: operation.semanticKey,
          publishPayload,
          notification: saved
        };
        pendingPublishRef.current = { semanticKey: operation.semanticKey, notification: saved };
        frozenEditorOperationRef.current = operation;
      }

      if (!operation.publishPayload || !saved) throw new Error('Missing publish request to resume');
      const response = await publishNotification(operation.publishPayload);
      forgetClientRequestId(operation.publishPayload.clientRequestId);
      pendingPublishRef.current = undefined;
      frozenEditorOperationRef.current = undefined;
      if (response.data.status !== 'PUBLISHED' && response.data.status !== 'SCHEDULED') {
        setEditorTargetId(response.data.id);
        setEditorError(`The original publish request was answered, but the notification is now “${STATUS_META[response.data.status]?.label || response.data.status}”. Publish success not reported for this action; refresh the list to verify.`);
        await loadList(true);
        return;
      }
      message.success(response.data.status === 'SCHEDULED' ? 'Notification queued for scheduled publishing' : 'Notification published immediately');
      closeEditor();
      await loadList(true);
    } catch (error) {
      if (error instanceof ApiBusinessError) {
        const frozen = frozenEditorOperationRef.current;
        if (frozen?.savePayload) forgetClientRequestId(frozen.savePayload.clientRequestId);
        if (frozen?.publishPayload) forgetClientRequestId(frozen.publishPayload.clientRequestId);
        frozenEditorOperationRef.current = undefined;
        pendingPublishRef.current = undefined;
        setEditorError(error.code === 409
          ? `${error.message}. Server content or status changed; close and reopen the draft before acting.`
          : `${error.message}. The server explicitly rejected this write; correct and retry.`);
      } else {
        setEditorError(`${errorText(error)}. The result of this write is unknown; the original request body and clientRequestId are frozen. Use “Resume original operation” to verify.`);
      }
    } finally {
      editorBusyRef.current = false;
      setEditorBusy(false);
    }
  };

  const persistEditor = async (values: EditorValues, publishAfterSave: boolean) => {
    const semantic = semanticKey(values);
    const previousFrozen = frozenEditorOperationRef.current;
    if (previousFrozen) {
      await executeFrozenEditorOperation(previousFrozen);
      return;
    }
    const pendingPublish = publishAfterSave && pendingPublishRef.current?.semanticKey === semantic
      ? pendingPublishRef.current.notification
      : undefined;
    if (pendingPublish) {
      const publishKey = `publish:${pendingPublish.id}:${pendingPublish.version}`;
      const operation: FrozenEditorOperation = {
        stage: 'PUBLISH',
        intent: 'PUBLISH',
        semanticKey: semantic,
        notification: pendingPublish,
        publishPayload: {
          id: pendingPublish.id,
          expectedVersion: pendingPublish.version,
          clientRequestId: getClientRequestId(publishKey)
        }
      };
      frozenEditorOperationRef.current = operation;
      await executeFrozenEditorOperation(operation);
      return;
    }

    const recipientUserIds = values.recipientMode === 'ALL' ? [] : uniqueIds(recipientIds);
    const scheduledTime = values.deliveryMode === 'SCHEDULED' && values.scheduledTime
      ? values.scheduledTime.format('YYYY-MM-DD HH:mm:ss')
      : null;
    const saveKey = `save:${editorDetail?.id || 'new'}:${editorDetail?.version || 'new'}:${semantic}`;
    const savePayload: NotificationSaveRequest = {
      ...(editorDetail?.id ? { id: editorDetail.id, expectedVersion: editorDetail.version } : {}),
      title: values.title.trim(),
      summary: values.summary?.trim() || undefined,
      content: values.content,
      contentFormat: values.contentFormat,
      recipientType: values.recipientMode === 'ALL' ? 'ALL' : 'USERS',
      recipientUserIds,
      scheduledTime,
      clientRequestId: getClientRequestId(saveKey)
    };
    const operation: FrozenEditorOperation = {
      stage: 'SAVE',
      intent: publishAfterSave ? 'PUBLISH' : 'SAVE',
      semanticKey: semantic,
      savePayload
    };
    frozenEditorOperationRef.current = operation;
    await executeFrozenEditorOperation(operation);
  };

  const retryFrozenEditorOperation = () => {
    const operation = frozenEditorOperationRef.current;
    if (!operation) return;
    const values = editorForm.getFieldsValue(true);
    const currentSemantic = semanticKey(values);
    const retry = () => executeFrozenEditorOperation(operation);
    if (currentSemantic === operation.semanticKey) {
      retry();
      return;
    }
    modal.confirm({
      title: 'Resume with original request?',
      content: 'The form content has changed. Resuming retries the request body frozen at the last failure with the same idempotency key; current changes are not submitted.',
      okText: 'Resume original request',
      cancelText: 'Go back and check',
      onOk: retry
    });
  };

  const submitEditor = async (publishAfterSave: boolean) => {
    if (editorIntentRef.current || editorBusyRef.current) return;
    if (frozenEditorOperationRef.current) {
      retryFrozenEditorOperation();
      return;
    }
    if (!editorReady) {
      setEditorError('Notification details not loaded; cannot save or publish. Close and reopen.');
      return;
    }
    editorIntentRef.current = true;
    let values: EditorValues;
    try {
      values = await validateEditor();
    } catch {
      editorIntentRef.current = false;
      return;
    }
    if (!publishAfterSave) {
      try {
        await persistEditor(values, false);
      } finally {
        editorIntentRef.current = false;
      }
      return;
    }

    const scheduled = values.deliveryMode === 'SCHEDULED' && values.scheduledTime;
    const isAll = values.recipientMode === 'ALL';
    modal.confirm({
      title: scheduled ? 'Confirm scheduled publish?' : isAll ? 'Send to everyone immediately?' : 'Publish this notification now?',
      content: isAll
        ? scheduled
          ? `The notification opens at ${scheduled.format('YYYY-MM-DD HH:mm:ss')} to all normal client accounts at that time, and stays visible to normal accounts registered later.`
          : 'After publishing, all current and future normal client accounts can see this notification. Recheck title, body and audience.'
        : scheduled
          ? `The notification opens at ${scheduled.format('YYYY-MM-DD HH:mm:ss')} will be sent to the selected ${recipientIds.length} users.`
          : `The notification is sent immediately to the selected ${recipientIds.length} users.`,
      okText: scheduled ? 'Confirm scheduled publish' : 'Confirm publish now',
      cancelText: 'Go back and check',
      onOk: () => persistEditor(values, true),
      onCancel: () => { editorIntentRef.current = false; },
      afterClose: () => { editorIntentRef.current = false; }
    });
  };

  const previewEditor = () => {
    const values = editorForm.getFieldsValue(true);
    const detail: NotificationDetail = {
      id: editorDetail?.id || '',
      version: editorDetail?.version || '',
      title: values.title || '',
      summary: values.summary || '',
      content: values.content || '',
      contentFormat: values.contentFormat || 'MARKDOWN',
      status: editorDetail?.status || 'DRAFT',
      recipientType: values.recipientMode === 'ALL' ? 'ALL' : 'USERS',
      recipientCount: values.recipientMode === 'ALL' ? editorDetail?.recipientCount || 0 : recipientIds.length,
      recipientUserIds: values.recipientMode === 'ALL' ? [] : recipientIds,
      scheduledTime: values.deliveryMode === 'SCHEDULED' && values.scheduledTime
        ? values.scheduledTime.format('YYYY-MM-DD HH:mm:ss')
        : null,
      publishTime: editorDetail?.publishTime || null
    };
    setPreview({ open: true, loading: false, detail });
  };

  const openPreview = async (row: NotificationSummary, force = false) => {
    const sequence = ++previewSequence.current;
    setPreview({ open: true, loading: true, sourceId: row.id });
    try {
      const response = await getNotificationDetail({ id: row.id }, force);
      if (sequence === previewSequence.current) {
        setPreview({ open: true, loading: false, detail: response.data, sourceId: row.id });
      }
    } catch (error) {
      if (sequence === previewSequence.current) {
        setPreview({ open: true, loading: false, error: errorText(error), sourceId: row.id });
      }
    }
  };

  const performRowAction = async (
    row: NotificationSummary,
    action: 'publish' | 'cancel' | 'withdraw',
    frozen?: FrozenRowOperation
  ) => {
    const unresolved = frozenRowOperationRef.current;
    if (unresolved && !frozen) {
      setActionError(`Notification “${unresolved.row.title}”’s last operation result is still unknown. Resume the original operation first.`);
      message.warning('Resume the original operation with unknown result first');
      return;
    }
    const actionKey = frozen?.actionKey || `${action}:${row.id}:${row.version}`;
    if (runningActionsRef.current.size > 0) return;
    runningActionsRef.current.add(actionKey);
    setRunningActionKey(actionKey);
    setActionError('');
    try {
      const payload: NotificationActionRequest = frozen?.payload || {
        id: row.id,
        expectedVersion: row.version,
        clientRequestId: getClientRequestId(actionKey)
      };
      frozenRowOperationRef.current = { row, action, actionKey, payload };
      const response = action === 'publish'
        ? await publishNotification(payload)
        : action === 'cancel'
          ? await cancelScheduledNotification(payload)
          : await withdrawNotification(payload);
      forgetClientRequestId(payload.clientRequestId);
      frozenRowOperationRef.current = undefined;
      const expectedStatuses: Record<typeof action, NotificationStatus[]> = {
        publish: ['PUBLISHED', 'SCHEDULED'],
        cancel: ['DRAFT'],
        withdraw: ['WITHDRAWN']
      };
      if (!expectedStatuses[action].includes(response.data.status)) {
        setActionError(`Notification “${row.title}” returned authoritative status “${STATUS_META[response.data.status]?.label || response.data.status}”, which differs from the expected result. Success not reported; refresh the list to verify.`);
        await loadList(true);
        return;
      }
      message.success(
        action === 'publish'
          ? response.data.status === 'SCHEDULED' ? 'Notification queued for scheduled publishing' : 'Notification published'
          : action === 'cancel' ? 'Scheduled publish cancelled; notification reverted to draft' : 'Notification recalled'
      );
      await loadList(true);
    } catch (error) {
      if (error instanceof ApiBusinessError) {
        forgetClientRequestId(frozenRowOperationRef.current?.payload.clientRequestId || '');
        frozenRowOperationRef.current = undefined;
        setActionError(error.code === 409
          ? `Notification “${row.title}” status or version changed: ${error.message}. Refresh the list and retry.`
          : `Notification “${row.title}” operation explicitly rejected by the server: ${error.message}. Correct and retry.`);
      } else {
        setActionError(`Notification “${row.title}” operation result unknown: ${errorText(error)}. The original request body and clientRequestId are frozen; resume the original operation to verify.`);
      }
    } finally {
      runningActionsRef.current.delete(actionKey);
      setRunningActionKey('');
    }
  };

  const confirmRowAction = (row: NotificationSummary, action: 'publish' | 'cancel' | 'withdraw') => {
    const unresolved = frozenRowOperationRef.current;
    if (unresolved) {
      setActionError(`Notification “${unresolved.row.title}”’s last operation result is still unknown. Resume the original operation first.`);
      message.warning('Resume the original operation with unknown result first');
      return;
    }
    const scheduled = action === 'publish' && isFutureTime(row.scheduledTime);
    modal.confirm({
      title: action === 'publish'
        ? scheduled ? 'Enable scheduled publishing?' : 'Publish now?'
        : action === 'cancel' ? 'Cancel scheduled publishing?' : 'Recall notification?',
      content: action === 'publish'
        ? row.recipientType === 'ALL'
          ? scheduled
            ? `The notification opens at ${displayTime(row.scheduledTime)} will open to normal accounts at that time and those registered later.`
            : 'This notification opens immediately to all current and future normal client accounts.'
          : scheduled
            ? `The notification opens at ${displayTime(row.scheduledTime)} will be sent to a fixed set of ${row.recipientCount} users.`
            : `The notification is sent immediately to a fixed set of ${row.recipientCount} users.`
        : action === 'cancel'
          ? 'After cancelling, the notification reverts to draft and the scheduled time is cleared; edit and publish again.'
          : 'After recall users no longer see the notification; sending history and audit are kept.',
      okText: action === 'publish' ? scheduled ? 'Confirm scheduled publish' : 'Confirm publish' : action === 'cancel' ? 'Cancel schedule' : 'Confirm recall',
      okButtonProps: action === 'withdraw' ? { danger: true } : undefined,
      cancelText: 'Back',
      onOk: () => performRowAction(row, action)
    });
  };

  const columns: ColumnsType<NotificationSummary> = [
    {
      title: 'Notification',
      dataIndex: 'title',
      width: 300,
      render: (_value, row) => (
        <div className="notification-title-cell">
          <Button type="link" className="notification-title-link" onClick={() => openPreview(row)}>{row.title}</Button>
          <div className="notification-secondary-text">{row.summary || 'No summary'}</div>
        </div>
      )
    },
    {
      title: 'Status', dataIndex: 'status', width: 120,
      render: (value: NotificationStatus) => <Tag color={STATUS_META[value]?.color}>{STATUS_META[value]?.label || value}</Tag>
    },
    {
      title: 'Audience', dataIndex: 'recipientType', width: 180,
      render: (value, row) => value === 'ALL'
        ? <span><TeamOutlined /> Visible to everyone (currently  {row.recipientCount || 0}  people)</span>
        : <span><UserOutlined /> Specified  {row.recipientCount || 0}  people</span>
    },
    { title: 'Scheduled time', dataIndex: 'scheduledTime', width: 170, render: displayTime },
    { title: 'Published at', dataIndex: 'publishTime', width: 170, render: displayTime },
    { title: 'Last updated', dataIndex: 'updateTime', width: 170, render: displayTime },
    {
      title: 'Actions', key: 'actions', width: 260, fixed: 'right',
      render: (_value, row) => (
        <Space size={0} wrap>
          <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => openPreview(row)}>Preview</Button>
          {row.status === 'DRAFT' && (
            <Auth permission={NOTIFICATION_PERMISSIONS.save}>
              <Button type="link" size="small" icon={<EditOutlined />} disabled={hasUnresolvedWrite} onClick={() => openEdit(row)}>Edit</Button>
            </Auth>
          )}
          {row.status === 'DRAFT' && (
            <Auth permission={NOTIFICATION_PERMISSIONS.publish}>
              <Button
                type="link"
                size="small"
                icon={isFutureTime(row.scheduledTime) ? <ClockCircleOutlined /> : <SendOutlined />}
                loading={runningActionKey === `publish:${row.id}:${row.version}`}
                disabled={rowHasFrozenOperation || (Boolean(runningActionKey) && runningActionKey !== `publish:${row.id}:${row.version}`)}
                onClick={() => confirmRowAction(row, 'publish')}
              >
                {isFutureTime(row.scheduledTime) ? 'Enable schedule' : 'Publish'}
              </Button>
            </Auth>
          )}
          {row.status === 'SCHEDULED' && (
            <Auth permission={NOTIFICATION_PERMISSIONS.cancelSchedule}>
              <Button
                type="link"
                size="small"
                icon={<StopOutlined />}
                loading={runningActionKey === `cancel:${row.id}:${row.version}`}
                disabled={rowHasFrozenOperation || (Boolean(runningActionKey) && runningActionKey !== `cancel:${row.id}:${row.version}`)}
                onClick={() => confirmRowAction(row, 'cancel')}
              >Cancel schedule</Button>
            </Auth>
          )}
          {row.status === 'PUBLISHED' && (
            <Auth permission={NOTIFICATION_PERMISSIONS.withdraw}>
              <Button
                type="link"
                danger
                size="small"
                icon={<StopOutlined />}
                loading={runningActionKey === `withdraw:${row.id}:${row.version}`}
                disabled={rowHasFrozenOperation || (Boolean(runningActionKey) && runningActionKey !== `withdraw:${row.id}:${row.version}`)}
                onClick={() => confirmRowAction(row, 'withdraw')}
              >Recall</Button>
            </Auth>
          )}
        </Space>
      )
    }
  ];

  return (
    <div className="notification-page">
      {modalContextHolder}
      <PageHeader
        title="In-app notifications"
        desc="Create drafts and publish system notifications now or on schedule to one, selected or all real client users"
        extra={(
          <Auth permission={NOTIFICATION_PERMISSIONS.save}>
            <Button type="primary" icon={<PlusOutlined />} disabled={hasUnresolvedWrite} onClick={openCreate}>New notification</Button>
          </Auth>
        )}
      />

      <Card bordered={false} className="page-card notification-search-card">
        <Form
          form={queryForm}
          layout="inline"
          onFinish={(values) => setQuery((current) => ({
            ...current,
            keyword: String(values.keyword || '').trim() || undefined,
            status: values.status || undefined,
            pageNum: 1
          }))}
        >
          <Form.Item name="keyword" label="Keyword">
            <Input allowClear maxLength={50} placeholder="Search title or summary" prefix={<SearchOutlined />} />
          </Form.Item>
          <Form.Item name="status" label="Status">
            <Select allowClear placeholder="All statuses" options={STATUS_OPTIONS} />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" htmlType="submit">Search</Button>
              <Button onClick={() => {
                queryForm.resetFields();
                setQuery((current) => ({ ...DEFAULT_QUERY, pageSize: current.pageSize }));
              }}>Reset</Button>
              <Button icon={<ReloadOutlined />} loading={listLoading} onClick={() => loadList(true)}>Refresh</Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>

      <Card bordered={false} className="page-card">
        <div className="notification-toolbar">
          <Text type="secondary">Server returns the list newest publish first; drafts and scheduled items are sorted by last update time.</Text>
          <Text type="secondary">Total  {total}  items</Text>
        </div>
        {listError && (
          <Alert
            type="error"
            showIcon
            className="notification-inline-alert"
            message="Failed to load notification list"
            description={listError}
            action={<Button size="small" onClick={() => loadList(true)}>Retry</Button>}
          />
        )}
        {actionError && (
          <Alert
            type="error"
            showIcon
            className="notification-inline-alert"
            message={actionError}
            description={frozenRowOperationRef.current
              ? 'This page froze the request body and clientRequestId of the failure and can safely resume it. Before refreshing or leaving, verify the original result in the notification list.'
              : undefined}
            action={frozenRowOperationRef.current ? (
              <Space wrap>
                <Button
                  size="small"
                  type="primary"
                  onClick={() => {
                    const frozen = frozenRowOperationRef.current;
                    if (frozen) performRowAction(frozen.row, frozen.action, frozen);
                  }}
                >Resume original operation</Button>
              </Space>
            ) : undefined}
          />
        )}
        <Table
          rowKey="id"
          loading={listLoading}
          dataSource={rows}
          columns={columns}
          pagination={false}
          scroll={{ x: 1320 }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No matching in-app notifications" /> }}
        />
        <Pagination
          total={total}
          page={pageMeta.pageNum}
          limit={pageMeta.pageSize}
          pageSizes={[10, 20, 50, 100]}
          onChange={(pageNum, pageSize) => setQuery((current) => ({ ...current, pageNum, pageSize }))}
        />
      </Card>

      <Modal
        open={editorOpen}
        title={editorTargetId ? 'Edit notification draft' : 'New notification draft'}
        width={960}
        maskClosable={false}
        destroyOnClose
        closable={!editorBusy && !editorHasFrozenOperation}
        onCancel={requestCloseEditor}
        footer={[
          <Button key="cancel" disabled={editorBusy || editorHasFrozenOperation} onClick={requestCloseEditor}>Cancel</Button>,
          <Button key="preview" icon={<EyeOutlined />} disabled={editorLoading} onClick={previewEditor}>Preview</Button>,
          canSave && <Button key="save" loading={editorBusy} disabled={editorLoading || !editorReady || !editorIsDraft || editorHasFrozenOperation} onClick={() => submitEditor(false)}>Save draft</Button>,
          canSave && canPublish && (
            <Button key="publish" type="primary" icon={<SendOutlined />} loading={editorBusy} disabled={editorLoading || !editorReady || !editorIsDraft || editorHasFrozenOperation} onClick={() => submitEditor(true)}>
              Save and publish
            </Button>
          )
        ].filter(Boolean)}
      >
        <Spin spinning={editorLoading} tip="Reading draft…">
          {editorError && (
            <Alert
              type="error"
              showIcon
              className="notification-inline-alert"
              message={editorError}
              description={frozenEditorOperationRef.current
                ? 'This page keeps the full request body and clientRequestId of the failure. Resume the original operation to avoid duplicate creation or publishing when the network result is unknown; verify before refreshing or leaving.'
                : undefined}
              action={frozenEditorOperationRef.current ? (
                <Space wrap>
                  <Button size="small" type="primary" onClick={retryFrozenEditorOperation}>Resume original operation</Button>
                </Space>
              ) : undefined}
            />
          )}
          {editorDetail && !editorIsDraft && (
            <Alert
              type="warning"
              showIcon
              className="notification-inline-alert"
              message={`The current notification is now “${STATUS_META[editorDetail.status]?.label || editorDetail.status}”`}
              description="Only drafts can be edited. Close and refresh the list; cancel scheduling first to edit a scheduled notification."
            />
          )}
          <Form
            form={editorForm}
            layout="vertical"
            requiredMark="optional"
            className="notification-editor-form"
            disabled={editorHasFrozenOperation || !editorReady}
            onValuesChange={() => setEditorDirty(true)}
          >
            <div className="notification-form-grid">
              <Form.Item
                name="title"
                label="Notification title"
                rules={[{ required: true, whitespace: true, max: 100, message: 'Enter a notification title of 1–100 characters' }]}
              >
                <Input maxLength={100} showCount placeholder="Briefly state the topic of the notification" autoFocus />
              </Form.Item>
              <Form.Item name="contentFormat" label="Body format" rules={[{ required: true, message: 'Select a body format' }]}>
                <Select options={[
                  { label: 'Markdown', value: 'MARKDOWN' },
                  { label: 'Text only', value: 'PLAIN_TEXT' }
                ]} />
              </Form.Item>
            </div>
            <Form.Item name="summary" label="Notification summary" extra="May be empty; the server generates a plain-text summary of up to 120 characters from the body." rules={[{ max: 500, message: 'Summary cannot exceed 500 characters' }]}>
              <Input.TextArea rows={2} maxLength={500} showCount placeholder="For quick browsing in lists, optional" />
            </Form.Item>
            <Form.Item
              name="content"
              label="Notification body"
              rules={[{ required: true, whitespace: true, max: 100000, message: 'Enter the notification body, up to 100000 characters' }]}
            >
              <Input.TextArea rows={11} maxLength={100000} showCount placeholder="Enter the full notification body" />
            </Form.Item>

            <section className="notification-form-section" aria-labelledby="notification-recipient-heading">
              <div className="notification-section-heading" id="notification-recipient-heading">Audience</div>
              <Form.Item name="recipientMode" label="Recipient type" rules={[{ required: true, message: 'Select a recipient type' }]}>
                <Radio.Group buttonStyle="solid">
                  <Radio.Button value="ALL">Everyone</Radio.Button>
                  <Radio.Button value="SINGLE" disabled={!canChooseRecipients}>Single user</Radio.Button>
                  <Radio.Button value="USERS" disabled={!canChooseRecipients}>Selected users</Radio.Button>
                </Radio.Group>
              </Form.Item>
              {recipientMode === 'ALL' ? (
                <Alert
                  type="warning"
                  showIcon
                  message="Notifications to everyone use a dynamic audience"
                  description="After publishing, visible to all current and future normal, undeleted client accounts; hidden for all after recall. The count is the number of users currently visible at query time."
                />
              ) : (
                <div className="notification-recipient-panel">
                  <div className="notification-recipient-panel__toolbar">
                    <div>
                      <div className="notification-user-name">Selected  {recipientIds.length}  people</div>
                      <div className="notification-secondary-text">Only normal accounts from the real client user list can be selected; manual ID or JSON entry is not supported.</div>
                    </div>
                    <Button
                      icon={<TeamOutlined />}
                      disabled={!canChooseRecipients}
                      onClick={() => setRecipientPickerOpen(true)}
                    >{recipientIds.length ? 'Adjust recipients' : 'Select recipients'}</Button>
                  </div>
                  <div className="notification-recipient-tags" aria-live="polite">
                    {recipientIds.length === 0 ? (
                      <Text type="secondary">No recipients selected</Text>
                    ) : recipientIds.slice(0, 30).map((id) => {
                      const user = selectedUsers.get(id);
                      return <Tag key={id} closable onClose={(event) => { event.preventDefault(); removeRecipient(id); }}>{user?.nickName || user?.userName || id}</Tag>;
                    })}
                    {recipientIds.length > 30 && <Tag>Plus  {recipientIds.length - 30}  people</Tag>}
                  </div>
                </div>
              )}
            </section>

            <section className="notification-form-section" aria-labelledby="notification-delivery-heading">
              <div className="notification-section-heading" id="notification-delivery-heading">Published at</div>
              <div className="notification-form-grid">
                <Form.Item name="deliveryMode" label="Publish method" rules={[{ required: true, message: 'Select a publish method' }]}>
                  <Radio.Group buttonStyle="solid">
                    <Radio.Button value="NOW">Publish now</Radio.Button>
                    <Radio.Button value="SCHEDULED">Schedule</Radio.Button>
                  </Radio.Group>
                </Form.Item>
                {deliveryMode === 'SCHEDULED' && (
                  <Form.Item
                    name="scheduledTime"
                    label="Scheduled publish time (Beijing time UTC+8)"
                    dependencies={['deliveryMode']}
                    rules={[
                      { required: true, message: 'Select the scheduled publish time' },
                      {
                        validator: (_rule, value) => !value || isFutureBeijingWallClock(value)
                          ? Promise.resolve()
                          : Promise.reject(new Error('Scheduled time must be later than current Beijing time'))
                      }
                    ]}
                  >
                    <DatePicker
                      showTime
                      format="YYYY-MM-DD HH:mm:ss"
                      style={{ width: '100%' }}
                      disabledDate={(current) => current && current.isBefore(beijingWallClockNow().startOf('day'))}
                      placeholder="Choose a future time"
                    />
                  </Form.Item>
                )}
              </div>
              <Text type="secondary">Saving a draft does not send; after “Save and publish”, the server marks it published or awaiting scheduled publish according to the scheduled time.</Text>
            </section>
          </Form>
        </Spin>
      </Modal>

      <RecipientPicker
        open={recipientPickerOpen}
        mode={recipientMode === 'SINGLE' ? 'SINGLE' : 'USERS'}
        selectedIds={recipientIds}
        selectedUsers={selectedUsers}
        onCancel={() => setRecipientPickerOpen(false)}
        onConfirm={(ids, users) => {
          const normalized = recipientMode === 'SINGLE' ? ids.slice(0, 1) : uniqueIds(ids);
          setRecipientIds(normalized);
          setSelectedUsers(new Map(normalized.map((id) => [id, users.get(id) || placeholderRecipient(id)])));
          setEditorDirty(true);
          editorForm.setFields([{ name: 'recipientMode', errors: [] }]);
          setRecipientPickerOpen(false);
        }}
      />

      <NotificationPreview
        state={preview}
        onCancel={() => setPreview({ open: false, loading: false })}
        onRetry={() => {
          if (preview.sourceId) {
            const row = rows.find((item) => item.id === preview.sourceId);
            if (row) openPreview(row, true);
          }
        }}
      />
    </div>
  );
}
