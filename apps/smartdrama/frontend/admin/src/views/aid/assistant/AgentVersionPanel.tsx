import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, Button, Card, Descriptions, Drawer, Form, Input, InputNumber, Modal, Popconfirm, Select,
  Space, Spin, Table, Tabs, Tag, Typography, message
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { DeleteOutlined, EditOutlined, EyeOutlined, PlusOutlined, ReloadOutlined, RocketOutlined, SaveOutlined } from '@ant-design/icons';

import {
  BUILTIN_RUNTIME_AGENTS, RUNTIME_AGENT_PERMISSIONS, activateRuntimeAgentModuleBinding, activateRuntimeAgentVersion,
  createRuntimeAgent, getRuntimeAgentBuiltinSkillDependencies, importBuiltinRuntimeAgent,
  getRuntimeAgentDraft, getRuntimeAgentVersion, listRuntimeAgentModels, listRuntimeAgentSkills,
  listRuntimeAgentModuleBindings, listRuntimeAgentTools, listRuntimeAgentVersions, listRuntimeAgents,
  prepareRuntimeAgentBuiltinSkillDependencies, publishRuntimeAgentDraft,
  saveRuntimeAgentDraft, setRuntimeAgentStatus, validateRuntimeAgentDraft,
  type RuntimeAgentBuiltinImport, type RuntimeAgentBuiltinSkillStatus, type RuntimeAgentDraft, type RuntimeAgentDraftPayload, type RuntimeAgentSkillOption,
  type RuntimeAgentModuleBinding, type RuntimeAgentSummary, type RuntimeAgentToolOption, type RuntimeAgentValidation,
  type RuntimeAgentVersion, type RuntimeAgentBuiltinCode, type RuntimeId
} from '@/api/aid/assistantRuntimeAgent';
import type { SkillTextModelOption } from '@/api/aid/skill';
import { removableAgentModels } from './runtimeAgentModelOptions';
import { useAuth } from '@/hooks/useAuth';
import { wasRequestErrorReported } from '@/utils/request';
import { resolveRuntimeAgentBindings } from '@/utils/runtimeAgentBindingResolver';
import ContractEditor from '@/views/aid/skill/ContractEditor';
import { isSafeReferencePath, MAX_REFERENCE_PATH_LENGTH } from '@/views/aid/skill/skillPackageUtils';
import RuntimeAgentResponsePolicyFields from './RuntimeAgentResponsePolicyFields';
import { normalizeRuntimeAgentResponsePolicy } from './runtimeAgentResponsePolicy';

const { Text, Paragraph, Title } = Typography;
const SEMVER = /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:[-+][A-Za-z0-9.-]+)?$/;
type AgentListLoadResult = 'applied' | 'superseded' | 'failed';

interface EditorValues extends Omit<RuntimeAgentDraftPayload, 'skillBindings' | 'toolBindings'> {
  selectedSkillVersionIds: string[];
  selectedToolCodes: string[];
}

function availability(value: RuntimeAgentSummary | RuntimeAgentVersion) {
  return <Space direction="vertical" size={0}>
    <Tag color={value.runtimeAvailability === 'AVAILABLE' ? 'success' : 'default'}>{value.runtimeAvailability}</Tag>
    {value.runtimeAvailability !== 'AVAILABLE' && <Text type="secondary">{value.runtimeUnavailableReason || 'Runtime not connected'}</Text>}
  </Space>;
}

function draftToValues(draft: RuntimeAgentDraft): EditorValues {
  return {
    ...draft,
    instruction: draft.systemPrompt,
    resources: draft.resources || [],
    executorType: 'ASSISTANT_LOOP',
    protocolVersion: draft.protocolVersion ?? 'assistant-loop/native-v1',
    modelCapabilityCode: 'text.chat',
    responsePolicy: normalizeRuntimeAgentResponsePolicy(draft.responsePolicy, draft.protocolVersion),
    selectedSkillVersionIds: (draft.skillBindings || []).map((item) => String(item.skillVersionId)),
    selectedToolCodes: (draft.toolBindings || []).map((item) => item.toolCode)
  };
}

interface EditorCatalogSnapshot {
  agentId: RuntimeId;
  sequence: number;
  models: SkillTextModelOption[];
  skills: RuntimeAgentSkillOption[];
  tools: RuntimeAgentToolOption[];
}

type AuxiliaryOperationKind = 'read' | 'prepare' | 'bind';

interface AuxiliaryOperationGate {
  sequence: number;
  operation?: { kind: AuxiliaryOperationKind; token: number };
  reloadAfterOperation: boolean;
}

type AuxiliaryOperationGateRef = { current: AuxiliaryOperationGate };

function beginAuxiliaryOperation(
  gateRef: AuxiliaryOperationGateRef,
  kind: AuxiliaryOperationKind,
  refreshWhenBusy = false
) {
  const gate = gateRef.current;
  if (gate.operation) {
    if (refreshWhenBusy) {
      gate.sequence += 1;
      gate.reloadAfterOperation = true;
    }
    return undefined;
  }
  const token = ++gate.sequence;
  gate.operation = { kind, token };
  return token;
}

function auxiliaryOperationIsCurrent(
  gateRef: AuxiliaryOperationGateRef,
  kind: AuxiliaryOperationKind,
  token: number
) {
  const gate = gateRef.current;
  return gate.sequence === token
    && gate.operation?.kind === kind
    && gate.operation.token === token;
}

function invalidateAuxiliaryOperation(gateRef: AuxiliaryOperationGateRef, reloadAfterOperation: boolean) {
  const gate = gateRef.current;
  gate.sequence += 1;
  gate.reloadAfterOperation = Boolean(gate.operation && reloadAfterOperation);
}

function finishAuxiliaryOperation(
  gateRef: AuxiliaryOperationGateRef,
  kind: AuxiliaryOperationKind,
  token: number
) {
  const gate = gateRef.current;
  if (gate.operation?.kind !== kind || gate.operation.token !== token) return false;
  gate.operation = undefined;
  const shouldReload = gate.reloadAfterOperation;
  gate.reloadAfterOperation = false;
  return shouldReload;
}

