import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Drawer,
  Empty,
  Form,
  Image,
  Input,
  InputNumber,
  Modal,
  Radio,
  Row,
  Col,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Timeline,
  Tooltip,
  Typography,
  message
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  FileImageOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  StopOutlined,
  UndoOutlined,
  UserOutlined,
  VideoCameraOutlined
} from '@ant-design/icons';

import {
  addDiscovery,
  DISCOVERY_NAME_MAX_LENGTH,
  canRestoreDiscoveryContent,
  editDiscovery,
  getDiscoveryDetail,
  listDiscovery,
  removeDiscovery,
  reviewDiscovery,
  type DiscoveryContent,
  type DiscoveryDetail,
  type DiscoveryListQuery,
  type DiscoveryMediaType,
  type DiscoveryReviewAction,
  type DiscoveryReviewLog,
  type DiscoveryReviewStatus,
  type DiscoverySavePayload,
  type DiscoveryStatus,
  type DiscoverySourceType
} from '@/api/commercial/discovery';
import PageHeader from '@/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { loadUploadLimits, type UploadLimits } from '@/utils/uploadLimits';
import MediaUploader from './MediaUploader';
import { reconcilePreviewVideoUrl } from './mediaConsistency';
import { readMediaDimensions, type MediaDimensions } from './mediaMetadata';
import './style.less';

const MEDIA_TYPE_OPTIONS: Array<{ label: string; value: DiscoveryMediaType }> = [
  { label: 'Video', value: 'video' },
  { label: 'Image', value: 'image' }
];

const SOURCE_TYPE_OPTIONS: Array<{ label: string; value: DiscoverySourceType }> = [
  { label: 'User submission', value: 'USER' },
  { label: 'Added by admin', value: 'ADMIN' }
];

const REVIEW_STATUS_OPTIONS: Array<{ label: string; value: DiscoveryReviewStatus }> = [
  { label: 'Pending review', value: 'PENDING' },
  { label: 'Approved', value: 'APPROVED' },
  { label: 'Rejected', value: 'REJECTED' },
  { label: 'Revoked', value: 'REVOKED' }
];

const REVIEW_META: Record<DiscoveryReviewStatus, { text: string; color: string }> = {
  PENDING: { text: 'Pending review', color: 'processing' },
  APPROVED: { text: 'Approved', color: 'success' },
  REJECTED: { text: 'Rejected', color: 'error' },
  REVOKED: { text: 'Revoked', color: 'default' }
};

const REVIEW_LOG_ACTION_META: Record<string, { text: string; color: string }> = {
  SUBMIT: { text: 'Submit for review', color: 'blue' },
  RESUBMIT: { text: 'Resubmit', color: 'blue' },
  ADMIN_CREATE: { text: 'Added in admin', color: 'green' },
  APPROVE: { text: 'Approved', color: 'green' },
  REJECT: { text: 'Review rejected', color: 'red' },
  REVOKE: { text: 'Unpublish', color: 'gray' },
  UPDATE: { text: 'Edit content', color: 'blue' },
  DELETE: { text: 'Delete content', color: 'red' }
};

const OPERATOR_TYPE_TEXT: Record<string, string> = {
  ADMIN: 'Administrator',
  USER: 'User',
  SYSTEM: 'System'
};

const REVIEW_ACTION_META: Record<
  DiscoveryReviewAction,
  {
    title: string;
    okText: string;
    tip: string;
    danger?: boolean;
    reasonRequired?: boolean;
  }
> = {
  APPROVE: {
    title: 'Approve discovery content',
    okText: 'Confirm approval',
    tip: 'Once approved the content becomes displayable; check media and copy first.'
  },
  REJECT: {
    title: 'Reject discovery content',
    okText: 'Confirm rejection',
    tip: 'Rejected content is not displayed; the reason is kept as this review record.',
    danger: true,
    reasonRequired: true
  },
  REVOKE: {
    title: 'Revoke approved content',
    okText: 'Confirm revoke',
    tip: 'The content leaves the displayable state immediately; reason required.',
    danger: true,
    reasonRequired: true
  }
};

interface SearchValues {
  name?: string;
  mediaType?: DiscoveryMediaType;
  sourceType?: DiscoverySourceType;
  reviewStatus?: DiscoveryReviewStatus;
}

interface EditorValues {
  name: string;
  description: string;
  mediaType: DiscoveryMediaType;
  coverUrl: string;
  mediaUrl?: string | null;
  previewVideoUrl?: string | null;
  sortOrder?: number | null;
  status: DiscoveryStatus;
  promptText?: string | null;
}

interface ReviewValues {
  reason?: string;
}

function reviewTag(status: DiscoveryReviewStatus) {
  const meta = REVIEW_META[status];
  return <Tag color={meta?.color || 'default'}>{meta?.text || status}</Tag>;
}

