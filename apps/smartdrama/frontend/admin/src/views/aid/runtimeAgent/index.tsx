import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Avatar, Button, Card, Descriptions, Divider, Drawer, Empty, Form, Input,
  InputNumber, List, Modal, Popconfirm, Radio, Select, Space, Switch, Table, Tag,
  Typography, message } from 'antd';
import type { FormInstance } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ArrowDownOutlined, ArrowUpOutlined, CheckCircleOutlined, DeleteOutlined,
  EyeOutlined, HistoryOutlined, PlusOutlined, ReloadOutlined,
  RocketOutlined, SaveOutlined, SearchOutlined } from '@ant-design/icons';
import { activateRuntimeAgentVersion, createRuntimeAgent, getRuntimeAgentDraft,
  getRuntimeAgentRun, getRuntimeAgentVersion, listRuntimeAgentModelOptions,
  listRuntimeAgentRuns, listRuntimeAgentSkillOptions, listRuntimeAgentToolOptions, listRuntimeAgentVersions,
  listRuntimeAgents, publishRuntimeAgentDraft, removeRuntimeAgent, saveRuntimeAgentDraft,
  setRuntimeAgentStatus, updateRuntimeAgentIdentity, validateRuntimeAgentDraft,
  type RuntimeAgentDraft, type RuntimeAgentDraftPayload, type RuntimeAgentRun,
  type RuntimeAgentStep, type RuntimeAgentSummary, type RuntimeAgentValidation,
  type RuntimeAgentSkillOption, type RuntimeAgentVersion, type RuntimeId,
  type RuntimeTryRunRecordTarget } from '@/api/aid/legacyRuntimePlanAgent';
import { getSkillRun, type RegisteredToolOption, type SkillRunItem,
  type SkillTextModelOption } from '@/api/aid/skill';
import { listBusinessGroups, saveBusinessGroupMember, type BusinessGroup } from '@/api/aid/businessGroup';
import { showReferenceConflict } from '@/utils/apiErrorDetails';
import { wasRequestErrorReported } from '@/utils/request';
import StructuredValueEditor from '@/views/aid/skill/StructuredValueEditor';
import TryRunModal from './TryRunModal';
import RuntimeRunMedia from './RuntimeRunMedia';
import PageHeader from '@/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';

const SEMVER = /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:[-+][A-Za-z0-9.-]+)?$/;

