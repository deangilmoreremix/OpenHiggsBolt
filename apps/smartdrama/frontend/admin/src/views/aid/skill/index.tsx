import { Link } from 'react-router-dom';
import React, { useCallback, useRef, useState } from 'react';
import {
  Alert, Button, Card, Descriptions, Drawer, Form, Input, Modal, Popconfirm, Radio, Select,
  Space, Switch, Table, Tag, Typography, message
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  DeleteOutlined, EditOutlined, EyeOutlined, HistoryOutlined, ReloadOutlined,
  SearchOutlined, UndoOutlined, PlusOutlined
} from '@ant-design/icons';

import {
  createSkill, editSkillIdentity, getSkillRun, getSkillVersion, listSkillRuns, listSkills, removeSkill, restoreSkill,
  updateSkillStatus, type AdminSkillSummary, type SkillRunItem,
  type SkillRunSummary, type SkillId, type SkillVersionDetail
} from '@/api/aid/skill';
import PageHeader from '@/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import SkillPackageManager from './SkillPackageManager';
import StructuredValueEditor from './StructuredValueEditor';
import SkillRuntimeRunPanel from './SkillRuntimeRunPanel';
import { showReferenceConflict } from '@/utils/apiErrorDetails';
import { listBusinessGroups, saveBusinessGroupMember, type BusinessGroup } from '@/api/aid/businessGroup';
import ImageUpload from '@/components/ImageUpload';

interface IdentityFormValues {
  name: string;
  description?: string;
  capabilityDescription?: string;
  iconUrl?: string;
  visibility: 'PRIVATE' | 'PUBLIC';
  invocationScope: 'ENTRYPOINT' | 'INTERNAL';
  cacheToDisk?: boolean;
  status: '0' | '1';
}

interface TemplateOption {
  value: SkillId;
  label: string;
  skillId: SkillId;
  currentVersionId: SkillId;
  ownerType: string;
  visibility: string;
  invocationScope: string;
}

function templateVersionIssue(option: TemplateOption, version: SkillVersionDetail) {
  if (String(version.id) !== String(option.currentVersionId)
    || String(version.skillId) !== String(option.skillId) || !version.current) {
    return 'The template’s current version changed. Search and select again';
  }
  if (version.status !== '0') return 'The template’s current version is disabled';
  if (version.invocationScope !== option.invocationScope) return 'Template version invocation scope differs from the stable identity';
  const publicVersion = version.visibility === 'PUBLIC' && version.publishStatus === 'PUBLISHED';
  const privateVersion = version.visibility === 'PRIVATE' && version.publishStatus === 'PRIVATE';
  if (option.ownerType === 'PLATFORM') {
    if (version.visibility !== option.visibility || !(publicVersion || privateVersion)) {
      return 'Platform template version visibility differs from the stable identity';
    }
  } else if (option.ownerType === 'USER') {
    if (option.visibility !== 'PUBLIC' || !(publicVersion || privateVersion)) {
      return 'User templates must be the official current version of a public identity';
    }
  } else {
    return 'This template owner type cannot be copied';
  }
  if (!/^[0-9a-f]{64}$/.test(version.packageDigest || '') || !version.skillMarkdown?.trim()) {
    return 'The template’s current version is not a complete official package';
  }
  return undefined;
}

function statusTag(status: string, delFlag?: string) {
  if (delFlag === '1') return <Tag color="error">Deleted</Tag>;
  return status === '0' ? <Tag color="success">Enabled</Tag> : <Tag>Disabled</Tag>;
}

