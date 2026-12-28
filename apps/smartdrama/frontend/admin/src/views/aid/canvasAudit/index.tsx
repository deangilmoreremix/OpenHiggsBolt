import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Descriptions,
  Drawer,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Spin,
  Table,
  Tabs,
  Tag
} from 'antd';
import PageHeader from '@/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { getToken } from '@/utils/auth';
import {
  actCanvasAudit,
  getCanvasAudit,
  listCanvasAudit,
  type CanvasAuditDetail,
  type CanvasAuditQuery,
  type CanvasAuditRow,
  type ReviewAction
} from '@/api/aid/canvasAudit';
import Snapshot from './Snapshot';
import { useAuditResources } from './auditResources';
import InspectData from './InspectData';
import './style.less';

const statuses = [
  { value: 'PENDING', label: 'Pending review' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CANCELLED', label: 'Revoked' }
];
const statusLabel = (value: string) => statuses.find((s) => s.value === value)?.label || value;
const statusColor = (value: string) => ({ PENDING: 'processing', APPROVED: 'success', REJECTED: 'error', CANCELLED: 'default' }[value] || 'default');
const describeError = (error: unknown) => (error instanceof Error ? error.message : 'Request failed. Please retry');
function FixedVersion({ detail, onReady }: { detail: CanvasAuditDetail; onReady?: (ready: boolean) => void }) {
  const [decoded, setDecoded] = useState(false),
    [coverDecoded, setCoverDecoded] = useState(false),
    [mediaError, setMediaError] = useState('');
  const [sceneReady, setSceneReady] = useState(false);
  const resources = useAuditResources(detail.publicationId, detail.canvas);
  const canvas = detail.canvas;
  const cover = resources.urls[String(canvas?.coverResourceId)];
  const video = resources.urls[String(canvas?.videoResourceId)];
  useEffect(() => {
    setDecoded(false);
    setCoverDecoded(false);
    setMediaError('');
    setSceneReady(false);
    onReady?.(false);
  }, [detail, onReady]);
  useEffect(() => {
    onReady?.(resources.ready && decoded && coverDecoded && sceneReady);
  }, [resources.ready, decoded, coverDecoded, sceneReady, onReady]);
  if (!canvas) return <Alert type="error" message="The server returned no frozen canvas body; cannot review" />;
  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Alert
        type="info"
        showIcon
        message="You are inspecting the version frozen at submission"
        description="Later edits by the author do not change the following. Expand node bodies, resource dependencies, scenes and source comparisons, then make a manual judgement."
      />
      {resources.error && <Alert type="error" message={resources.error} />}
      {mediaError && <Alert type="error" message={mediaError} />}
      <Alert
        type={resources.ready && decoded && coverDecoded && sceneReady ? 'success' : 'info'}
        showIcon
        message="Frozen version check progress"
        description={<Space wrap>
          <Tag color={resources.error ? 'error' : resources.ready ? 'success' : 'processing'}>Resources and dependencies: {resources.error ? 'Read failed' : resources.ready ? 'Ready' : 'Loading'}</Tag>
          <Tag color={coverDecoded ? 'success' : 'processing'}>Cover: {coverDecoded ? 'Decoded' : 'Pending decode'}</Tag>
          <Tag color={decoded ? 'success' : 'processing'}>Video: {decoded ? 'Decoded' : 'Pending decode'}</Tag>
          <Tag color={sceneReady ? 'success' : 'warning'}>Full scene: {sceneReady ? 'Restored' : 'See the specific notes in “Full scene”'}</Tag>
        </Space>}
      />
      {!resources.ready && !resources.error && <Spin tip="Loading frozen resources and full dependencies" />}
      <div className="canvas-audit-primary-media">
        {cover ? (
          <img
            src={cover}
            alt="Frozen cover under review"
            onLoad={() => setCoverDecoded(true)}
            onError={() => {
              setMediaError('Frozen cover cannot be decoded; cannot approve');
              setCoverDecoded(false);
              onReady?.(false);
            }}
          />
        ) : (
          <Empty description="Frozen cover pending load" />
        )}
        {video ? (
          <video
            key={video}
            src={video}
            controls
            preload="metadata"
            onLoadedMetadata={() => setDecoded(true)}
            onError={() => {
              setMediaError('Frozen video cannot be decoded; cannot approve');
              setDecoded(false);
              onReady?.(false);
            }}
          />
        ) : (
          <Empty description="Frozen video pending load" />
        )}
      </div>
      <Snapshot
        publicationId={detail.publicationId}
        canvas={canvas}
        resources={resources}
        onPreviewReady={setSceneReady}
      />
    </Space>
  );
}
function Comparison({ title, value }: { title: string; value?: Record<string, any> }) {
  return (
    <Card title={title} size="small">
      {value ? (
        <>
          <Alert
            type={value.available === false ? 'warning' : 'info'}
            showIcon
            message={
              value.available === false
                ? `Not comparable: ${value.reason || 'No verifiable frozen version differences'}`
                : 'Differences are for verification only and cannot by themselves determine originality, infringement or re-publication rights'
            }
          />
          <InspectData value={value} />
        </>
      ) : (
        <Alert type="warning" showIcon message="Not comparable: no verifiable frozen version differences provided" />
      )}
    </Card>
  );
}
export default function CanvasAudit() {
  const { hasPermi } = useAuth();
  const canList = hasPermi('aid:canvasAudit:list'),
    canQuery = hasPermi('aid:canvasAudit:query');
  const canReview = hasPermi('aid:canvasAudit:review'),
    canOffline = hasPermi('aid:canvasAudit:offline');
  const [form] = Form.useForm();
  const [query, setQuery] = useState<CanvasAuditQuery>({ pageNum: 1, pageSize: 20, reviewStatus: 'PENDING' });
  const [rows, setRows] = useState<CanvasAuditRow[]>([]),
    [total, setTotal] = useState(0);
  const [cleanupPending, setCleanupPending] = useState(0);
  const [loading, setLoading] = useState(false),
    [error, setError] = useState('');
  const [open, setOpen] = useState(false),
    [detail, setDetail] = useState<CanvasAuditDetail>();
  const [detailLoading, setDetailLoading] = useState(false),
    [detailError, setDetailError] = useState('');
  const [sourceDetail, setSourceDetail] = useState<CanvasAuditDetail>(),
    [publishedDetail, setPublishedDetail] = useState<CanvasAuditDetail>();
  const [sourceError, setSourceError] = useState(''),
    [comparisonLoading, setComparisonLoading] = useState(false);
  const [reason, setReason] = useState(''),
    [checked, setChecked] = useState(false),
    [ready, setReady] = useState(false);
  const [action, setAction] = useState<ReviewAction>(),
    [writing, setWriting] = useState(false);
  const listEpoch = useRef(0),
    detailEpoch = useRef(0),
    writeLock = useRef(false),
    activeId = useRef<string>();
  const mounted = useRef(true);
  const session = getToken();
  useEffect(() => {
    mounted.current = true;
    const invalidate = () => {
      listEpoch.current++;
      detailEpoch.current++;
    };
    return () => {
      mounted.current = false;
      invalidate();
    };
  }, []);
  const load = useCallback(
    async (force = false) => {
      if (!hasPermi('aid:canvasAudit:list')) return;
      const epoch = ++listEpoch.current;
      const token = getToken();
      setLoading(true);
      setError('');
      try {
        const data = await listCanvasAudit(query, force);
        if (
          mounted.current &&
          epoch === listEpoch.current &&
          token === getToken() &&
          hasPermi('aid:canvasAudit:list')
        ) {
          setRows(data?.items || []);
          setTotal(data?.total || 0);
          setCleanupPending(data?.cleanupPending || 0);
        }
      } catch (e) {
        if (mounted.current && epoch === listEpoch.current) setError(describeError(e));
      } finally {
        if (mounted.current && epoch === listEpoch.current) setLoading(false);
      }
    },
    [query, hasPermi]
  );
  useEffect(() => {
    if (canList) void load();
    else {
      listEpoch.current++;
      setRows([]);
      setTotal(0);
    }
  }, [canList, load, session]);
  const close = () => {
    if (writeLock.current) return;
    detailEpoch.current++;
    activeId.current = undefined;
    setOpen(false);
    setDetail(undefined);
    setSourceDetail(undefined);
    setPublishedDetail(undefined);
    setAction(undefined);
  };
  useEffect(() => {
    if (!canQuery) {
      detailEpoch.current++;
      activeId.current = undefined;
      setOpen(false);
      setDetail(undefined);
    }
  }, [canQuery, session]);
  const showDetail = async (publicationId: string | number, force = false) => {
    if (!hasPermi('aid:canvasAudit:query') || writeLock.current) return;
    const epoch = ++detailEpoch.current;
    const token = getToken();
    activeId.current = String(publicationId);
    setOpen(true);
    setDetail(undefined);
    setSourceDetail(undefined);
    setPublishedDetail(undefined);
    setSourceError('');
    setDetailError('');
    setDetailLoading(true);
    setReason('');
    setChecked(false);
    setReady(false);
    setAction(undefined);
    try {
      const data = await getCanvasAudit(publicationId, force);
      if (mounted.current && epoch === detailEpoch.current && token === getToken() && hasPermi('aid:canvasAudit:query'))
        setDetail(data);
    } catch (e) {
      if (mounted.current && epoch === detailEpoch.current) setDetailError(describeError(e));
    } finally {
      if (mounted.current && epoch === detailEpoch.current) setDetailLoading(false);
    }
  };
  const loadComparisons = async () => {
    if (!detail || comparisonLoading) return;
    const epoch = detailEpoch.current,
      token = getToken();
    setComparisonLoading(true);
    setSourceError('');
    try {
      const [source, published] = await Promise.all([
        detail.sourcePublicationId ? getCanvasAudit(detail.sourcePublicationId) : Promise.resolve(undefined),
        detail.publishedVersion?.publicationId
          ? getCanvasAudit(detail.publishedVersion.publicationId)
          : Promise.resolve(undefined)
      ]);
      if (
        mounted.current &&
        epoch === detailEpoch.current &&
        token === getToken() &&
        hasPermi('aid:canvasAudit:query')
      ) {
        setSourceDetail(source);
        setPublishedDetail(published);
      }
    } catch (e) {
      if (mounted.current && epoch === detailEpoch.current) setSourceError(describeError(e));
    } finally {
      if (mounted.current && epoch === detailEpoch.current) setComparisonLoading(false);
    }
  };
  const submit = async () => {
    if (!detail || !action || writeLock.current) return;
    if (
      !hasPermi(action === 'OFFLINE' ? 'aid:canvasAudit:offline' : 'aid:canvasAudit:review') ||
      !hasPermi('aid:canvasAudit:query')
    )
      return;
    if ((action === 'REJECT' || action === 'OFFLINE') && !reason.trim()) {
      setDetailError('Enter a handling reason');
      return;
    }
    if (action === 'APPROVE' && (!ready || !checked)) return;
    const token = getToken(),
      id = detail.publicationId;
    const currentAction = action;
    let resultError = '';
    writeLock.current = true;
    setWriting(true);
    setDetailError('');
    try {
      await actCanvasAudit({
        publicationId: id,
        expectedVersion: detail.stateVersion,
        action: currentAction,
        reason: reason.trim() || undefined
      });
      if (mounted.current && token === getToken()) {
        setAction(undefined);
        setChecked(false);
        setReady(false);
        setDetail(undefined);
      }
    } catch (e) {
      resultError = `${describeError(e)}. Check the refreshed frozen version; the operation is not replayed automatically.`;
      if (mounted.current && token === getToken()) {
        setAction(undefined);
        setChecked(false);
      }
    } finally {
      writeLock.current = false;
      if (mounted.current) {
        setWriting(false);
        if (token === getToken() && activeId.current === String(id)) {
          void load(true);
          await showDetail(id, true);
          if (resultError && mounted.current) setDetailError(resultError);
        }
      }
    }
  };
  const chooseAction = (value: ReviewAction) => {
    setAction(value);
    setReason('');
  };
  return (
    <div className="canvas-audit-page">
      <PageHeader title="Canvas review" desc="Review complete works by frozen published version; review, query and takedown permissions are controlled separately." />
      {!canList ? (
        <Alert type="warning" message="No permission to list canvas reviews" />
      ) : (
        <Card>
          <Form
            form={form}
            layout="inline"
            initialValues={{ reviewStatus: 'PENDING' }}
            onFinish={(values) =>
              setQuery({ ...query, ...values, keyword: values.keyword?.trim() || undefined, pageNum: 1 })
            }
          >
            <Form.Item name="keyword" label="Work keyword">
              <Input allowClear maxLength={100} />
            </Form.Item>
            <Form.Item name="reviewStatus" label="Review status">
              <Select allowClear style={{ width: 140 }} options={statuses} />
            </Form.Item>
            <Form.Item>
              <Space>
                <Button htmlType="submit" type="primary">
                  Search
                </Button>
                <Button
                  onClick={() => {
                    form.resetFields();
                    setQuery({ pageNum: 1, pageSize: 20, reviewStatus: 'PENDING' });
                  }}
                >
                  Reset
                </Button>
                <Button loading={loading} onClick={() => void load(true)}>
                  Refresh
                </Button>
              </Space>
            </Form.Item>
          </Form>
          {error && <Alert type="error" showIcon message={error} />}
          {cleanupPending > 0 && (
            <Alert type="warning" showIcon message={`There are ${cleanupPending} abnormal files awaiting cleanup; the server handles them by its established mechanism`} />
          )}
          <Table
            loading={loading}
            rowKey={(r) => String(r.publicationId)}
            dataSource={rows}
            scroll={{ x: 980 }}
            pagination={{
              current: query.pageNum,
              pageSize: query.pageSize,
              total,
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50, 100],
              onChange: (pageNum, pageSize) => setQuery({ ...query, pageNum, pageSize })
            }}
            columns={[
              { title: 'Publish no.', dataIndex: 'publicationId' },
              { title: 'Work name', dataIndex: 'projectName' },
              {
                title: 'Source',
                render: (_, r) => (
                  <Tag color={r.isDerivative ? 'orange' : 'default'}>
                    {r.isDerivative ? 'Copy derivative' : 'No copy source record'}
                  </Tag>
                )
              },
              { title: 'Review status', render: (_, r) => <Tag color={statusColor(r.reviewStatus)}>{statusLabel(r.reviewStatus)}</Tag> },
              { title: 'Copying currently allowed', render: (_, r) => (r.allowCopy ? 'Yes' : 'No') },
              { title: 'Copying requested this time', render: (_, r) => (r.requestedAllowCopy ? 'Yes' : 'No') },
              {
                title: 'Actions',
                fixed: 'right',
                render: (_, r) =>
                  canQuery ? (
                    <Button onClick={() => void showDetail(r.publicationId)}>View frozen version</Button>
                  ) : (
                    <span>No query permission</span>
                  )
              }
            ]}
          />
        </Card>
      )}
      <Drawer
        open={open}
        width="min(1280px, 100vw)"
        title="Frozen published version review"
        onClose={close}
        maskClosable={!writing}
        closable={!writing}
        destroyOnClose
        extra={
          <Button
            disabled={writing || detailLoading}
            onClick={() => activeId.current && void showDetail(activeId.current, true)}
          >
            Query again
          </Button>
        }
      >
        {detailError && <Alert type="error" showIcon message={detailError} />}
        {detailLoading && <Spin tip="Query frozen version" />}
        {detail && (
          <>
            <Descriptions
              bordered
              size="small"
              column={{ xs: 1, md: 2 }}
              items={[
                'publicationId',
                'projectId',
                'projectName',
                'projectDesc',
                'stateVersion',
                'sourcePublicationId',
                'rootPublicationId',
                'contentHash',
                'reviewReason'
              ].map((key) => ({
                key,
                label: (
                  {
                    publicationId: 'Publish no.',
                    projectId: 'Project no.',
                    projectName: 'Name',
                    projectDesc: 'Summary',
                    stateVersion: 'Handling version',
                    sourcePublicationId: 'Direct source frozen version',
                    rootPublicationId: 'Root source frozen version',
                    contentHash: 'Body checksum',
                    reviewReason: 'Latest review note'
                  } as Record<string, string>
                )[key],
                children: String(detail[key] ?? 'Not provided')
              }))}
            />
            <Space wrap style={{ margin: '16px 0' }}>
              <Tag color={statusColor(detail.reviewStatus)}>{statusLabel(detail.reviewStatus)}</Tag>
              <Tag color={detail.isPublic === true ? 'green' : detail.isPublic === false ? 'default' : 'warning'}>
                {detail.isPublic === true ? 'Visibility: public' : detail.isPublic === false ? 'Visibility: private' : 'Visibility not provided'}
              </Tag>
              <Tag color={detail.isDerivative ? 'orange' : 'default'}>
                {detail.isDerivative ? 'Copy-derived work' : 'No copy source record (does not imply originality)'}
              </Tag>
              <Tag>Current copy permission: {detail.allowCopy ? 'Allowed' : 'Not allowed'}</Tag>
              <Tag>This request: {detail.requestedAllowCopy ? 'Copying allowed' : 'Copying not allowed'}</Tag>
            </Space>
            <Tabs
              onChange={(key) => {
                if (key === 'comparison') void loadComparisons();
              }}
              items={[
                {
                  key: 'current',
                  label: 'Frozen version',
                  children: (
                    <FixedVersion
                      key={String(detail.publicationId) + ':' + detail.stateVersion}
                      detail={detail}
                      onReady={setReady}
                    />
                  )
                },
                {
                  key: 'comparison',
                  label: 'Comparison with source and original published version',
                  children: (
                    <Space direction="vertical" style={{ width: '100%' }}>
                      <Comparison title="Differences from copy source" value={detail.sourceComparison} />
                      <Comparison title="Differences from current original published version" value={detail.publishedComparison} />
                      <Button loading={comparisonLoading} onClick={() => void loadComparisons()}>
                        Query source and original published frozen data
                      </Button>
                      {sourceError && <Alert type="error" message={sourceError} />}
                      <CollapseVersions title="Source frozen version at copy time" detail={sourceDetail} summary={detail.source} />
                      <CollapseVersions
                        title="Current original published version"
                        detail={publishedDetail}
                        summary={detail.publishedVersion}
                      />
                    </Space>
                  )
                },
                { key: 'records', label: 'Review records', children: <InspectData value={detail.auditRecords || []} /> }
              ]}
            />
            <Card size="small" title="Review handling" className="canvas-audit-actions">
              <Space direction="vertical" style={{ width: '100%' }}>
                <Checkbox checked={checked} disabled={!ready || writing} onChange={(e) => setChecked(e.target.checked)}>
                  I have manually checked the frozen video, cover, all nodes, full scene, resource dependencies and source comparison
                </Checkbox>
                {!ready && <Alert type="warning" showIcon message="Frozen version check not completed"
                  description="See the check progress above and the specific reasons in “Full scene”. Query again if file reading failed; if resources are missing or a model cannot be restored, reject and explain what needs completing." />}
                <Space wrap>
                  {canReview && detail.reviewStatus === 'PENDING' && (
                    <>
                      <Button
                        type="primary"
                        disabled={!ready || !checked || writing}
                        onClick={() => chooseAction('APPROVE')}
                      >
                        Approve and publish frozen version
                      </Button>
                      <Button danger disabled={writing} onClick={() => chooseAction('REJECT')}>
                        Reject application
                      </Button>
                    </>
                  )}
                  {canOffline && detail.isPublic === true && detail.publishedVersion?.publicationId != null
                    && String(detail.publishedVersion.publicationId) === String(detail.publicationId) && (
                    <Button danger disabled={writing} onClick={() => chooseAction('OFFLINE')}>
                      Take down work
                    </Button>
                  )}
                </Space>
                <span>Approval switches the whole frozen version; rejection keeps the original public version; takedown hides the work and revokes pending permission expansion.</span>
              </Space>
            </Card>
          </>
        )}
        {!detailLoading && !detail && !detailError && <Empty description="Select a frozen version" />}
      </Drawer>
      <Modal
        open={!!action}
        title={action === 'APPROVE' ? 'Confirm approve and publish frozen version' : action === 'REJECT' ? 'Confirm rejecting application' : 'Confirm taking down work'}
        confirmLoading={writing}
        okText="Confirm action"
        cancelText="Cancel"
        onCancel={() => {
          if (!writing) setAction(undefined);
        }}
        onOk={() => void submit()}
        okButtonProps={{ danger: action !== 'APPROVE', disabled: action !== 'APPROVE' && !reason.trim() }}
        destroyOnClose
      >
        <p>
          Publish no. {String(detail?.publicationId || '')}  · handling version {String(detail?.stateVersion || '')}
        </p>
        <Form layout="vertical">
          <Form.Item
            label={action === 'APPROVE' ? 'Review notes (optional)' : 'Handling reason (required)'}
            required={action !== 'APPROVE'}
          >
            <Input.TextArea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
              showCount
              rows={4}
              disabled={writing}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
function CollapseVersions({
  title,
  detail,
  summary
}: {
  title: string;
  detail?: CanvasAuditDetail;
  summary?: Record<string, any>;
}) {
  return (
    <details>
      <summary>{title}</summary>
      {detail ? (
        <>
          <Descriptions
            items={[
              { key: 'name', label: 'Name', children: detail.projectName },
              { key: 'id', label: 'Fixed publish no.', children: String(detail.publicationId) }
            ]}
          />
          <FixedVersion detail={detail} />
        </>
      ) : summary && Object.keys(summary).length ? (
        <InspectData value={summary} />
      ) : (
        <Alert type="warning" message="Not comparable: no corresponding frozen version data" />
      )}
    </details>
  );
}
