import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Card, Drawer, Tabs, Table, Form, Input, Select, Button, Space, Tag, Modal, Descriptions, Empty, Spin, Image, message
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  listAuditProject, listAuditMovie, listAuditEpisode, listAuditRecord,
  getProjectAuditDetail, getMovieAuditDetail, getEpisodeAuditDetail,
  auditProject, auditEpisode
} from '@/api/aid/audit';
import {
  PROJECT_STATUS_OPTIONS, EPISODE_STATUS_OPTIONS, getLabelByValue, getAntdTagColor
} from '@/utils/enums';
import { useAuth } from '@/hooks/useAuth';
import PageHeader from '@/components/PageHeader';
import './style.less';

/** 审核动作枚举（与后端 AuditActionEnum 一致） */
const AUDIT_ACTION_OPTIONS = [
  { label: 'Submit for review', value: 1 },
  { label: 'Approved', value: 2 },
  { label: 'Review rejected', value: 3 },
  { label: 'Work published', value: 4 },
  { label: 'Taken down by admin', value: 5 },
  { label: 'Review withdrawn', value: 6 }
];
/** 审核对象类型枚举（与后端 AuditTargetTypeEnum 一致） */
const AUDIT_TARGET_OPTIONS = [
  { label: 'Projects', value: 'project' },
  { label: 'Series', value: 'episode' }
];
/** 审核中状态值（项目/剧集通用） */
const STATUS_AUDITING = 3;
/** 成片导出状态文案 */
const EXPORT_STATUS_TEXT: Record<number, string> = { 0: 'Not exported', 1: 'Compositing', 2: 'Export succeeded', 3: 'Export failed' };
/** 生成模式文案 */
const GEN_MODE_TEXT: Record<string, string> = { economy: 'Economy mode', performance: 'Performance mode' };
/** 创作模式文案 */
const CREATION_MODE_TEXT: Record<string, string> = { i2v: 'Image to video', multi: 'Multi-reference video' };

type AuditKind = 'project' | 'movie' | 'episode';

/** 列表数据通用 hook：按 tab 激活时懒加载，统一管理分页/搜索/刷新 */
function useAuditList(fetchFn: (q: any) => Promise<any>, enabled: boolean) {
  const [loading, setLoading] = useState(false);
  const [list, setList] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState<Record<string, any>>({});

  const load = useCallback(() => {
    setLoading(true);
    fetchFn({ ...search, pageNum, pageSize })
      .then((res: any) => {
        setList(res.data || []);
        setTotal(res.total || 0);
      })
      .finally(() => setLoading(false));
  }, [fetchFn, search, pageNum, pageSize]);

  useEffect(() => {
    if (enabled) load();
  }, [enabled, load]);

  return {
    loading, list, total, pageNum, pageSize,
    setPage: (p: number, s: number) => { setPageNum(p); setPageSize(s); },
    applySearch: (v: Record<string, any>) => { setPageNum(1); setSearch(v); },
    resetSearch: () => { setPageNum(1); setSearch({}); },
    reload: load
  };
}

/** 状态标签 */
function StatusTag({ options, value }: { options: any[]; value: number }) {
  return <Tag color={getAntdTagColor(options, value)}>{getLabelByValue(options, value)}</Tag>;
}

/** 电影/剧集 彩色标签 */
function BizTag({ text }: { text?: string }) {
  if (!text) return <span>--</span>;
  return <Tag color={text === '电影' ? 'geekblue' : 'cyan'}>{text}</Tag>;
}

interface SearchField {
  name: string;
  placeholder: string;
  type?: 'input' | 'select';
  options?: any[];
  width?: number;
}