/** Skill 稳定身份、不可变版本包和运行审计入口。 */
export default function CommercialSkillPage({ authoringPath, editor: Editor, initialSkillId }: { authoringPath?: string; editor?: React.ComponentType<any>; initialSkillId?: string }) {
  const { hasPermi } = useAuth();
  const canList = hasPermi('aid:skill:list');
  const canQuery = hasPermi('aid:skill:query');
  const canEdit = hasPermi('aid:skill:edit');
  const canEditGroups = hasPermi('aid:businessGroup:query') && hasPermi('aid:businessGroup:edit');
  const [identityForm] = Form.useForm<IdentityFormValues>();
  const [createForm] = Form.useForm();
  const [queryForm] = Form.useForm();
  const [records, setRecords] = useState<AdminSkillSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [query, setQuery] = useState<{ keyword?: string; status?: '0' | '1' }>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [identityOpen, setIdentityOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createMode, setCreateMode] = useState<'blank' | 'template'>('blank');
  const [templateOptions, setTemplateOptions] = useState<TemplateOption[]>([]);
  const [createGroups, setCreateGroups] = useState<BusinessGroup[]>([]);
  const [templateLoading, setTemplateLoading] = useState(false);
  const [templateChecking, setTemplateChecking] = useState(false);
  const [validatedTemplateVersionId, setValidatedTemplateVersionId] = useState<SkillId>();
  const templateTimer = useRef<ReturnType<typeof setTimeout>>();
  const templateSequence = useRef(0);
  const templateValidationSequence = useRef(0);
  const templateCheckingRef = useRef(false);
  const validatedTemplateVersionIdRef = useRef<SkillId>();
  const [identitySaving, setIdentitySaving] = useState(false);
  const [identityCoverUploading, setIdentityCoverUploading] = useState(false);
  const [identitySyncing, setIdentitySyncing] = useState(false);
  const [editing, setEditing] = useState<AdminSkillSummary>();
  const [packageSkill, setPackageSkill] = useState<AdminSkillSummary>();
  const [actionKeys, setActionKeys] = useState<string[]>([]);
  const [runOpen, setRunOpen] = useState(false);
  const [runMode, setRunMode] = useState<'runtime' | 'legacy'>('runtime');
  const [runs, setRuns] = useState<SkillRunSummary[]>([]);
  const [runTotal, setRunTotal] = useState(0);
  const [runLoading, setRunLoading] = useState(false);
  const [runDetailLoadingId, setRunDetailLoadingId] = useState<SkillId>();
  const [runDetail, setRunDetail] = useState<SkillRunItem>();
  const [runSkillId, setRunSkillId] = useState<SkillId>();
  const [runtimeRunFocusId, setRuntimeRunFocusId] = useState<SkillId>();
  const [runPageNum, setRunPageNum] = useState(1);
  const [runPageSize, setRunPageSize] = useState(20);
  const listSequence = useRef(0);
  const runListSequence = useRef(0);
  const requestedRunDetailId = useRef<SkillId>();
  const runDetailSequence = useRef(0);
  const runContext = useRef('closed');
  const pendingActions = useRef(new Set<string>());
  const identitySavingRef = useRef(false);
  const identityCoverUploadingRef = useRef(false);
  const identitySyncingRef = useRef(false);
  const selectedTemplateVersionId = Form.useWatch('templateVersionId', createForm) as SkillId | undefined;

  const load = useCallback(async (force = false) => {
    if (!canList) return;
    const sequence = ++listSequence.current;
    setLoading(true);
    setError('');
    try {
      const response = await listSkills({ pageNum, pageSize, ...query }, { force });
      if (sequence !== listSequence.current) return;
      const rows = response.data || [];
      setRecords(rows);
      setTotal(Number(response.total || 0));
      return rows;
    } catch (cause: any) {
      if (sequence === listSequence.current) setError(cause?.message || 'Failed to load Skill list');
    } finally {
      if (sequence === listSequence.current) setLoading(false);
    }
  }, [canList, pageNum, pageSize, query]);

  React.useEffect(() => { if (!Editor) void load(); }, [load, Editor]);

  const runAction = async (key: string, operation: () => Promise<void>) => {
    if (pendingActions.current.has(key)) return;
    pendingActions.current.add(key);
    setActionKeys((current) => [...current, key]);
    try {
      await operation();
    } finally {
      pendingActions.current.delete(key);
      setActionKeys((current) => current.filter((item) => item !== key));
    }
  };

  const identityBusy = identitySaving || identityCoverUploading || identitySyncing;

  const identityValues = (record: AdminSkillSummary): IdentityFormValues => ({
    name: record.name,
    description: record.description,
    capabilityDescription: record.capabilityDescription,
    iconUrl: record.iconUrl,
    visibility: record.visibility as 'PRIVATE' | 'PUBLIC',
    invocationScope: record.invocationScope as 'ENTRYPOINT' | 'INTERNAL',
    cacheToDisk: record.cacheToDisk,
    status: record.status
  });

  const openIdentity = (record: AdminSkillSummary) => {
    identitySavingRef.current = false;
    identityCoverUploadingRef.current = false;
    identitySyncingRef.current = false;
    setIdentityCoverUploading(false);
    setIdentitySyncing(false);
    setEditing(record);
    identityForm.setFieldsValue(identityValues(record));
    setIdentityOpen(true);
  };

  const closeIdentity = () => {
    if (identitySavingRef.current || identityCoverUploadingRef.current || identitySyncingRef.current) {
      message.warning('Identity info or cover is saving; please wait');
      return;
    }
    setIdentityOpen(false);
  };

  const saveIdentity = async () => {
    if (!editing || identitySavingRef.current) return;
    if (identityCoverUploadingRef.current || identitySyncingRef.current) {
      message.warning('Cover is uploading or syncing; save identity info later');
      return;
    }
    const editingId = editing.id;
    identitySavingRef.current = true;
    setIdentitySaving(true);
    try {
      const values = await identityForm.validateFields();
      await editSkillIdentity({ id: editingId, ...values,
        cacheToDisk: editing.ownerType === 'PLATFORM'
          ? values.cacheToDisk : false });
      const rows = await load(true);
      const authoritative = rows?.find((item) => String(item.id) === String(editingId));
      if (authoritative) {
        setEditing(authoritative);
        identityForm.setFieldsValue(identityValues(authoritative));
      }
      message.success('Stable identity saved');
      setIdentityOpen(false);
    } catch (cause: any) {
      message.error(cause?.message || 'Failed to save identity');
    } finally {
      identitySavingRef.current = false;
      setIdentitySaving(false);
    }
  };

  const saveNewSkill = async () => {
    if (creating || templateCheckingRef.current) return;
    setCreating(true);
    try {
      const values = await createForm.validateFields();
      if (createMode === 'template'
        && String(validatedTemplateVersionIdRef.current ?? '') !== String(values.templateVersionId ?? '')) {
        createForm.setFields([{ name: 'templateVersionId', errors: ['Select again and wait for official version validation'] }]);
        return;
      }
      const response = await createSkill({
        skillCode: values.skillCode,
        name: values.name,
        description: values.description,
        visibility: 'PRIVATE',
        invocationScope: values.invocationScope,
        templateVersionId: createMode === 'template' ? values.templateVersionId : undefined });
      let groupFailure = false;
      for (const groupId of (canEditGroups ? values.groupIds || [] : []) as SkillId[]) {
        try {
          await saveBusinessGroupMember({ groupId, memberType: 'SKILL',
            memberId: response.data.id, sortOrder: 0 });
        } catch { groupFailure = true; }
      }
      if (groupFailure) message.warning('Skill created; some business group links failed. Complete them on the business groups page');
      message.success('Skill created; continue filling the draft and publish');
      closeCreate();
      createForm.resetFields();
      await load(true);
      setPackageSkill(response.data);
    } catch (cause: any) {
      if (!cause?.errorFields) message.error(cause?.message || 'Creation failed');
    } finally { setCreating(false); }
  };

  const searchTemplates = async (keyword = '') => {
    const sequence = ++templateSequence.current;
    setTemplateLoading(true);
    try {
      const rows: AdminSkillSummary[] = [];
      for (let pageNum = 1; ; pageNum += 1) {
        const response = await listSkills({ pageNum, pageSize: 100, keyword: keyword || undefined });
        if (sequence !== templateSequence.current) return;
        const page = response.data || [];
        rows.push(...page);
        const total = Number(response.total);
        if (page.length === 0 || page.length < 100
          || (Number.isFinite(total) && total >= 0 && rows.length >= total)) break;
      }
      if (sequence !== templateSequence.current) return;
      const seenVersions = new Set<string>();
      setTemplateOptions(rows.filter((item) => item.delFlag === '0' && item.currentVersionId != null
          && (item.visibility === 'PUBLIC'
            || (item.ownerType === 'PLATFORM' && item.visibility === 'PRIVATE')))
        .filter((item) => {
          const key = String(item.currentVersionId);
          if (seenVersions.has(key)) return false;
          seenVersions.add(key);
          return true;
        })
        .map((item) => ({ value: item.currentVersionId!, skillId: item.id,
          currentVersionId: item.currentVersionId!, visibility: item.visibility,
          ownerType: item.ownerType, invocationScope: item.invocationScope,
          label: `${item.name} · ${item.skillCode} (version #${item.currentVersionId} · ${
            item.visibility === 'PUBLIC' ? 'Public' : 'Platform private'})` })));
    } catch (cause: any) {
      if (sequence === templateSequence.current) message.error(cause?.message || 'Failed to load template');
    } finally {
      if (sequence === templateSequence.current) setTemplateLoading(false);
    }
  };

  const validateTemplateVersion = async (versionId?: SkillId) => {
    const sequence = ++templateValidationSequence.current;
    validatedTemplateVersionIdRef.current = undefined;
    setValidatedTemplateVersionId(undefined);
    createForm.setFields([{ name: 'templateVersionId', errors: [] }]);
    if (versionId == null) return;
    const option = templateOptions.find((item) => String(item.value) === String(versionId));
    if (!option) {
      createForm.setFields([{ name: 'templateVersionId', errors: ['Template is outside the copyable scope'] }]);
      return;
    }
    templateCheckingRef.current = true;
    setTemplateChecking(true);
    try {
      const version = (await getSkillVersion(versionId, { force: true })).data;
      if (sequence !== templateValidationSequence.current) return;
      const issue = templateVersionIssue(option, version);
      if (issue) {
        createForm.setFields([{ name: 'templateVersionId', errors: [issue] }]);
        return;
      }
      validatedTemplateVersionIdRef.current = versionId;
      setValidatedTemplateVersionId(versionId);
    } catch (cause: any) {
      if (sequence === templateValidationSequence.current) {
        createForm.setFields([{ name: 'templateVersionId',
          errors: [cause?.message || 'Failed to read official template version'] }]);
      }
    } finally {
      if (sequence === templateValidationSequence.current) {
        templateCheckingRef.current = false;
        setTemplateChecking(false);
      }
    }
  };

  function closeCreate() {
    templateSequence.current += 1;
    templateValidationSequence.current += 1;
    templateCheckingRef.current = false;
    validatedTemplateVersionIdRef.current = undefined;
    if (templateTimer.current) clearTimeout(templateTimer.current);
    setTemplateLoading(false);
    setTemplateChecking(false);
    setValidatedTemplateVersionId(undefined);
    setCreateOpen(false);
  }

  const loadCreateGroups = async () => {
    try {
      const rows: BusinessGroup[] = [];
      for (let pageNum = 1; pageNum <= 100; pageNum += 1) {
        const response = await listBusinessGroups({ pageNum, pageSize: 100 });
        rows.push(...response.data || []);
        if (rows.length >= Number(response.total || 0) || (response.data || []).length < 100) break;
      }
      setCreateGroups(rows);
    } catch { setCreateGroups([]); }
  };

  const changeStatus = (row: AdminSkillSummary, status: '0' | '1') => runAction(
    `status:${row.id}:${status}`, async () => {
      try {
        await updateSkillStatus(row.id, status);
        message.success(status === '0' ? 'Skill enabled' : 'Skill disabled');
        await load(true);
      } catch (cause: any) {
        message.error(cause?.message || 'Failed to update status');
      }
    }
  );

  const deleteSkill = (row: AdminSkillSummary) => runAction(`remove:${row.id}`, async () => {
    try {
      await removeSkill(row.id);
      message.success('Soft-deleted');
      await load(true);
    } catch (cause: any) {
      if (!showReferenceConflict(cause, 'Skill still has active references')) message.error(cause?.message || 'Delete failed');
    }
  });

  const recoverSkill = (row: AdminSkillSummary) => runAction(`restore:${row.id}`, async () => {
    try {
      await restoreSkill(row.id);
      message.success('Restored and disabled');
      await load(true);
    } catch (cause: any) {
      message.error(cause?.message || 'Restore failed');
    }
  });

  const loadRuns = async (skillId?: SkillId, page = 1, size = 20, force = false) => {
    const sequence = ++runListSequence.current;
    setRunLoading(true);
    try {
      const response = await listSkillRuns({ pageNum: page, pageSize: size, skillId }, { force });
      if (sequence !== runListSequence.current) return;
      setRuns(response.data || []);
      setRunTotal(Number(response.total || 0));
    } catch (cause: any) {
      if (sequence === runListSequence.current) message.error(cause?.message || 'Failed to load run records');
    } finally {
      if (sequence === runListSequence.current) setRunLoading(false);
    }
  };

  const closeRunDetail = () => {
    runDetailSequence.current += 1;
    requestedRunDetailId.current = undefined;
    setRunDetailLoadingId(undefined);
    setRunDetail(undefined);
  };

  const openRuns = async (skillId?: SkillId, focusRunId?: SkillId) => {
    runContext.current = skillId == null ? 'all' : `skill:${String(skillId)}`;
    closeRunDetail();
    setRuntimeRunFocusId(focusRunId);
    setRunOpen(true);
    setRunMode('runtime');
    setRunSkillId(skillId);
    setRunPageNum(1);
    setRunPageSize(20);
  };

  const closeRuns = () => {
    runContext.current = 'closed';
    runListSequence.current += 1;
    setRunLoading(false);
    setRuntimeRunFocusId(undefined);
    closeRunDetail();
    setRunOpen(false);
  };

  const showRunDetail = async (id: SkillId) => {
    if (runContext.current === 'closed' || String(runDetailLoadingId) === String(id)) return;
    const context = runContext.current;
    const sequence = ++runDetailSequence.current;
    requestedRunDetailId.current = id;
    setRunDetailLoadingId(id);
    try {
      const response = await getSkillRun(id);
      if (sequence !== runDetailSequence.current || runContext.current !== context
        || String(requestedRunDetailId.current) !== String(id)) return;
      setRunDetail(response.data);
    } catch (cause: any) {
      if (sequence === runDetailSequence.current && runContext.current === context
        && String(requestedRunDetailId.current) === String(id)) {
        message.error(cause?.message || 'Failed to load run details');
      }
    } finally {
      if (sequence === runDetailSequence.current && runContext.current === context
        && String(requestedRunDetailId.current) === String(id)) setRunDetailLoadingId(undefined);
    }
  };

  const columns: ColumnsType<AdminSkillSummary> = [
    { title: 'Stable identity', dataIndex: 'name', render: (_, row) => <Space direction="vertical" size={0}>
      <Typography.Text strong>{row.name}</Typography.Text>
      <Typography.Text type="secondary" copyable>{row.skillCode}</Typography.Text>
    </Space> },
    { title: 'Description', dataIndex: 'description', ellipsis: true, render: (value) => value || '--' },
    { title: 'Capability description', dataIndex: 'capabilityDescription', ellipsis: true,
      render: (value) => value || '--' },
    { title: 'Current version ID', dataIndex: 'currentVersionId', width: 120, render: (value) => value || '--' },
    { title: 'Current model', dataIndex: 'modelCode', width: 180, render: (value) => value || '--' },
    { title: 'Status', dataIndex: 'status', width: 90, render: (_, row) => statusTag(row.status, row.delFlag) },
    { title: 'Updated at', dataIndex: 'updateTime', width: 170, render: (value) => value || '--' },
    { title: 'Actions', key: 'action', width: 485, fixed: 'right', render: (_, row) => <Space size={4}>
      {hasPermi('aid:skill:run:list') && <Button type="link" icon={<EyeOutlined />}
        onClick={() => openRuns(row.id)}>Run</Button>}
      {authoringPath && canList && canQuery && row.delFlag === '0' && (
        <Link to={authoringPath + '&skillId=' + encodeURIComponent(String(row.id))}>Authoring</Link>
      )}
      {canQuery && row.delFlag === '0' && <Button type="link" icon={<HistoryOutlined />}
        onClick={() => setPackageSkill(row)}>{row.currentVersionId ? 'Version' : 'Versioned'}</Button>}
      {canQuery && <Button type="link" icon={canEdit ? <EditOutlined /> : <EyeOutlined />}
        onClick={() => openIdentity(row)}>Identity</Button>}
      {row.delFlag === '0' && canEdit && <Switch checked={row.status === '0'}
        loading={actionKeys.some((key) => key.startsWith(`status:${row.id}:`))}
        checkedChildren="On" unCheckedChildren="Off"
        onChange={(checked) => changeStatus(row, checked ? '0' : '1')} />}
      {row.delFlag === '0' && hasPermi('aid:skill:remove') && <Popconfirm
        title="No new runs can be started after deletion; history remains auditable. Delete?" onConfirm={() => deleteSkill(row)}>
        <Button danger type="link" loading={actionKeys.includes(`remove:${row.id}`)}
          icon={<DeleteOutlined />}>Delete</Button>
      </Popconfirm>}
      {row.delFlag === '1' && hasPermi('aid:skill:restore') && <Popconfirm
        title="Stays disabled after restore. Restore?" onConfirm={() => recoverSkill(row)}>
        <Button type="link" loading={actionKeys.includes(`restore:${row.id}`)}
          icon={<UndoOutlined />}>Restore</Button>
      </Popconfirm>}
    </Space> }
  ];

  return <div>
    {Editor ? <Editor scope="skill" initialSkillId={initialSkillId}
      onRuns={hasPermi('aid:skill:run:list') ? openRuns : undefined}
      onCreateSkill={canEdit ? () => {
        createForm.setFieldsValue({ visibility: 'PRIVATE', invocationScope: 'ENTRYPOINT' });
        setCreateMode('blank'); setCreateOpen(true);
        if (canEditGroups) void loadCreateGroups();
      } : undefined} /> : <><PageHeader title="Skill Management" />
    <Card>
      <Space wrap style={{ marginBottom: 16 }}>
        {canEdit && <Button type="primary" icon={<PlusOutlined />}
          onClick={() => { createForm.setFieldsValue({ visibility: 'PRIVATE', invocationScope: 'ENTRYPOINT' });
            setCreateMode('blank'); setCreateOpen(true);
            if (canEditGroups) void loadCreateGroups(); }}>
          New Skill
        </Button>}
        {hasPermi('aid:skill:run:list') && <Button icon={<EyeOutlined />}
          onClick={() => openRuns(undefined)}>All run audits</Button>}
        <Form form={queryForm} layout="inline" onFinish={(values) => {
          setQuery({ keyword: values.keyword?.trim(), status: values.status });
          setPageNum(1);
        }}>
          <Form.Item name="keyword"><Input allowClear prefix={<SearchOutlined />}
            placeholder="Name or code" /></Form.Item>
          <Form.Item name="status"><Select allowClear placeholder="Status" style={{ width: 120 }} options={[
            { label: 'Enabled', value: '0' }, { label: 'Disabled', value: '1' }
          ]} /></Form.Item>
          <Button type="primary" htmlType="submit">Search</Button>
        </Form>
        <Button icon={<ReloadOutlined />} loading={loading} onClick={() => load(true)}>Refresh</Button>
      </Space>
      {error && <Alert style={{ marginBottom: 16 }} type="error" showIcon message={error} />}
      <Table rowKey="id" loading={loading} columns={columns} dataSource={records} scroll={{ x: 1350 }}
        pagination={{ current: pageNum, pageSize, total, showSizeChanger: true,
          onChange: (page, size) => { setPageNum(page); setPageSize(size); } }} />
    </Card></>}

    <Modal open={createOpen} title="New Skill · Basic info" width={620} destroyOnClose style={{ top: 24 }}
      styles={{ body: { maxHeight: 'calc(100vh - 220px)', overflowY: 'auto' } }}
      okText="Create and configure" confirmLoading={creating} onOk={saveNewSkill}
      okButtonProps={{ disabled: templateChecking || (createMode === 'template'
        && String(validatedTemplateVersionId ?? '') !== String(selectedTemplateVersionId ?? '')) }}
      onCancel={closeCreate}>
      <Alert type="info" showIcon style={{ marginBottom: 16 }} message="First create a stable identity"
        description="After creation, fill in prompt, output requirements and model, then save the draft, validate and publish. Private by default." />
      <Form form={createForm} layout="vertical">
        <Form.Item label="Creation method">
          <Radio.Group value={createMode} optionType="button" buttonStyle="solid"
            options={[{ value: 'blank', label: 'Start blank' }, { value: 'template', label: 'Copy from template' }]}
            onChange={(event) => { templateValidationSequence.current += 1;
              templateCheckingRef.current = false; validatedTemplateVersionIdRef.current = undefined;
              setTemplateChecking(false); setValidatedTemplateVersionId(undefined);
              setCreateMode(event.target.value); createForm.setFieldValue('templateVersionId', undefined);
              if (event.target.value === 'template') void searchTemplates(); }} />
        </Form.Item>
        {createMode === 'template' && <Form.Item name="templateVersionId" label="Template version"
          extra="Shows only public official versions and platform private official versions; user private Skills do not appear, and copies stay private."
          rules={[{ required: true, message: 'Select an official template' }]}>
          <Select showSearch filterOption={false} loading={templateLoading || templateChecking}
            placeholder="Search official Skills by name or code" options={templateOptions}
            onChange={(value) => void validateTemplateVersion(value)}
            onSearch={(value) => { if (templateTimer.current) clearTimeout(templateTimer.current);
              templateTimer.current = setTimeout(() => void searchTemplates(value.trim()), 250); }} />
        </Form.Item>}
        <Form.Item name="skillCode" label="Stable code" rules={[{ required: true, message: 'Enter a code' },
          { pattern: /^[a-z][a-z0-9_]{1,63}$/, message: 'Start with a lowercase letter, 2–64 chars, lowercase letters, digits and underscores only' }]}>
          <Input maxLength={64} placeholder="e.g. character_turnaround" />
        </Form.Item>
        <Form.Item name="name" label="Name" rules={[{ required: true, message: 'Enter a name' }]}>
          <Input maxLength={100} placeholder="e.g. Character turnaround" />
        </Form.Item>
        <Form.Item name="description" label="Description"><Input.TextArea rows={3} maxLength={1000} showCount /></Form.Item>
        <Alert type="info" showIcon style={{ marginBottom: 16 }}
          message="Upload a cover and set public after creation"
          description="Cover upload must bind an existing Skill ID. New identities are always created private first; upload the cover and change visibility in the stable identity." />
        {canEditGroups && <Form.Item name="groupIds" label="Business group" extra="A Skill can join multiple groups, independent of model function pools.">
          <Select mode="multiple" showSearch optionFilterProp="label" placeholder="Select business groups"
            options={createGroups.map((group) => ({ value: group.id,
              label: `${group.name} · ${group.groupCode}` }))} />
        </Form.Item>}
        <Form.Item name="visibility" label="Visibility at creation"><Select disabled options={[{ label: 'Private', value: 'PRIVATE' }]} /></Form.Item>
        <Form.Item name="invocationScope" label="Invocation method" rules={[{ required: true }]}>
          <Select options={[{ label: 'Directly runnable', value: 'ENTRYPOINT' },
            { label: 'Only as an internal sub-capability', value: 'INTERNAL' }]} />
        </Form.Item>
      </Form>
    </Modal>

    <Drawer width="min(720px, 100vw)" title={editing ? `${editing.name} · Stable identity` : 'Skill stable identity'}
      open={identityOpen} onClose={closeIdentity} destroyOnClose maskClosable={!identityBusy} keyboard={!identityBusy}
      extra={editing?.delFlag === '0' && canEdit ? <Button type="primary"
        loading={identitySaving || identitySyncing} disabled={identityBusy} onClick={saveIdentity}>Save identity</Button> : null}>
      <Alert type="info" showIcon message="Identity settings and executable versions are independent"
        description="Maintain name, description, icon and master switch here; edit prompt, schema, resources and routes in the version package draft." />
      {editing && <Descriptions bordered size="small" column={2} style={{ marginTop: 16, marginBottom: 16 }} items={[
        { key: 'code', label: 'Stable code', children: <Typography.Text copyable>{editing.skillCode}</Typography.Text> },
        { key: 'owner', label: 'Owner', children: editing.ownerType },
        { key: 'scope', label: 'Invocation scope', children: editing.invocationScope },
        { key: 'visibility', label: 'Visibility', children: editing.visibility },
        { key: 'version', label: 'Current version ID', children: editing.currentVersionId || '--' }
      ]} />}
      <Form form={identityForm} layout="vertical" disabled={editing?.delFlag === '1' || !canEdit || identityBusy}>
        <Form.Item name="name" label="Name" rules={[{ required: true, message: 'Enter a name' }]}>
          <Input maxLength={100} /></Form.Item>
        <Form.Item name="description" label="Description"><Input.TextArea rows={4} maxLength={1000} showCount /></Form.Item>
        <Form.Item name="capabilityDescription" label="Capability description"
          tooltip="Returned directly to the client Skill catalog; no hard-coded fallback">
          <Input.TextArea rows={5} maxLength={2000} showCount />
        </Form.Item>
        <Form.Item noStyle shouldUpdate={(previous, current) => previous.visibility !== current.visibility}>
          {({ getFieldValue }) => <Form.Item name="iconUrl" label="Cover"
            extra={getFieldValue('visibility') === 'PUBLIC'
              ? 'Public Skills must upload a valid cover; it binds to the current Skill immediately.'
              : 'Optional for private Skills; it binds to the current Skill immediately.'}
            rules={[{ validator: (_, value) => getFieldValue('visibility') === 'PUBLIC' && !value
              ? Promise.reject(new Error('Public Skills require a cover')) : Promise.resolve() }]}>
            <ImageUpload action={`${import.meta.env.VITE_APP_BASE_API || ''}/aid/skill/cover/upload`}
              extraData={{ skillId: String(editing?.id || '') }} name="file" maxCount={1} maxSize={5} accept="image/*"
              disabled={identityBusy}
              onUploadingChange={(uploading) => {
                identityCoverUploadingRef.current = uploading;
                setIdentityCoverUploading(uploading);
              }}
              onUploadSuccess={async (url) => {
                if (!editing) return;
                const skillId = editing.id;
                identitySyncingRef.current = true;
                setIdentitySyncing(true);
                identityForm.setFieldValue('iconUrl', url);
                setEditing((current) => current && String(current.id) === String(skillId)
                  ? { ...current, iconUrl: url } : current);
                setRecords((current) => current.map((item) =>
                  String(item.id) === String(skillId) ? { ...item, iconUrl: url } : item));
                try {
                  const rows = await load(true);
                  const authoritative = rows?.find((item) => String(item.id) === String(skillId));
                  if (authoritative) {
                    setEditing((current) => current && String(current.id) === String(skillId)
                      ? authoritative : current);
                    identityForm.setFieldValue('iconUrl', authoritative.iconUrl);
                  }
                } finally {
                  identitySyncingRef.current = false;
                  setIdentitySyncing(false);
                }
              }} />
          </Form.Item>}
        </Form.Item>
        <Form.Item name="visibility" label="Visibility" rules={[{ required: true }]}
          extra={editing?.ownerType === 'USER'
            ? 'Handle user Skill publication policy and audited takedown on the internal “Agent / Skill authoring” page.' : undefined}>
          <Select disabled={editing?.ownerType === 'USER'}
            options={[{ label: 'Private', value: 'PRIVATE' }, { label: 'Public', value: 'PUBLIC' }]} />
        </Form.Item>
        <Form.Item name="invocationScope" label="Invocation method" rules={[{ required: true }]}>
          <Select options={[{ label: 'Directly runnable', value: 'ENTRYPOINT' },
            { label: 'Only as an internal sub-capability', value: 'INTERNAL' }]} />
        </Form.Item>
        {editing?.ownerType === 'PLATFORM'
          ? <Form.Item name="cacheToDisk" label="Cache to local disk" valuePropName="checked"><Switch /></Form.Item>
          : <Form.Item label="Cache to local disk" extra="Only platform Skills can enable this"><Switch checked={false} disabled /></Form.Item>}
        <Form.Item name="status" label="Master switch" rules={[{ required: true }]}><Select options={[
          { label: 'Enabled', value: '0' }, { label: 'Disabled', value: '1' }
        ]} /></Form.Item>
      </Form>
    </Drawer>

    <SkillPackageManager open={!!packageSkill} skill={packageSkill} canEdit={canEdit}
      onClose={() => setPackageSkill(undefined)} onChanged={async () => { await load(true); }}
      onOpenRunRecords={hasPermi('aid:skill:run:list') ? (runId) => {
        const skillId = packageSkill?.id;
        setPackageSkill(undefined);
        void openRuns(skillId, hasPermi('aid:skill:run:query') ? runId : undefined);
      } : undefined} />

    <Drawer width="min(1120px, 100vw)" title="Skill run records" open={runOpen}
      onClose={closeRuns}
      extra={runMode === 'legacy' && <Button icon={<ReloadOutlined />} loading={runLoading}
        onClick={() => loadRuns(runSkillId, runPageNum, runPageSize, true)}>Refresh</Button>}>
      <Space wrap style={{ marginBottom: 16 }}>
        <Button type={runMode === 'runtime' ? 'primary' : 'default'}
          onClick={() => { closeRunDetail(); setRuntimeRunFocusId(undefined); setRunMode('runtime'); }}>
          General Runtime</Button>
        <Button type={runMode === 'legacy' ? 'primary' : 'default'} onClick={() => {
          closeRunDetail(); setRuntimeRunFocusId(undefined); setRunMode('legacy'); void loadRuns(runSkillId, 1, 20);
        }}>Legacy SkillRun</Button>
      </Space>
      {runOpen && (runMode === 'runtime' ? <SkillRuntimeRunPanel skillId={runSkillId}
        initialRunId={runtimeRunFocusId} /> : <Table
        rowKey="id" loading={runLoading} dataSource={runs} scroll={{ x: 1240 }}
        pagination={{ current: runPageNum, pageSize: runPageSize, total: runTotal, showSizeChanger: true,
          onChange: (page, size) => { setRunPageNum(page); setRunPageSize(size); loadRuns(runSkillId, page, size); } }}
        columns={[
          { title: 'Run ID', dataIndex: 'id', width: 90 }, { title: 'User ID', dataIndex: 'userId', width: 90 },
          { title: 'Version ID', dataIndex: 'skillVersionId', width: 90 },
          { title: 'Project/episode', width: 120, render: (_: unknown, row: SkillRunSummary) =>
            row.projectId == null ? 'No linked episode' : `${row.projectId}/${row.episodeId ?? '—'}` },
          { title: 'Action', dataIndex: 'actionMode', width: 100, render: (value?: string) => value || '--' },
          { title: 'Stage', dataIndex: 'stage', width: 110, render: (value?: string) => value || '--' },
          { title: 'Status', dataIndex: 'status', width: 110, render: (value: string) => <Tag>{value}</Tag> },
          { title: 'Model', dataIndex: 'modelCode', width: 170 },
          { title: 'Duration', dataIndex: 'durationMillis', width: 110,
            render: (value?: number) => value == null ? '--' : `${value} ms` },
          { title: 'Start', dataIndex: 'startedAt', width: 170 },
          { title: 'Actions', width: 90, fixed: 'right', render: (_: unknown, row: SkillRunSummary) =>
            hasPermi('aid:skill:run:query') ? <Button type="link"
              loading={String(runDetailLoadingId) === String(row.id)} onClick={() => showRunDetail(row.id)}>Details</Button> : null }
        ]} />)}
      <Modal width={780} title="Run details" open={!!runDetail} footer={null}
        onCancel={closeRunDetail}>
        {runDetail && <Descriptions column={1} bordered size="small" items={[
          { key: 'id', label: 'Run ID', children: runDetail.id },
          { key: 'status', label: 'Status', children: runDetail.status },
          { key: 'scope', label: 'Project / episode', children:
            runDetail.projectId == null ? 'No linked episode' : `${runDetail.projectId} / ${runDetail.episodeId ?? '—'}` },
          { key: 'version', label: 'Skill version ID', children: runDetail.skillVersionId },
          { key: 'mode', label: 'Action / quality / stage', children:
            `${runDetail.actionMode || '--'} / ${runDetail.qualityMode || '--'} / ${runDetail.stage || '--'}` },
          { key: 'hash', label: 'Execution config summary', children: <Typography.Text copyable>
            {runDetail.skillConfigHash || '--'}</Typography.Text> },
          { key: 'tasks', label: 'Steps and billing tasks', children: <Table size="small" pagination={false}
            rowKey="stepId" dataSource={runDetail.tasks || []} scroll={{ x: 760 }} columns={[
              { title: 'Step', dataIndex: 'stepKey', width: 120 },
              { title: 'Action', dataIndex: 'actionMode', width: 100 },
              { title: 'Orchestration status', dataIndex: 'orchestrationStatus', width: 130 },
              { title: 'Media tasks', dataIndex: 'mediaTaskId', width: 100,
                render: (value?: SkillId) => value || '--' },
              { title: 'Task status', dataIndex: 'mediaStatus', width: 110,
                render: (value?: string) => value || '--' },
              { title: 'Billing status', dataIndex: 'billingStatus', width: 110,
                render: (value?: string) => value || '--' },
              { title: 'Actual cost', dataIndex: 'actualCost', width: 100,
                render: (value?: string) => value ?? '--' }
            ]} /> },
          { key: 'error', label: 'Error', children: runDetail.errorMessage || '--' },
          { key: 'input', label: 'Input', children: <StructuredValueEditor disabled
            value={runDetail.inputJson || '{}'} /> },
          { key: 'output', label: 'Output', children: <StructuredValueEditor disabled
            value={runDetail.outputJson || '{}'} /> }
        ]} />}
      </Modal>
    </Drawer>
  </div>;
}
