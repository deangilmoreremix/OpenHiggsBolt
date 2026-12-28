import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Card, Tabs, Table, Form, Input, Select, Button, Space, Tag, Modal, Image, Switch, Tooltip, Avatar, Empty, message
} from 'antd';
import { UserOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import {
  listPublish, publishOnline, publishOffline, publishRevoke,
  listWhitelist, addWhitelist, removeWhitelist,
  searchPublishUsers, setUserPublishPermission, updateProjectCopyLabel, rebuildProjectSnapshot,
  PublishItem, WhitelistItem, PublishUserItem
} from '@/api/aid/publish';
import { PROJECT_STATUS_OPTIONS, getLabelByValue, getAntdTagColor } from '@/utils/enums';
import { useAuth } from '@/hooks/useAuth';
import PageHeader from '@/components/PageHeader';
import './style.less';

/** 发布状态筛选项 */
const PUBLISH_STATE_OPTIONS = [
  { label: 'Approved, not published', value: 'approved' },
  { label: 'Published', value: 'published' }
];
/** 作品类型筛选项 */
const PROJECT_TYPE_OPTIONS = [
  { label: 'Movie', value: 'movie' },
  { label: 'Series', value: 'series' }
];

/** 列表数据通用 hook：按 tab 激活时懒加载，统一管理分页/搜索/刷新 */
function usePageList(fetchFn: (q: any) => Promise<any>, enabled: boolean) {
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

/** 电影/剧集 彩色标签 */
function TypeTag({ type }: { type?: string }) {
  if (!type) return <span>--</span>;
  return <Tag color={type === 'movie' ? 'purple' : 'blue'}>{type === 'movie' ? 'Movie' : 'Series'}</Tag>;
}

/** 作者信息（昵称 + 邮箱/手机号悬浮） */
function AuthorCell({ row }: { row: PublishItem | WhitelistItem }) {
  const contact = [row.email, row.phonenumber].filter(Boolean).join(' / ');
  return (
    <Tooltip title={contact || 'No contact info'}>
      <span>{row.nickName || '--'} ({row.userId})</span>
    </Tooltip>
  );
}

export default function PublishManage() {
  const { hasPermi } = useAuth();
  const canEdit = hasPermi('aid:publish:edit');
  const canWhitelist = hasPermi('aid:publish:whitelist');
  const canQuery = hasPermi('aid:publish:query');

  const [activeTab, setActiveTab] = useState('publish');
  const publish = usePageList(listPublish, activeTab === 'publish');
  const whitelist = usePageList(listWhitelist, activeTab === 'whitelist');
  const [publishForm] = Form.useForm();
  const [whitelistForm] = Form.useForm();
  const snapshotRebuildDialogRef = useRef<number | null>(null);
  const [snapshotRebuildDialogProjectId, setSnapshotRebuildDialogProjectId] = useState<number | null>(null);
  const [snapshotRebuildPendingProjectId, setSnapshotRebuildPendingProjectId] = useState<number | null>(null);

  const openCopyLabel = (row: PublishItem) => {
    let copyLabel = row.copyLabel || 'Copy';
    Modal.confirm({
      title: `Edit copy label: ${row.projectName}`,
      width: 460,
      content: (
        <div>
          <div className="help-text publish-action-tip">The label shows on the copy source project; empty restores the default “Copy”.</div>
          <Input
            defaultValue={copyLabel}
            maxLength={32}
            showCount
            placeholder="Copy"
            onChange={(event) => { copyLabel = event.target.value; }}
          />
        </div>
      ),
      okText: 'Save',
      cancelText: 'Cancel',
      onOk: () => updateProjectCopyLabel({ id: row.id, copyLabel: copyLabel.trim() || null })
        .then(() => {
          message.success('Copy label updated');
          publish.reload();
        })
    });
  };

  const openSnapshotRebuild = (row: PublishItem) => {
    if (snapshotRebuildDialogRef.current !== null) return;
    snapshotRebuildDialogRef.current = row.id;
    setSnapshotRebuildDialogProjectId(row.id);
    let reason = '';
    let submitPromise: Promise<void> | null = null;
    let modal: ReturnType<typeof Modal.confirm>;
    modal = Modal.confirm({
      title: `Rebuild publish snapshot: ${row.projectName}`,
      width: 500,
      content: (
        <div>
          <div className="help-text publish-action-tip">
            Fills fields missing in historical snapshots; the system verifies reviewed content is unchanged, and identical content does not create a new revision.
          </div>
          <Input.TextArea
            rows={3}
            maxLength={200}
            showCount
            placeholder="Enter the rebuild reason (required)"
            onChange={(event) => { reason = event.target.value; }}
          />
        </div>
      ),
      okText: 'Confirm rebuild',
      cancelText: 'Cancel',
      maskClosable: false,
      afterClose: () => {
        snapshotRebuildDialogRef.current = null;
        setSnapshotRebuildDialogProjectId(null);
      },
      onOk: () => {
        if (!reason.trim()) {
          message.warning('Enter the rebuild reason');
          return Promise.reject(new Error('reason required'));
        }
        if (submitPromise) return submitPromise;
        setSnapshotRebuildPendingProjectId(row.id);
        modal.update({
          cancelButtonProps: { disabled: true },
          closable: false,
          keyboard: false,
          maskClosable: false
        });
        submitPromise = (async () => {
          await rebuildProjectSnapshot({ id: row.id, reason: reason.trim() });
          message.success('Publish snapshot rebuilt');
          publish.reload();
        })().catch((error) => {
          submitPromise = null;
          modal.update({
            cancelButtonProps: { disabled: false },
            keyboard: true
          });
          throw error;
        }).finally(() => {
          setSnapshotRebuildPendingProjectId(null);
        });
        return submitPromise;
      }
    });
  };

  /** ===== 上架/下架/回撤 操作弹窗 ===== */
  const actionConfig = {
    online: { title: 'Publish work', api: publishOnline, reasonRequired: false, danger: false, tip: 'The work will be public to all users; reason optional.' },
    offline: { title: 'Take down work', api: publishOffline, reasonRequired: true, danger: true, tip: 'The work will be removed from the public plaza (review status kept); reason required and the user is notified.' },
    revoke: { title: 'Withdraw review', api: publishRevoke, reasonRequired: true, danger: true, tip: 'Revokes approval and takes down the work; status becomes rejected, the user can resubmit after editing; reason required.' }
  } as const;

  const openAction = (kind: keyof typeof actionConfig, row: PublishItem) => {
    const cfg = actionConfig[kind];
    let reason = '';
    Modal.confirm({
      title: `${cfg.title}: ${row.projectName}`,
      width: 480,
      content: (
        <div>
          <div className="help-text publish-action-tip">{cfg.tip}</div>
          <Input.TextArea
            rows={3}
            maxLength={500}
            showCount
            placeholder={kind === 'revoke'
              ? 'Enter the withdrawal reason (required, shown to the user)'
              : cfg.reasonRequired ? 'Enter a reason (required, shown to the user)' : 'Reason (optional)'}
            onChange={(e) => { reason = e.target.value; }}
          />
        </div>
      ),
      okText: `Confirm ${cfg.title.slice(0, 2)}`,
      okButtonProps: { danger: cfg.danger },
      cancelText: 'Cancel',
      onOk: () => {
        if (cfg.reasonRequired && !reason.trim()) {
          message.warning('Enter a reason');
          return Promise.reject(new Error('reason required'));
        }
        return cfg.api({ id: row.id, reason: reason.trim() || null }).then(() => {
          message.success(`${cfg.title.slice(0, 2)}successful`);
          publish.reload();
        });
      }
    });
  };

  /** ===== 发布管理列定义 ===== */
  const publishColumns: ColumnsType<PublishItem> = [
    { title: 'ID', dataIndex: 'id', width: 80 },
    {
      title: 'Cover', dataIndex: 'coverUrl', width: 90,
      render: (v: string) => v
        ? <Image src={v} alt="Cover" width={64} height={40} style={{ objectFit: 'cover', borderRadius: 4 }} />
        : <span className="help-text">No cover</span>
    },
    { title: 'Work name', dataIndex: 'projectName', ellipsis: true },
    { title: 'Type', dataIndex: 'projectType', width: 80, render: (v: string) => <TypeTag type={v} /> },
    { title: 'Author', key: 'author', width: 160, render: (_: any, row) => <AuthorCell row={row} /> },
    { title: 'Description', dataIndex: 'projectDesc', ellipsis: true },
    {
      title: 'Review status', dataIndex: 'status', width: 100,
      render: (v: number) => <Tag color={getAntdTagColor(PROJECT_STATUS_OPTIONS, v)}>{getLabelByValue(PROJECT_STATUS_OPTIONS, v)}</Tag>
    },
    {
      title: 'Publish status', dataIndex: 'isPublic', width: 100,
      render: (v: string) => (v === '1' ? <Tag color="success">Published</Tag> : <Tag>Unpublished</Tag>)
    },
    {
      title: 'Workflow permission', key: 'flowPermission', width: 150,
      render: (_: any, row) => (
        <Space size={4}>
          <Tag color={row.allowPreview === '1' ? 'blue' : 'default'}>Preview</Tag>
          <Tag color={row.allowCopy === '1' ? 'green' : 'default'}>Copy</Tag>
        </Space>
      )
    },
    {
      title: 'Copy label', dataIndex: 'copyLabel', width: 110,
      render: (value: string, row) => row.sourceProjectId
        ? <Tag color="orange">{value || 'Copy'}</Tag>
        : <span className="help-text">Original</span>
    },
    { title: 'Reason', dataIndex: 'statusReason', ellipsis: true },
    { title: 'Published at', dataIndex: 'publishTime', width: 165 },
    {
      title: 'Actions', key: 'op', width: 360, fixed: 'right',
      render: (_: any, row) => (
        <Space size={4}>
          {canEdit && row.isPublic !== '1' && row.status === 4 && (
            <Button type="link" size="small" onClick={() => openAction('online', row)}>List</Button>
          )}
          {canEdit && row.isPublic === '1' && (
            <Button type="link" size="small" danger onClick={() => openAction('offline', row)}>Delist</Button>
          )}
          {canEdit && row.status === 4 && (
            <Button type="link" size="small" danger onClick={() => openAction('revoke', row)}>Withdraw review</Button>
          )}
          {canEdit && row.status === 4 && row.isPublic === '1' && (
            <Button
              type="link"
              size="small"
              disabled={snapshotRebuildDialogProjectId !== null}
              loading={snapshotRebuildPendingProjectId === row.id}
              onClick={() => openSnapshotRebuild(row)}
            >
              Rebuild snapshot
            </Button>
          )}
          {canEdit && row.sourceProjectId && (
            <Button type="link" size="small" onClick={() => openCopyLabel(row)}>Edit label</Button>
          )}
        </Space>
      )
    }
  ];

  /** ===== 白名单：添加弹窗（用户搜索选择） ===== */
  const [addOpen, setAddOpen] = useState(false);
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [userOptions, setUserOptions] = useState<PublishUserItem[]>([]);
  const [userSearching, setUserSearching] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<number | undefined>();
  const [addRemark, setAddRemark] = useState('');

  const searchTimerRef = useRef<ReturnType<typeof setTimeout>>();

  // 300ms 防抖，避免逐键触发搜索请求
  const doSearchUsers = (keyword: string) => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!keyword.trim()) {
      setUserOptions([]);
      return;
    }
    searchTimerRef.current = setTimeout(() => {
      setUserSearching(true);
      searchPublishUsers(keyword.trim())
        .then((res: any) => setUserOptions(res.data || []))
        .finally(() => setUserSearching(false));
    }, 300);
  };

  useEffect(() => () => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
  }, []);

  const submitAdd = () => {
    if (!selectedUserId) {
      message.warning('Select a user');
      return;
    }
    setAddSubmitting(true);
    addWhitelist({ userId: selectedUserId, remark: addRemark.trim() || null })
      .then(() => {
        message.success('Added successfully');
        setAddOpen(false);
        whitelist.reload();
      })
      .finally(() => setAddSubmitting(false));
  };

  const confirmRemove = (row: WhitelistItem) => {
    Modal.confirm({
      title: 'Remove from allowlist',
      content: `Remove “${row.nickName || row.userId}” from the publish allowlist? The user is then subject to the master publish switch again.`,
      okText: 'Confirm removal',
      okButtonProps: { danger: true },
      cancelText: 'Cancel',
      onOk: () => removeWhitelist(row.id).then(() => { message.success('Removed successfully'); whitelist.reload(); })
    });
  };

  const whitelistColumns: ColumnsType<WhitelistItem> = [
    { title: 'ID', dataIndex: 'id', width: 80 },
    {
      title: 'User', key: 'user', width: 220,
      render: (_: any, row) => (
        <Space>
          <Avatar size="small" src={row.avatar} icon={<UserOutlined />} />
          <AuthorCell row={row} />
        </Space>
      )
    },
    { title: 'Email', dataIndex: 'email', width: 200, ellipsis: true, render: (v: string) => v || '--' },
    { title: 'Phone number', dataIndex: 'phonenumber', width: 140, render: (v: string) => v || '--' },
    { title: 'Remarks', dataIndex: 'remark', ellipsis: true, render: (v: string) => v || '--' },
    { title: 'Added by', dataIndex: 'createBy', width: 120 },
    { title: 'Added at', dataIndex: 'createTime', width: 165 },
    {
      title: 'Actions', key: 'op', width: 90, fixed: 'right',
      render: (_: any, row) => canWhitelist && (
        <Button type="link" size="small" danger onClick={() => confirmRemove(row)}>Remove</Button>
      )
    }
  ];

  /** ===== 用户发布权限 tab ===== */
  const [permKeyword, setPermKeyword] = useState('');
  const [permUsers, setPermUsers] = useState<PublishUserItem[]>([]);
  const [permLoading, setPermLoading] = useState(false);
  const [permSearched, setPermSearched] = useState(false);

  const searchPermUsers = () => {
    if (!permKeyword.trim()) {
      message.warning('Enter a keyword');
      return;
    }
    setPermLoading(true);
    searchPublishUsers(permKeyword.trim())
      .then((res: any) => { setPermUsers(res.data || []); setPermSearched(true); })
      .finally(() => setPermLoading(false));
  };

  const togglePermission = (row: PublishUserItem, enabled: boolean) => {
    setUserPublishPermission({ userId: row.userId, publishEnabled: enabled ? 1 : 0 }).then(() => {
      message.success(enabled ? 'Publishing allowed' : 'Publishing forbidden');
      setPermUsers((prev) => prev.map((u) => (u.userId === row.userId ? { ...u, publishEnabled: enabled ? 1 : 0 } : u)));
    });
  };

  const permColumns: ColumnsType<PublishUserItem> = [
    {
      title: 'User', key: 'user', width: 260,
      render: (_: any, row) => (
        <Space>
          <Avatar size="small" src={row.avatar} icon={<UserOutlined />} />
          <span>{row.nickName}</span>
        </Space>
      )
    },
    { title: 'Email', dataIndex: 'email', width: 220, ellipsis: true, render: (v: string) => v || '--' },
    { title: 'Phone number', dataIndex: 'phonenumber', width: 150, render: (v: string) => v || '--' },
    {
      title: 'Allowlist', dataIndex: 'inWhitelist', width: 100,
      render: (v: boolean) => (v ? <Tag color="gold">Allowlist</Tag> : <Tag>No</Tag>)
    },
    {
      title: 'Publish permission', dataIndex: 'publishEnabled', width: 140,
      render: (v: number, row) => (
        <Switch
          checked={v !== 0}
          checkedChildren="Allowed"
          unCheckedChildren="Forbid"
          disabled={!canEdit}
          onChange={(checked) => togglePermission(row, checked)}
        />
      )
    }
  ];

  /** ===== 通用渲染 ===== */
  const renderTable = (state: any, columns: ColumnsType<any>) => (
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
  );

  const tabItems = [
    {
      key: 'publish',
      label: 'Publish management',
      children: (
        <div className="publish-tab-body">
          <Card className="page-card" bordered={false}>
            <Form form={publishForm} layout="inline" onFinish={(v) => publish.applySearch(v)} style={{ rowGap: 8 }}>
              <Form.Item name="publishState">
                <Select placeholder="Publish status" allowClear style={{ width: 160 }} options={PUBLISH_STATE_OPTIONS} />
              </Form.Item>
              <Form.Item name="projectName">
                <Input placeholder="Work name" allowClear style={{ width: 160 }} />
              </Form.Item>
              <Form.Item name="projectType">
                <Select placeholder="Work type" allowClear style={{ width: 120 }} options={PROJECT_TYPE_OPTIONS} />
              </Form.Item>
              <Form.Item name="keyword">
                <Input placeholder="Author nickname/email/phone" allowClear style={{ width: 200 }} />
              </Form.Item>
              <Form.Item>
                <Space>
                  <Button type="primary" htmlType="submit">Search</Button>
                  <Button onClick={() => { publishForm.resetFields(); publish.resetSearch(); }}>Reset</Button>
                </Space>
              </Form.Item>
            </Form>
          </Card>
          <Card className="page-card" bordered={false}>
            {renderTable(publish, publishColumns)}
          </Card>
        </div>
      )
    },
    {
      key: 'whitelist',
      label: 'Publish allowlist',
      children: (
        <div className="publish-tab-body">
          <Card className="page-card" bordered={false}>
            <Form form={whitelistForm} layout="inline" onFinish={(v) => whitelist.applySearch(v)}>
              <Form.Item name="keyword">
                <Input placeholder="Nickname/email/phone" allowClear style={{ width: 200 }} />
              </Form.Item>
              <Form.Item>
                <Space>
                  <Button type="primary" htmlType="submit">Search</Button>
                  <Button onClick={() => { whitelistForm.resetFields(); whitelist.resetSearch(); }}>Reset</Button>
                </Space>
              </Form.Item>
            </Form>
          </Card>
          <Card className="page-card" bordered={false}>
            <div className="crud-page__toolbar">
              <Space>
                {canWhitelist && (
                  <Button type="primary" icon={<PlusOutlined />} onClick={() => {
                    setSelectedUserId(undefined);
                    setAddRemark('');
                    setUserOptions([]);
                    setAddOpen(true);
                  }}>
                    Add to allowlist
                  </Button>
                )}
              </Space>
              <div className="crud-page__stats">
                <span>Total  {whitelist.total}  items</span>
              </div>
            </div>
            {renderTable(whitelist, whitelistColumns)}
          </Card>
        </div>
      )
    },
    ...(canQuery ? [{
      key: 'permission',
      label: 'User publish permission',
      children: (
        <div className="publish-tab-body">
          <Card className="page-card" bordered={false}>
            <Space>
              <Input
                placeholder="Nickname/email/phone"
                allowClear
                style={{ width: 240 }}
                value={permKeyword}
                onChange={(e) => setPermKeyword(e.target.value)}
                onPressEnter={searchPermUsers}
              />
              <Button type="primary" icon={<SearchOutlined />} loading={permLoading} onClick={searchPermUsers}>Search</Button>
            </Space>
          </Card>
          <Card className="page-card" bordered={false}>
            {permSearched && permUsers.length === 0 ? (
              <Empty description="No matching users found" />
            ) : (
              <Table
                rowKey="userId"
                size="middle"
                loading={permLoading}
                columns={permColumns}
                dataSource={permUsers}
                pagination={false}
                scroll={{ x: 'max-content' }}
              />
            )}
          </Card>
        </div>
      )
    }] : [])
  ];

  return (
    <div className="crud-page">
      <PageHeader
        title="Publish management"
        desc="Manage work listing and withdrawal, publish allowlist and user publish permissions"
      />
      <Tabs activeKey={activeTab} onChange={setActiveTab} items={tabItems} />

      {/* 添加白名单弹窗 */}
      <Modal
        title="Add to publish allowlist"
        open={addOpen}
        onCancel={() => setAddOpen(false)}
        confirmLoading={addSubmitting}
        onOk={submitAdd}
        okText="Confirm add"
        cancelText="Cancel"
        destroyOnClose
      >
        <Form layout="vertical" style={{ marginTop: 8 }}>
          <Form.Item label="Select user" required extra="Search by nickname / email / phone; users already allowlisted cannot be added again">
            <Select
              showSearch
              placeholder="Type a keyword to search users"
              style={{ width: '100%' }}
              value={selectedUserId}
              onChange={setSelectedUserId}
              onSearch={doSearchUsers}
              loading={userSearching}
              filterOption={false}
              notFoundContent={userSearching ? 'Searching...' : 'No matching users'}
              options={userOptions.map((u) => ({
                value: u.userId,
                label: `${u.nickName}${u.email ? ` · ${u.email}` : ''}${u.phonenumber ? ` · ${u.phonenumber}` : ''}${u.inWhitelist ? ' (already allowlisted)' : ''}`,
                disabled: u.inWhitelist
              }))}
            />
          </Form.Item>
          <Form.Item label="Remarks (optional)">
            <Input.TextArea
              rows={2}
              maxLength={100}
              showCount
              value={addRemark}
              onChange={(e) => setAddRemark(e.target.value)}
              placeholder="Notes such as reason for adding"
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