export default function AgentVersionPanel({ active }: { active: boolean }) {
  const { hasPermi } = useAuth();
  const canList = hasPermi(RUNTIME_AGENT_PERMISSIONS.list);
  const canQuery = hasPermi(RUNTIME_AGENT_PERMISSIONS.query);
  const canEdit = hasPermi(RUNTIME_AGENT_PERMISSIONS.edit);
  const canPublish = hasPermi(RUNTIME_AGENT_PERMISSIONS.publish);
  const canActivate = hasPermi(RUNTIME_AGENT_PERMISSIONS.activate);
  const [queryForm] = Form.useForm();
  const [createForm] = Form.useForm();
  const [editorForm] = Form.useForm<EditorValues>();
  const selectableModelCodes = Form.useWatch('selectableModelCodes', editorForm) as string[] | undefined;
  const selectedSkillVersionIds = Form.useWatch('selectedSkillVersionIds', editorForm) as string[] | undefined;
  const selectedToolCodes = Form.useWatch('selectedToolCodes', editorForm) as string[] | undefined;
  const [publishForm] = Form.useForm<{ versionCode: string }>();
  const [items, setItems] = useState<RuntimeAgentSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [query, setQuery] = useState<{ keyword?: string; status?: '0' | '1' }>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<RuntimeAgentSummary>();
  const [draft, setDraft] = useState<RuntimeAgentDraft>();
  const [draftLoading, setDraftLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState<RuntimeAgentValidation>();
  const [validationError, setValidationError] = useState('');
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [editorCatalog, setEditorCatalog] = useState<EditorCatalogSnapshot>();
  const [versions, setVersions] = useState<RuntimeAgentVersion[]>([]);
  const [versionTotal, setVersionTotal] = useState(0);
  const [versionPage, setVersionPage] = useState(1);
  const [versionSize, setVersionSize] = useState(20);
  const [versionDetail, setVersionDetail] = useState<RuntimeAgentVersion>();
  const [versionDetailLoadingId, setVersionDetailLoadingId] = useState<RuntimeId>();
  const [moduleBindings, setModuleBindings] = useState<RuntimeAgentModuleBinding[]>([]);
  const [moduleBindingsLoading, setModuleBindingsLoading] = useState(false);
  const [builtinSkills, setBuiltinSkills] = useState<RuntimeAgentBuiltinSkillStatus>();
  const [builtinSkillsLoading, setBuiltinSkillsLoading] = useState(false);
  const [preparingBuiltinSkills, setPreparingBuiltinSkills] = useState(false);
  const [importingCode, setImportingCode] = useState('');
  const [bindingModule, setBindingModule] = useState('');
  const [drawerTab, setDrawerTab] = useState('draft');
  const [statusPendingIds, setStatusPendingIds] = useState<Set<string>>(() => new Set());
  const sequence = useRef(0);
  const statusOperations = useRef<Set<string>>(new Set());
  const listLoaderRef = useRef<(force?: boolean) => Promise<AgentListLoadResult>>();
  const statusAccessToken = JSON.stringify([active, canList, canEdit]);
  const currentStatusContext = useRef({ active, canList, canEdit, token: statusAccessToken, revision: 0 });
  currentStatusContext.current = currentStatusContext.current.token === statusAccessToken
    ? { ...currentStatusContext.current, active, canList, canEdit }
    : { active, canList, canEdit, token: statusAccessToken, revision: currentStatusContext.current.revision + 1 };
  const openAgentSequence = useRef(0);
  const versionListSequence = useRef(0);
  const versionDetailSequence = useRef(0);
  const selectedAgentIdRef = useRef<RuntimeId>();
  const selectedRef = useRef<RuntimeAgentSummary>();
  const dirtyRef = useRef(false);
  const editorRevision = useRef(0);
  const editorOperationSequence = useRef(0);
  const editorOperationRef = useRef<{ kind: 'save' | 'validate' | 'publish'; token: number }>();
  const mountedRef = useRef(false);
  const activeRef = useRef(active);
  const canQueryRef = useRef(canQuery);
  const canEditRef = useRef(canEdit);
  const canActivateRef = useRef(canActivate);
  const moduleBindingGate = useRef<AuxiliaryOperationGate>({ sequence: 0, reloadAfterOperation: false });
  const builtinSkillGate = useRef<AuxiliaryOperationGate>({ sequence: 0, reloadAfterOperation: false });
  const builtinImportOperation = useRef('');
  const builtinImportConfirmRef = useRef<ReturnType<typeof Modal.confirm>>();
  const moduleBindingLoaderRef = useRef<(force?: boolean) => Promise<void>>();
  const builtinSkillLoaderRef = useRef<(force?: boolean) => Promise<void>>();
  activeRef.current = active;
  canQueryRef.current = canQuery;
  canEditRef.current = canEdit;
  canActivateRef.current = canActivate;
  selectedRef.current = selected;
  dirtyRef.current = dirty;
  const editorCatalogReady = Boolean(
    active
    && canQuery
    && selected
    && draft
    && editorCatalog
    && editorCatalog.sequence === openAgentSequence.current
    && String(editorCatalog.agentId) === String(selectedAgentIdRef.current)
    && String(editorCatalog.agentId) === String(selected.id)
    && String(editorCatalog.agentId) === String(draft.agentId)
  );
  const models = editorCatalogReady ? editorCatalog!.models : [];
  const skills = editorCatalogReady ? editorCatalog!.skills : [];
  const tools = editorCatalogReady ? editorCatalog!.tools : [];
  const editorBindingResolution = editorCatalogReady
    ? resolveRuntimeAgentBindings(
      selectedSkillVersionIds || [],
      selectedToolCodes || [],
      skills,
      tools
    )
    : undefined;
  const editorBindingsReady = Boolean(editorBindingResolution?.complete);

  const listViewToken = JSON.stringify([active, canList, pageNum, pageSize, query.keyword || '', query.status || '']);
  const currentListView = useRef(listViewToken);
  currentListView.current = listViewToken;

  const load = useCallback(async (force = false): Promise<AgentListLoadResult> => {
    const current = ++sequence.current;
    const requestedView = listViewToken;
    if (!mountedRef.current || !active || !canList) return 'superseded';
    setLoading(true); setError('');
    try {
      const response = await listRuntimeAgents({ pageNum, pageSize, ...query }, force);
      if (!mountedRef.current || current !== sequence.current || requestedView !== currentListView.current) return 'superseded';
      setItems(response.data || []); setTotal(Number(response.total || 0));
      return 'applied';
    } catch (cause: any) {
      if (!mountedRef.current || current !== sequence.current || requestedView !== currentListView.current) return 'superseded';
      setError(cause?.message || 'Failed to read Runtime Agent list');
      return 'failed';
    } finally {
      if (mountedRef.current && current === sequence.current && requestedView === currentListView.current) setLoading(false);
    }
  }, [active, canList, listViewToken, pageNum, pageSize, query]);
  listLoaderRef.current = load;

  useEffect(() => {
    if (active && canList) return;
    sequence.current += 1;
    setLoading(false);
  }, [active, canList]);

  const loadModuleBindings = useCallback(async (force = false) => {
    if (!activeRef.current || !canQueryRef.current) return;
    const token = beginAuxiliaryOperation(moduleBindingGate, 'read', force);
    if (token == null) return;
    setModuleBindingsLoading(true);
    try {
      const response = await listRuntimeAgentModuleBindings(force);
      if (!auxiliaryOperationIsCurrent(moduleBindingGate, 'read', token)
        || !mountedRef.current || !activeRef.current || !canQueryRef.current) return;
      setModuleBindings(response.data || []);
    } catch (cause: any) {
      if (auxiliaryOperationIsCurrent(moduleBindingGate, 'read', token)
        && mountedRef.current && activeRef.current && canQueryRef.current) {
        message.error(cause?.message || 'Failed to read module bindings');
      }
    } finally {
      const shouldReload = finishAuxiliaryOperation(moduleBindingGate, 'read', token);
      if (mountedRef.current) setModuleBindingsLoading(false);
      if (shouldReload && mountedRef.current && activeRef.current && canQueryRef.current) {
        void Promise.resolve().then(() => moduleBindingLoaderRef.current?.(true));
      }
    }
  }, []);

  const loadBuiltinSkills = useCallback(async (force = false) => {
    if (!activeRef.current || !canQueryRef.current) return;
    const token = beginAuxiliaryOperation(builtinSkillGate, 'read', force);
    if (token == null) return;
    setBuiltinSkillsLoading(true);
    try {
      const response = await getRuntimeAgentBuiltinSkillDependencies(force);
      if (!auxiliaryOperationIsCurrent(builtinSkillGate, 'read', token)
        || !mountedRef.current || !activeRef.current || !canQueryRef.current) return;
      setBuiltinSkills(response.data);
    } catch (cause: any) {
      if (auxiliaryOperationIsCurrent(builtinSkillGate, 'read', token)
        && mountedRef.current && activeRef.current && canQueryRef.current) {
        message.error(cause?.message || 'Failed to read built-in Skill dependencies');
      }
    } finally {
      const shouldReload = finishAuxiliaryOperation(builtinSkillGate, 'read', token);
      if (mountedRef.current) setBuiltinSkillsLoading(false);
      if (shouldReload && mountedRef.current && activeRef.current && canQueryRef.current) {
        void Promise.resolve().then(() => builtinSkillLoaderRef.current?.(true));
      }
    }
  }, []);

  moduleBindingLoaderRef.current = loadModuleBindings;
  builtinSkillLoaderRef.current = loadBuiltinSkills;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sequence.current += 1;
      statusOperations.current.clear();
      builtinImportOperation.current = '';
      builtinImportConfirmRef.current?.destroy();
      invalidateAuxiliaryOperation(moduleBindingGate, false);
      invalidateAuxiliaryOperation(builtinSkillGate, false);
    };
  }, []);

  useEffect(() => {
    invalidateAuxiliaryOperation(moduleBindingGate, active && canQuery);
    if (!active || !canQuery) {
      setModuleBindingsLoading(false);
      if (!canQuery) setModuleBindings([]);
      return;
    }
    setModuleBindingsLoading(moduleBindingGate.current.operation?.kind === 'read');
    void loadModuleBindings();
  }, [active, canActivate, canQuery, loadModuleBindings]);

  useEffect(() => {
    invalidateAuxiliaryOperation(builtinSkillGate, active && canQuery);
    if (!active || !canQuery) {
      setBuiltinSkillsLoading(false);
      if (!canQuery) setBuiltinSkills(undefined);
      return;
    }
    setBuiltinSkillsLoading(builtinSkillGate.current.operation?.kind === 'read');
    setPreparingBuiltinSkills(builtinSkillGate.current.operation?.kind === 'prepare');
    void loadBuiltinSkills();
  }, [active, canEdit, canQuery, loadBuiltinSkills]);

  useEffect(() => {
    if (active) void load();
  }, [active, load]);

  const buildPayload = async (agentId: RuntimeId): Promise<RuntimeAgentDraftPayload> => {
    const catalog = editorCatalog;
    if (!editorCatalogReady || !catalog || String(catalog.agentId) !== String(agentId)) {
      throw new Error('Model, Skill and Tool catalogs of the current Agent are not ready');
    }
    const values = await editorForm.validateFields();
    if (catalog.sequence !== openAgentSequence.current
      || String(catalog.agentId) !== String(selectedAgentIdRef.current)
      || String(catalog.agentId) !== String(agentId)) {
      throw new Error('The current Agent’s config catalog is stale. Reopen it');
    }
    if (!values.selectableModelCodes?.includes(values.defaultModelCode)) {
      editorForm.setFields([{ name: 'defaultModelCode', errors: ['Default model must be among the allowed models'] }]);
      throw new Error('Default model must be among the allowed models');
    }
    const { selectedSkillVersionIds: selectedSkillIds, selectedToolCodes: selectedTools, ...draftValues } = values;
    const bindingResolution = resolveRuntimeAgentBindings(
      selectedSkillIds || [],
      selectedTools || [],
      catalog.skills,
      catalog.tools
    );
    if (!bindingResolution.complete) {
      throw new Error('Explicitly remove all unavailable historical bindings and make sure the catalog has no duplicate IDs or codes');
    }
    return {
      ...draftValues,
      mainMarkdown: values.systemPrompt,
      instruction: values.systemPrompt,
      packageVersionCode: draft?.packageVersionCode,
      agentId,
      baseVersionId: draft?.baseVersionId,
      executorType: 'ASSISTANT_LOOP',
      protocolVersion: values.protocolVersion ?? 'assistant-loop/native-v1',
      modelCapabilityCode: 'text.chat',
      responsePolicy: normalizeRuntimeAgentResponsePolicy({
        ...draft?.responsePolicy,
        ...values.responsePolicy
      }, values.protocolVersion),
      skillBindings: bindingResolution.skillBindings,
      toolBindings: bindingResolution.toolBindings
    };
  };

  const isCurrentAgent = (agentId: RuntimeId) =>
    mountedRef.current && String(selectedAgentIdRef.current) === String(agentId);

  const loadVersions = async (agentId: RuntimeId, page = versionPage, size = versionSize, force = false) => {
    const request = ++versionListSequence.current;
    const response = await listRuntimeAgentVersions(agentId, page, size, force);
    if (request !== versionListSequence.current || !isCurrentAgent(agentId)) return;
    setVersions(response.data || []);
    setVersionTotal(Number(response.total || 0));
  };

  const reloadSelectedAgent = async (agentId: RuntimeId) => {
    const request = ++sequence.current;
    const response = await listRuntimeAgents({ pageNum, pageSize, ...query }, true);
    if (request !== sequence.current || !isCurrentAgent(agentId)) return;
    setItems(response.data || []);
    setTotal(Number(response.total || 0));
    const agent = (response.data || []).find((item) => String(item.id) === String(agentId));
    if (agent) setSelected(agent);
  };

  const closeVersionDetail = () => {
    versionDetailSequence.current += 1;
    setVersionDetailLoadingId(undefined);
    setVersionDetail(undefined);
  };

  const closeAgentNow = () => {
    openAgentSequence.current += 1;
    versionListSequence.current += 1;
    closeVersionDetail();
    selectedAgentIdRef.current = undefined;
    editorOperationRef.current = undefined;
    setSelected(undefined);
    setDraft(undefined);
    setEditorCatalog(undefined);
    setVersions([]);
    setVersionTotal(0);
    setValidation(undefined);
    setValidationError('');
    setDirty(false);
    setDraftLoading(false);
    setPublishOpen(false);
    editorForm.resetFields();
  };

  const requestCloseAgent = () => {
    if (editorOperationRef.current) {
      message.warning('An Agent draft operation is in progress. Please wait');
      return;
    }
    if (!dirty) {
      closeAgentNow();
      return;
    }
    Modal.confirm({
      title: 'Discard unsaved Agent changes?',
      content: 'Closing keeps the draft last saved on the server.',
      okText: 'Discard and close',
      okButtonProps: { danger: true },
      cancelText: 'Keep editing',
      onOk: closeAgentNow
    });
  };

  const openAgentNow = async (agent: RuntimeAgentSummary) => {
    if (!mountedRef.current || !activeRef.current || !canQueryRef.current) return;
    const request = ++openAgentSequence.current;
    versionListSequence.current += 1;
    closeVersionDetail();
    selectedAgentIdRef.current = agent.id;
    setSelected(agent);
    setDraft(undefined);
    setEditorCatalog(undefined);
    setVersions([]);
    setVersionTotal(0);
    setDraftLoading(true);
    setValidation(undefined);
    setValidationError('');
    setDirty(false);
    setDrawerTab('draft');
    editorForm.resetFields();
    try {
      const [draftResponse, modelResponse, skillResponse, toolResponse] = await Promise.all([
        getRuntimeAgentDraft(agent.id, undefined, true), listRuntimeAgentModels(),
        listRuntimeAgentSkills(), listRuntimeAgentTools()
      ]);
      if (request !== openAgentSequence.current || !isCurrentAgent(agent.id)
        || !activeRef.current || !canQueryRef.current) return;
      if (typeof draftResponse.data.mainMarkdown !== 'string'
        || typeof draftResponse.data.systemPrompt !== 'string'
        || !Array.isArray(draftResponse.data.resources)
        || draftResponse.data.resources.some((resource) => !resource.filePath)) {
        throw new Error('The server has not returned the Agent main file, system prompt or controlled reference file paths. Upgrade the Runtime API first');
      }
      if (!Array.isArray(modelResponse.data)
        || !Array.isArray(skillResponse.data)
        || !Array.isArray(toolResponse.data)) {
        throw new Error('Invalid model, Skill or Tool catalog response format');
      }
      const modelCodes = new Set<string>();
      modelResponse.data.forEach((item) => {
        if (modelCodes.has(item.modelCode)) throw new Error(`Model catalog contains duplicate codes: ${item.modelCode}`);
        modelCodes.add(item.modelCode);
      });
      const emptyBindingResolution = resolveRuntimeAgentBindings([], [], skillResponse.data, toolResponse.data);
      if (emptyBindingResolution.duplicateCatalogSkillVersionIds.length > 0
        || emptyBindingResolution.duplicateCatalogToolCodes.length > 0
        || emptyBindingResolution.invalidCatalogSkillEntries > 0
        || emptyBindingResolution.invalidCatalogToolEntries > 0) {
        throw new Error('Skill or Tool catalog contains duplicate or empty IDs / codes');
      }
      setDraft(draftResponse.data);
      setEditorCatalog({
        agentId: agent.id,
        sequence: request,
        models: modelResponse.data,
        skills: skillResponse.data,
        tools: toolResponse.data
      });
      editorForm.setFieldsValue(draftToValues(draftResponse.data));
      editorRevision.current += 1;
      setDirty(false);
      setVersionPage(1);
      setVersionSize(20);
      await loadVersions(agent.id, 1, 20, true);
    } catch (cause: any) {
      if (request === openAgentSequence.current && isCurrentAgent(agent.id)) {
        message.error(cause?.message || 'Failed to read Agent configuration');
      }
    } finally {
      if (request === openAgentSequence.current && isCurrentAgent(agent.id)) setDraftLoading(false);
    }
  };

  const requestOpenAgent = (agent: RuntimeAgentSummary) => {
    if (editorOperationRef.current) {
      message.warning('An Agent draft operation is in progress. Please wait');
      return;
    }
    if (String(selectedAgentIdRef.current) === String(agent.id)) return;
    if (!dirty || !selectedAgentIdRef.current) {
      void openAgentNow(agent);
      return;
    }
    Modal.confirm({
      title: 'Discard unsaved Agent changes?',
      content: 'Switching Agent restores the draft last saved on the server.',
      okText: 'Discard and switch',
      okButtonProps: { danger: true },
      cancelText: 'Keep editing',
      onOk: () => void openAgentNow(agent)
    });
  };

  const beginEditorOperation = (kind: 'save' | 'validate' | 'publish') => {
    if (editorOperationRef.current) return undefined;
    const token = ++editorOperationSequence.current;
    editorOperationRef.current = { kind, token };
    return token;
  };

  const operationIsCurrent = (kind: 'save' | 'validate' | 'publish', token: number, agentId: RuntimeId) =>
    editorOperationRef.current?.kind === kind && editorOperationRef.current.token === token
    && isCurrentAgent(agentId);

  const finishEditorOperation = (kind: 'save' | 'validate' | 'publish', token: number) => {
    if (editorOperationRef.current?.kind === kind && editorOperationRef.current.token === token) {
      editorOperationRef.current = undefined;
    }
  };

  const save = async () => {
    if (!selected || !draft) return;
    if (!editorCatalogReady || !editorBindingsReady) {
      message.warning('Explicitly remove all unavailable historical bindings and make sure the current catalog is ready');
      return;
    }
    const agentId = selected.id;
    const token = beginEditorOperation('save');
    if (token == null) return;
    const revision = editorRevision.current;
    setSaving(true);
    try {
      const payload = await buildPayload(agentId);
      if (!operationIsCurrent('save', token, agentId) || revision !== editorRevision.current) return;
      const response = await saveRuntimeAgentDraft({
        ...payload,
        draftId: draft.draftId,
        draftDigest: draft.draftDigest
      });
      if (!operationIsCurrent('save', token, agentId) || revision !== editorRevision.current) return;
      setDraft(response.data);
      editorForm.setFieldsValue(draftToValues(response.data));
      editorRevision.current += 1;
      setDirty(false);
      setValidation(undefined);
      setValidationError('');
      message.success('Agent draft saved');
    } catch (cause: any) {
      if (operationIsCurrent('save', token, agentId)) message.error(cause?.message || 'Failed to save Agent draft');
    } finally {
      finishEditorOperation('save', token);
      setSaving(false);
    }
  };

  const convertToFollowupVersion = async () => {
    if (!selected || !draft?.packageVersionCode) return;
    if (!editorCatalogReady || !editorBindingsReady) {
      message.warning('Explicitly remove all unavailable historical bindings and make sure the current catalog is ready');
      return;
    }
    const agentId = selected.id;
    const currentDraft = draft;
    const token = beginEditorOperation('save');
    if (token == null) return;
    const revision = editorRevision.current;
    setSaving(true);
    try {
      const payload = await buildPayload(agentId);
      if (!operationIsCurrent('save', token, agentId) || revision !== editorRevision.current) return;
      const response = await saveRuntimeAgentDraft({
        ...payload,
        packageVersionCode: null,
        draftId: currentDraft.draftId,
        draftDigest: currentDraft.draftDigest
      });
      if (!operationIsCurrent('save', token, agentId) || revision !== editorRevision.current) return;
      if (response.data.packageVersionCode || !response.data.draftDigest
        || response.data.draftDigest === currentDraft.draftDigest) {
        throw new Error('The server returned no new draft digest with the version lock removed. Refresh and retry');
      }
      setDraft(response.data);
      editorForm.setFieldsValue(draftToValues(response.data));
      editorRevision.current += 1;
      setDirty(false);
      setValidation(undefined);
      setValidationError('');
      setPublishOpen(false);
      publishForm.resetFields();
      message.success('Converted to a next-version draft; enter the next version number and validate again');
    } catch (cause: any) {
      if (operationIsCurrent('save', token, agentId)) {
        const text = cause?.message || 'Failed to convert to next-version draft';
        if (!wasRequestErrorReported(cause)) message.error(text);
      }
    } finally {
      finishEditorOperation('save', token);
      setSaving(false);
    }
  };

  const requestConvertToFollowupVersion = () => {
    if (!draft?.packageVersionCode) return;
    Modal.confirm({
      title: 'Convert to next-version draft?',
      content: `The current draft is pinned to built-in package version ${draft.packageVersionCode}. Conversion saves all current configuration and reference files with a digest concurrency check and unpins the version; released history versions do not change. After converting, enter the next version number and validate again.`,
      okText: 'Save and convert',
      cancelText: 'Cancel',
      onOk: () => convertToFollowupVersion()
    });
  };

  const validate = async () => {
    if (!selected || !draft) return;
    if (!editorCatalogReady || !editorBindingsReady) {
      message.warning('Explicitly remove all unavailable historical bindings and make sure the current catalog is ready');
      return;
    }
    const agentId = selected.id;
    const token = beginEditorOperation('validate');
    if (token == null) return;
    const revision = editorRevision.current;
    setValidating(true);
    setValidation(undefined);
    setValidationError('');
    try {
      const payload = await buildPayload(agentId);
      if (!operationIsCurrent('validate', token, agentId)) return;
      if (revision !== editorRevision.current) {
        setValidationError('Configuration changed while preparing validation; the request was not sent. Confirm the content and validate again.');
        return;
      }
      const response = await validateRuntimeAgentDraft(payload);
      if (!operationIsCurrent('validate', token, agentId)) return;
      if (revision !== editorRevision.current) {
        setValidationError('Configuration changed during validation; this result was ignored. Validate the current content again.');
        return;
      }
      setValidation(response.data);
      if (response.data.valid) message.success('Configuration validation passed');
      else message.error('Configuration still has validation errors');
    } catch (cause: any) {
      if (operationIsCurrent('validate', token, agentId)) {
        const text = cause?.errorFields ? 'Fix the flagged items in the form first' : cause?.message || 'Configuration validation failed';
        setValidationError(text);
        if (!wasRequestErrorReported(cause)) message.error(text);
      }
    } finally {
      finishEditorOperation('validate', token);
      setValidating(false);
    }
  };

  const publish = async () => {
    if (!draft?.draftId || !draft.draftDigest || !selected || dirty) return;
    const agentId = selected.id;
    const token = beginEditorOperation('publish');
    if (token == null) return;
    const revision = editorRevision.current;
    const draftId = draft.draftId;
    const draftDigest = draft.draftDigest;
    setPublishing(true);
    try {
      const values = await publishForm.validateFields();
      if (!operationIsCurrent('publish', token, agentId) || revision !== editorRevision.current) return;
      await publishRuntimeAgentDraft(draftId, draftDigest, values.versionCode);
      if (!operationIsCurrent('publish', token, agentId) || revision !== editorRevision.current) return;
      const response = await getRuntimeAgentDraft(agentId, undefined, true);
      if (!operationIsCurrent('publish', token, agentId) || revision !== editorRevision.current) return;
      setDraft(response.data);
      editorForm.setFieldsValue(draftToValues(response.data));
      editorRevision.current += 1;
      setDirty(false);
      setPublishOpen(false);
      publishForm.resetFields();
      setValidation(undefined);
      setValidationError('');
      message.success('Version frozen and published; runtime availability is still judged independently by the server');
      await Promise.allSettled([loadVersions(agentId, 1, versionSize, true), load(true)]);
    } catch (cause: any) {
      if (operationIsCurrent('publish', token, agentId) && !cause?.errorFields) {
        const text = cause?.message || 'Failed to publish version';
        publishForm.setFields([{ name: 'versionCode', errors: [text] }]);
        if (!wasRequestErrorReported(cause)) message.error(text);
      }
    } finally {
      finishEditorOperation('publish', token);
      setPublishing(false);
    }
  };

  const activate = async (version: RuntimeAgentVersion) => {
    if (!selected) return;
    try {
      await activateRuntimeAgentVersion(selected.id, version.id, selected.currentVersionId);
      message.success(version.current ? 'Current version unchanged' : 'Current version switched');
    } catch (cause: any) { message.error(cause?.message || 'Failed to switch version'); }
    finally {
      await Promise.allSettled([
        reloadSelectedAgent(selected.id),
        loadVersions(selected.id, versionPage, versionSize, true),
        loadModuleBindings(true)
      ]);
    }
  };

  const create = async () => {
    setCreating(true);
    try {
      const values = await createForm.validateFields();
      await createRuntimeAgent(values);
      message.success('Runtime Agent created, disabled by default'); setCreateOpen(false); createForm.resetFields(); await load(true);
    } catch (cause: any) { message.error(cause?.message || 'Failed to create Runtime Agent'); }
    finally { setCreating(false); }
  };

  const refreshAfterBuiltinImport = async (agentId: RuntimeId) => {
    await Promise.allSettled([load(true), loadModuleBindings(true)]);
    if (!mountedRef.current || !activeRef.current || !canQueryRef.current
      || String(selectedAgentIdRef.current) !== String(agentId) || dirtyRef.current) return;
    const currentSelected = selectedRef.current;
    if (currentSelected && String(currentSelected.id) === String(agentId)) {
      await openAgentNow(currentSelected);
    }
  };

  const replaceBuiltinDraft = async (receipt: RuntimeAgentBuiltinImport) => {
    if (!mountedRef.current || !activeRef.current || !canEditRef.current) {
      message.warning('The page or edit permission changed. Recheck the built-in draft');
      return;
    }
    const operationKey = `${receipt.agentCode}:replace`;
    if (builtinImportOperation.current) return;
    builtinImportOperation.current = operationKey;
    setImportingCode(receipt.agentCode);
    try {
      const response = await importBuiltinRuntimeAgent({
        agentCode: receipt.agentCode,
        replaceExistingDraft: true,
        expectedDraftId: receipt.draftId!,
        expectedDraftDigest: receipt.draftDigest!
      });
      if (response.data.state !== 'UPDATED_DRAFT'
        || String(response.data.draftId) !== String(receipt.draftId)) {
        throw new Error('The server did not return the updated same draft. Refresh and check again');
      }
      message.success(response.data.message || 'Updated your draft with the current built-in package');
      await refreshAfterBuiltinImport(receipt.agentId);
    } catch (cause: any) {
      if (Number(cause?.code) === 409) {
        await refreshAfterBuiltinImport(receipt.agentId);
        if (!wasRequestErrorReported(cause)) message.error(cause?.message || 'The draft changed. Check the refreshed content');
        else message.warning('The draft changed and the current content was refreshed; the update was not retried automatically');
        return;
      }
      if (!wasRequestErrorReported(cause)) message.error(cause?.message || 'Failed to update built-in Agent draft');
      throw cause;
    } finally {
      if (builtinImportOperation.current === operationKey) builtinImportOperation.current = '';
      if (mountedRef.current) setImportingCode('');
    }
  };

  const confirmBuiltinDraftReplacement = (receipt: RuntimeAgentBuiltinImport) => {
    const validDraftId = receipt.draftId != null && /^[1-9][0-9]*$/.test(String(receipt.draftId));
    const validDigest = typeof receipt.draftDigest === 'string'
      && /^[a-f0-9]{64}$/i.test(receipt.draftDigest);
    const validBuiltinVersion = typeof receipt.builtinPackageVersionCode === 'string'
      && receipt.builtinPackageVersionCode.trim().length > 0;
    if (!validDraftId || !validDigest || !validBuiltinVersion) {
      message.error('The server returned no confirmable draft identity, digest or built-in package version; nothing updated');
      return;
    }
    builtinImportConfirmRef.current?.destroy();
    const confirmation = Modal.confirm({
      title: 'Update your draft with the current built-in package?',
      width: 640,
      okText: 'Update your draft with the current built-in package',
      okButtonProps: { danger: true },
      cancelText: 'Keep and review first',
      content: <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <Descriptions bordered size="small" column={1}>
          <Descriptions.Item label="Current draft package version">
            {receipt.draftPackageVersionCode || 'Untagged'}
          </Descriptions.Item>
          <Descriptions.Item label="New built-in package version">
            {receipt.builtinPackageVersionCode}
          </Descriptions.Item>
          <Descriptions.Item label="Current draft ID">
            <Text code copyable>{String(receipt.draftId)}</Text>
          </Descriptions.Item>
          <Descriptions.Item label="Current draft digest">
            <Text code copyable={{ text: receipt.draftDigest! }} style={{ wordBreak: 'break-all' }}>
              {receipt.draftDigest}
            </Text>
          </Descriptions.Item>
        </Descriptions>
        <Alert type="warning" showIcon message="The first check did not change the draft"
          description="After choosing “Keep and review first”, you can view and copy the old body in the current Agent draft editor; clicking import again re-reads the draft digest." />
        <Paragraph style={{ marginBottom: 0 }}>
          Confirming replaces your current draft’s body, reference resources, Skill/Tool bindings and input/output schema; model capability, default model, allowed models and temperature stay unchanged. Released history versions and their run records do not change.
        </Paragraph>
      </Space>,
      onOk: () => replaceBuiltinDraft(receipt),
      afterClose: () => {
        if (builtinImportConfirmRef.current === confirmation) builtinImportConfirmRef.current = undefined;
      }
    });
    builtinImportConfirmRef.current = confirmation;
  };

  const importBuiltin = async (agentCode: RuntimeAgentBuiltinCode) => {
    if (!mountedRef.current || !activeRef.current || !canEditRef.current || builtinImportOperation.current) return;
    const currentSelected = selectedRef.current;
    if (currentSelected?.agentCode === agentCode && dirtyRef.current) {
      message.warning('Save or copy unsaved content before checking built-in package updates');
      return;
    }
    const operationKey = `${agentCode}:inspect`;
    builtinImportOperation.current = operationKey;
    setImportingCode(agentCode);
    try {
      const response = await importBuiltinRuntimeAgent({ agentCode });
      if (response.data.state === 'EXISTING_DRAFT') {
        confirmBuiltinDraftReplacement(response.data);
        return;
      }
      message.success(response.data.message || (response.data.state === 'CREATED' ? 'Draft imported' : 'Agent already exists'));
      await refreshAfterBuiltinImport(response.data.agentId);
    } catch (cause: any) {
      if (!wasRequestErrorReported(cause)) message.error(cause?.message || 'Failed to import built-in Agent');
    } finally {
      if (builtinImportOperation.current === operationKey) builtinImportOperation.current = '';
      if (mountedRef.current) setImportingCode('');
    }
  };

  const prepareBuiltinSkills = async () => {
    if (!activeRef.current || !canQueryRef.current || !canEditRef.current) return;
    const token = beginAuxiliaryOperation(builtinSkillGate, 'prepare');
    if (token == null) return;
    let prepareFailed = false;
    setPreparingBuiltinSkills(true);
    try {
      const response = await prepareRuntimeAgentBuiltinSkillDependencies();
      if (!auxiliaryOperationIsCurrent(builtinSkillGate, 'prepare', token)
        || !mountedRef.current || !activeRef.current || !canQueryRef.current || !canEditRef.current) return;
      setBuiltinSkills(response.data);
      message.success('Prepared missing built-in Skill drafts');
    } catch (cause: any) {
      prepareFailed = true;
      if (auxiliaryOperationIsCurrent(builtinSkillGate, 'prepare', token)
        && mountedRef.current && activeRef.current && canQueryRef.current && canEditRef.current) {
        message.error(cause?.message || 'Failed to prepare built-in Skill drafts');
      }
    } finally {
      if (prepareFailed && auxiliaryOperationIsCurrent(builtinSkillGate, 'prepare', token)
        && mountedRef.current && activeRef.current && canQueryRef.current) {
        try {
          const response = await getRuntimeAgentBuiltinSkillDependencies(true);
          if (auxiliaryOperationIsCurrent(builtinSkillGate, 'prepare', token)
            && mountedRef.current && activeRef.current && canQueryRef.current) {
            setBuiltinSkills(response.data);
          }
        } catch (cause: any) {
          if (auxiliaryOperationIsCurrent(builtinSkillGate, 'prepare', token)
            && mountedRef.current && activeRef.current && canQueryRef.current) {
            message.error(cause?.message || 'Failed to refresh built-in Skill dependency status');
          }
        }
      }
      const shouldReload = finishAuxiliaryOperation(builtinSkillGate, 'prepare', token);
      if (mountedRef.current) setPreparingBuiltinSkills(false);
      if (shouldReload && mountedRef.current && activeRef.current && canQueryRef.current) {
        void Promise.resolve().then(() => builtinSkillLoaderRef.current?.(true));
      }
    }
  };

  const bindModule = async (binding: RuntimeAgentModuleBinding, version: RuntimeAgentVersion) => {
    if (!selected || !activeRef.current || !canQueryRef.current || !canActivateRef.current) return;
    const token = beginAuxiliaryOperation(moduleBindingGate, 'bind');
    if (token == null) return;
    setBindingModule(binding.moduleCode);
    try {
      await activateRuntimeAgentModuleBinding({
        moduleCode: binding.moduleCode,
        agentId: selected.id,
        versionId: version.id,
        expectedBindingRevision: binding.bindingRevision
      });
      if (!auxiliaryOperationIsCurrent(moduleBindingGate, 'bind', token)
        || !mountedRef.current || !activeRef.current || !canQueryRef.current || !canActivateRef.current) return;
      message.success(`${binding.moduleCode} main Agent bound`);
    } catch (cause: any) {
      if (auxiliaryOperationIsCurrent(moduleBindingGate, 'bind', token)
        && mountedRef.current && activeRef.current && canQueryRef.current && canActivateRef.current) {
        message.error(cause?.message || 'Module binding failed');
      }
    } finally {
      if (auxiliaryOperationIsCurrent(moduleBindingGate, 'bind', token)
        && mountedRef.current && activeRef.current && canQueryRef.current) {
        try {
          const response = await listRuntimeAgentModuleBindings(true);
          if (auxiliaryOperationIsCurrent(moduleBindingGate, 'bind', token)
            && mountedRef.current && activeRef.current && canQueryRef.current) {
            setModuleBindings(response.data || []);
          }
        } catch (cause: any) {
          if (auxiliaryOperationIsCurrent(moduleBindingGate, 'bind', token)
            && mountedRef.current && activeRef.current && canQueryRef.current) {
            message.error(cause?.message || 'Failed to refresh module binding status');
          }
        }
      }
      const shouldReload = finishAuxiliaryOperation(moduleBindingGate, 'bind', token);
      if (mountedRef.current) setBindingModule('');
      if (shouldReload && mountedRef.current && activeRef.current && canQueryRef.current) {
        void Promise.resolve().then(() => moduleBindingLoaderRef.current?.(true));
      }
    }
  };

  const changeStatus = async (agent: RuntimeAgentSummary, status: '0' | '1') => {
    const operationKey = String(agent.id);
    if (!mountedRef.current || !currentStatusContext.current.active
      || !currentStatusContext.current.canList || !currentStatusContext.current.canEdit
      || statusOperations.current.has(operationKey)) return;
    statusOperations.current.add(operationKey);
    const operationAccessRevision = currentStatusContext.current.revision;
    setStatusPendingIds((current) => new Set(current).add(operationKey));
    try {
      const response = await setRuntimeAgentStatus(agent.id, status);
      const receipt = response.data;
      if (!receipt || String(receipt.id) !== String(agent.id) || receipt.status !== status) {
        throw new Error('Invalid status change receipt. Refresh to confirm');
      }
      if (!mountedRef.current || currentStatusContext.current.revision !== operationAccessRevision
        || !currentStatusContext.current.active
        || !currentStatusContext.current.canList || !currentStatusContext.current.canEdit) return;
      const mergeReceipt = (row: RuntimeAgentSummary) => String(row.id) === String(receipt.id)
        ? { ...row, status: receipt.status, updateTime: receipt.updateTime }
        : row;
      setItems((current) => current.map(mergeReceipt));
      setSelected((current) => current ? mergeReceipt(current) : current);
      message.success(status === '0' ? 'Agent enabled' : 'Agent disabled');
      const refreshed = await listLoaderRef.current?.(true);
      if (refreshed === 'failed' && mountedRef.current
        && currentStatusContext.current.revision === operationAccessRevision && currentStatusContext.current.active
        && currentStatusContext.current.canList && currentStatusContext.current.canEdit) {
        message.warning('Status updated, but refreshing the list failed. Try again later');
      }
    } catch (cause: any) {
      if (mountedRef.current && currentStatusContext.current.revision === operationAccessRevision
        && currentStatusContext.current.active
        && currentStatusContext.current.canList && currentStatusContext.current.canEdit) {
        message.error(cause?.message || 'Status change failed');
      }
    }
    finally {
      statusOperations.current.delete(operationKey);
      if (mountedRef.current) {
        setStatusPendingIds((current) => {
          const next = new Set(current); next.delete(operationKey); return next;
        });
      }
    }
  };

  const columns: ColumnsType<RuntimeAgentSummary> = [
    { title: 'Agent', width: 240, render: (_, row) => <Space direction="vertical" size={0}><Text strong>{row.name}</Text><Text code>{row.agentCode}</Text></Space> },
    { title: 'Visibility', dataIndex: 'visibility', width: 100, render: (value) => <Tag>{value}</Tag> },
    { title: 'Current version', dataIndex: 'currentVersionId', width: 150, render: (value) => value == null ? 'Not activated' : String(value) },
    { title: 'Runtime availability', width: 250, render: (_, row) => availability(row) },
    { title: 'Status', width: 100, render: (_, row) => <Tag color={row.status === '0' ? 'success' : 'default'}>{row.status === '0' ? 'Enabled' : 'Disabled'}</Tag> },
    { title: 'Updated at', dataIndex: 'updateTime', width: 175, render: (value) => value || '—' },
    { title: 'Actions', fixed: 'right', width: 190, render: (_, row) => <Space>
      <Button type="link" icon={<EditOutlined />} disabled={!canQuery} onClick={() => requestOpenAgent(row)}>Version governance</Button>
      {canEdit && <Button type="link" loading={statusPendingIds.has(String(row.id))}
        disabled={statusPendingIds.has(String(row.id)) || (row.status === '1' && row.runtimeAvailability !== 'AVAILABLE')}
        onClick={() => void changeStatus(row, row.status === '0' ? '1' : '0')}>{row.status === '0' ? 'Disabled' : 'Enabled'}</Button>}
    </Space> }
  ];

  const editorBusy = draftLoading || saving || validating || publishing;
  const builtinBusy = builtinSkillsLoading || preparingBuiltinSkills;
  const moduleBindingsBusy = moduleBindingsLoading || Boolean(bindingModule);
  const selectedModuleBinding = moduleBindings.find((item) => item.expectedAgentCode === selected?.agentCode);

  const openVersionDetail = async (row: RuntimeAgentVersion) => {
    if (!selected) return;
    const agentId = selected.id;
    const request = ++versionDetailSequence.current;
    setVersionDetailLoadingId(row.id);
    try {
      const response = await getRuntimeAgentVersion(row.id, true);
      if (request !== versionDetailSequence.current || !isCurrentAgent(agentId)) return;
      setVersionDetail(response.data);
    } catch (cause: any) {
      if (request === versionDetailSequence.current && isCurrentAgent(agentId)) {
        message.error(cause?.message || 'Failed to read version details');
      }
    } finally {
      if (request === versionDetailSequence.current && isCurrentAgent(agentId)) {
        setVersionDetailLoadingId(undefined);
      }
    }
  };

  const versionColumns: ColumnsType<RuntimeAgentVersion> = [
    { title: 'Version', dataIndex: 'versionCode', width: 120, render: (value, row) => <Space>{value}{row.current && <Tag color="blue">Current</Tag>}</Space> },
    { title: 'Frozen status', dataIndex: 'publishStatus', width: 110, render: (value) => <Tag>{value}</Tag> },
    { title: 'Protocol', dataIndex: 'protocolVersion', width: 150 },
    { title: 'Default model', dataIndex: 'defaultModelCode', width: 160 },
    { title: 'Runtime availability', width: 250, render: (_, row) => availability(row) },
    { title: 'Published at', dataIndex: 'createTime', width: 175, render: (value) => value || '—' },
    { title: 'Actions', fixed: 'right', width: 170, render: (_, row) => <Space>
      <Button type="link" icon={<EyeOutlined />}
        disabled={editorBusy}
        loading={String(versionDetailLoadingId) === String(row.id)}
        onClick={() => void openVersionDetail(row)}>Details</Button>
      {!row.current && <Button type="link" disabled={!canActivate || editorBusy} onClick={() => void activate(row)}>{selected?.currentVersionId ? 'Rollback/switch' : 'Activate'}</Button>}
      {row.current && selectedModuleBinding && <Button type="link" disabled={!canActivate || editorBusy
        || moduleBindingsBusy || selected?.status !== '0' || row.runtimeAvailability !== 'AVAILABLE'}
        loading={bindingModule === selectedModuleBinding.moduleCode}
        onClick={() => void bindModule(selectedModuleBinding, row)}>Bind module</Button>}
    </Space> }
  ];

  const modelOptions = removableAgentModels(models, selectableModelCodes || []).map((item) => ({
    value: item.modelCode,
    label: `${item.modelName || item.modelCode}${item.providerName ? ` · ${item.providerName}` : ''}${item.available ? '' : ` (${item.unavailableReason || 'Unavailable'})`}`
  }));
  const activeModelCodes = new Set(models.filter((model) => model.available).map((model) => model.modelCode));
  const defaultModelOptions = modelOptions.filter((option) =>
    selectableModelCodes?.includes(option.value) && activeModelCodes.has(option.value)
  );
  const unresolvedSkillVersionIds = editorBindingResolution?.unresolvedSkillVersionIds || [];
  const unresolvedToolCodes = editorBindingResolution?.unresolvedToolCodes || [];
  const unresolvedSkillLabels = unresolvedSkillVersionIds.map((id) => {
    const binding = draft?.skillBindings?.find((item) => String(item.skillVersionId) === id);
    return `${binding?.skillCode || 'Unknown Skill'} · Version ID ${id}`;
  });
  const unresolvedToolLabels = unresolvedToolCodes.map((code) => {
    const binding = draft?.toolBindings?.find((item) => item.toolCode === code);
    return `${code}${binding?.contractVersion ? `@${binding.contractVersion}` : ''}`;
  });
  const skillOptions = [
    ...skills.map((item) => ({
      value: String(item.skillVersionId), label: `${item.name} · ${item.skillCode}@${item.versionCode}`
    })),
    ...unresolvedSkillVersionIds.map((id, index) => ({
      value: id, label: `Unavailable historical binding · ${unresolvedSkillLabels[index]}`
    }))
  ];
  const toolOptions = [
    ...tools.map((item) => ({
      value: item.code, label: `${item.name} · ${item.code}@${item.contractVersion}`
    })),
    ...unresolvedToolCodes.map((code, index) => ({
      value: code, label: `Unavailable historical binding · ${unresolvedToolLabels[index]}`
    }))
  ];
  const publishReady = Boolean(draft?.draftId && draft?.draftDigest && validation?.valid
    && validation.draftDigest === draft.draftDigest && !dirty && !editorBusy && editorBindingsReady);
  const builtinReadyText = builtinSkills
    ? `${builtinSkills.ready}/${builtinSkills.total}`
    : '--/--';

  if (!canList) return <Alert type="warning" showIcon message="No permission to list Runtime Agents" />;
  return <div className="assistant-admin__panel">
    <Alert type="info" showIcon message="Runtime Agents and the operations aid_agent are independent. Publishing only freezes configuration; runtime availability is determined jointly by executor, model and pinned bindings." />
    <Card size="small" title="Built-in template dependencies">
      {canQuery && <Space direction="vertical" size={8} style={{ width: '100%', marginBottom: 12 }}>
        <Space wrap>
          <Tag color={!builtinSkills ? 'default'
            : builtinSkills.ready === builtinSkills.total ? 'success' : 'processing'}>
            Ready {builtinReadyText}
          </Tag>
          <Tag>Drafts to publish {builtinSkills ? builtinSkills.drafts : '--'}</Tag>
          <Tag>Pending {builtinSkills ? builtinSkills.missing : '--'}</Tag>
          <Tag color={builtinSkills?.conflicts ? 'error' : 'default'}>
            Conflicts {builtinSkills ? builtinSkills.conflicts : '--'}
          </Tag>
          <Button disabled={!canEdit || builtinBusy || Boolean(importingCode) || Boolean(builtinSkills?.conflicts)}
            loading={preparingBuiltinSkills}
            onClick={() => void prepareBuiltinSkills()}>Prepare missing Skill drafts</Button>
          <Button disabled={builtinBusy} loading={builtinSkillsLoading}
            onClick={() => void loadBuiltinSkills(true)}>Refresh dependencies</Button>
        </Space>
        <Text type="secondary">Shows readiness of the built-in template’s pinned versions, not the run status of the published main Agent; see module bindings below for actual status. Preparing only creates disabled identities and reviewable drafts; validate, publish and enable the required versions first.</Text>
        <Table size="small" rowKey="skillCode" loading={builtinSkillsLoading} pagination={{ pageSize: 8 }}
          dataSource={builtinSkills?.items || []} columns={[
            { title: 'Skill', dataIndex: 'name', render: (_: unknown, row: any) => <Space direction="vertical" size={0}><Text>{row.name}</Text><Text code>{row.skillCode}</Text></Space> },
            { title: 'Version', dataIndex: 'versionCode', width: 90 },
            { title: 'Status', dataIndex: 'state', width: 180, render: (value: string) => {
              const upgradeRequired = value === 'UPGRADE_REQUIRED';
              const label = upgradeRequired ? 'Upgrade draft required' : value;
              const color = value === 'READY' ? 'success'
                : value.includes('CONFLICT') ? 'error' : upgradeRequired ? 'warning' : 'processing';
              return <Tag color={color}>{label}</Tag>;
            } },
            { title: 'Handling notes', dataIndex: 'message' }
          ]} />
      </Space>}
      <Space wrap>
        {BUILTIN_RUNTIME_AGENTS.map((agent) => <Button key={agent.code}
          disabled={!canEdit || builtinBusy || Boolean(importingCode)} loading={importingCode === agent.code}
          onClick={() => void importBuiltin(agent.code)}>Import {agent.name} draft</Button>)}
        <Text type="secondary">Importing only creates a disabled draft; publishing, switching current version, enabling and module binding all require explicit actions.</Text>
      </Space>
    </Card>
    {canQuery && <Card size="small" title="Module default main Agent">
      <Spin spinning={moduleBindingsLoading}>
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          {moduleBindings.map((binding) => <Descriptions key={binding.moduleCode} bordered size="small" column={{ xs: 1, sm: 4 }}>
            <Descriptions.Item label="Module">{binding.moduleCode}</Descriptions.Item>
            <Descriptions.Item label="Target identity"><Text code>{binding.expectedAgentCode}</Text></Descriptions.Item>
            <Descriptions.Item label="Binding version">{binding.activeVersionId == null ? 'Unbound' : String(binding.activeVersionId)}</Descriptions.Item>
            <Descriptions.Item label="Revision/availability">
              <Space><Text>{binding.bindingRevision}</Text><Tag color={binding.runtimeAvailability === 'AVAILABLE' ? 'success' : 'default'}>{binding.runtimeAvailability}</Tag></Space>
              {binding.runtimeUnavailableReason && <Text type="secondary">{binding.runtimeUnavailableReason}</Text>}
            </Descriptions.Item>
          </Descriptions>)}
        </Space>
      </Spin>
    </Card>}
    <Card size="small"><Form form={queryForm} layout="inline" onFinish={(values) => { setPageNum(1); setQuery(values); }}>
      <Form.Item name="keyword" label="Keyword"><Input allowClear /></Form.Item>
      <Form.Item name="status" label="Status"><Select allowClear style={{ width: 130 }} options={[{ value: '0', label: 'Enabled' }, { value: '1', label: 'Disabled' }]} /></Form.Item>
      <Space><Button type="primary" htmlType="submit">Search</Button><Button onClick={() => { queryForm.resetFields(); setPageNum(1); setQuery({}); }}>Reset</Button></Space>
    </Form></Card>
    {error && <Alert type="error" showIcon message="Read failed" description={error} />}
    <Card size="small" title="Runtime Agent" extra={<Space>
      <Button icon={<ReloadOutlined />} onClick={() => void load(true)}>Refresh</Button>
      {canEdit && <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>New Agent</Button>}
    </Space>}>
      <Table rowKey={(row) => String(row.id)} columns={columns} dataSource={items} loading={loading} scroll={{ x: 1220 }}
        pagination={{ current: pageNum, pageSize, total, showSizeChanger: true, showTotal: (count) => `Total ${count} `, onChange: (page, size) => { setPageNum(page); setPageSize(size); } }} />
    </Card>

    <Modal title="New Runtime Agent" open={createOpen} confirmLoading={creating} onOk={() => void create()}
      onCancel={() => setCreateOpen(false)} destroyOnClose>
      <Form form={createForm} layout="vertical" initialValues={{ visibility: 'PRIVATE' }}>
        <Form.Item name="agentCode" label="Agent code" rules={[{ required: true }, { pattern: /^[a-z][a-z0-9._-]{1,63}$/ }]}><Input /></Form.Item>
        <Form.Item name="name" label="Name" rules={[{ required: true }]}><Input maxLength={100} /></Form.Item>
        <Form.Item name="description" label="Description"><Input.TextArea maxLength={1000} showCount /></Form.Item>
        <Form.Item name="visibility" label="Visibility" rules={[{ required: true }]}><Select options={[{ value: 'PRIVATE', label: 'PRIVATE' }, { value: 'PUBLIC', label: 'PUBLIC' }]} /></Form.Item>
      </Form>
    </Modal>

    <Drawer title={selected ? `${selected.name} · Version governance` : 'Agent version governance'} width="min(1080px, 100vw)"
      open={Boolean(selected)} onClose={requestCloseAgent} destroyOnClose loading={draftLoading}
      maskClosable={!editorBusy} keyboard={!editorBusy}>
      {selected && <Tabs activeKey={drawerTab} onChange={setDrawerTab} items={[
        { key: 'draft', label: 'Configuration draft', children: <Space direction="vertical" size={16} className="assistant-admin__drawer-body">
          <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
            <Descriptions.Item label="Execution type"><Tag>ASSISTANT_LOOP</Tag></Descriptions.Item>
            <Descriptions.Item label="Protocol"><Tag>{draft?.protocolVersion || 'assistant-loop/native-v1'}</Tag></Descriptions.Item>
            <Descriptions.Item label="Current version">{selected.currentVersionId == null ? 'Not activated' : String(selected.currentVersionId)}</Descriptions.Item>
            <Descriptions.Item label="Runtime availability">{availability(selected)}</Descriptions.Item>
          </Descriptions>
          {draft?.packageVersionCode && <Alert
            type="info"
            showIcon
            message={`The current draft is pinned to built-in package version ${draft.packageVersionCode}`}
            description="Publishing with the original version keeps it pinned. To publish the next version, convert explicitly first; conversion saves all current draft content, releases the version lock and invalidates old validation results."
            action={canEdit ? <Button
              size="small"
              loading={saving}
              disabled={editorBusy || !editorCatalogReady || !editorBindingsReady}
              onClick={requestConvertToFollowupVersion}
            >Convert to next version</Button> : undefined}
          />}
          <Form form={editorForm} layout="vertical" disabled={!canEdit || editorBusy || !editorCatalogReady} onValuesChange={() => {
            editorRevision.current += 1;
            setDirty(true);
            setValidation(undefined);
            setValidationError('');
          }}>
            <Card size="small" title="Agent file package">
              <Form.Item name="systemPrompt" label="SP.md" rules={[{ required: true }, { max: 100000 }]}
                extra="The Agent’s single entry body, frozen together with reference files and run configuration.">
                <Input.TextArea autoSize={{ minRows: 12, maxRows: 28 }} showCount maxLength={100000} />
              </Form.Item>
              <Form.List name="resources">
                {(fields, { add, remove }) => <Space direction="vertical" size={12} style={{ width: '100%' }}>
                  {fields.map((field) => <Card key={field.key} size="small" title={`Reference file ${field.name + 1}`}
                    extra={<Popconfirm title="Delete this reference file from the current draft?" onConfirm={() => remove(field.name)}>
                      <Button type="text" danger icon={<DeleteOutlined />} aria-label="Delete reference file" />
                    </Popconfirm>}>
                    <Form.Item name={[field.name, 'resourceKey']} label="Resource key"
                      rules={[{ required: true }, { pattern: /^[a-z0-9][a-z0-9._-]{0,99}$/, message: 'Use lowercase letters, digits, dots, underscores or hyphens' }]}>
                      <Input maxLength={100} />
                    </Form.Item>
                    <Form.Item name={[field.name, 'filePath']} label="Logical path"
                      rules={[{ required: true }, { validator: (_, value) => isSafeReferencePath(value)
                        ? Promise.resolve()
                        : Promise.reject(new Error('Path must be under references/, a safe lowercase relative path of at most 192 characters')) }]}>
                      <Input maxLength={MAX_REFERENCE_PATH_LENGTH} placeholder="references/example.md" />
                    </Form.Item>
                    <Form.Item name={[field.name, 'mimeType']} label="Content type" rules={[{ required: true }]}>
                      <Select options={[{ value: 'text/markdown', label: 'Markdown' }, { value: 'text/plain', label: 'Text only' }, { value: 'application/json', label: 'JSON' }]} />
                    </Form.Item>
                    <Form.Item name={[field.name, 'content']} label="Content" rules={[{ required: true }, { max: 102400 }]}>
                      <Input.TextArea autoSize={{ minRows: 6, maxRows: 20 }} showCount maxLength={102400} />
                    </Form.Item>
                    <Form.Item name={[field.name, 'routeJson']} hidden><Input /></Form.Item>
                  </Card>)}
                  <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({
                    resourceKey: '', filePath: 'references/', mimeType: 'text/markdown', content: '', routeJson: '{}'
                  })}>New reference file</Button>
                </Space>}
              </Form.List>
            </Card>
            <Card size="small" title="Model capability and existing billing config reference">
              <RuntimeAgentResponsePolicyFields />
              <Form.Item name="modelCapabilityCode" label="Capability protocol"><Select disabled options={[{ value: 'text.chat', label: 'text.chat' }]} /></Form.Item>
              <Form.Item name="selectableModelCodes" label="Allowed models" rules={[{ required: true, type: 'array', min: 1 }]}>
                <Select mode="multiple" showSearch optionFilterProp="label" options={modelOptions}
                  onChange={(codes: string[]) => {
                    const currentDefault = editorForm.getFieldValue('defaultModelCode');
                    if (!codes.includes(currentDefault)) {
                      editorForm.setFieldValue('defaultModelCode', undefined);
                    }
                    setValidation(undefined);
                    setValidationError('');
                  }} />
              </Form.Item>
              <Form.Item name="defaultModelCode" label="Default model" dependencies={['selectableModelCodes']} rules={[{ required: true }]}>
                <Select showSearch optionFilterProp="label" options={defaultModelOptions} />
              </Form.Item>
              <Paragraph type="secondary">Cost and capability come from existing model, Provider and SKU configuration; prices are not copied here.</Paragraph>
            </Card>
            <Card size="small" title="Pinned Skill and Tool allow-list">
              {!editorBindingsReady && editorCatalogReady && (
                <Alert
                  type="warning"
                  showIcon
                  message="Some historical bindings cannot be resolved in the current catalog"
                  description={(
                    <div>
                      <div>The server draft has not changed yet. Explicitly remove the unavailable items below in the selectors before saving or validating:</div>
                      {unresolvedSkillLabels.length > 0 && (
                        <div>
                          <Text strong>Skill: </Text>
                          {unresolvedSkillLabels.map((label) => (
                            <Tag key={label} color="warning" style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                              {label}
                            </Tag>
                          ))}
                        </div>
                      )}
                      {unresolvedToolLabels.length > 0 && (
                        <div>
                          <Text strong>Tool: </Text>
                          {unresolvedToolLabels.map((label) => (
                            <Tag key={label} color="warning" style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                              {label}
                            </Tag>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                />
              )}
              <Form.Item
                name="selectedSkillVersionIds"
                label="Pinned Skill versions"
                validateStatus={unresolvedSkillVersionIds.length > 0 ? 'error' : undefined}
                help={unresolvedSkillVersionIds.length > 0 ? 'Explicitly remove Skill versions marked “Unavailable historical binding”' : undefined}
              >
                <Select mode="multiple" showSearch optionFilterProp="label" options={skillOptions} />
              </Form.Item>
              <Form.Item
                name="selectedToolCodes"
                label="Allowed Tools"
                validateStatus={unresolvedToolCodes.length > 0 ? 'error' : undefined}
                help={unresolvedToolCodes.length > 0 ? 'Explicitly remove Tools marked “Unavailable historical binding”' : undefined}
              >
                <Select mode="multiple" showSearch optionFilterProp="label" options={toolOptions} />
              </Form.Item>
              <Paragraph type="secondary">The server rechecks the Skill package digest and Tool contract digest at publish time. Only controlled Tools registered on the server can be selected here.</Paragraph>
            </Card>
            <Card size="small" title="Loop and checkpoint boundaries">
              <Space wrap align="start">
                <Form.Item name="maxTurns" label="Max rounds" rules={[{ required: true }]}><InputNumber min={1} max={64} /></Form.Item>
                <Form.Item name="maxToolCalls" label="Max Tool calls" rules={[{ required: true }]}><InputNumber min={1} max={64} /></Form.Item>
                <Form.Item name="temperatureBasisPoints" label="Temperature base" rules={[{ required: true }]}><InputNumber min={0} max={200} /></Form.Item>
                <Form.Item name="checkpointPolicy" label="Checkpoint policy" rules={[{ required: true }]}><Select style={{ width: 180 }} options={[{ value: 'TURN_BOUNDARY', label: 'Round boundary' }, { value: 'TOOL_BOUNDARY', label: 'Tool boundary' }]} /></Form.Item>
              </Space>
            </Card>
            <Card size="small" title="Input parameters"><Form.Item name="inputSchemaJson" noStyle><ContractEditor
              key={`${selected.id}:${draft?.baseVersionId}:${draft?.draftId}`} direction="Input"
              disabled={!canEdit || editorBusy || !editorCatalogReady} /></Form.Item></Card>
            <Card size="small" title="Output parameters"><Form.Item name="outputSchemaJson" noStyle><ContractEditor
              key={`${selected.id}:${draft?.baseVersionId}:${draft?.draftId}`} direction="Output"
              disabled={!canEdit || editorBusy || !editorCatalogReady} /></Form.Item></Card>
          </Form>
          {validationError && <Alert type="error" showIcon message="Configuration validation not completed"
            description={validationError} />}
          {validation && <Alert type={validation.valid ? 'success' : 'error'} showIcon
            message={validation.valid ? 'Publish validation passed' : 'Publish validation failed'}
            description={<Space direction="vertical" size={2}>{validation.errors.map((item) => <Text key={`${item.field}:${item.message}`} type="danger">{item.field}: {item.message}</Text>)}{validation.warnings.map((item) => <Text key={`${item.field}:${item.message}`} type="warning">{item.field}: {item.message}</Text>)}</Space>} />}
          <Space>
            {canEdit && <Button type="primary" icon={<SaveOutlined />} loading={saving}
              disabled={editorBusy || !editorCatalogReady || !editorBindingsReady}
              onClick={() => void save()}>Save draft</Button>}
            {canEdit && <Button loading={validating}
              disabled={editorBusy || !editorCatalogReady || !editorBindingsReady}
              onClick={() => void validate()}>Validate</Button>}
            {canPublish && <Button icon={<RocketOutlined />} disabled={!publishReady} onClick={() => {
              publishForm.setFieldsValue({ versionCode: draft?.packageVersionCode || '' });
              setPublishOpen(true);
            }}>Freeze and publish</Button>}
          </Space>
        </Space> },
        { key: 'versions', label: 'Immutable version', children: <Table rowKey={(row) => String(row.id)} columns={versionColumns} dataSource={versions}
          scroll={{ x: 1080 }} pagination={{ current: versionPage, pageSize: versionSize, total: versionTotal, showSizeChanger: true,
            disabled: editorBusy,
            onChange: (page, size) => { setVersionPage(page); setVersionSize(size); void loadVersions(selected.id, page, size); } }} /> }
      ]} />}
    </Drawer>

    <Modal title="Freeze and publish Agent version" open={publishOpen} confirmLoading={publishing} onOk={() => void publish()}
      onCancel={() => { if (!publishing) setPublishOpen(false); }} destroyOnClose
      okButtonProps={{ disabled: publishing }} cancelButtonProps={{ disabled: publishing }} maskClosable={!publishing}>
      <Alert type="info" showIcon message="Publishing creates an immutable snapshot; it does not mean the runtime is connected, nor does it enable the Agent automatically." />
      <Form form={publishForm} layout="vertical" style={{ marginTop: 16 }}>
        <Form.Item name="versionCode" label="Version number"
          extra={draft?.packageVersionCode ? 'Built-in package drafts stay version-pinned; for a new version, first run “Convert to next version” in the draft area.' : undefined}
          rules={[{ required: true }, { pattern: SEMVER, message: 'Enter a SemVer, e.g. 1.0.0' }]}>
          <Input placeholder="1.0.0" disabled={Boolean(draft?.packageVersionCode)} />
        </Form.Item>
      </Form>
    </Modal>

    <Drawer title={`Version details · ${versionDetail?.versionCode || ''}`} width="min(920px, 100vw)" open={Boolean(versionDetail)}
      onClose={closeVersionDetail} destroyOnClose>
      {versionDetail && <Space direction="vertical" size={16} className="assistant-admin__drawer-body">
        <Alert type="info" showIcon message="Reading the Agent file package records a content-redacted admin audit." />
        <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
          <Descriptions.Item label="Version ID">{String(versionDetail.id)}</Descriptions.Item>
          <Descriptions.Item label="Package digest"><Text code>{versionDetail.packageDigest}</Text></Descriptions.Item>
          <Descriptions.Item label="Execution type">{versionDetail.executorType}</Descriptions.Item>
          <Descriptions.Item label="Protocol">{versionDetail.protocolVersion}</Descriptions.Item>
          <Descriptions.Item label="Model capability">{versionDetail.modelCapabilityCode}</Descriptions.Item>
          <Descriptions.Item label="Default model">{versionDetail.defaultModelCode}</Descriptions.Item>
          <Descriptions.Item label="Pinned Skills" span={2}>{versionDetail.skillBindings.map((item) => `${item.skillCode}#${item.skillVersionId}`).join(', ') || 'None'}</Descriptions.Item>
          <Descriptions.Item label="Allowed Tools" span={2}>{versionDetail.toolBindings.map((item) => `${item.toolCode}@${item.contractVersion}`).join(', ') || 'None'}</Descriptions.Item>
        </Descriptions>
        <Title level={5}>SP.md</Title><Paragraph className="assistant-admin__prompt-view">{versionDetail.systemPrompt}</Paragraph>
        <Card size="small" title="Input parameters">
          <ContractEditor value={versionDetail.inputSchemaJson} direction="Input" disabled />
        </Card>
        <Card size="small" title="Output parameters">
          <ContractEditor value={versionDetail.outputSchemaJson} direction="Output" disabled />
        </Card>
        <Title level={5}>references</Title>
        {versionDetail.resources.map((resource) => <Card key={`${resource.resourceKey}:${resource.filePath}`} size="small"
          title={resource.filePath} extra={<Text code>{resource.resourceKey}</Text>}>
          <Paragraph className="assistant-admin__prompt-view">{resource.content}</Paragraph>
        </Card>)}
      </Space>}
    </Drawer>
  </div>;
}