function mediaTag(mediaType: DiscoveryMediaType) {
  return mediaType === 'video' ? (
    <Tag color="geekblue" icon={<VideoCameraOutlined />}>
      Video
    </Tag>
  ) : (
    <Tag color="purple" icon={<FileImageOutlined />}>
      Image
    </Tag>
  );
}

function sourceTag(sourceType: DiscoverySourceType) {
  return sourceType === 'ADMIN' ? (
    <Tag color="blue" icon={<SafetyCertificateOutlined />}>
      Added by admin
    </Tag>
  ) : (
    <Tag color="cyan" icon={<UserOutlined />}>
      User submission
    </Tag>
  );
}

function displayStatus(status?: DiscoveryStatus | null) {
  return status === '1' ? <Tag>Disabled</Tag> : <Tag color="success">Enabled</Tag>;
}

function reviewStatusText(status: DiscoveryReviewStatus | null) {
  return status ? REVIEW_META[status]?.text || status : '--';
}

function reviewLogItem(log: DiscoveryReviewLog, index: number) {
  const action = REVIEW_LOG_ACTION_META[log.action] || { text: log.action, color: 'gray' };
  const operatorType = log.operatorType ? OPERATOR_TYPE_TEXT[log.operatorType] || log.operatorType : 'Unknown type';
  return {
    key: `${log.createTime || 'unknown'}-${index}`,
    color: action.color,
    children: (
      <div className="discovery-review-log">
        <div className="discovery-review-log__head">
          <Space size={8} wrap>
            <Tag color={action.color}>{action.text}</Tag>
            <span>
              {reviewStatusText(log.beforeStatus)} → {reviewStatusText(log.afterStatus)}
            </span>
          </Space>
          <time>{log.createTime || '--'}</time>
        </div>
        {log.reason && <div className="discovery-review-log__reason">{log.reason}</div>}
        <div className="discovery-review-log__operator">
          Operator: {log.operatorName || '--'} · {operatorType}
        </div>
      </div>
    )
  };
}

function cleanSearch(values: SearchValues): Omit<DiscoveryListQuery, 'pageNum' | 'pageSize'> {
  return {
    name: values.name?.trim() || undefined,
    mediaType: values.mediaType,
    sourceType: values.sourceType,
    reviewStatus: values.reviewStatus
  };
}