function serialized(value: unknown) {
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

function modelLabel(model: SkillTextModelOption) {
  const billing = model.billing as { isFree?: boolean; billingDesc?: string } | undefined;
  return <Space size={6}><Avatar size="small" src={model.modelLogo || model.providerLogo} />
    <span>{model.modelName || model.modelCode}</span>
    <Typography.Text type="secondary">{model.providerName || model.modelCode}</Typography.Text>
    <Tag color={billing?.isFree ? 'success' : undefined}>{billing?.isFree ? 'Free' : billing?.billingDesc || 'Price not configured'}</Tag>
  </Space>;
}

function StepFields({ name, form, skillOptions, toolOptions, remove, move, index, count }: {
  name: number;
  form: FormInstance<RuntimeAgentDraftPayload>;
  skillOptions: { label: string; value: string }[];
  toolOptions: { label: string; value: string }[];
  remove: () => void;
  move: (to: number) => void;
  index: number;
  count: number;
}) {
  const kind = Form.useWatch(['steps', name, 'kind'], form) as RuntimeAgentStep['kind'];
  const allowedSkills = Form.useWatch('allowedSkillCodes', form) || [];
  const allowedTools = Form.useWatch('allowedToolCodes', form) || [];
  return <Card size="small" title={`Step ${index + 1}`} style={{ marginBottom: 10 }}
    extra={<Space size={0}>
      <Button type="text" aria-label="Move step up" icon={<ArrowUpOutlined />}
        disabled={index === 0} onClick={() => move(index - 1)} />
      <Button type="text" aria-label="Move step down" icon={<ArrowDownOutlined />}
        disabled={index >= count - 1} onClick={() => move(index + 1)} />
      <Button type="text" danger aria-label="Remove step" icon={<DeleteOutlined />} onClick={remove} />
    </Space>}>
    <Space wrap align="start">
      <Form.Item name={[name, 'stepKey']} label="Step ID" rules={[{ required: true },
        { pattern: /^[a-z][a-z0-9._-]{0,63}$/, message: 'Start with a lowercase letter, up to 64 chars' }]}>
        <Input placeholder="e.g. draft" maxLength={64} />
      </Form.Item>
      <Form.Item name={[name, 'kind']} label="Execution method" rules={[{ required: true }]}>
        <Select style={{ width: 130 }} options={[{ value: 'MODEL', label: 'Model' },
          { value: 'TOOL', label: 'Registered Tool' }, { value: 'SKILL', label: 'Skill' }]}
          onChange={() => { form.setFieldValue(['steps', name, 'toolCode'], undefined);
            form.setFieldValue(['steps', name, 'skillCode'], undefined); }} />
      </Form.Item>
      {kind === 'TOOL' && <Form.Item name={[name, 'toolCode']} label="Tool"
        rules={[{ required: true, message: 'Select a registered Tool' }]}>
        <Select style={{ minWidth: 220 }} showSearch optionFilterProp="label"
          options={toolOptions.filter((item) => allowedTools.includes(item.value))} />
      </Form.Item>}
      {kind === 'SKILL' && <Form.Item name={[name, 'skillCode']} label="Skill"
        rules={[{ required: true, message: 'Select an allowed Skill' }]}>
        <Select style={{ minWidth: 220 }} showSearch optionFilterProp="label"
          options={skillOptions.filter((item) => allowedSkills.includes(item.value))} />
      </Form.Item>}
    </Space>
    <Form.Item name={[name, 'instruction']} label="Instruction for this step">
      <Input.TextArea autoSize={{ minRows: 2, maxRows: 8 }} maxLength={10000} showCount />
    </Form.Item>
  </Card>;
}

export default function RuntimeAgentPage() {
  const { hasPermi } = useAuth();
  const canList = hasPermi('aid:runtimeAgent:query');
  const canQuery = hasPermi('aid:runtimeAgent:query');
  const canEdit = hasPermi('aid:runtimeAgent:edit');
  const canEditGroups = hasPermi('aid:businessGroup:query') && hasPermi('aid:businessGroup:edit');
  const [form] = Form.useForm<RuntimeAgentDraftPayload>();
  const [createForm] = Form.useForm();
  const [identityForm] = Form.useForm();
  const [publishForm] = Form.useForm<{ versionCode: string }>();
  const [records, setRecords] = useState<RuntimeAgentSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [query, setQuery] = useState<{ keyword?: string; status?: '0' | '1' }>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<'blank' | 'template'>('blank');
  const [createGroups, setCreateGroups] = useState<BusinessGroup[]>([]);
  const [templateOptions, setTemplateOptions] = useState<{ value: RuntimeId; label: string }[]>([]);
  const [templateLoading, setTemplateLoading] = useState(false);
  const templateSequence = useRef(0);
  const templateTimer = useRef<ReturnType<typeof setTimeout>>();
  const [creating, setCreating] = useState(false);
  const [identityOpen, setIdentityOpen] = useState<RuntimeAgentSummary>();
  const [identitySaving, setIdentitySaving] = useState(false);
  const [selected, setSelected] = useState<RuntimeAgentSummary>();
  const [draft, setDraft] = useState<RuntimeAgentDraft>();
  const [draftLoading, setDraftLoading] = useState(false);
  const [draftError, setDraftError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState<RuntimeAgentValidation>();
  const [publishing, setPublishing] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [versions, setVersions] = useState<RuntimeAgentVersion[]>([]);
  const [versionTotal, setVersionTotal] = useState(0);
  const [versionPage, setVersionPage] = useState(1);
  const [versionSize, setVersionSize] = useState(20);
  const [versionDetail, setVersionDetail] = useState<RuntimeAgentVersion>();
  const [activeTab, setActiveTab] = useState('draft');
  const [models, setModels] = useState<SkillTextModelOption[]>([]);
  const [skills, setSkills] = useState<RuntimeAgentSkillOption[]>([]);
  const [tools, setTools] = useState<RegisteredToolOption[]>([]);
  const [runs, setRuns] = useState<RuntimeAgentRun[]>([]);
  const [runTotal, setRunTotal] = useState(0);
  const [runPage, setRunPage] = useState(1);
  const [runSize, setRunSize] = useState(20);
  const [runLoading, setRunLoading] = useState(false);
  const [runDetail, setRunDetail] = useState<RuntimeAgentRun>();
  const [delegatedRunId, setDelegatedRunId] = useState<RuntimeId>();
  const [delegatedRunDetail, setDelegatedRunDetail] = useState<SkillRunItem>();
  const [delegatedRunLoading, setDelegatedRunLoading] = useState(false);
  const [delegatedRunError, setDelegatedRunError] = useState('');
  const [tryRunOpen, setTryRunOpen] = useState(false);
  const listSeq = useRef(0);
  const detailSeq = useRef(0);
  const runSeq = useRef(0);
  const delegatedRunSeq = useRef(0);
  const busy = useRef(false);

  const load = useCallback(async (force = false) => {
    if (!canList) return;
    const seq = ++listSeq.current;
    setLoading(true); setError('');
    try {
      const response = await listRuntimeAgents({ pageNum: page, pageSize: size, ...query }, force);
      if (seq !== listSeq.current) return;
      setRecords(response.data || []);
      setTotal(Number(response.total || 0));
    } catch (cause: any) {
      if (seq === listSeq.current) setError(cause?.message || 'Failed to load Agent list');
    } finally { if (seq === listSeq.current) setLoading(false); }
  }, [canList, page, query, size]);
  useEffect(() => { void load(); }, [load]);

  const loadGroups = async () => {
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

  const searchTemplates = async (keyword = '') => {
    const sequence = ++templateSequence.current;
    setTemplateLoading(true);
    try {
      const response = await listRuntimeAgents({ pageNum: 1, pageSize: 100,
        keyword: keyword || undefined });
      if (sequence !== templateSequence.current) return;
      setTemplateOptions((response.data || []).filter((item) => item.delFlag !== '1' && item.currentVersionId)
        .map((item) => ({ value: item.currentVersionId!,
          label: `${item.name} · ${item.agentCode} (version #${item.currentVersionId})` })));
    } catch (cause: any) {
      if (sequence === templateSequence.current) message.error(cause?.message || 'Failed to load template');
    } finally {
      if (sequence === templateSequence.current) setTemplateLoading(false);
    }
  };

  const openCreate = () => {
    setCreateMode('blank');
    createForm.setFieldsValue({ visibility: 'PRIVATE' });
    setCreateOpen(true);
    if (canEditGroups) void loadGroups();
  };
  const create = async () => {
    if (busy.current) return;
    busy.current = true; setCreating(true);
    try {
      const values = await createForm.validateFields();
      const { groupIds, ...identity } = values;
      const response = await createRuntimeAgent({ ...identity,
        templateVersionId: createMode === 'template' ? values.templateVersionId : undefined });
      let failedGroups = 0;
      for (const groupId of (canEditGroups ? groupIds || [] : []) as RuntimeId[]) {
        try { await saveBusinessGroupMember({ groupId, memberType: 'AGENT',
          memberId: response.data.id, sortOrder: 0 }); }
        catch { failedGroups += 1; }
      }
      if (failedGroups) message.warning(`${failedGroups} business group links failed; complete them on the groups page`);
      message.success('Agent created; you can continue configuring the draft');
      setCreateOpen(false);
      createForm.resetFields();
      await load();
      await openDetail(response.data);
    } catch (cause: any) {
      if (!cause?.errorFields) message.error(cause?.message || 'Failed to create Agent');
    } finally { busy.current = false; setCreating(false); }
  };

  const openIdentity = (row: RuntimeAgentSummary) => {
    setIdentityOpen(row);
    identityForm.setFieldsValue({ name: row.name, description: row.description,
      iconUrl: row.iconUrl, visibility: row.visibility || 'PRIVATE' });
  };
  const saveIdentity = async () => {
    if (!identityOpen || busy.current) return;
    busy.current = true; setIdentitySaving(true);
    try {
      const values = await identityForm.validateFields();
      await updateRuntimeAgentIdentity({ id: identityOpen.id, ...values });
      message.success('Agent info saved');
      setIdentityOpen(undefined); await load();
    } catch (cause: any) {
      if (!cause?.errorFields) message.error(cause?.message || 'Save failed');
    } finally { busy.current = false; setIdentitySaving(false); }
  };

  const loadVersions = async (agentId: RuntimeId, nextPage = 1, nextSize = 20) => {
    const response = await listRuntimeAgentVersions(agentId, nextPage, nextSize);
    setVersions(response.data || []);
    setVersionTotal(Number(response.total || 0));
    setVersionPage(nextPage); setVersionSize(nextSize);
  };
  const loadOptions = async () => {
    const [modelResponse, skillResponse, toolResponse] = await Promise.all([
      listRuntimeAgentModelOptions(), listRuntimeAgentSkillOptions(), listRuntimeAgentToolOptions()
    ]);
    setModels(modelResponse.data || []);
    setSkills(skillResponse.data || []);
    setTools((toolResponse.data || []).filter((item) => item.enabled !== false)
      .map((item) => ({ ...item, toolCode: item.toolCode || item.code || '' }))
      .filter((item) => item.toolCode));
  };
  const openDetail = async (row: RuntimeAgentSummary, force = false) => {
    setSelected(row); setActiveTab('draft'); setDraft(undefined); setValidation(undefined);
    setDirty(false); setDraftError('');
    const seq = ++detailSeq.current;
    setDraftLoading(true);
    try {
      const [response] = await Promise.all([
        getRuntimeAgentDraft(row.id, undefined, force), loadVersions(row.id), loadOptions()
      ]);
      if (seq !== detailSeq.current) return;
      setDraft(response.data);
      form.setFieldsValue({ ...response.data,
        outputKind: response.data.outputKind || 'TEXT',
        executorType: response.data.executorType || 'MODEL_PLAN',
        selectableModelCodes: response.data.selectableModelCodes || [],
        allowedSkillCodes: response.data.allowedSkillCodes || [],
        allowedToolCodes: response.data.allowedToolCodes || [],
        steps: response.data.steps || [] });
    } catch (cause: any) {
      if (seq === detailSeq.current) setDraftError(cause?.message || 'Failed to load Agent draft');
    } finally { if (seq === detailSeq.current) setDraftLoading(false); }
  };
  const reloadDetail = () => selected && openDetail(selected, true);

  const payload = async () => {
    if (!selected || !draft) throw new Error('Draft not loaded');
    const values = await form.validateFields();
    if (values.executorType === 'SKILL_ORCHESTRATOR' && !values.delegatedSkillCode) {
      form.setFields([{ name: 'delegatedSkillCode', errors: ['Select a published orchestration Skill'] }]);
      throw new Error('Select a published orchestration Skill');
    }
    if (!values.selectableModelCodes?.includes(values.defaultModelCode)) {
      form.setFields([{ name: 'defaultModelCode', errors: ['Default model must be among the selectable models'] }]);
      throw new Error('Default model must be among the selectable models');
    }
    const available = new Set(models.filter((item) => item.available).map((item) => item.modelCode));
    if (values.selectableModelCodes.some((code) => !available.has(code))) {
      form.setFields([{ name: 'selectableModelCodes', errors: ['Selectable models include disabled or unavailable ones'] }]);
      throw new Error('Selectable models include disabled or unavailable ones');
    }
    if (values.selectableModelCodes.some((code) => {
      const model = models.find((item) => item.modelCode === code);
      return model?.modelType && model.modelType.toUpperCase() !== values.outputKind;
    })) {
      form.setFields([{ name: 'selectableModelCodes', errors: ['Selectable models do not match the output type'] }]);
      throw new Error('Selectable models do not match the output type');
    }
    if (values.steps.some((step) => step.kind === 'TOOL' && !values.allowedToolCodes.includes(step.toolCode || '')
      || step.kind === 'SKILL' && !values.allowedSkillCodes.includes(step.skillCode || ''))) {
      form.setFields([{ name: 'steps', errors: ['Tools or Skills in steps must first be added to the allow list'] }]);
      throw new Error('Tool or Skill selected in a step must be in the allow list');
    }
    return { ...values, agentId: selected.id, baseVersionId: draft.baseVersionId,
      delegatedSkillCode: values.executorType === 'SKILL_ORCHESTRATOR' ? values.delegatedSkillCode : undefined,
      steps: values.executorType === 'SKILL_ORCHESTRATOR' ? [] : values.steps,
      selectableModelCodes: [...new Set(values.selectableModelCodes)],
      allowedSkillCodes: values.executorType === 'SKILL_ORCHESTRATOR' ? [] : [...new Set(values.allowedSkillCodes)],
      allowedToolCodes: values.executorType === 'SKILL_ORCHESTRATOR' ? [] : [...new Set(values.allowedToolCodes)] };
  };
  const saveDraft = async () => {
    if (busy.current) return;
    busy.current = true; setSaving(true);
    try {
      const values = await payload();
      const response = await saveRuntimeAgentDraft({ ...values,
        draftId: draft?.draftId, draftDigest: draft?.draftDigest });
      setDraft(response.data); setDirty(false); setValidation(undefined);
      message.success('Draft saved; current execution version unchanged');
    } catch (cause: any) {
      if (!cause?.errorFields) message.error(cause?.message || 'Failed to save draft');
    } finally { busy.current = false; setSaving(false); }
  };
  const validateDraft = async () => {
    if (busy.current) return;
    busy.current = true; setValidating(true);
    try {
      const response = await validateRuntimeAgentDraft(await payload());
      setValidation(response.data);
      if (response.data.valid) message.success('Validation passed');
    } catch (cause: any) {
      if (!cause?.errorFields) message.error(cause?.message || 'Validation failed');
    } finally { busy.current = false; setValidating(false); }
  };
  const canPublish = !!draft?.draftId && !!draft.draftDigest && !dirty
    && validation?.valid === true && validation.draftDigest === draft.draftDigest;
  const publishDraft = async () => {
    if (!canPublish || busy.current || !draft?.draftId || !draft.draftDigest || !selected) return;
    busy.current = true; setPublishing(true);
    try {
      const { versionCode } = await publishForm.validateFields();
      await publishRuntimeAgentDraft(draft.draftId, draft.draftDigest, versionCode.trim());
      message.success('Version published; switch explicitly on the versions page');
      setPublishOpen(false); setTryRunOpen(false); publishForm.resetFields();
      await loadVersions(selected.id);
      await load();
    } catch (cause: any) {
      if (!cause?.errorFields) message.error(cause?.message || 'Publish failed');
    } finally { busy.current = false; setPublishing(false); }
  };
  const activate = async (row: RuntimeAgentVersion) => {
    if (!selected || busy.current) return;
    busy.current = true;
    try {
      await activateRuntimeAgentVersion(selected.id, row.id, selected.currentVersionId ?? null);
      message.success(`Switched to ${row.versionCode}`);
      setSelected({ ...selected, currentVersionId: row.id });
      await loadVersions(selected.id, versionPage, versionSize);
      await load();
    } catch (cause: any) { message.error(cause?.message || 'Switch failed'); }
    finally { busy.current = false; }
  };
  const changeStatus = async (row: RuntimeAgentSummary, status: '0' | '1') => {
    if (busy.current) return;
    busy.current = true;
    try { await setRuntimeAgentStatus(row.id, status); await load(); }
    catch (cause: any) { message.error(cause?.message || 'Failed to update status'); }
    finally { busy.current = false; }
  };
  const remove = async (row: RuntimeAgentSummary) => {
    if (busy.current) return;
    busy.current = true;
    try { await removeRuntimeAgent(row.id); message.success('Agent retired'); await load(); }
    catch (cause: any) {
      if (!showReferenceConflict(cause, 'Agent still has active references')) message.error(cause?.message || 'Delete failed');
    } finally { busy.current = false; }
  };

  const loadRuns = async (agentId: RuntimeId, nextPage = 1, nextSize = 20) => {
    const seq = ++runSeq.current; setRunLoading(true);
    try {
      const response = await listRuntimeAgentRuns({ agentId, pageNum: nextPage, pageSize: nextSize });
      if (seq !== runSeq.current) return;
      setRuns(response.data || []); setRunTotal(Number(response.total || 0));
      setRunPage(nextPage); setRunSize(nextSize);
    } catch (cause: any) { if (seq === runSeq.current) message.error(cause?.message || 'Failed to load run records'); }
    finally { if (seq === runSeq.current) setRunLoading(false); }
  };
  const showRun = async (id: RuntimeId) => {
    try { const response = await getRuntimeAgentRun(id); setRunDetail(response.data); }
    catch (cause: any) { message.error(cause?.message || 'Failed to load run details'); }
  };
  const closeDelegatedRun = () => {
    delegatedRunSeq.current += 1;
    setDelegatedRunLoading(false);
    setDelegatedRunError('');
    setDelegatedRunDetail(undefined);
    setDelegatedRunId(undefined);
  };
  const showDelegatedRun = async (id: RuntimeId) => {
    const request = ++delegatedRunSeq.current;
    setDelegatedRunId(id);
    setDelegatedRunDetail(undefined);
    setDelegatedRunLoading(true);
    setDelegatedRunError('');
    try {
      const response = await getSkillRun(id, { force: true });
      if (request !== delegatedRunSeq.current) return;
      setDelegatedRunDetail(response.data);
    } catch (cause: any) {
      if (request === delegatedRunSeq.current) {
        const text = cause?.message || 'Failed to load delegated Skill Run details';
        setDelegatedRunError(text);
        if (!wasRequestErrorReported(cause)) message.error(text);
      }
    } finally {
      if (request === delegatedRunSeq.current) setDelegatedRunLoading(false);
    }
  };
  const openTryRunRecords = (target: RuntimeTryRunRecordTarget) => {
    if (target.kind === 'SKILL_ORCHESTRATOR') {
      if (!hasPermi('aid:skill:run:query')) {
        message.warning('No Skill Run detail permission; the copyable Legacy Run ID is kept');
        return;
      }
      setTryRunOpen(false);
      void showDelegatedRun(target.runId);
      return;
    }
    if (target.memberType !== 'AGENT') {
      message.error('Agent draft returned a mismatched general run record type');
      return;
    }
    const canListRuns = hasPermi('aid:runtimeAgent:run:list');
    const canQueryRun = hasPermi('aid:runtimeAgent:run:query');
    if (!canListRuns && !canQueryRun) {
      message.warning('No Runtime Agent run record permission');
      return;
    }
    setTryRunOpen(false);
    setActiveTab('runs');
    if (canListRuns && selected) {
      void loadRuns(selected.id).then(() => {
        if (canQueryRun) void showRun(target.runId);
      });
    } else if (canQueryRun) {
      void showRun(target.runId);
    }
  };
  const skillOptions = skills.map((item) => ({ value: item.skillCode,
    label: `${item.name} · ${item.skillCode}` }));
  const toolOptions = tools.map((item) => ({ value: item.toolCode,
    label: `${item.name || item.toolCode} · ${item.toolCode}` }));
  const watchedModelCodes = Form.useWatch('selectableModelCodes', form);
  const selectableModels = useMemo(() => watchedModelCodes || [], [watchedModelCodes]);
  const defaultModel = Form.useWatch('defaultModelCode', form);
  const outputKind = Form.useWatch('outputKind', form) || 'TEXT';
  const executorType = Form.useWatch('executorType', form) || 'MODEL_PLAN';
  const delegatedSkillCode = Form.useWatch('delegatedSkillCode', form);
  const orchestratorSkills = useMemo(() => skills.filter((item) =>
    item.currentExecutorType === 'ORCHESTRATOR'), [skills]);
  const delegatedSkill = orchestratorSkills.find((item) => item.skillCode === delegatedSkillCode);
  const eligibleModels = useMemo(() => models.filter((item) => !item.modelType
    || item.modelType.toUpperCase() === outputKind || selectableModels.includes(item.modelCode)),
  [models, outputKind, selectableModels]);
  const selectedModels = useMemo(() => selectableModels.map((code: string) =>
    models.find((item) => item.modelCode === code)).filter(Boolean) as SkillTextModelOption[],
  [models, selectableModels]);

  const columns: ColumnsType<RuntimeAgentSummary> = [
    { title: 'Agent', dataIndex: 'name', render: (_, row) => <Space direction="vertical" size={0}>
      <Typography.Text strong>{row.name}</Typography.Text>
      <Typography.Text copyable type="secondary">{row.agentCode}</Typography.Text>
    </Space> },
    { title: 'Description', dataIndex: 'description', ellipsis: true, render: (value) => value || '--' },
    { title: 'Visibility', dataIndex: 'visibility', width: 100,
      render: (value) => <Tag>{value === 'PUBLIC' ? 'Public' : 'Private'}</Tag> },
    { title: 'Current version', dataIndex: 'currentVersionId', width: 100,
      render: (value) => value || 'Unpublished' },
    { title: 'Status', dataIndex: 'status', width: 90,
      render: (_, row) => <Tag color={row.status === '0' && row.delFlag !== '1' ? 'success' : undefined}>
        {row.delFlag === '1' ? 'Deleted' : row.status === '0' ? 'Enabled' : 'Disabled'}</Tag> },
    { title: 'Updated at', dataIndex: 'updateTime', width: 160, render: (value) => value || '--' },
    { title: 'Actions', width: 280, fixed: 'right', render: (_, row) => <Space size={0}>
      {canQuery && <><Button type="link" icon={<HistoryOutlined />}
        onClick={() => void openDetail(row)}>Configuration & versions</Button>
        <Button type="link" icon={<EyeOutlined />} onClick={() => openIdentity(row)}>Info</Button></>}
      {canEdit && row.delFlag !== '1' && <Switch aria-label={`${row.name}Enabled state`}
        checked={row.status === '0'} onChange={(checked) => void changeStatus(row, checked ? '0' : '1')} />}
      {hasPermi('aid:runtimeAgent:remove') && row.delFlag !== '1' && <Popconfirm
        title="Delete Agent?" description="The server refuses when active references exist."
        onConfirm={() => remove(row)}><Button danger type="link" icon={<DeleteOutlined />}>Delete</Button></Popconfirm>}
    </Space> }
  ];

  if (!canList) return <Alert type="warning" showIcon message="No Agent query permission" />;
  return <div>
    <PageHeader title="Agent Management" desc="Manage drafts, published versions and run records of reusable Agents." />
    <Card bordered={false}>
      <Space wrap style={{ marginBottom: 16 }}>
        {canEdit && <Button type="primary" icon={<PlusOutlined />}
          onClick={openCreate}>New Agent</Button>}
        <Input allowClear prefix={<SearchOutlined />} placeholder="Name or code" style={{ width: 220 }}
          onPressEnter={(event) => { setPage(1); setQuery({ ...query, keyword: event.currentTarget.value.trim() }); }} />
        <Select allowClear placeholder="Status" style={{ width: 120 }}
          options={[{ value: '0', label: 'Enabled' }, { value: '1', label: 'Disabled' }]}
          onChange={(status) => { setPage(1); setQuery({ ...query, status }); }} />
        <Button icon={<ReloadOutlined />} loading={loading} onClick={() => load(true)}>Refresh</Button>
      </Space>
      {error && <Alert showIcon type="error" message={error} style={{ marginBottom: 16 }} />}
      <Table rowKey="id" dataSource={records} columns={columns} loading={loading}
        scroll={{ x: 1050 }} locale={{ emptyText: <Empty description="No Agents" /> }}
        pagination={{ current: page, pageSize: size, total, showSizeChanger: true,
          onChange: (nextPage, nextSize) => { setPage(nextPage); setSize(nextSize); } }} />
    </Card>

    <Modal open={createOpen} title="New Agent · Basic info" width={620} destroyOnClose
      onCancel={() => setCreateOpen(false)} onOk={create} okText="Create and configure" confirmLoading={creating}>
      <Form form={createForm} layout="vertical">
        <Form.Item label="Creation method"><Radio.Group value={createMode} optionType="button" buttonStyle="solid"
          options={[{ value: 'blank', label: 'Start blank' }, { value: 'template', label: 'Copy from a published version' }]}
          onChange={(event) => { setCreateMode(event.target.value);
            createForm.setFieldValue('templateVersionId', undefined);
            if (event.target.value === 'template') void searchTemplates(); }} /></Form.Item>
        {createMode === 'template' && <Form.Item name="templateVersionId" label="Template version"
          rules={[{ required: true, message: 'Select a template' }]}>
          <Select showSearch filterOption={false} loading={templateLoading}
            placeholder="Search published Agents by name or code" options={templateOptions}
            onSearch={(value) => { if (templateTimer.current) clearTimeout(templateTimer.current);
              templateTimer.current = setTimeout(() => void searchTemplates(value.trim()), 250); }} />
        </Form.Item>}
        <Form.Item name="agentCode" label="Stable code" rules={[{ required: true },
          { pattern: /^[a-z][a-z0-9._-]{1,63}$/, message: 'Start with a lowercase letter, 2–64 chars' }]}>
          <Input maxLength={64} placeholder="e.g. story_writer" /></Form.Item>
        <Form.Item name="name" label="Name" rules={[{ required: true }]}><Input maxLength={100} /></Form.Item>
        <Form.Item name="description" label="Description"><Input.TextArea rows={3} maxLength={1000} showCount /></Form.Item>
        {canEditGroups && <Form.Item name="groupIds" label="Business group" extra="Can join multiple business groups, independent of model function pools.">
          <Select mode="multiple" showSearch optionFilterProp="label"
            options={createGroups.map((item) => ({ value: item.id,
              label: `${item.name} · ${item.groupCode}` }))} /></Form.Item>}
        <Form.Item name="visibility" label="Visibility"><Select options={[
          { value: 'PRIVATE', label: 'Private' }, { value: 'PUBLIC', label: 'Public' }
        ]} /></Form.Item>
      </Form>
    </Modal>

    <Drawer open={!!identityOpen} width="min(640px, 100vw)" title="Agent info"
      onClose={() => setIdentityOpen(undefined)} extra={canEdit && <Button type="primary"
        loading={identitySaving} onClick={saveIdentity}>Save</Button>}>
      {identityOpen && <Descriptions size="small" bordered column={1} items={[
        { key: 'code', label: 'Stable code', children: identityOpen.agentCode },
        { key: 'version', label: 'Current version ID', children: identityOpen.currentVersionId || 'Unpublished' }
      ]} />}
      <Form form={identityForm} layout="vertical" disabled={!canEdit} style={{ marginTop: 16 }}>
        <Form.Item name="name" label="Name" rules={[{ required: true }]}><Input maxLength={100} /></Form.Item>
        <Form.Item name="description" label="Description"><Input.TextArea maxLength={1000} rows={4} showCount /></Form.Item>
        <Form.Item name="iconUrl" label="Icon URL"><Input maxLength={500} /></Form.Item>
        <Form.Item name="visibility" label="Visibility"><Select options={[
          { value: 'PRIVATE', label: 'Private' }, { value: 'PUBLIC', label: 'Public' }
        ]} /></Form.Item>
      </Form>
    </Drawer>

    <Drawer open={!!selected} width="min(1180px, 100vw)" title={selected ? `${selected.name} · Configuration & versions` : ''}
      onClose={() => { if (dirty) Modal.confirm({ title: 'Discard unsaved changes?',
        onOk: () => setSelected(undefined), okText: 'Discard', okButtonProps: { danger: true } });
      else setSelected(undefined); }} extra={<Button icon={<ReloadOutlined />} loading={draftLoading}
        onClick={reloadDetail}>Refresh</Button>}>
      {draftError && <Alert type="error" showIcon message={draftError} style={{ marginBottom: 16 }} />}
      <Space wrap style={{ marginBottom: 16 }}>
        <Button type={activeTab === 'draft' ? 'primary' : 'default'} onClick={() => setActiveTab('draft')}>Edit draft</Button>
        <Button type={activeTab === 'versions' ? 'primary' : 'default'} onClick={() => setActiveTab('versions')}>Versions ({versionTotal})</Button>
        {hasPermi('aid:runtimeAgent:run:list') && <Button type={activeTab === 'runs' ? 'primary' : 'default'}
          onClick={() => { setActiveTab('runs'); if (selected) void loadRuns(selected.id); }}>Run records</Button>}
      </Space>
      {activeTab === 'draft' && (draftLoading ? <Card loading /> : draft ? <>
        <Alert type="info" showIcon style={{ marginBottom: 16 }} message="The draft does not change the current execution version"
          description="Publish after saving and validating; you still need to switch explicitly on the versions page." />
        <Form form={form} layout="vertical" disabled={!canEdit || saving || validating || publishing}
          onValuesChange={() => { setDirty(true); setValidation(undefined); }}>
          <Form.Item name="executorType" label="Execution method" rules={[{ required: true }]}>
            <Radio.Group optionType="button" buttonStyle="solid" options={[
              { value: 'MODEL_PLAN', label: 'Model and steps' },
              { value: 'SKILL_ORCHESTRATOR', label: 'Delegated orchestration Skill' }
            ]} onChange={(event) => {
              if (event.target.value === 'SKILL_ORCHESTRATOR') {
                form.setFieldsValue({ outputKind: 'TEXT', delegatedSkillCode: undefined,
                  allowedSkillCodes: [], allowedToolCodes: [], steps: [] });
              } else form.setFieldValue('delegatedSkillCode', undefined);
            }} />
          </Form.Item>
          {executorType === 'SKILL_ORCHESTRATOR' && <>
            <Form.Item name="delegatedSkillCode" label="Orchestration Skill" rules={[{ required: true,
              message: 'Select a published orchestration Skill' }]} extra="Execution always uses the Skill’s current published orchestration version; general steps and Tool/Skill allow lists are not used in delegated execution.">
              <Select showSearch optionFilterProp="label" placeholder="Select a published orchestration Skill"
                notFoundContent="No orchestration Skill available"
                options={orchestratorSkills.map((item) => ({ value: item.skillCode,
                  label: `${item.name} · ${item.skillCode}` }))}
                onChange={(code: string) => {
                  const match = orchestratorSkills.find((item) => item.skillCode === code);
                  const model = models.find((item) => item.modelCode === match?.currentModelCode);
                  if (model?.available && (!model.modelType || model.modelType.toUpperCase() === 'TEXT')) {
                    const selectedCodes = form.getFieldValue('selectableModelCodes') || [];
                    form.setFieldsValue({ selectableModelCodes: [...new Set([...selectedCodes, model.modelCode])],
                      defaultModelCode: model.modelCode });
                  }
                }} />
            </Form.Item>
            {delegatedSkill?.currentModelCode && <Alert type="info" showIcon style={{ marginBottom: 16 }}
              message={`Orchestration Skill current model: ${delegatedSkill.currentModelCode}`}
              description="The default model can be the same enabled text model as the Skill; the actual delegated call runs the pinned Skill version." />}
          </>}
          <Form.Item name="outputKind" label="Output type" rules={[{ required: true }]}>
            <Select disabled={executorType === 'SKILL_ORCHESTRATOR'} options={[{ value: 'TEXT', label: 'Text' }, { value: 'IMAGE', label: 'Image' },
              { value: 'VIDEO', label: 'Video' }]} onChange={() => {
              form.setFieldsValue({ selectableModelCodes: [], defaultModelCode: undefined });
            }} />
          </Form.Item>
          <Form.Item name="instruction" label="Agent instructions" rules={[{ required: true, message: 'Enter instructions' }]}>
            <Input.TextArea autoSize={{ minRows: 8, maxRows: 20 }} maxLength={100000} showCount />
          </Form.Item>
          <Form.Item name="selectableModelCodes" label="Available models" rules={[{ required: true, message: 'Select a model' }]}>
            <Select mode="multiple" showSearch optionFilterProp="label" maxCount={20}
              options={eligibleModels.map((item) => ({ value: item.modelCode,
                label: `${item.modelName || item.modelCode} · ${item.modelCode}`,
                disabled: (!item.available && !selectableModels.includes(item.modelCode))
                  || (!!item.modelType && item.modelType.toUpperCase() !== outputKind) }))}
              onChange={(codes: string[]) => { if (!codes.includes(form.getFieldValue('defaultModelCode')))
                form.setFieldValue('defaultModelCode', codes[0]); }} />
          </Form.Item>
          <Form.Item name="defaultModelCode" label="Default model" rules={[{ required: true, message: 'Select a default model' }]}>
            <Select showSearch optionFilterProp="label"
              options={selectedModels.map((item) => ({ value: item.modelCode,
                label: item.modelName || item.modelCode,
                disabled: !item.available || (!!item.modelType && item.modelType.toUpperCase() !== outputKind) }))} />
          </Form.Item>
          {selectedModels.length > 0 && <Space wrap style={{ marginBottom: 16 }}>
            {selectedModels.map((item) => <Card size="small" key={item.modelCode}
              title={modelLabel(item)} style={{ minWidth: 220 }}>
              {item.modelCode === defaultModel && <Tag color="blue">Default</Tag>}
              {!item.available && <Tag color="error">Unavailable</Tag>}
            </Card>)}
          </Space>}
          <Button style={{ display: 'block', marginBottom: 18 }} onClick={() => setAdvancedOpen((current) => !current)}>
            {advancedOpen ? 'Collapse advanced settings' : executorType === 'SKILL_ORCHESTRATOR'
              ? 'Expand advanced settings · run limits' : 'Expand advanced settings · Skills, Tools, steps and run limits'}
          </Button>
          <div style={{ display: advancedOpen ? 'block' : 'none' }}>
            {executorType === 'MODEL_PLAN' && <>
            <Divider orientation="left">Allowed capabilities</Divider>
            <Form.Item name="allowedSkillCodes" label="Skill allow list">
              <Select mode="multiple" showSearch optionFilterProp="label" maxCount={16} options={skillOptions} />
            </Form.Item>
            <Form.Item name="allowedToolCodes" label="Registered Tool allow list">
              <Select mode="multiple" showSearch optionFilterProp="label" maxCount={16} options={toolOptions} />
            </Form.Item>
            <Divider orientation="left">Execution steps</Divider>
            <Form.List name="steps">{(fields, { add, remove, move }) => <div>
              {fields.map((field, index) => <StepFields key={field.key} name={field.name}
                form={form} skillOptions={skillOptions} toolOptions={toolOptions}
                index={index} count={fields.length} remove={() => remove(field.name)}
                move={(to) => move(index, to)} />)}
              <Button type="dashed" block icon={<PlusOutlined />} disabled={fields.length >= 8}
                onClick={() => add({ stepKey: `step_${fields.length + 1}`, kind: 'MODEL' })}>Add step</Button>
            </div>}</Form.List>
            </>}
            <Divider orientation="left">Run limits</Divider>
            <Space wrap align="start">
              <Form.Item name="maxSteps" label="Max steps" rules={[{ required: true }]}>
                <InputNumber min={1} max={8} precision={0} /></Form.Item>
              <Form.Item name="maxTaskCount" label="Max tasks" rules={[{ required: true }]}>
                <InputNumber min={1} max={12} precision={0} /></Form.Item>
              <Form.Item name="maxDurationSeconds" label="Max time (s)" rules={[{ required: true }]}>
                <InputNumber min={10} max={3600} precision={0} /></Form.Item>
              <Form.Item name="maxEstimatedTokens" label="Estimated token limit" rules={[{ required: true }]}>
                <InputNumber min={256} max={2000000} precision={0} /></Form.Item>
              <Form.Item name="clarificationEnabled" label="Allow clarification" valuePropName="checked">
                <Switch /></Form.Item>
            </Space>
          </div>
        </Form>
        {validation && <Space direction="vertical" style={{ width: '100%', marginTop: 16 }}>
          <Alert type={validation.valid ? 'success' : 'error'} showIcon
            message={validation.valid ? 'Draft validation passed' : 'Draft validation failed'} />
          {[...(validation.errors || []), ...(validation.warnings || [])].map((issue, index) =>
            <Alert key={`${issue.field}-${index}`} type="warning" showIcon
              message={`${issue.field || 'Configure'}: ${issue.message}`} />)}
        </Space>}
        {canEdit && <Space wrap style={{ marginTop: 20 }}>
          <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={saveDraft}>Save draft</Button>
          <Button icon={<CheckCircleOutlined />} loading={validating} onClick={validateDraft}>Validate</Button>
          <Button disabled={!canPublish} onClick={() => setTryRunOpen(true)}>Sample trial run</Button>
          <Button icon={<RocketOutlined />} disabled={!canPublish} onClick={() => setPublishOpen(true)}>Publish version</Button>
          {!canPublish && <Typography.Text type="secondary">Save and validate the current draft first</Typography.Text>}
        </Space>}
      </> : <Empty description="No draft" />)}
      {activeTab === 'versions' && <Table rowKey="id" dataSource={versions} scroll={{ x: 760 }}
        pagination={{ current: versionPage, pageSize: versionSize, total: versionTotal,
          showSizeChanger: true, onChange: (p, s) => selected && loadVersions(selected.id, p, s) }}
        columns={[
          { title: 'Version', dataIndex: 'versionCode', render: (value: string, row: RuntimeAgentVersion) =>
            <Space>{value}{String(row.id) === String(selected?.currentVersionId)
              && <Tag color="success">Current</Tag>}</Space> },
          { title: 'Published by', dataIndex: 'createBy', render: (value: string) => value || '--' },
          { title: 'Published at', dataIndex: 'createTime' },
          { title: 'Actions', width: 210, render: (_: unknown, row: RuntimeAgentVersion) => <Space>
            <Button type="link" onClick={async () => {
              try { const response = await getRuntimeAgentVersion(row.id); setVersionDetail(response.data); }
              catch (cause: any) { message.error(cause?.message || 'Failed to load versions'); }
            }}>Details</Button>
            {canEdit && String(row.id) !== String(selected?.currentVersionId) && <Popconfirm
              title={`Switch to ${row.versionCode}?`} description="Affects only later runs."
              onConfirm={() => activate(row)}><Button type="link">Switch</Button></Popconfirm>}
          </Space> }
        ]} locale={{ emptyText: <Empty description="No published versions" /> }} />}
      {activeTab === 'runs' && <Table rowKey="id" dataSource={runs} loading={runLoading}
        scroll={{ x: 900 }} pagination={{ current: runPage, pageSize: runSize, total: runTotal,
          showSizeChanger: true, onChange: (p, s) => selected && loadRuns(selected.id, p, s) }}
        columns={[
          { title: 'Run ID', dataIndex: 'id', width: 100 },
          { title: 'User ID', dataIndex: 'userId', width: 100 },
          { title: 'Version ID', dataIndex: 'versionId', width: 100 },
          { title: 'Status', dataIndex: 'status', width: 120, render: (value: string) => <Tag>{value}</Tag> },
          { title: 'Stage', dataIndex: 'stage', render: (value: string) => value || '--' },
          { title: 'Media tasks', dataIndex: 'mediaTaskId', render: (value: RuntimeId) => value || '--' },
          { title: 'Start time', dataIndex: 'createTime' },
          { title: 'Actions', width: 90, render: (_: unknown, row: RuntimeAgentRun) =>
            hasPermi('aid:runtimeAgent:run:query') && <Button type="link"
              onClick={() => showRun(row.id)}>Details</Button> }
        ]} locale={{ emptyText: <Empty description="No run records" /> }} />}
    </Drawer>
    <TryRunModal open={tryRunOpen} memberType="AGENT" memberId={selected?.id} draftId={draft?.draftId}
      draftDigest={draft?.draftDigest} defaultModelCode={draft?.defaultModelCode}
      allowedModelCodes={draft?.selectableModelCodes}
      outputKind={draft?.outputKind}
      onClose={() => setTryRunOpen(false)}
      onOpenRunRecords={openTryRunRecords} />

    <Modal open={publishOpen} title="Publish immutable version" onCancel={() => setPublishOpen(false)}
      onOk={publishDraft} confirmLoading={publishing} okText="Publish (do not switch yet)">
      <Alert type="warning" showIcon style={{ marginBottom: 16 }} message="Explicit switch still needed after publishing" />
      <Form form={publishForm} layout="vertical">
        <Form.Item name="versionCode" label="Version number" rules={[{ required: true },
          { pattern: SEMVER, message: 'Enter a SemVer, e.g. 1.0.0' }]}>
          <Input placeholder="1.0.0" /></Form.Item>
      </Form>
    </Modal>
    <Drawer open={!!versionDetail} width="min(850px, 100vw)" title={versionDetail
      ? `Version ${versionDetail.versionCode}` : 'Version details'} onClose={() => setVersionDetail(undefined)}>
      {versionDetail && <>
        <Descriptions bordered size="small" column={1} items={[
          { key: 'executor', label: 'Execution method', children: versionDetail.executorType === 'SKILL_ORCHESTRATOR'
            ? 'Delegated orchestration Skill' : 'Model and steps' },
          ...(versionDetail.executorType === 'SKILL_ORCHESTRATOR' ? [
            { key: 'delegated', label: 'Orchestration Skill', children: versionDetail.delegatedSkillCode || '--' }
          ] : []),
          { key: 'kind', label: 'Output type', children: versionDetail.outputKind || 'TEXT' },
          { key: 'model', label: 'Default model', children: versionDetail.defaultModelCode },
          { key: 'models', label: 'Available models', children: versionDetail.selectableModelCodes.join(', ') },
          { key: 'skills', label: 'Available Skills', children: versionDetail.allowedSkillCodes.join(', ') || '--' },
          { key: 'tools', label: 'Available Tools', children: versionDetail.allowedToolCodes.join(', ') || '--' },
          { key: 'maxSteps', label: 'Max steps', children: versionDetail.maxSteps },
          { key: 'maxTaskCount', label: 'Max tasks', children: versionDetail.maxTaskCount },
          { key: 'maxDurationSeconds', label: 'Max time (s)', children: versionDetail.maxDurationSeconds },
          { key: 'maxEstimatedTokens', label: 'Estimated token limit', children: versionDetail.maxEstimatedTokens },
          { key: 'clarificationEnabled', label: 'Allow clarification', children: versionDetail.clarificationEnabled ? 'Yes' : 'No' },
          { key: 'digest', label: 'Package digest', children: <Typography.Text copyable>{versionDetail.packageDigest}</Typography.Text> }
        ]} />
        <Divider orientation="left">Instructions</Divider>
        <Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>{versionDetail.instruction}</Typography.Paragraph>
        <Divider orientation="left">Execution steps</Divider>
        <List dataSource={versionDetail.steps || []} renderItem={(step) => <List.Item>
          <Space><Tag>{step.kind}</Tag><Typography.Text strong>{step.stepKey}</Typography.Text>
            <span>{step.toolCode || step.skillCode || step.instruction || '--'}</span></Space>
        </List.Item>} />
      </>}
    </Drawer>
    <Drawer open={!!runDetail} width="min(880px, 100vw)" title={runDetail ? `Run #${runDetail.id}` : 'Run details'}
      onClose={() => setRunDetail(undefined)}>
      {runDetail && <>
        <Descriptions bordered size="small" column={1} items={[
          { key: 'status', label: 'Status', children: runDetail.status },
          { key: 'version', label: 'Version ID', children: runDetail.versionId || runDetail.agentVersionId },
          { key: 'cost', label: 'Actual run cost', children: runDetail.actualCost ?? '--' },
          { key: 'billing', label: 'Run billing status', children: billingStatusTag(runDetail.billingStatus) },
          { key: 'error', label: 'Error', children: runDetail.errorMessage || '--' },
          { key: 'errorReason', label: 'Error reason', children: runDetail.errorDetails?.reason || '--' },
          { key: 'allowedValues', label: 'Options', children: runDetail.errorDetails?.allowedValues?.join(', ') || '--' }
        ]} />
        <RuntimeRunMedia run={runDetail} />
        <Divider orientation="left">Steps and billing</Divider>
        <Table size="small" rowKey={(row, index) => `${row.stepKey}-${index}`}
          dataSource={runDetail.steps || []} scroll={{ x: 900 }} pagination={false}
          columns={[
            { title: 'Step', dataIndex: 'stepKey' }, { title: 'Status', dataIndex: 'status' },
            { title: 'Method', dataIndex: 'stepKind' },
            { title: 'Model/Tool/Skill', render: (_: unknown, row: NonNullable<RuntimeAgentRun['steps']>[number]) =>
              row.modelCode || row.toolCode || row.skillCode || row.skillVersionId || '--' },
            { title: 'Media tasks', dataIndex: 'mediaTaskId', render: (value: RuntimeId) => value || '--' },
            { title: 'Billing status', dataIndex: 'billingStatus',
              render: (value?: string) => billingStatusTag(value) },
            { title: 'Actual cost', dataIndex: 'actualCost',
              render: (value?: string | number) => value ?? '--' },
            { title: 'Error', dataIndex: 'errorMessage' }
          ]} />
        <Divider orientation="left">Input</Divider>
        <StructuredValueEditor disabled value={serialized(runDetail.inputPreview ?? runDetail.inputJson)} />
        <Divider orientation="left">Output</Divider>
        <StructuredValueEditor disabled value={serialized(runDetail.resultPreview ?? runDetail.outputJson)} />
      </>}
    </Drawer>
    <Drawer open={delegatedRunId != null} width="min(900px, 100vw)"
      title={delegatedRunId == null ? 'Delegated Skill Run' : `Delegated Skill Run #${String(delegatedRunId)}`}
      onClose={closeDelegatedRun} loading={delegatedRunLoading}
      extra={delegatedRunId != null && <Button icon={<ReloadOutlined />} disabled={delegatedRunLoading}
        onClick={() => void showDelegatedRun(delegatedRunId)}>Refresh</Button>}>
      {delegatedRunError && <Alert type="error" showIcon message="Failed to read delegated run details"
        description={delegatedRunError} style={{ marginBottom: 16 }} />}
      {delegatedRunDetail && <>
        <Alert type="info" showIcon style={{ marginBottom: 16 }} message="This is a delegated Skill Run"
          description="Records come from Skill orchestration run audit, not general Runtime Agent Runs." />
        <Descriptions bordered size="small" column={1} items={[
          { key: 'id', label: 'Legacy Run ID', children:
            <Typography.Text copyable>{delegatedRunDetail.id}</Typography.Text> },
          { key: 'status', label: 'Status', children: <Tag>{delegatedRunDetail.status}</Tag> },
          { key: 'stage', label: 'Stage', children: delegatedRunDetail.stage || '--' },
          { key: 'skill', label: 'Skill / version', children:
            `${delegatedRunDetail.skillId} / ${delegatedRunDetail.skillVersionId}` },
          { key: 'model', label: 'Model', children: delegatedRunDetail.modelCode || '--' },
          { key: 'scope', label: 'Project / episode', children: delegatedRunDetail.projectId == null
            ? 'No linked project' : `${delegatedRunDetail.projectId} / ${delegatedRunDetail.episodeId ?? '—'}` },
          { key: 'error', label: 'Error', children: delegatedRunDetail.errorMessage || '--' }
        ]} />
        <Divider orientation="left">Steps and billing tasks</Divider>
        <Table size="small" pagination={false} rowKey="stepId" dataSource={delegatedRunDetail.tasks || []}
          scroll={{ x: 760 }} columns={[
            { title: 'Step', dataIndex: 'stepKey', width: 120 },
            { title: 'Orchestration status', dataIndex: 'orchestrationStatus', width: 130 },
            { title: 'Media tasks', dataIndex: 'mediaTaskId', width: 130,
              render: (value: RuntimeId | undefined) => value ?? '--' },
            { title: 'Task status', dataIndex: 'mediaStatus', width: 110,
              render: (value: string | undefined) => value || '--' },
            { title: 'Billing status', dataIndex: 'billingStatus', width: 110,
              render: (value: string | undefined) => value || '--' },
            { title: 'Actual cost', dataIndex: 'actualCost', width: 100,
              render: (value: string | undefined) => value ?? '--' }
          ]} />
        <Divider orientation="left">Input</Divider>
        <StructuredValueEditor disabled value={serialized(delegatedRunDetail.inputJson)} />
        <Divider orientation="left">Output</Divider>
        <StructuredValueEditor disabled value={serialized(delegatedRunDetail.outputJson)} />
      </>}
    </Drawer>
  </div>;
}