export default function ComicAudit() {
  const { hasPermi } = useAuth();
  const canAudit = hasPermi('aid:audit:audit');
  const canQuery = hasPermi('aid:audit:query');

  const [activeTab, setActiveTab] = useState<string>('project');

  // 四个列表（按激活 tab 懒加载）
  const project = useAuditList(listAuditProject, activeTab === 'project');
  const movie = useAuditList(listAuditMovie, activeTab === 'movie');
  const episode = useAuditList(listAuditEpisode, activeTab === 'episode');
  const record = useAuditList(listAuditRecord, activeTab === 'record');

  // 各 tab 的搜索表单实例
  const [projectForm] = Form.useForm();
  const [movieForm] = Form.useForm();
  const [episodeForm] = Form.useForm();
  const [recordForm] = Form.useForm();

  // 审核详情弹窗
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailKind, setDetailKind] = useState<AuditKind>('project');
  const [detail, setDetail] = useState<any>({});
  const [detailLoading, setDetailLoading] = useState(false);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const isAuditing = (status: number) => status === STATUS_AUDITING;

  // 按 kind 取对应列表 hook，用于审核后刷新
  const listOf = (kind: AuditKind) => (kind === 'project' ? project : kind === 'movie' ? movie : episode);

  /** ===== 审核详情 ===== */
  const openDetail = (kind: AuditKind, row: any) => {
    setDetailKind(kind);
    setReason('');
    setDetail({});
    setDetailOpen(true);
    setDetailLoading(true);
    const api = kind === 'project' ? getProjectAuditDetail : kind === 'movie' ? getMovieAuditDetail : getEpisodeAuditDetail;
    api(row.id)
      .then((res: any) => setDetail(res.data || {}))
      .finally(() => setDetailLoading(false));
  };
  const closeDetail = () => {
    if (videoRef.current) videoRef.current.pause();
    setDetailOpen(false);
  };

  /** ===== 审核动作（项目/电影走 auditProject，剧集走 auditEpisode） ===== */
  const callAudit = (kind: AuditKind, id: number, pass: boolean, reasonText: string | null) =>
    (kind === 'episode' ? auditEpisode : auditProject)({ id, pass, reason: reasonText });

  const submitFromDetail = (pass: boolean) => {
    if (!pass && !reason.trim()) {
      message.warning('Enter a rejection reason');
      return;
    }
    setSubmitting(true);
    callAudit(detailKind, detail.id, pass, reason.trim() || null)
      .then(() => {
        message.success(pass
          ? (detailKind === 'episode' ? 'Approved' : detail.isPublic === '1' ? 'Approved and updated' : 'Approved and auto-published')
          : 'Rejected');
        closeDetail();
        listOf(detailKind).reload();
      })
      .finally(() => setSubmitting(false));
  };

  const quickApprove = (kind: AuditKind, row: any) => {
    const autoPublish = kind !== 'episode' && row.isPublic !== '1';
    const updatePublished = kind !== 'episode' && row.isPublic === '1';
    Modal.confirm({
      title: autoPublish ? 'Approve and publish' : updatePublished ? 'Approve and update' : 'Approved',
      content: autoPublish
        ? 'Approve and auto-publish? Check “Review details” first to confirm the content.'
        : updatePublished
          ? 'Approve and update the live version? Compare the pending and live versions first.'
        : 'Approve? If the parent work is public, this episode is playable immediately.',
      okText: autoPublish ? 'Confirm approve and publish' : updatePublished ? 'Confirm approve and update' : 'Confirm approval',
      cancelText: 'Cancel',
      onOk: () => callAudit(kind, row.id, true, null).then(() => {
        message.success(autoPublish ? 'Approved and auto-published' : updatePublished ? 'Approved and updated' : 'Approved');
        listOf(kind).reload();
      })
    });
  };

  const quickReject = (kind: AuditKind, row: any) => {
    let rejectReason = '';
    Modal.confirm({
      title: 'Reject',
      content: (
        <Input.TextArea
          rows={3}
          maxLength={500}
          showCount
          placeholder="Enter the rejection reason (shown to the user)"
          onChange={(e) => { rejectReason = e.target.value; }}
        />
      ),
      okText: 'Confirm rejection',
      okButtonProps: { danger: true },
      cancelText: 'Cancel',
      onOk: () => {
        if (!rejectReason.trim()) {
          message.warning('Enter a rejection reason');
          return Promise.reject(new Error('reason required'));
        }
        return callAudit(kind, row.id, false, rejectReason.trim()).then(() => { message.success('Rejected'); listOf(kind).reload(); });
      }
    });
  };

  /** ===== 通用渲染：搜索栏 ===== */
  const renderSearch = (form: any, state: any, fields: SearchField[]) => (
    <Card className="page-card" bordered={false}>
      <Form form={form} layout="inline" onFinish={(v) => state.applySearch(v)} style={{ rowGap: 8 }}>
        {fields.map((f) => (
          <Form.Item name={f.name} key={f.name}>
            {f.type === 'select' ? (
              <Select placeholder={f.placeholder} allowClear style={{ width: f.width || 150 }} options={f.options} />
            ) : (
              <Input placeholder={f.placeholder} allowClear style={{ width: f.width || 150 }} />
            )}
          </Form.Item>
        ))}
        <Form.Item>
          <Space>
            <Button type="primary" htmlType="submit">Search</Button>
            <Button onClick={() => { form.resetFields(); state.resetSearch(); }}>Reset</Button>
          </Space>
        </Form.Item>
      </Form>
    </Card>
  );

  /** ===== 通用渲染：操作列 ===== */
  const opColumn = (kind: AuditKind): any => ({
    title: 'Actions',
    key: 'op',
    width: 220,
    fixed: 'right',
    render: (_: any, row: any) => (
      <Space size={4}>
        {canQuery && <Button type="link" size="small" onClick={() => openDetail(kind, row)}>Review details</Button>}
        {canAudit && <Button type="link" size="small" disabled={!isAuditing(row.status)} onClick={() => quickApprove(kind, row)}>Approve</Button>}
        {canAudit && <Button type="link" size="small" danger disabled={!isAuditing(row.status)} onClick={() => quickReject(kind, row)}>Reject</Button>}
      </Space>
    )
  });

  /** ===== 通用渲染：表格（含分页） ===== */
  const renderTable = (state: any, columns: ColumnsType<any>) => (
    <Card className="page-card" bordered={false}>
      <Table
        rowKey="id"
        size="middle"
        loading={state.loading}
        columns={columns}
        dataSource={state.list}
        scroll={{ x: 'max-content' }}
        pagination={{
          current: state.pageNum,
          pageSize: state.pageSize,
          total: state.total,
          showSizeChanger: true,
          showTotal: (t: number) => `Total ${t} items`,
          onChange: (p: number, s: number) => state.setPage(p, s)
        }}
      />
    </Card>
  );

  /** ===== 各 tab 列定义 ===== */
  const projectColumns: ColumnsType<any> = [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'Project name', dataIndex: 'projectName', ellipsis: true },
    { title: 'User ID', dataIndex: 'userId', width: 90 },
    { title: 'Status', dataIndex: 'status', width: 100, render: (v: number) => <StatusTag options={PROJECT_STATUS_OPTIONS} value={v} /> },
    { title: 'Rejection reason', dataIndex: 'statusReason', ellipsis: true },
    { title: 'Submitted at', dataIndex: 'updateTime', width: 165 },
    opColumn('project')
  ];

  const movieColumns: ColumnsType<any> = [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'Movie name', dataIndex: 'projectName', ellipsis: true },
    { title: 'User ID', dataIndex: 'userId', width: 90 },
    { title: 'Status', dataIndex: 'status', width: 100, render: (v: number) => <StatusTag options={PROJECT_STATUS_OPTIONS} value={v} /> },
    { title: 'Rejection reason', dataIndex: 'statusReason', ellipsis: true },
    { title: 'Submitted at', dataIndex: 'updateTime', width: 165 },
    opColumn('movie')
  ];

  const episodeColumns: ColumnsType<any> = [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'Project ID', dataIndex: 'projectId', width: 90 },
    { title: 'Type', dataIndex: 'projectTypeDesc', width: 80, render: (v: string) => <BizTag text={v} /> },
    { title: 'Episode no.', dataIndex: 'episodeNo', width: 70 },
    { title: 'Episode title', dataIndex: 'comicTitle', ellipsis: true },
    { title: 'User ID', dataIndex: 'userId', width: 90 },
    { title: 'Status', dataIndex: 'status', width: 100, render: (v: number) => <StatusTag options={EPISODE_STATUS_OPTIONS} value={v} /> },
    { title: 'Rejection reason', dataIndex: 'statusReason', ellipsis: true },
    { title: 'Submitted at', dataIndex: 'updateTime', width: 165 },
    opColumn('episode')
  ];

  const recordColumns: ColumnsType<any> = [
    { title: 'Time', dataIndex: 'createTime', width: 165 },
    { title: 'Object type', dataIndex: 'targetTypeDesc', width: 90 },
    { title: 'Work type', dataIndex: 'bizTypeDesc', width: 90, render: (v: string) => <BizTag text={v} /> },
    { title: 'Object ID', dataIndex: 'targetId', width: 90 },
    { title: 'Work owner', dataIndex: 'ownerUserId', width: 90 },
    {
      title: 'Review action', dataIndex: 'action', width: 100,
      render: (v: number, r: any) => <Tag color={v === 2 ? 'success' : v === 3 ? 'error' : 'default'}>{r.actionDesc}</Tag>
    },
    { title: 'Status change', key: 'change', width: 110, render: (_: any, r: any) => `${r.beforeStatus} → ${r.afterStatus}` },
    { title: 'Review comment/reason', dataIndex: 'auditReason', ellipsis: true },
    { title: 'Operator', dataIndex: 'operator', width: 120 }
  ];

  const tabItems = [
    {
      key: 'project', label: 'Project review',
      children: (
        <div className="audit-tab-body">
          {renderSearch(projectForm, project, [
            { name: 'projectName', placeholder: 'Project name' },
            { name: 'userId', placeholder: 'User ID', width: 120 },
            { name: 'status', placeholder: 'Status (default: under review)', type: 'select', options: PROJECT_STATUS_OPTIONS }
          ])}
          {renderTable(project, projectColumns)}
        </div>
      )
    },
    {
      key: 'movie', label: 'Movie review',
      children: (
        <div className="audit-tab-body">
          {renderSearch(movieForm, movie, [
            { name: 'projectName', placeholder: 'Movie name' },
            { name: 'userId', placeholder: 'User ID', width: 120 },
            { name: 'status', placeholder: 'Status (default: under review)', type: 'select', options: PROJECT_STATUS_OPTIONS }
          ])}
          {renderTable(movie, movieColumns)}
        </div>
      )
    },
    {
      key: 'episode', label: 'Episode review',
      children: (
        <div className="audit-tab-body">
          {renderSearch(episodeForm, episode, [
            { name: 'projectId', placeholder: 'Project ID', width: 120 },
            { name: 'comicTitle', placeholder: 'Episode title' },
            { name: 'userId', placeholder: 'User ID', width: 120 },
            { name: 'status', placeholder: 'Status (default: under review)', type: 'select', options: EPISODE_STATUS_OPTIONS }
          ])}
          {renderTable(episode, episodeColumns)}
        </div>
      )
    },
    {
      key: 'record', label: 'Review records',
      children: (
        <div className="audit-tab-body">
          {renderSearch(recordForm, record, [
            { name: 'targetType', placeholder: 'Object type', type: 'select', options: AUDIT_TARGET_OPTIONS, width: 120 },
            { name: 'targetId', placeholder: 'Object ID', width: 120 },
            { name: 'action', placeholder: 'Review action', type: 'select', options: AUDIT_ACTION_OPTIONS, width: 130 }
          ])}
          {renderTable(record, recordColumns)}
        </div>
      )
    }
  ];

  // 详情弹窗：状态枚举与标题
  const detailStatusOptions = detailKind === 'episode' ? EPISODE_STATUS_OPTIONS : PROJECT_STATUS_OPTIONS;
  const detailTitle = detailKind === 'project' ? 'Project review details' : detailKind === 'movie' ? 'Movie review details' : 'Episode review details';
  const showVideo = detailKind === 'movie' || detailKind === 'episode';
  const showCover = detailKind === 'project' || detailKind === 'movie';
  const isMetadataReview = detail.metadataChanged === true;
  const approveText = detailKind === 'episode'
    ? 'Approved'
    : detail.isPublic === '1' ? 'Approve and update' : 'Approve and publish';

  return (
    <div className="crud-page">
      <PageHeader
        title="Workflow review"
        desc="Handle submissions for projects, movies and episodes and query review records"
      />
      <Tabs activeKey={activeTab} onChange={setActiveTab} items={tabItems} />

      <Drawer
        title={detailTitle}
        open={detailOpen}
        width={720}
        onClose={closeDetail}
        afterOpenChange={(open) => { if (!open) { setDetail({}); setReason(''); } }}
        footer={
          <Space>
            {isAuditing(detail.status) && canAudit && (
              <>
                <Button type="primary" loading={submitting} onClick={() => submitFromDetail(true)}>
                  {approveText}
                </Button>
                <Button danger loading={submitting} onClick={() => submitFromDetail(false)}>Reject</Button>
              </>
            )}
            <Button onClick={closeDetail}>Close</Button>
          </Space>
        }
      >
        <Spin spinning={detailLoading}>
          {/* 封面（项目/电影审核） */}
          {showCover && (
            <div className="audit-media-block">
              <div className="help-text audit-media-block__label">
                {isMetadataReview ? 'Cover under review' : 'Cover'}
                {isMetadataReview && <Tag color="processing" style={{ marginLeft: 4 }}>Item under review</Tag>}
              </div>
              {detail.coverUrl ? (
                <Image src={detail.coverUrl} alt="Cover" className="audit-media-block__cover" />
              ) : (
                <div className="empty-box audit-media-block__empty">
                  <Empty description="No cover" imageStyle={{ height: 60 }} />
                </div>
              )}
              {isMetadataReview && detail.publishedCoverUrl && (
                <div style={{ marginTop: 12 }}>
                  <div className="help-text audit-media-block__label">Current live cover</div>
                  <Image src={detail.publishedCoverUrl} alt="Current live cover" className="audit-media-block__cover audit-media-block__cover--online" />
                </div>
              )}
            </div>
          )}
          {/* 待审新片（重新导出提审时优先展示，本次审核对象） */}
          {showVideo && detail.pendingVideoUrl && (
            <div className="audit-media-block">
              <div className="help-text audit-media-block__label">
                New video pending review <Tag color="processing" style={{ marginLeft: 4 }}>Item under review</Tag>
              </div>
              <video
                ref={videoRef}
                src={detail.pendingVideoUrl}
                poster={detail.finalCoverUrl || detail.coverUrl || detail.comicCoverUrl}
                controls
                controlsList="nodownload"
                className="audit-media-block__video"
              />
            </div>
          )}
          {/* 成品视频（电影/剧集审核；存在待审新片时为线上旧片） */}
          {showVideo && (
            <div className="audit-media-block">
              <div className="help-text audit-media-block__label">
                Final video
                {detail.pendingVideoUrl && <Tag style={{ marginLeft: 4 }}>Old live video</Tag>}
              </div>
              {detail.finalVideoUrl ? (
                <video
                  ref={detail.pendingVideoUrl ? undefined : videoRef}
                  src={detail.finalVideoUrl}
                  poster={detail.finalCoverUrl || detail.coverUrl || detail.comicCoverUrl}
                  controls
                  controlsList="nodownload"
                  className="audit-media-block__video"
                />
              ) : (
                <div className="empty-box audit-media-block__empty audit-media-block__empty--tall">
                  <Empty description="No final video" imageStyle={{ height: 60 }} />
                </div>
              )}
              {detail.finalVideoUrl && detail.exportStatus !== 2 && (
                <div style={{ marginTop: 8 }}>
                  <Tag color="warning">Final export status: {EXPORT_STATUS_TEXT[detail.exportStatus] ?? 'Unknown'} (picture may not be final)</Tag>
                </div>
              )}
            </div>
          )}
          {/* 剧集单集封面（剧集审核） */}
          {detailKind === 'episode' && detail.comicCoverUrl && (
            <div className="audit-media-block">
              <div className="help-text audit-media-block__label">
                {isMetadataReview ? 'Episode cover under review' : 'Episode cover'}
                {isMetadataReview && <Tag color="processing" style={{ marginLeft: 4 }}>Item under review</Tag>}
              </div>
              <Image src={detail.comicCoverUrl} alt="Episode cover" className="audit-media-block__cover audit-media-block__cover--online" />
              {isMetadataReview && detail.publishedComicCoverUrl && (
                <div style={{ marginTop: 12 }}>
                  <div className="help-text audit-media-block__label">Current live episode cover</div>
                  <Image src={detail.publishedComicCoverUrl} alt="Current live episode cover" className="audit-media-block__cover audit-media-block__cover--online" />
                </div>
              )}
            </div>
          )}

          <Descriptions
            column={1}
            size="small"
            bordered
            labelStyle={{ width: 96, whiteSpace: 'nowrap', color: '#666' }}
            contentStyle={{ wordBreak: 'break-all' }}
          >
            {detailKind !== 'episode' && <Descriptions.Item label={detailKind === 'movie' ? 'Movie name' : 'Project name'}>{detail.projectName}</Descriptions.Item>}
            {detailKind !== 'episode' && isMetadataReview && <Descriptions.Item label="Live name">{detail.publishedProjectName || '--'}</Descriptions.Item>}
            {detailKind === 'episode' && <Descriptions.Item label="Parent project">{detail.projectName} ({detail.projectId})</Descriptions.Item>}
            {detailKind === 'episode' && <Descriptions.Item label="Work type"><BizTag text={detail.projectTypeDesc} /></Descriptions.Item>}
            {detailKind === 'episode' && <Descriptions.Item label="Episode title">Page {detail.episodeNo} eps ·  {detail.comicTitle}</Descriptions.Item>}
            {detailKind === 'episode' && isMetadataReview && <Descriptions.Item label="Live title">{detail.publishedComicTitle || '--'}</Descriptions.Item>}
            {detailKind !== 'episode' && <Descriptions.Item label="Work type"><BizTag text={detail.projectTypeDesc} /></Descriptions.Item>}
            <Descriptions.Item label="Author">{detail.authorNickname ? `${detail.authorNickname} (${detail.userId})` : detail.userId}</Descriptions.Item>
            <Descriptions.Item label="Aspect ratio">{detail.aspectRatio || '--'}</Descriptions.Item>
            <Descriptions.Item label="Script type">{detail.scriptType || '--'}</Descriptions.Item>
            <Descriptions.Item label="Video style">{detail.videoStyleType || '--'}</Descriptions.Item>
            <Descriptions.Item label="Generation mode">{GEN_MODE_TEXT[detail.defaultGenMode || detail.genMode] || detail.defaultGenMode || detail.genMode || '--'}</Descriptions.Item>
            <Descriptions.Item label="Creation mode">{CREATION_MODE_TEXT[detail.defaultCreationMode || detail.creationMode] || detail.defaultCreationMode || detail.creationMode || '--'}</Descriptions.Item>
            <Descriptions.Item label="Current status"><StatusTag options={detailStatusOptions} value={detail.status} /></Descriptions.Item>
            <Descriptions.Item label="Status reason">{detail.statusReason || '--'}</Descriptions.Item>
            {detailKind === 'episode' && <Descriptions.Item label="Project description">{detail.projectDesc || '--'}</Descriptions.Item>}
            <Descriptions.Item label={isMetadataReview ? (detailKind === 'episode' ? 'Pending episode description' : 'Pending description') : (detailKind === 'episode' ? 'Episode description' : 'Description')}>
              {(detailKind === 'episode' ? detail.comicDesc : detail.projectDesc) || '--'}
            </Descriptions.Item>
            {isMetadataReview && (
              <Descriptions.Item label={detailKind === 'episode' ? 'Live episode description' : 'Live description'}>
                {(detailKind === 'episode' ? detail.publishedComicDesc : detail.publishedProjectDesc) || '--'}
              </Descriptions.Item>
            )}
            {detailKind !== 'episode' && <Descriptions.Item label="Public">{detail.isPublic === '1' ? <Tag color="success">Public</Tag> : <Tag>Private</Tag>}</Descriptions.Item>}
            {detailKind !== 'episode' && <Descriptions.Item label="Published at">{detail.publishTime || '--'}</Descriptions.Item>}
            <Descriptions.Item label="Created at">{detail.createTime || '--'}</Descriptions.Item>
            <Descriptions.Item label="Submitted at">{detail.updateTime || '--'}</Descriptions.Item>
          </Descriptions>
          {isAuditing(detail.status) && canAudit && (
            <Input.TextArea
              style={{ marginTop: 16 }}
              rows={3}
              maxLength={500}
              showCount
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Review comment (optional on approval; required on rejection, shown to the user as the reason)"
            />
          )}
        </Spin>
      </Drawer>
    </div>
  );
}