export default function DiscoveryPage() {
  const { hasPermi } = useAuth();
  const canList = hasPermi('commercial:discovery:list');
  const canQuery = hasPermi('commercial:discovery:query');
  const canAdd = hasPermi('commercial:discovery:add');
  const canEdit = hasPermi('commercial:discovery:edit');
  const canReview = hasPermi('commercial:discovery:review');
  const canRemove = hasPermi('commercial:discovery:remove');

  const [searchForm] = Form.useForm<SearchValues>();
  const [editorForm] = Form.useForm<EditorValues>();
  const [reviewForm] = Form.useForm<ReviewValues>();

  const [records, setRecords] = useState<DiscoveryContent[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState<Omit<DiscoveryListQuery, 'pageNum' | 'pageSize'>>({});
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState('');
  const listRequestRef = useRef(0);

  const [uploadLimits, setUploadLimits] = useState<UploadLimits | null>(null);
  const [limitsLoading, setLimitsLoading] = useState(true);
  const [uploadingFields, setUploadingFields] = useState<Set<string>>(new Set());

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailTarget, setDetailTarget] = useState<DiscoveryContent | null>(null);
  const [detail, setDetail] = useState<DiscoveryDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const detailRequestRef = useRef(0);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DiscoveryContent | null>(null);
  const [editorLoading, setEditorLoading] = useState(false);
  const [editorError, setEditorError] = useState('');
  const [saving, setSaving] = useState(false);
  const [coverDimensions, setCoverDimensions] = useState<MediaDimensions>();
  const [videoDimensions, setVideoDimensions] = useState<MediaDimensions>();
  const [previewClearedByMediaChange, setPreviewClearedByMediaChange] = useState(false);
  const editorRequestRef = useRef(0);

  const [reviewTarget, setReviewTarget] = useState<DiscoveryContent | null>(null);
  const [reviewAction, setReviewAction] = useState<DiscoveryReviewAction>('APPROVE');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  const mediaType = Form.useWatch('mediaType', editorForm) || 'image';
  const hasUploadInProgress = uploadingFields.size > 0;

  useEffect(() => {
    let active = true;
    loadUploadLimits()
      .then((limits) => {
        if (active) setUploadLimits(limits);
      })
      .finally(() => {
        if (active) setLimitsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadList = useCallback(async () => {
    if (!canList) return;
    const requestId = ++listRequestRef.current;
    setListLoading(true);
    setListError('');
    try {
      const response = await listDiscovery({ ...search, pageNum, pageSize });
      if (requestId !== listRequestRef.current) return;
      const nextRecords = response.data || [];
      const nextTotal = Number(response.total || 0);
      if (nextRecords.length === 0 && nextTotal > 0 && pageNum > 1) {
        setPageNum((current) => Math.max(1, current - 1));
        return;
      }
      setRecords(nextRecords);
      setTotal(nextTotal);
    } catch (error: any) {
      if (requestId !== listRequestRef.current) return;
      setRecords([]);
      setTotal(0);
      setListError(error?.message || 'Failed to load discovery content');
    } finally {
      if (requestId === listRequestRef.current) setListLoading(false);
    }
  }, [canList, pageNum, pageSize, search]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const setUploadState = useCallback((field: string, uploading: boolean) => {
    setUploadingFields((previous) => {
      const next = new Set(previous);
      if (uploading) next.add(field);
      else next.delete(field);
      return next;
    });
  }, []);

  const openDetail = useCallback(async (record: DiscoveryContent) => {
    const requestId = ++detailRequestRef.current;
    setDetailOpen(true);
    setDetailTarget(record);
    setDetail(null);
    setDetailError('');
    setDetailLoading(true);
    try {
      const response = await getDiscoveryDetail(record.id);
      if (requestId === detailRequestRef.current) setDetail(response.data);
    } catch (error: any) {
      if (requestId === detailRequestRef.current) setDetailError(error?.message || 'Failed to load details');
    } finally {
      if (requestId === detailRequestRef.current) setDetailLoading(false);
    }
  }, []);

  const closeDetail = () => {
    detailRequestRef.current += 1;
    setDetailOpen(false);
    setDetailLoading(false);
  };

  const fillEditor = useCallback(
    (record: DiscoveryDetail) => {
      setPreviewClearedByMediaChange(false);
      editorForm.setFieldsValue({
        name: record.name,
        description: record.description,
        mediaType: record.mediaType,
        coverUrl: record.coverUrl,
        mediaUrl: record.mediaUrl,
        previewVideoUrl: record.previewVideoUrl,
        sortOrder: record.sortOrder ?? 0,
        status: record.status ?? '0',
        promptText: record.promptText
      });
      if (record.mediaType === 'image') {
        setCoverDimensions({ width: record.mediaWidth, height: record.mediaHeight });
        setVideoDimensions(undefined);
      } else {
        setCoverDimensions(undefined);
        setVideoDimensions({ width: record.mediaWidth, height: record.mediaHeight });
      }
    },
    [editorForm]
  );

  const openAdd = () => {
    editorRequestRef.current += 1;
    setEditingRecord(null);
    setEditorError('');
    setCoverDimensions(undefined);
    setVideoDimensions(undefined);
    setPreviewClearedByMediaChange(false);
    setUploadingFields(new Set());
    editorForm.resetFields();
    editorForm.setFieldsValue({ mediaType: 'image', sortOrder: 0, status: '0' });
    setEditorOpen(true);
  };

  const openEdit = async (record: DiscoveryContent) => {
    const requestId = ++editorRequestRef.current;
    setEditingRecord(record);
    setEditorOpen(true);
    setEditorLoading(true);
    setEditorError('');
    setPreviewClearedByMediaChange(false);
    setUploadingFields(new Set());
    editorForm.resetFields();
    try {
      const response = await getDiscoveryDetail(record.id);
      if (requestId !== editorRequestRef.current) return;
      setEditingRecord(response.data);
      fillEditor(response.data);
    } catch (error: any) {
      if (requestId === editorRequestRef.current) setEditorError(error?.message || 'Failed to load edit data');
    } finally {
      if (requestId === editorRequestRef.current) setEditorLoading(false);
    }
  };

  const closeEditor = () => {
    if (hasUploadInProgress) {
      message.warning('File still uploading; wait for it to finish before closing');
      return;
    }
    editorRequestRef.current += 1;
    setEditorLoading(false);
    setEditorOpen(false);
  };

  const changeMediaType = (nextType: DiscoveryMediaType) => {
    setPreviewClearedByMediaChange(false);
    if (nextType === 'image') {
      editorForm.setFieldValue('mediaUrl', null);
      editorForm.setFieldValue('previewVideoUrl', null);
      setVideoDimensions(undefined);
    } else {
      setVideoDimensions(undefined);
    }
  };

  const handleMainVideoFileChanged = () => {
    const result = reconcilePreviewVideoUrl(editorForm.getFieldValue('previewVideoUrl'), true);
    if (!result.cleared) return;
    editorForm.setFieldValue('previewVideoUrl', result.previewVideoUrl);
    setPreviewClearedByMediaChange(true);
  };

  const saveEditor = async () => {
    if (hasUploadInProgress) {
      message.warning('File still uploading; wait for it to finish');
      return;
    }
    let values: EditorValues;
    try {
      values = await editorForm.validateFields();
    } catch {
      return;
    }

    setSaving(true);
    try {
      const dimensionSource = values.mediaType === 'image' ? values.coverUrl : values.mediaUrl;
      let dimensions = values.mediaType === 'image' ? coverDimensions : videoDimensions;
      if (!dimensions && dimensionSource) {
        dimensions = await readMediaDimensions(dimensionSource, values.mediaType);
        if (values.mediaType === 'image') setCoverDimensions(dimensions);
        else setVideoDimensions(dimensions);
      }
      if (!dimensions || dimensions.width <= 0 || dimensions.height <= 0) {
        message.error(`Unable to read ${values.mediaType === 'image' ? 'Image' : 'Video'} actual width and height; upload again`);
        return;
      }

      const payload: DiscoverySavePayload = {
        name: values.name.trim(),
        description: values.description.trim(),
        mediaType: values.mediaType,
        coverUrl: values.coverUrl,
        mediaUrl: values.mediaType === 'image' ? null : values.mediaUrl || null,
        previewVideoUrl: values.mediaType === 'video' ? values.previewVideoUrl || null : null,
        mediaWidth: dimensions.width,
        mediaHeight: dimensions.height,
        promptText: values.promptText?.trim() || null,
        sortOrder: values.sortOrder ?? 0,
        status: values.status
      };
      if (editingRecord) await editDiscovery({ ...payload, id: editingRecord.id });
      else await addDiscovery(payload);

      message.success(
        editingRecord?.reviewStatus === 'APPROVED' ? 'Changes applied directly' : editingRecord ? 'Updated successfully' : 'Added successfully'
      );
      setEditorOpen(false);
      loadList();
      if (detailOpen && editingRecord && editingRecord.id === detail?.id) openDetail(editingRecord);
    } catch (error: any) {
      if (/Unable to read/.test(error?.message || '')) {
        message.error(error.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const openReview = (record: DiscoveryContent, action: DiscoveryReviewAction) => {
    setReviewTarget(record);
    setReviewAction(action);
    reviewForm.resetFields();
    setReviewOpen(true);
  };

  const submitReview = async (values: ReviewValues) => {
    if (!reviewTarget) return;
    const meta = REVIEW_ACTION_META[reviewAction];
    const reason = values.reason?.trim() || '';
    if (meta.reasonRequired && !reason) {
      reviewForm.setFields([{ name: 'reason', errors: ['Enter a reason'] }]);
      return;
    }
    setReviewSubmitting(true);
    try {
      await reviewDiscovery({ id: reviewTarget.id, action: reviewAction, reason: reason || null });
      const restoring =
        reviewAction === 'APPROVE' && canRestoreDiscoveryContent(reviewTarget.sourceType, reviewTarget.reviewStatus);
      message.success(
        restoring
          ? 'Publication restored'
          : reviewAction === 'APPROVE'
            ? 'Approved'
            : reviewAction === 'REJECT'
              ? 'Rejected'
              : 'Revoked'
      );
      setReviewOpen(false);
      if (detailOpen && detail?.id === reviewTarget.id) closeDetail();
      loadList();
    } finally {
      setReviewSubmitting(false);
    }
  };

  const confirmRemove = (record: DiscoveryContent) => {
    Modal.confirm({
      title: 'Delete discovery content',
      content: `Delete “${record.name}”? It cannot be restored from the admin afterwards.`,
      okText: 'Confirm delete',
      cancelText: 'Cancel',
      okButtonProps: { danger: true },
      centered: true,
      autoFocusButton: 'cancel',
      onOk: async () => {
        await removeDiscovery(record.id);
        message.success('Deleted successfully');
        if (detailOpen && detail?.id === record.id) closeDetail();
        loadList();
      }
    });
  };

  const actionButtons = (record: DiscoveryContent, compact = false, hideDetail = false) => (
    <Space size={compact ? 2 : 8} wrap>
      {canQuery && !hideDetail && (
        <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => openDetail(record)}>
          Details
        </Button>
      )}
      {canEdit && canQuery && (
        <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEdit(record)}>
          Edit
        </Button>
      )}
      {canReview && record.reviewStatus === 'PENDING' && (
        <>
          <Button type="link" size="small" icon={<CheckCircleOutlined />} onClick={() => openReview(record, 'APPROVE')}>
            Approve
          </Button>
          <Button type="link" size="small" danger icon={<StopOutlined />} onClick={() => openReview(record, 'REJECT')}>
            Reject
          </Button>
        </>
      )}
      {canReview && record.reviewStatus === 'APPROVED' && (
        <Button type="link" size="small" danger icon={<UndoOutlined />} onClick={() => openReview(record, 'REVOKE')}>
          Revoke
        </Button>
      )}
      {canReview && canRestoreDiscoveryContent(record.sourceType, record.reviewStatus) && (
        <Button type="link" size="small" icon={<CheckCircleOutlined />} onClick={() => openReview(record, 'APPROVE')}>
          Restore publication
        </Button>
      )}
      {canRemove && (
        <Button type="link" size="small" danger icon={<DeleteOutlined />} onClick={() => confirmRemove(record)}>
          Delete
        </Button>
      )}
    </Space>
  );

  const columns: ColumnsType<DiscoveryContent> = [
    {
      title: 'Content',
      key: 'content',
      width: 310,
      fixed: 'left',
      render: (_value, record) => (
        <div className="discovery-content-cell">
          <button
            type="button"
            className="discovery-content-cell__cover"
            aria-label={`View original parameters of ${record.name} details`}
            disabled={!canQuery}
            onClick={() => openDetail(record)}
          >
            {record.coverUrl ? <img src={record.coverUrl} alt="" loading="lazy" /> : <FileImageOutlined />}
            {record.mediaType === 'video' && (
              <span className="discovery-content-cell__play">
                <VideoCameraOutlined />
              </span>
            )}
          </button>
          <div className="discovery-content-cell__copy">
            <Typography.Text strong ellipsis={{ tooltip: record.name }}>
              {record.name}
            </Typography.Text>
            <Typography.Text type="secondary" ellipsis={{ tooltip: record.description }}>
              {record.description}
            </Typography.Text>
          </div>
        </div>
      )
    },
    { title: 'Source', dataIndex: 'sourceType', width: 125, render: sourceTag },
    { title: 'Media type', dataIndex: 'mediaType', width: 100, render: mediaTag },
    {
      title: 'Submitter',
      key: 'submitter',
      width: 160,
      render: (_value, record) => (
        <div className="discovery-submitter">
          <span>{record.submitterName || (record.sourceType === 'ADMIN' ? 'Administrator' : '--')}</span>
          {record.userId != null && <small>ID {record.userId}</small>}
        </div>
      )
    },
    { title: 'Current status', dataIndex: 'reviewStatus', width: 100, render: reviewTag },
    {
      title: 'Latest reason',
      dataIndex: 'reviewReason',
      width: 210,
      ellipsis: true,
      render: (value?: string | null) =>
        value ? (
          <Tooltip title={value}>
            <span>{value}</span>
          </Tooltip>
        ) : (
          <span className="discovery-muted">--</span>
        )
    },
    {
      title: 'Reviewed at',
      dataIndex: 'reviewTime',
      width: 170,
      render: (value: string | null, record) => (
        <div className="discovery-submitter">
          <span>{value || '--'}</span>
          {record.reviewBy && <small>Reviewer: {record.reviewBy}</small>}
        </div>
      )
    },
    {
      title: 'Sort',
      dataIndex: 'sortOrder',
      width: 80,
      align: 'center',
      render: (value?: number | null) => value ?? 0
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 330,
      fixed: 'right',
      render: (_value, record) => actionButtons(record, true)
    }
  ];

  const isRestoreReview =
    reviewAction === 'APPROVE' &&
    !!reviewTarget &&
    canRestoreDiscoveryContent(reviewTarget.sourceType, reviewTarget.reviewStatus);
  const reviewMeta = isRestoreReview
    ? {
        title: 'Restore publication',
        okText: 'Confirm restore publication',
        tip: 'Restore this admin content? It returns to approved and is published immediately.',
        danger: false,
        reasonRequired: false
      }
    : REVIEW_ACTION_META[reviewAction];

  if (!canList) {
    return (
      <div className="discovery-page">
        <PageHeader title="Discovery content" desc="Manage user-submitted and admin-added content of the discovery page" />
        <Card bordered={false}>
          <Empty description="You do not have permission to list discovery content" />
        </Card>
      </div>
    );
  }

  return (
    <div className="discovery-page">
      <PageHeader
        title="Discovery content"
        desc="Manage video and image submissions, review status and displayed content of the discovery page independently"
        extra={
          canAdd ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>
              New content
            </Button>
          ) : undefined
        }
      />

      <Card bordered={false} className="discovery-search-card">
        <Form
          form={searchForm}
          layout="inline"
          onFinish={(values) => {
            setPageNum(1);
            setSearch(cleanSearch(values));
          }}
        >
          <Form.Item name="name" label="Name">
            <Input allowClear placeholder="Enter the content name" prefix={<SearchOutlined />} />
          </Form.Item>
          <Form.Item name="mediaType" label="Media type">
            <Select allowClear placeholder="All types" options={MEDIA_TYPE_OPTIONS} />
          </Form.Item>
          <Form.Item name="sourceType" label="Source">
            <Select allowClear placeholder="All sources" options={SOURCE_TYPE_OPTIONS} />
          </Form.Item>
          <Form.Item name="reviewStatus" label="Review status">
            <Select allowClear placeholder="All statuses" options={REVIEW_STATUS_OPTIONS} />
          </Form.Item>
          <Form.Item className="discovery-search-card__actions">
            <Space>
              <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
                Search
              </Button>
              <Button
                icon={<ReloadOutlined />}
                onClick={() => {
                  searchForm.resetFields();
                  setPageNum(1);
                  setSearch({});
                }}
              >
                Reset
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>

      <Card bordered={false} className="discovery-table-card">
        <div className="discovery-table-card__head">
          <div>
            <strong>Content list</strong>
            <span>Total  {total}  items</span>
          </div>
          <Button icon={<ReloadOutlined />} loading={listLoading} onClick={loadList}>
            Refresh
          </Button>
        </div>
        {listError && (
          <Alert
            type="error"
            showIcon
            message="Failed to load list"
            description={listError}
            action={
              <Button size="small" onClick={loadList}>
                Retry
              </Button>
            }
            className="discovery-list-alert"
          />
        )}
        <Table<DiscoveryContent>
          rowKey="id"
          loading={listLoading}
          columns={columns}
          dataSource={records}
          scroll={{ x: 1585 }}
          pagination={{
            current: pageNum,
            pageSize,
            total,
            showSizeChanger: true,
            showQuickJumper: total > pageSize * 2,
            showTotal: (value) => `Total ${value} items`,
            onChange: (nextPage, nextSize) => {
              setPageNum(nextSize !== pageSize ? 1 : nextPage);
              setPageSize(nextSize);
            }
          }}
          locale={{ emptyText: <Empty description={listError ? 'Cannot get content right now' : 'No matching discovery content'} /> }}
        />
      </Card>

      <Drawer
        title={detail?.name || 'Discovery content details'}
        open={detailOpen}
        width="min(780px, 100vw)"
        destroyOnClose
        onClose={closeDetail}
        footer={
          detail ? <div className="discovery-drawer-footer">{actionButtons(detail, false, true)}</div> : undefined
        }
      >
        <Spin spinning={detailLoading}>
          {detailError ? (
            <Alert
              type="error"
              showIcon
              message="Failed to load details"
              description={detailError}
              action={
                detailTarget ? (
                  <Button size="small" onClick={() => openDetail(detailTarget)}>
                    Retry
                  </Button>
                ) : undefined
              }
            />
          ) : detail ? (
            <div className="discovery-detail">
              <div className="discovery-detail__media">
                {detail.mediaType === 'video' ? (
                  <video
                    src={detail.previewVideoUrl || detail.mediaUrl || undefined}
                    poster={detail.coverUrl}
                    controls
                    controlsList="nodownload"
                    preload="metadata"
                  />
                ) : (
                  <Image
                    src={detail.coverUrl}
                    alt={detail.name}
                    fallback="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='720' height='405'%3E%3Crect width='100%25' height='100%25' fill='%23f1f5f9'/%3E%3C/svg%3E"
                  />
                )}
              </div>
              {detail.mediaType === 'video' &&
                detail.previewVideoUrl &&
                detail.mediaUrl &&
                detail.previewVideoUrl !== detail.mediaUrl && (
                  <details className="discovery-detail__original">
                    <summary>View original video</summary>
                    <video
                      src={detail.mediaUrl}
                      poster={detail.coverUrl}
                      controls
                      controlsList="nodownload"
                      preload="none"
                    />
                  </details>
                )}
              <div className="discovery-detail__headline">
                <div>
                  <Space wrap>
                    {mediaTag(detail.mediaType)}
                    {sourceTag(detail.sourceType)}
                    {reviewTag(detail.reviewStatus)}
                    {displayStatus(detail.status)}
                  </Space>
                  <h3>{detail.name}</h3>
                </div>
                <span>
                  {detail.mediaWidth} × {detail.mediaHeight}
                  {detail.aspectRatio ? ` · ${detail.aspectRatio}` : ''}
                </span>
              </div>
              <Typography.Paragraph className="discovery-detail__description">
                {detail.description}
              </Typography.Paragraph>
              <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
                <Descriptions.Item label="Content ID">{detail.id}</Descriptions.Item>
                <Descriptions.Item label="Sort">{detail.sortOrder ?? 0}</Descriptions.Item>
                <Descriptions.Item label="Submitter">
                  {detail.submitterName || (detail.sourceType === 'ADMIN' ? 'Administrator' : '--')}
                  {detail.userId != null ? ` (${detail.userId})` : ''}
                </Descriptions.Item>
                <Descriptions.Item label="Reviewed at">{detail.reviewTime || '--'}</Descriptions.Item>
                <Descriptions.Item label="Latest reviewer">{detail.reviewBy || '--'}</Descriptions.Item>
                <Descriptions.Item label="Published at">{detail.publishTime || '--'}</Descriptions.Item>
                <Descriptions.Item label="Created at">{detail.createTime || '--'}</Descriptions.Item>
                <Descriptions.Item label="Updated at">{detail.updateTime || '--'}</Descriptions.Item>
                <Descriptions.Item label="Ratio source" span={2}>
                  {detail.ratioSource || '--'}
                </Descriptions.Item>
                <Descriptions.Item label="Latest reason" span={2}>
                  {detail.reviewReason || '--'}
                </Descriptions.Item>
                {detail.promptText && (
                  <Descriptions.Item label="Reserved prompt" span={2}>
                    <Typography.Paragraph copyable ellipsis={{ rows: 3, expandable: true, symbol: 'Expand' }}>
                      {detail.promptText}
                    </Typography.Paragraph>
                  </Descriptions.Item>
                )}
              </Descriptions>
              <section className="discovery-review-history" aria-labelledby="discovery-review-history-title">
                <div className="discovery-review-history__head">
                  <h4 id="discovery-review-history-title">Review records</h4>
                  <span>{detail.reviewLogs?.length || 0}  items</span>
                </div>
                {detail.reviewLogs?.length ? (
                  <Timeline items={detail.reviewLogs.map(reviewLogItem)} />
                ) : (
                  <div className="discovery-review-history__empty">
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No review records" />
                  </div>
                )}
              </section>
            </div>
          ) : !detailLoading ? (
            <Empty description="No details" />
          ) : (
            <div className="discovery-detail-skeleton" />
          )}
        </Spin>
      </Drawer>

      <Modal
        title={editingRecord ? 'Edit discovery content' : 'New discovery content'}
        open={editorOpen}
        width="min(820px, calc(100vw - 24px))"
        onCancel={closeEditor}
        onOk={saveEditor}
        okText={editingRecord ? 'Save changes' : 'Confirm add'}
        cancelText="Cancel"
        confirmLoading={saving}
        okButtonProps={{ disabled: editorLoading || !!editorError || hasUploadInProgress }}
        cancelButtonProps={{ disabled: saving }}
        maskClosable={!hasUploadInProgress && !saving}
        keyboard={!hasUploadInProgress && !saving}
        destroyOnClose
        afterClose={() => {
          editorForm.resetFields();
          setEditingRecord(null);
          setEditorError('');
          setCoverDimensions(undefined);
          setVideoDimensions(undefined);
          setPreviewClearedByMediaChange(false);
          setUploadingFields(new Set());
        }}
      >
        <Spin spinning={editorLoading}>
          {editorError ? (
            <Alert type="error" showIcon message="Failed to load edit data" description={editorError} />
          ) : (
            <Form form={editorForm} layout="vertical" requiredMark="optional" className="discovery-editor-form">
              {editingRecord?.reviewStatus === 'APPROVED' && (
                <Alert
                  type="info"
                  showIcon
                  message="This content is already approved"
                  description="Admin changes take effect directly and do not go back to pending review."
                />
              )}
              <Row gutter={16}>
                <Col xs={24} md={16}>
                  <Form.Item
                    name="name"
                    label="Content name"
                    rules={[
                      { required: true, whitespace: true, message: 'Enter the content name' },
                      {
                        max: DISCOVERY_NAME_MAX_LENGTH,
                        message: `Content name cannot exceed ${DISCOVERY_NAME_MAX_LENGTH} characters`
                      }
                    ]}
                  >
                    <Input
                      autoFocus
                      placeholder="Enter a name easy to identify and display"
                      maxLength={DISCOVERY_NAME_MAX_LENGTH}
                      showCount
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name="mediaType" label="Media type" rules={[{ required: true, message: 'Select media type' }]}>
                    <Radio.Group
                      optionType="button"
                      buttonStyle="solid"
                      options={MEDIA_TYPE_OPTIONS}
                      onChange={(event) => changeMediaType(event.target.value)}
                    />
                  </Form.Item>
                </Col>
              </Row>
              <Form.Item
                name="description"
                label="Content description"
                rules={[
                  { required: true, whitespace: true, message: 'Enter a content description' },
                  { max: 1000, message: 'Description cannot exceed 1000 characters' }
                ]}
              >
                <Input.TextArea rows={4} maxLength={1000} showCount placeholder="Describe the theme, highlights and use cases" />
              </Form.Item>

              <div className="form-section-title">
                {mediaType === 'image' ? 'Main image' : 'Media file'}
                <span className="form-section-title__desc">Limits are read live from file storage settings</span>
              </div>
              <Row gutter={16}>
                <Col xs={24} md={mediaType === 'video' ? 12 : 24}>
                  <Form.Item
                    name="coverUrl"
                    label={mediaType === 'image' ? 'Discovery image' : 'Video cover'}
                    rules={[{ required: true, message: mediaType === 'image' ? 'Upload a discovery image' : 'Upload a video cover' }]}
                  >
                    <MediaUploader
                      kind="image"
                      limits={uploadLimits}
                      limitsLoading={limitsLoading}
                      disabled={saving}
                      onMetadata={setCoverDimensions}
                      onUploadingChange={(uploading) => setUploadState('coverUrl', uploading)}
                    />
                  </Form.Item>
                </Col>
                {mediaType === 'video' && (
                  <Col xs={24} md={12}>
                    <Form.Item name="mediaUrl" label="Original video" rules={[{ required: true, message: 'Upload the original video' }]}>
                      <MediaUploader
                        kind="video"
                        limits={uploadLimits}
                        limitsLoading={limitsLoading}
                        disabled={saving || uploadingFields.has('previewVideoUrl')}
                        onMetadata={setVideoDimensions}
                        onFileChanged={handleMainVideoFileChanged}
                        onUploadingChange={(uploading) => setUploadState('mediaUrl', uploading)}
                      />
                    </Form.Item>
                  </Col>
                )}
              </Row>
              {mediaType === 'video' && (
                <>
                  {previewClearedByMediaChange && (
                    <Alert
                      className="discovery-preview-reset-alert"
                      type="warning"
                      showIcon
                      message="Preview video cleared"
                      description="The main video was replaced or removed; the old preview may not match. Upload again if you need a preview version."
                    />
                  )}
                  <Form.Item
                    name="previewVideoUrl"
                    label="Preview video (optional)"
                    extra="Upload a lighter preview version; details play the preview first, or the original if none."
                  >
                    <MediaUploader
                      kind="video"
                      limits={uploadLimits}
                      limitsLoading={limitsLoading}
                      disabled={saving || uploadingFields.has('mediaUrl')}
                      onFileChanged={() => setPreviewClearedByMediaChange(false)}
                      onUploadingChange={(uploading) => setUploadState('previewVideoUrl', uploading)}
                    />
                  </Form.Item>
                </>
              )}

              <details className="discovery-editor-form__advanced">
                <summary>Advanced settings</summary>
                <Row gutter={16}>
                  <Col xs={24} sm={12}>
                    <Form.Item name="sortOrder" label="Sort value" tooltip="Lower numbers come first">
                      <InputNumber min={0} max={999999} precision={0} style={{ width: '100%' }} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item name="status" label="Display switch" rules={[{ required: true, message: 'Select display status' }]}>
                      <Select
                        options={[
                          { label: 'Enabled', value: '0' },
                          { label: 'Disabled', value: '1' }
                        ]}
                      />
                    </Form.Item>
                  </Col>
                </Row>
                <Form.Item
                  name="promptText"
                  label="Prompt (reserved)"
                  extra="For future content understanding or generation; not shown on the discovery page."
                >
                  <Input.TextArea rows={3} maxLength={4000} showCount placeholder="Optional" />
                </Form.Item>
              </details>
            </Form>
          )}
        </Spin>
      </Modal>

      <Modal
        title={reviewMeta.title}
        open={reviewOpen}
        onCancel={() => !reviewSubmitting && setReviewOpen(false)}
        onOk={() => reviewForm.submit()}
        okText={reviewMeta.okText}
        cancelText="Cancel"
        confirmLoading={reviewSubmitting}
        okButtonProps={{ danger: reviewMeta.danger }}
        cancelButtonProps={{ disabled: reviewSubmitting }}
        maskClosable={!reviewSubmitting}
        keyboard={!reviewSubmitting}
        centered
        destroyOnClose
      >
        <Alert
          type={reviewMeta.danger ? 'warning' : 'info'}
          showIcon
          message={reviewTarget?.name}
          description={reviewMeta.tip}
          className="discovery-review-alert"
        />
        <Form form={reviewForm} layout="vertical" onFinish={submitReview}>
          <Form.Item
            name="reason"
            label={reviewMeta.reasonRequired ? 'Reason' : 'Review comment (optional)'}
            rules={
              reviewMeta.reasonRequired
                ? [
                    { required: true, whitespace: true, message: 'Enter a reason' },
                    { max: 500, message: 'Reason cannot exceed 500 characters' }
                  ]
                : [{ max: 500, message: 'Review comment cannot exceed 500 characters' }]
            }
          >
            <Input.TextArea
              autoFocus
              rows={4}
              maxLength={500}
              showCount
              placeholder={reviewMeta.reasonRequired ? 'Enter the reason for this action' : 'Review notes (optional)'}
              onPressEnter={(event) => {
                if ((event.ctrlKey || event.metaKey) && !reviewSubmitting) reviewForm.submit();
              }}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
