import { allSkillVersions, suggestVersion } from './suggestVersion';
import { useBlocker } from 'react-router-dom';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Avatar,
  Button,
  Card,
  Col,
  Collapse,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Pagination,
  Popconfirm,
  Popover,
  Radio,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  Tag,
  theme,
  Tooltip,
  Tree,
  Typography,
  message
} from 'antd';
import type { DataNode } from 'antd/es/tree';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import {
  AppstoreOutlined,
  BranchesOutlined,
  CodeOutlined,
  DeploymentUnitOutlined,
  RightOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  FileMarkdownOutlined,
  FolderOpenOutlined,
  PlusOutlined,
  ReloadOutlined,
  RocketOutlined,
  SaveOutlined,
  SettingOutlined,
  TeamOutlined,
  ToolOutlined
} from '@ant-design/icons';

import {
  activateSkillVersion,
  createSkill,
  editSkillIdentity,
  getSkillDraft,
  getSkillPublicationSettings,
  getSkillVersion,
  listSkills,
  publishSkillDraft,
  removeSkill,
  restoreSkill,
  saveSkillDraft,
  saveSkillPublicationSettings,
  unpublishUserSkill,
  updateSkillStatus,
  validateSkillDraft,
  type AdminSkillSummary,
  type SkillDraftDetail,
  type SkillId,
  type SkillPackagePayload,
  type SkillTextModelOption,
  type SkillValidationResult,
  type SkillVersionDetail,
  type SkillVersionSummary
} from '@/api/aid/skill';
import {
  RUNTIME_AGENT_PERMISSIONS,
  activateRuntimeAgentVersion,
  createRuntimeAgent,
  editRuntimeAgentIdentity,
  getRuntimeAgentDraft,
  getRuntimeAgentVersion,
  listRuntimeAgentModels,
  listRuntimeAgentSkills,
  listRuntimeAgentTools,
  listRuntimeAgentVersions,
  listRuntimeAgents,
  publishRuntimeAgentDraft,
  removeRuntimeAgent,
  restoreRuntimeAgent,
  saveRuntimeAgentDraft,
  setRuntimeAgentStatus,
  validateRuntimeAgentDraft,
  type RuntimeAgentDraft,
  type RuntimeAgentDraftPayload,
  type RuntimeAgentPackageResource,
  type RuntimeAgentResponsePolicy,
  type RuntimeAgentProtocolVersion,
  type RuntimeAgentSkillOption,
  type RuntimeAgentSummary,
  type RuntimeAgentToolOption,
  type RuntimeAgentValidation,
  type RuntimeAgentVersion,
  type RuntimeId
} from '@/api/aid/assistantRuntimeAgent';
import ImageUpload from '@/components/ImageUpload';
import PageHeader from '@/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { authoringTitle } from '@/utils/adminWorkspaces';
import { showReferenceConflict } from '@/utils/apiErrorDetails';
import { wasRequestErrorReported } from '@/utils/request';
import { resolveRuntimeAgentBindings } from '@/utils/runtimeAgentBindingResolver';
import SchemaFieldEditor from '@/views/aid/skill/SchemaFieldEditor';
import SkillPackageManager from '@/views/aid/skill/SkillPackageManager';
import { isSafeReferencePath, MAX_REFERENCE_PATH_LENGTH } from '@/views/aid/skill/skillPackageUtils';
import RuntimeAgentResponsePolicyFields from '@/views/aid/assistant/RuntimeAgentResponsePolicyFields';
import { normalizeRuntimeAgentResponsePolicy } from '@/views/aid/assistant/runtimeAgentResponsePolicy';
import { removableAgentModels } from '@/views/aid/assistant/runtimeAgentModelOptions';
import {
  collectPackageDocumentReferences,
  renamePackageDocument,
  type PackageDocumentReference,
  type PackageMarkdownDocument
} from './packageDocumentReferences';
import './style.less';

const { Text, Paragraph } = Typography;
const SEMVER = /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:[-+][A-Za-z0-9.-]+)?$/;
const COVER_UPLOAD = `${import.meta.env.VITE_APP_BASE_API || ''}/aid/skill/cover/upload`;
const VERSION_PAGE_SIZE = 100;

type AssetKind = 'agent' | 'skill';
type DocumentKind =
  | 'agent-system'
  | 'agent-reference'
  | 'skill-main'
  | 'skill-system'
  | 'skill-reference';
interface DocumentTarget {
  key: string;
  assetKind: AssetKind;
  assetId: RuntimeId | SkillId;
  documentKind: DocumentKind;
  path: string;
}

type ImmutableDocument =
  | { assetKind: 'agent'; assetId: RuntimeId; data: RuntimeAgentVersion }
  | { assetKind: 'skill'; assetId: SkillId; data: SkillVersionDetail };

interface ReferenceResource {
  filePath: string;
}

function entryDocumentTarget(assetKind: AssetKind, assetId: RuntimeId | SkillId): DocumentTarget {
  return {
    key: `${assetKind}:${String(assetId)}:${assetKind === 'agent' ? 'system' : 'main'}`,
    assetKind,
    assetId,
    documentKind: assetKind === 'agent' ? 'agent-system' : 'skill-main',
    path: assetKind === 'agent' ? 'SP.md' : 'SKILL.md'
  };
}

function referenceDocumentKey(assetKind: AssetKind, assetId: RuntimeId | SkillId, filePath: string) {
  return `${assetKind}:${String(assetId)}:reference:${encodeURIComponent(filePath)}`;
}

function packageDocuments(assetKind: AssetKind, draft: RuntimeAgentDraft | SkillDraftDetail): PackageMarkdownDocument[] {
  return [
    ...(assetKind === 'agent'
      ? [{ path: 'SP.md', content: draft.systemPrompt }]
      : [{ path: 'SKILL.md', content: (draft as SkillDraftDetail).skillMarkdown },
        { path: 'system_prompt.md', content: draft.systemPrompt }]),
    ...draft.resources.map((resource) => ({
      path: resource.filePath,
      content: resource.content,
      markdown: resource.mimeType === 'text/markdown'
    }))
  ];
}

function rewrittenDraft<T extends RuntimeAgentDraft | SkillDraftDetail>(
  assetKind: AssetKind, draft: T, documents: PackageMarkdownDocument[]
): T {
  const contents = new Map(documents.map((document) => [document.path, document.content]));
  const systemPrompt = contents.get(assetKind === 'agent' ? 'SP.md' : 'system_prompt.md') ?? draft.systemPrompt;
  const shared = { ...draft, systemPrompt,
    resources: draft.resources.map((resource) => ({ ...resource, content: contents.get(resource.filePath) ?? resource.content })) };
  return (assetKind === 'agent'
    ? { ...shared, mainMarkdown: systemPrompt, instruction: systemPrompt }
    : { ...shared, skillMarkdown: contents.get('SKILL.md') ?? (draft as SkillDraftDetail).skillMarkdown }) as T;
}

interface AgentAdvancedValues {
  protocolVersion: RuntimeAgentProtocolVersion;
  defaultModelCode: string;
  selectableModelCodes: string[];
  selectedSkillVersionIds: string[];
  selectedToolCodes: string[];
  temperatureBasisPoints: number;
  maxTurns: number;
  maxToolCalls: number;
  checkpointPolicy: 'TURN_BOUNDARY' | 'TOOL_BOUNDARY';
  inputSchemaJson: string;
  outputSchemaJson: string;
  responsePolicy: RuntimeAgentResponsePolicy;
}

interface AgentAdvancedCatalogSnapshot {
  targetId: RuntimeId;
  sequence: number;
  models: SkillTextModelOption[];
  skills: RuntimeAgentSkillOption[];
  tools: RuntimeAgentToolOption[];
}

function errorText(cause: any, fallback: string) {
  return cause?.message || fallback;
}

function showAuthoringError(cause: unknown, fallback: string) {
  if (!wasRequestErrorReported(cause)) message.error(errorText(cause, fallback));
}

function modelOptionLabel(model: SkillTextModelOption) {
  const billing = model.billing as { isFree?: boolean; billingDesc?: string } | undefined;
  return (
    <Space size={6}>
      <Avatar size="small" src={model.modelLogo || model.providerLogo} />
      <span>{model.modelName || model.modelCode}</span>
      <Text type="secondary">{model.providerName || model.modelCode}</Text>
      <Tag color={!model.available ? 'warning' : billing?.isFree ? 'success' : undefined}>
        {!model.available ? model.unavailableReason || 'Model unavailable' : billing?.isFree ? 'Free' : billing?.billingDesc || 'Price not configured'}
      </Tag>
    </Space>
  );
}

function normalizedSkillDraft(draft: SkillDraftDetail): SkillDraftDetail {
  return {
    ...draft,
    skillMarkdown: draft.skillMarkdown || '',
    inputSchemaJson: draft.inputSchemaJson?.trim() ? draft.inputSchemaJson : '{}',
    outputSchemaJson: draft.outputSchemaJson?.trim() ? draft.outputSchemaJson : '{}',
    definitionJson: draft.definitionJson?.trim() ? draft.definitionJson : '{"outputKind":"TEXT"}',
    selectableModelCodes: draft.selectableModelCodes || [],
    resources: (draft.resources || []).map((resource) => ({
      ...resource,
      filePath: resource.filePath || `references/${resource.resourceKey}.md`
    })),
    relations: draft.relations || []
  };
}

function skillPayload(draft: SkillDraftDetail): SkillPackagePayload {
  return {
    skillId: draft.skillId,
    baseVersionId: draft.baseVersionId,
    skillMarkdown: draft.skillMarkdown,
    modelCode: draft.modelCode,
    defaultModelCode: draft.defaultModelCode,
    modelConfigJson: draft.modelConfigJson,
    selectableModelCodes: draft.selectableModelCodes,
    systemPrompt: draft.systemPrompt,
    inputSchemaJson: draft.inputSchemaJson,
    outputSchemaJson: draft.outputSchemaJson,
    definitionJson: draft.definitionJson,
    maxOutputTokens: draft.maxOutputTokens,
    contextWindowTokens: draft.contextWindowTokens,
    safetyMarginTokens: draft.safetyMarginTokens,
    resources: draft.resources,
    relations: draft.relations
  };
}

function normalizedAgentDraft(draft: RuntimeAgentDraft): RuntimeAgentDraft {
  return {
    ...draft,
    resources: draft.resources || [],
    protocolVersion: draft.protocolVersion ?? 'assistant-loop/native-v1',
    responsePolicy: normalizeRuntimeAgentResponsePolicy(draft.responsePolicy, draft.protocolVersion)
  };
}

function agentPayload(draft: RuntimeAgentDraft): RuntimeAgentDraftPayload {
  return {
    agentId: draft.agentId,
    packageVersionCode: draft.packageVersionCode,
    baseVersionId: draft.baseVersionId,
    mainMarkdown: draft.systemPrompt,
    systemPrompt: draft.systemPrompt,
    resources: draft.resources,
    instruction: draft.systemPrompt,
    executorType: 'ASSISTANT_LOOP',
    protocolVersion: draft.protocolVersion ?? 'assistant-loop/native-v1',
    modelCapabilityCode: 'text.chat',
    defaultModelCode: draft.defaultModelCode,
    selectableModelCodes: draft.selectableModelCodes,
    temperatureBasisPoints: draft.temperatureBasisPoints,
    maxTurns: draft.maxTurns,
    maxToolCalls: draft.maxToolCalls,
    checkpointPolicy: draft.checkpointPolicy,
    inputSchemaJson: draft.inputSchemaJson,
    outputSchemaJson: draft.outputSchemaJson,
    responsePolicy: normalizeRuntimeAgentResponsePolicy(draft.responsePolicy, draft.protocolVersion),
    skillBindings: draft.skillBindings || [],
    toolBindings: draft.toolBindings || []
  };
}

async function allRuntimeAgentVersions(agentId: RuntimeId) {
  const rows: RuntimeAgentVersion[] = [];
  for (let pageNum = 1; ; pageNum += 1) {
    const response = await listRuntimeAgentVersions(agentId, pageNum, VERSION_PAGE_SIZE, true);
    const page = response.data || [];
    rows.push(...page);
    const total = Number(response.total);
    if (page.length === 0 || page.length < VERSION_PAGE_SIZE
      || (Number.isFinite(total) && total >= 0 && rows.length >= total)) break;
  }
  return rows;
}

function validationContent(validation?: SkillValidationResult | RuntimeAgentValidation) {
  if (!validation) return null;
  const issues = [...(validation.errors || []), ...(validation.warnings || [])];
  return (
    <Alert
      type={validation.valid ? 'success' : 'error'}
      showIcon
      message={validation.valid ? 'Draft validation passed' : 'Draft still has validation errors'}
      description={
        issues.length ? (
          <Space direction="vertical" size={2}>
            {issues.map((item, index) => (
              <Text
                key={`${item.field}:${item.message}:${index}`}
                type={(validation.errors || []).includes(item) ? 'danger' : 'warning'}
              >
                {item.field || 'package'}: {item.message}
              </Text>
            ))}
          </Space>
        ) : (
          'The server returned no specific issues.'
        )
      }
    />
  );
}

export default function SkillAuthoringPage({ scope, initialSkillId, onRuns, onCreateSkill }: {
  scope?: AssetKind;
  initialSkillId?: string;
  onRuns?: (skillId?: SkillId) => void;
  onCreateSkill?: () => void;
}) {
  const { token } = theme.useToken();
  const { hasPermi } = useAuth();
  const canSkillList = scope !== 'agent' && hasPermi('aid:skill:list');
  const canSkillQuery = scope !== 'agent' && hasPermi('aid:skill:query');
  const canSkillEdit = scope !== 'agent' && hasPermi('aid:skill:edit');
  const canSkillRemove = hasPermi('aid:skill:remove');
  const canSkillRestore = hasPermi('aid:skill:restore');
  const canAgentList = scope !== 'skill' && hasPermi(RUNTIME_AGENT_PERMISSIONS.list);
  const canAgentQuery = scope !== 'skill' && hasPermi(RUNTIME_AGENT_PERMISSIONS.query);
  const canAgentEdit = scope !== 'skill' && hasPermi(RUNTIME_AGENT_PERMISSIONS.edit);
  const canAgentPublish = hasPermi(RUNTIME_AGENT_PERMISSIONS.publish);
  const canAgentActivate = hasPermi(RUNTIME_AGENT_PERMISSIONS.activate);

  const [createForm] = Form.useForm();
  const [identityForm] = Form.useForm();
  const [publishForm] = Form.useForm<{ versionCode: string }>();
  const [referenceForm] = Form.useForm<{ filePath: string; resourceKey: string }>();
  const [moderationForm] = Form.useForm<{ reason: string }>();
  const [agentAdvancedForm] = Form.useForm<AgentAdvancedValues>();
  const advancedSelectedModelCodes = Form.useWatch('selectableModelCodes', agentAdvancedForm) || [];
  const advancedSelectedSkillVersionIds = Form.useWatch('selectedSkillVersionIds', agentAdvancedForm) || [];
  const advancedSelectedToolCodes = Form.useWatch('selectedToolCodes', agentAdvancedForm) || [];

  const [keyword, setKeyword] = useState('');
  const [deferredKeyword, setSearchKeyword] = useState('');
  const [skillOwnerType, setSkillOwnerType] = useState<'PLATFORM' | 'USER' | undefined>(scope === 'skill' && !initialSkillId ? 'PLATFORM' : undefined);
  const [skillStatus, setSkillStatus] = useState<'0' | '1'>();
  const [skillOwnerUserId, setSkillOwnerUserId] = useState('');
  const [deferredOwnerUserId, setOwnerFilter] = useState('');
  const [skillPage, setSkillPage] = useState(1);
  const [skillTotal, setSkillTotal] = useState(0);
  const [locatedSkill, setLocatedSkill] = useState(initialSkillId);
  const skillPageSize = 20;
  const [agents, setAgents] = useState<RuntimeAgentSummary[]>([]);
  const [skills, setSkills] = useState<AdminSkillSummary[]>([]);
  const [showDeleted, setShowDeleted] = useState(false);
  const [restoringKey, setRestoringKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [catalogReady, setCatalogReady] = useState(false);
  const initialSelection = useRef<string>();
  const [expanded, setExpanded] = useState<React.Key[]>(['agents', 'skills']);
  const [selectedKey, setSelectedKey] = useState<string>();
  const [documentTarget, setDocumentTarget] = useState<DocumentTarget>();
  const [agentDraft, setAgentDraft] = useState<RuntimeAgentDraft>();
  const [skillDraft, setSkillDraft] = useState<SkillDraftDetail>();
  const [editorValue, setEditorValue] = useState('');
  const [dirty, setDirty] = useState(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && (
    currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search
  ));
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    const dialog = Modal.confirm({
      title: 'Discard unsaved changes?',
      content: 'Leaving the authoring page loses changes in the current working draft.',
      okText: 'Discard and leave',
      cancelText: 'Keep editing',
      onOk: blocker.proceed,
      onCancel: blocker.reset
    });
    return () => dialog.destroy();
  }, [blocker]);
  const [documentLoading, setDocumentLoading] = useState(false);
  const [documentError, setDocumentError] = useState('');
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versionsError, setVersionsError] = useState('');
  const [saving, setSaving] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState<SkillValidationResult | RuntimeAgentValidation>();
  const [versions, setVersions] = useState<Array<SkillVersionSummary | RuntimeAgentVersion>>([]);
  const [viewVersionId, setViewVersionId] = useState<string>('draft');
  const [readonlyVersion, setReadonlyVersion] = useState(false);
  const [immutableDocument, setImmutableDocument] = useState<ImmutableDocument>();
  const [createKind, setCreateKind] = useState<AssetKind>();
  const [creating, setCreating] = useState(false);
  const [identityOpen, setIdentityOpen] = useState(false);
  const [identitySaving, setIdentitySaving] = useState(false);
  const [identityCoverUploading, setIdentityCoverUploading] = useState(false);
  const [identitySyncing, setIdentitySyncing] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [referenceEditingPath, setReferenceEditingPath] = useState<string>();
  const [referenceBlockers, setReferenceBlockers] = useState<PackageDocumentReference[]>([]);
  const [referenceJump, setReferenceJump] = useState<{
    assetKind: AssetKind; assetId: RuntimeId | SkillId; versionId: string; path: string; line: number;
  }>();
  const editorRef = useRef<TextAreaRef>(null);
  const [moderationOpen, setModerationOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [packageSkill, setPackageSkill] = useState<AdminSkillSummary>();
  const [allowUserPublicSkills, setAllowUserPublicSkills] = useState<boolean>();
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [advancedCatalog, setAdvancedCatalog] = useState<AgentAdvancedCatalogSnapshot>();
  const [advancedError, setAdvancedError] = useState('');
  const [advancedLoading, setAdvancedLoading] = useState(false);
  const listSequence = useRef(0);
  const documentSequence = useRef(0);
  const referenceDialogSequence = useRef(0);
  const versionsSequence = useRef(0);
  const advancedSequence = useRef(0);
  const advancedTargetId = useRef<RuntimeId>();
  const savingRef = useRef(false);
  const publishingRef = useRef(false);
  const identitySavingRef = useRef(false);
  const identityCoverUploadingRef = useRef(false);
  const identitySyncingRef = useRef(false);

  const selectedAgent = useMemo(
    () =>
      documentTarget?.assetKind === 'agent'
        ? agents.find((item) => String(item.id) === String(documentTarget.assetId))
        : undefined,
    [agents, documentTarget]
  );
  const selectedSkill = useMemo(
    () =>
      documentTarget?.assetKind === 'skill'
        ? skills.find((item) => String(item.id) === String(documentTarget.assetId))
        : undefined,
    [skills, documentTarget]
  );
  const currentAsset = selectedAgent || selectedSkill;
  const activeAgents = useMemo(() => agents.filter((item) => item.delFlag !== '1'), [agents]);
  const deletedAgents = useMemo(() => agents.filter((item) => item.delFlag === '1'), [agents]);
  const activeSkills = useMemo(() => skills.filter((item) => item.delFlag !== '1'), [skills]);
  const deletedSkills = useMemo(() => skills.filter((item) => item.delFlag === '1'), [skills]);
  const catalogTargetIssue = (target: DocumentTarget) => {
    if (loading) return 'The authoring catalog is refreshing; current content is temporarily read-only.';
    if (loadError) return 'Failed to read authoring catalog; identity status cannot be confirmed. Refresh the catalog first.';
    if (target.assetKind === 'agent') {
      if (!canAgentList || !canAgentQuery) return 'This account no longer has Agent catalog or detail permission; old content is kept for reference only.';
      const catalogAgent = agents.find((item) => String(item.id) === String(target.assetId));
      if (!catalogAgent) {
        return 'The current Agent is not in the latest catalog results; it may be hidden by search, deleted, or permissions changed. Adjust filters or refresh to continue.';
      }
      if (catalogAgent.delFlag === '1') return 'The current Agent is soft-deleted and can only be restored from “Deleted identities”.';
      return '';
    }
    if (!canSkillList || !canSkillQuery) return 'This account no longer has Skill catalog or detail permission; old content is kept for reference only.';
    const catalogSkill = skills.find((item) => String(item.id) === String(target.assetId));
    if (!catalogSkill) {
      return 'The current Skill is not in the latest catalog results; it may be hidden by search, deleted, or permissions changed. Adjust filters or refresh to continue.';
    }
    if (catalogSkill.delFlag === '1') return 'The current Skill is soft-deleted and can only be restored from “Deleted identities”.';
    return '';
  };
  const assetContextIssue = documentTarget ? catalogTargetIssue(documentTarget) : '';
  const assetContextReady = Boolean(documentTarget && currentAsset && !assetContextIssue);
  const referenceContextRef = useRef({ documentTarget, agentDraft, skillDraft, assetContextReady, readonlyVersion, canAgentEdit, canSkillEdit });
  referenceContextRef.current = { documentTarget, agentDraft, skillDraft, assetContextReady, readonlyVersion, canAgentEdit, canSkillEdit };
  const requireAssetContext = (operation: string) => {
    if (assetContextReady) return true;
    message.warning(assetContextIssue || `Current identity not ready; cannot ${operation}`);
    return false;
  };
  useEffect(() => { setReferenceBlockers([]); }, [agentDraft, skillDraft, viewVersionId,
    documentTarget?.assetKind, documentTarget?.assetId]);
  useEffect(() => {
    if (referenceJump && (documentTarget?.assetKind !== referenceJump.assetKind
      || String(documentTarget?.assetId) !== String(referenceJump.assetId)
      || viewVersionId !== referenceJump.versionId)) { setReferenceJump(undefined); return; }
    if (!referenceJump || documentTarget?.path !== referenceJump.path || documentLoading || documentError) return;
    const textarea = editorRef.current?.resizableTextArea?.textArea;
    if (!textarea) return;
    const lines = editorValue.split('\n');
    const offset = lines.slice(0, referenceJump.line - 1).reduce((sum, line) => sum + line.length + 1, 0);
    textarea.focus();
    textarea.setSelectionRange(offset, offset + (lines[referenceJump.line - 1]?.length || 0));
    const lineHeight = Number.parseFloat(getComputedStyle(textarea).lineHeight) || 23;
    textarea.scrollTop = Math.max(0, (referenceJump.line - 1) * lineHeight - textarea.clientHeight / 2);
    setReferenceJump(undefined);
  }, [referenceJump, documentTarget?.path, documentTarget?.assetKind, documentTarget?.assetId,
    viewVersionId, documentLoading, documentError, editorValue]);
  const advancedCatalogReady = Boolean(
    advancedOpen
    && assetContextReady
    && !advancedLoading
    && !advancedError
    && advancedCatalog
    && advancedCatalog.sequence === advancedSequence.current
    && String(advancedCatalog.targetId) === String(advancedTargetId.current)
    && String(advancedCatalog.targetId) === String(selectedAgent?.id)
    && documentTarget?.assetKind === 'agent'
    && String(advancedCatalog.targetId) === String(documentTarget.assetId)
    && String(advancedCatalog.targetId) === String(agentDraft?.agentId)
  );
  const agentModels = advancedCatalogReady ? advancedCatalog!.models : [];
  const agentSkills = advancedCatalogReady ? advancedCatalog!.skills : [];
  const agentTools = advancedCatalogReady ? advancedCatalog!.tools : [];
  const advancedBindingResolution = advancedCatalogReady
    ? resolveRuntimeAgentBindings(
      advancedSelectedSkillVersionIds,
      advancedSelectedToolCodes,
      agentSkills,
      agentTools
    )
    : undefined;
  const missingAdvancedSkillIds = advancedBindingResolution?.unresolvedSkillVersionIds || [];
  const missingAdvancedToolCodes = advancedBindingResolution?.unresolvedToolCodes || [];
  const missingAdvancedSkillLabels = missingAdvancedSkillIds.map((id) => {
    const binding = agentDraft?.skillBindings?.find((item) => String(item.skillVersionId) === id);
    return `${binding?.skillCode || 'Unknown Skill'} · Version ID ${id}`;
  });
  const missingAdvancedToolLabels = missingAdvancedToolCodes.map((code) => {
    const binding = agentDraft?.toolBindings?.find((item) => item.toolCode === code);
    return `${code}${binding?.contractVersion ? `@${binding.contractVersion}` : ''}`;
  });
  const advancedHasMissingBindings = Boolean(advancedBindingResolution && !advancedBindingResolution.complete);
  const agentSkillSelectOptions = [
    ...agentSkills.map((skill) => ({
      value: String(skill.skillVersionId),
      label: `${skill.name} · ${skill.skillCode}@${skill.versionCode}`
    })),
    ...missingAdvancedSkillIds.map((id, index) => ({
      value: id,
      label: `Unavailable historical binding · ${missingAdvancedSkillLabels[index]}`
    }))
  ];
  const agentToolSelectOptions = [
    ...agentTools.map((tool) => ({
      value: tool.code,
      label: `${tool.name} · ${tool.code}@${tool.contractVersion}`
    })),
    ...missingAdvancedToolCodes.map((code, index) => ({
      value: code,
      label: `Unavailable historical binding · ${missingAdvancedToolLabels[index]}`
    }))
  ];

  const changeDirectory = (update: () => void, page = 1) => {
    if (savingRef.current || publishingRef.current) return;
    const apply = () => {
      listSequence.current++;
      documentSequence.current++;
      versionsSequence.current++;
      setDocumentTarget(undefined);
      setSelectedKey(undefined);
      setAgentDraft(undefined);
      setSkillDraft(undefined);
      setEditorValue('');
      setDirty(false);
      setSkills([]);
      setCatalogReady(false);
      setLocatedSkill(undefined);
      setSkillPage(page);
      update();
    };
    if (dirty) Modal.confirm({ title: 'Discard unsaved changes and switch catalog?', onOk: apply, okText: 'Discard and switch', cancelText: 'Keep editing' });
    else apply();
  };

  const loadCatalog = useCallback(
    async (force = false) => {
      const current = ++listSequence.current;
      let loadedAgents: RuntimeAgentSummary[] | undefined;
      let loadedSkills: AdminSkillSummary[] | undefined;
      setLoading(true);
      setLoadError('');
      const requests: Promise<unknown>[] = [];
      if (!canAgentList) {
        loadedAgents = [];
        if (current === listSequence.current) setAgents([]);
      }
      if (canAgentList)
        requests.push(
          (async () => {
            const rows: RuntimeAgentSummary[] = [];
            for (let pageNum = 1; ; pageNum += 1) {
              const response = await listRuntimeAgents({
                pageNum, pageSize: 100, keyword: deferredKeyword || undefined, includeDeleted: showDeleted
              }, force);
              const page = response.data || [];
              rows.push(...page);
              const total = Number(response.total);
              if (page.length === 0 || page.length < 100
                || (Number.isFinite(total) && total >= 0 && rows.length >= total)) break;
            }
            loadedAgents = rows;
            if (current === listSequence.current) setAgents(rows);
          })()
        );
      if (!canSkillList) {
        loadedSkills = [];
        if (current === listSequence.current) setSkills([]);
      }
      if (canSkillList)
        requests.push(
          (async () => {
            const response = await listSkills({
              pageNum: skillPage, pageSize: skillPageSize, skillId: locatedSkill,
              keyword: deferredKeyword || undefined, includeDeleted: showDeleted,
              status: skillStatus, ownerType: skillOwnerType,
              ownerUserId: skillOwnerType === 'USER' && deferredOwnerUserId ? deferredOwnerUserId : undefined
            }, { force });
            loadedSkills = response.data || [];
            if (current === listSequence.current) {
              const total = Number(response.total);
              setSkillTotal(total);
              setSkills(loadedSkills);
              const lastPage = Math.max(1, Math.ceil(total / skillPageSize));
              if (skillPage > lastPage) setSkillPage(lastPage);
            }
          })()
        );
      try {
        await Promise.all(requests);
        if (current === listSequence.current) {
          setCatalogReady(true);
          return { agents: loadedAgents, skills: loadedSkills };
        }
      } catch (cause: any) {
        if (current === listSequence.current) setLoadError(errorText(cause, 'Failed to read authoring catalog'));
      } finally {
        if (current === listSequence.current) setLoading(false);
      }
    },
    [canAgentList, canSkillList, deferredKeyword, deferredOwnerUserId, showDeleted, skillOwnerType, skillStatus, skillPage, locatedSkill]
  );

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);
  useEffect(() => {
    if (!canSkillQuery) return;
    getSkillPublicationSettings()
      .then((response) => setAllowUserPublicSkills(response.data.allowUserPublicSkills))
      .catch(() => setAllowUserPublicSkills(undefined));
  }, [canSkillQuery]);

  const visibleAgentResources = immutableDocument?.assetKind === 'agent'
    && readonlyVersion
    && String(immutableDocument.assetId) === String(documentTarget?.assetId)
    ? immutableDocument.data.resources
    : agentDraft?.resources;
  const visibleSkillResources = immutableDocument?.assetKind === 'skill'
    && readonlyVersion
    && String(immutableDocument.assetId) === String(documentTarget?.assetId)
    ? immutableDocument.data.resources
    : skillDraft?.resources;

  const targetMap = useMemo(() => {
    const map = new Map<string, DocumentTarget>();
    activeAgents.forEach((agent) => {
      const system = `agent:${String(agent.id)}:system`;
      map.set(`agent:${String(agent.id)}`, entryDocumentTarget('agent', agent.id));
      map.set(system, {
        key: system,
        assetKind: 'agent',
        assetId: agent.id,
        documentKind: 'agent-system',
        path: 'SP.md'
      });
      if (visibleAgentResources && String(documentTarget?.assetId) === String(agent.id)) {
        visibleAgentResources.forEach((resource) => {
          const key = referenceDocumentKey('agent', agent.id, resource.filePath);
          map.set(key, {
            key,
            assetKind: 'agent',
            assetId: agent.id,
            documentKind: 'agent-reference',
            path: resource.filePath
          });
        });
      }
    });
    activeSkills.forEach((skill) => {
      const main = `skill:${String(skill.id)}:main`;
      const system = `skill:${String(skill.id)}:system`;
      map.set('skill:' + skill.id, { ...entryDocumentTarget('skill', skill.id), key: 'skill:' + skill.id });
      map.set('skill:' + skill.id + ':references', { ...entryDocumentTarget('skill', skill.id), key: 'skill:' + skill.id + ':references' });
      map.set(main, { key: main, assetKind: 'skill', assetId: skill.id, documentKind: 'skill-main', path: 'SKILL.md' });
      map.set(system, {
        key: system,
        assetKind: 'skill',
        assetId: skill.id,
        documentKind: 'skill-system',
        path: 'system_prompt.md'
      });
      if (visibleSkillResources && String(documentTarget?.assetId) === String(skill.id)) {
        visibleSkillResources.forEach((resource) => {
          const key = referenceDocumentKey('skill', skill.id, resource.filePath);
          map.set(key, {
            key,
            assetKind: 'skill',
            assetId: skill.id,
            documentKind: 'skill-reference',
            path: resource.filePath
          });
        });
      }
    });
    return map;
  }, [activeAgents, activeSkills, documentTarget?.assetId, visibleAgentResources, visibleSkillResources]);

  const treeData = useMemo<DataNode[]>(() => {
    const label = (name: string, code: string, status: '0' | '1') => (
      <Tooltip title={`${name} · ${code}`} placement="right">
        <span className="authoring-tree__asset-label">
          <span>{name}</span>
          <Text type="secondary">{code}</Text>
          {status === '1' && <Tag>Disabled</Tag>}
        </span>
      </Tooltip>
    );
    const groups: DataNode[] = [];
    if (canAgentList) {
      groups.push({
        key: 'agents',
        title: `Agents (${activeAgents.length})`,
        icon: <TeamOutlined />,
        selectable: false,
        children: activeAgents.map((agent) => ({
          key: `agent:${String(agent.id)}`,
          title: label(agent.name, agent.agentCode, agent.status),
          icon: <ToolOutlined />,
          selectable: true,
          children: [
            {
              key: `agent:${String(agent.id)}:system`,
              title: 'SP.md',
              icon: <FileMarkdownOutlined />,
              isLeaf: true
            },
            {
              key: `agent:${String(agent.id)}:references`,
              title: `references${visibleAgentResources && String(documentTarget?.assetId) === String(agent.id)
                ? ` (${visibleAgentResources.length})` : ''}`,
              icon: <FolderOpenOutlined />,
              selectable: false,
              children:
                visibleAgentResources && String(documentTarget?.assetId) === String(agent.id)
                  ? visibleAgentResources.map((resource) => ({
                      key: referenceDocumentKey('agent', agent.id, resource.filePath),
                      title: resource.filePath.replace(/^references\//, ''),
                      icon: <FileMarkdownOutlined />,
                      isLeaf: true
                    }))
                  : []
            }
          ]
        }))
      });
    }
    if (canSkillList) {
      groups.push({
        key: 'skills',
        title: `Skills (${activeSkills.length})`,
        icon: <FolderOpenOutlined />,
        selectable: false,
        children: activeSkills.map((skill) => ({
          key: `skill:${String(skill.id)}`,
          title: label(skill.name, skill.skillCode, skill.status),
          icon: <ToolOutlined />,
          selectable: true,
          children: [
            { key: `skill:${String(skill.id)}:main`, title: 'Instructions · SKILL.md', icon: <FileMarkdownOutlined />, isLeaf: true },
            {
              key: `skill:${String(skill.id)}:system`,
              title: 'System prompt · system_prompt.md',
              icon: <FileMarkdownOutlined />,
              isLeaf: true
            },
            {
              key: `skill:${String(skill.id)}:references`,
              title: `Reference file${visibleSkillResources && String(documentTarget?.assetId) === String(skill.id)
                ? ` (${visibleSkillResources.length})` : ''}`,
              icon: <FolderOpenOutlined />,
              selectable: true,
              children:
                visibleSkillResources && String(documentTarget?.assetId) === String(skill.id)
                  ? visibleSkillResources.map((resource) => ({
                      key: referenceDocumentKey('skill', skill.id, resource.filePath),
                      title: resource.filePath.replace(/^references\//, ''),
                      icon: <FileMarkdownOutlined />,
                      isLeaf: true
                    }))
                  : []
            }
          ]
        }))
      });
    }
    return groups.length === 1 ? groups[0].children || [] : groups;
  }, [activeAgents, activeSkills, canAgentList, canSkillList, documentTarget?.assetId, visibleAgentResources, visibleSkillResources]);

  const readTargetContent = (
    target: DocumentTarget,
    document: SkillDraftDetail | SkillVersionDetail | RuntimeAgentDraft | RuntimeAgentVersion
  ) => {
    if (target.assetKind === 'agent') {
      const agent = document as RuntimeAgentDraft | RuntimeAgentVersion;
      if (target.documentKind === 'agent-system') return agent.systemPrompt || '';
      return agent.resources.find((resource) => resource.filePath === target.path)?.content ?? '';
    }
    const skill = document as SkillDraftDetail | SkillVersionDetail;
    if (target.documentKind === 'skill-main') return skill.skillMarkdown || '';
    if (target.documentKind === 'skill-system') return skill.systemPrompt || '';
    return skill.resources.find((resource) => resource.filePath === target.path)?.content ?? '';
  };

  const findUniqueReferenceIndex = (
    resources: ReferenceResource[], filePath: string, missingMessage = `The current draft does not contain ${filePath}`
  ) => {
    const matches: number[] = [];
    resources.forEach((resource, index) => {
      if (resource.filePath === filePath) matches.push(index);
    });
    if (matches.length === 0) throw new Error(missingMessage);
    if (matches.length > 1) throw new Error(`Duplicate logical file path; cannot locate safely: ${filePath}`);
    return matches[0];
  };

  const resolveDocumentTarget = (
    target: DocumentTarget,
    resources: ReferenceResource[],
    fallbackMissingReference = false
  ): { target: DocumentTarget; missingReferencePath?: string } => {
    const isReference = target.documentKind === 'agent-reference' || target.documentKind === 'skill-reference';
    if (!isReference) return { target };
    const matches = resources.filter((resource) => resource.filePath === target.path);
    if (matches.length > 1) throw new Error(`Duplicate logical file path; cannot locate safely: ${target.path}`);
    if (matches.length === 0) {
      if (fallbackMissingReference) {
        return { target: entryDocumentTarget(target.assetKind, target.assetId), missingReferencePath: target.path };
      }
      throw new Error(`The current file package does not contain ${target.path}`);
    }
    return {
      target: {
        ...target,
        key: referenceDocumentKey(target.assetKind, target.assetId, target.path)
      }
    };
  };

  const validateReferencePaths = (resources: ReferenceResource[], label: string) => {
    const paths = new Set<string>();
    resources.forEach((resource) => {
      if (!resource.filePath || !isSafeReferencePath(resource.filePath)) {
        throw new Error(`${label} contains an invalid controlled reference file path`);
      }
      if (paths.has(resource.filePath)) {
        throw new Error(`${label} contains a duplicate logical file path: ${resource.filePath}`);
      }
      paths.add(resource.filePath);
    });
  };

  const validateSkillFiles = (document: SkillDraftDetail | SkillVersionDetail, label: string) => {
    if (typeof document.skillMarkdown !== 'string'
      || !Array.isArray(document.resources)
      || document.resources.some((resource) => !resource.filePath)) {
      throw new Error(`${label} returned no SKILL.md or controlled reference file path`);
    }
    validateReferencePaths(document.resources, label);
  };

  const validateAgentFiles = (document: RuntimeAgentDraft | RuntimeAgentVersion, label: string) => {
    if (
      typeof document.mainMarkdown !== 'string'
      || typeof document.systemPrompt !== 'string'
      || !Array.isArray(document.resources)
      || document.resources.some((resource) => !resource.filePath)
    ) {
      throw new Error(`${label} returned no Agent main file, system prompt or controlled reference file path`);
    }
    validateReferencePaths(document.resources, label);
  };

  const loadVersionHistory = async (target: DocumentTarget, reset = false) => {
    const current = ++versionsSequence.current;
    if (reset) setVersions([]);
    setVersionsLoading(true);
    setVersionsError('');
    try {
      if (target.assetKind === 'agent') {
        if (!canAgentQuery) throw new Error('No Agent detail permission');
        const rows = await allRuntimeAgentVersions(target.assetId);
        if (current === versionsSequence.current) setVersions(rows);
      } else {
        if (!canSkillQuery) throw new Error('No Skill detail permission');
        const rows = await allSkillVersions(target.assetId);
        if (current === versionsSequence.current) setVersions(rows);
      }
    } catch (cause: any) {
      if (current === versionsSequence.current)
        setVersionsError(errorText(cause, 'Failed to read immutable version list'));
    } finally {
      if (current === versionsSequence.current) setVersionsLoading(false);
    }
  };

  const commitImmutableDocument = (
    target: DocumentTarget,
    version: SkillVersionDetail | RuntimeAgentVersion
  ) => {
    let resolvedTarget: DocumentTarget;
    if (target.assetKind === 'agent') {
      const agentVersion = version as RuntimeAgentVersion;
      if (String(agentVersion.agentId) !== String(target.assetId)) {
        throw new Error('Agent version does not match the current identity');
      }
      validateAgentFiles(agentVersion, 'This Agent version');
      resolvedTarget = resolveDocumentTarget(target, agentVersion.resources).target;
      setImmutableDocument({ assetKind: 'agent', assetId: target.assetId, data: agentVersion });
    } else {
      const skillVersion = version as SkillVersionDetail;
      if (String(skillVersion.skillId) !== String(target.assetId)) {
        throw new Error('Skill version does not match the current identity');
      }
      validateSkillFiles(skillVersion, 'This version');
      resolvedTarget = resolveDocumentTarget(target, skillVersion.resources).target;
      setImmutableDocument({ assetKind: 'skill', assetId: target.assetId, data: skillVersion });
    }
    setSelectedKey(resolvedTarget.key);
    setDocumentTarget(resolvedTarget);
    setAgentDraft(undefined);
    setSkillDraft(undefined);
    setViewVersionId(String(version.id));
    setReadonlyVersion(true);
    setEditorValue(readTargetContent(resolvedTarget, version));
    setDocumentError('');
    setDirty(false);
    setValidation(undefined);
  };

  const loadImmutableDocument = async (
    target: DocumentTarget,
    versionId: string,
    publishedVersion?: SkillVersionDetail | RuntimeAgentVersion
  ) => {
    const current = ++documentSequence.current;
    const previousError = documentError;
    setDocumentLoading(true);
    setDocumentError('');
    try {
      if (target.assetKind === 'agent' && !canAgentQuery) throw new Error('No Agent detail permission');
      if (target.assetKind === 'skill' && !canSkillQuery) throw new Error('No Skill detail permission');
      const version = publishedVersion || (target.assetKind === 'agent'
        ? (await getRuntimeAgentVersion(versionId, true)).data
        : (await getSkillVersion(versionId, { force: true })).data);
      if (current !== documentSequence.current) return;
      if (String(version.id) !== versionId) throw new Error('The server returned a mismatched immutable version');
      commitImmutableDocument(target, version);
    } catch (cause: any) {
      if (current === documentSequence.current) {
        setDocumentError(previousError);
        showAuthoringError(cause, 'Failed to read version content');
      }
    } finally {
      if (current === documentSequence.current) setDocumentLoading(false);
    }
  };

  const loadDocument = async (target: DocumentTarget) => {
    const targetIssue = catalogTargetIssue(target);
    if (targetIssue) {
      message.warning(targetIssue);
      return;
    }
    const current = ++documentSequence.current;
    versionsSequence.current += 1;
    setSelectedKey(target.key);
    setDocumentTarget(target);
    setDocumentLoading(true);
    setDocumentError('');
    setVersionsError('');
    setValidation(undefined);
    setViewVersionId('draft');
    setReadonlyVersion(false);
    setImmutableDocument(undefined);
    setAgentDraft(undefined);
    setSkillDraft(undefined);
    setEditorValue('');
    setDirty(false);
    void loadVersionHistory(target, true);
    try {
      if (target.assetKind === 'agent') {
        if (!canAgentQuery) throw new Error('No Agent detail permission');
        const draftResponse = await getRuntimeAgentDraft(target.assetId, undefined, true);
        if (current !== documentSequence.current) return;
        validateAgentFiles(draftResponse.data, 'Server draft');
        const normalized = normalizedAgentDraft(draftResponse.data);
        const resolved = resolveDocumentTarget(target, normalized.resources, true);
        setAgentDraft(normalized);
        setDocumentTarget(resolved.target);
        setSelectedKey(resolved.target.key);
        setEditorValue(readTargetContent(resolved.target, normalized));
        if (resolved.missingReferencePath) {
          message.warning(`The current Agent draft does not contain ${resolved.missingReferencePath}; opened SP.md`);
        }
      } else {
        if (!canSkillQuery) throw new Error('No Skill detail permission');
        const draftResponse = await getSkillDraft(target.assetId, undefined, { force: true });
        if (current !== documentSequence.current) return;
        validateSkillFiles(draftResponse.data, 'Server draft');
        const normalized = normalizedSkillDraft(draftResponse.data);
        const resolved = resolveDocumentTarget(target, normalized.resources, true);
        setSkillDraft(normalized);
        setDocumentTarget(resolved.target);
        setSelectedKey(resolved.target.key);
        setEditorValue(readTargetContent(resolved.target, normalized));
        if (resolved.missingReferencePath) {
          message.warning(`The current Skill draft does not contain ${resolved.missingReferencePath}; opened SKILL.md`);
        }
      }
    } catch (cause: any) {
      if (current === documentSequence.current)
        setDocumentError(`${errorText(cause, 'Draft content not ready')}. You can still view and switch to valid immutable versions from the version dropdown.`);
    } finally {
      if (current === documentSequence.current) setDocumentLoading(false);
    }
  };

  const requestSelect = (target: DocumentTarget) => {
    if (savingRef.current) {
      message.warning('Draft is saving; please wait');
      return;
    }
    if (publishingRef.current) {
      message.warning('Draft is publishing; please wait');
      return;
    }
    const targetIssue = catalogTargetIssue(target);
    if (targetIssue) {
      message.warning(targetIssue);
      return;
    }
    if (target.key === documentTarget?.key) return;
    const sameAsset = documentTarget?.assetKind === target.assetKind
      && String(documentTarget.assetId) === String(target.assetId);
    const workingDocument = target.assetKind === 'agent' ? agentDraft : skillDraft;
    const workingDocumentId = target.assetKind === 'agent'
      ? (workingDocument as RuntimeAgentDraft | undefined)?.agentId
      : (workingDocument as SkillDraftDetail | undefined)?.skillId;
    if (sameAsset && viewVersionId === 'draft' && !readonlyVersion
      && workingDocument && String(workingDocumentId) === String(target.assetId)) {
      documentSequence.current += 1;
      setDocumentLoading(false);
      setDocumentError('');
      setSelectedKey(target.key);
      setDocumentTarget(target);
      setEditorValue(readTargetContent(target, workingDocument));
      return;
    }
    if (sameAsset && readonlyVersion && immutableDocument
      && immutableDocument.assetKind === target.assetKind
      && String(immutableDocument.assetId) === String(target.assetId)
      && String(immutableDocument.data.id) === viewVersionId) {
      documentSequence.current += 1;
      setDocumentLoading(false);
      setDocumentError('');
      setSelectedKey(target.key);
      setDocumentTarget(target);
      setEditorValue(readTargetContent(target, immutableDocument.data));
      return;
    }
    if (!dirty) {
      void loadDocument(target);
      return;
    }
    Modal.confirm({
      title: 'Discard unsaved changes?',
      content: 'Switching to another Agent or Skill loses changes in the current working draft.',
      okText: 'Discard and switch',
      cancelText: 'Keep editing',
      onOk: () => void loadDocument(target)
    });
  };

  const requestSelectRef = useRef(requestSelect);
  requestSelectRef.current = requestSelect;
  useEffect(() => {
    if (!locatedSkill || !initialSkillId || initialSelection.current === initialSkillId || !catalogReady || loading || loadError) return;
    const target = targetMap.get('skill:' + initialSkillId);
    if (!target || !canSkillList || !canSkillQuery) return;
    setExpanded(keys => [...new Set([...keys, 'skill:' + initialSkillId])]);
    initialSelection.current = initialSkillId;
    requestSelectRef.current(target);
  }, [locatedSkill, initialSkillId, catalogReady, loading, loadError, targetMap, canSkillList, canSkillQuery]);

  const openSkillPackage = () => {
    if (!requireAssetContext('Open full Skill configuration') || !selectedSkill) return;
    if (!dirty) {
      setPackageSkill(selectedSkill);
      return;
    }
    Modal.confirm({
      title: 'Discard unsaved changes?',
      content: 'After saving the full Skill configuration the draft is reloaded, and changes in the current working document are lost.',
      okText: 'Discard and continue',
      cancelText: 'Keep editing',
      onOk: () => setPackageSkill(selectedSkill)
    });
  };

  const applyEditorValue = (value: string) => {
    if (!documentTarget) return;
    const canEditTarget = documentTarget.assetKind === 'agent' ? canAgentEdit : canSkillEdit;
    if (savingRef.current || publishingRef.current || readonlyVersion || !assetContextReady
      || documentLoading || !!documentError || !canEditTarget) return;
    const acceptValue = () => {
      setEditorValue(value);
      setDirty(true);
      setValidation(undefined);
    };
    if (documentTarget.assetKind === 'agent') {
      if (!agentDraft || String(agentDraft.agentId) !== String(documentTarget.assetId)) return;
      if (documentTarget.documentKind === 'agent-reference') {
        try {
          const index = findUniqueReferenceIndex(agentDraft.resources, documentTarget.path);
          const resources = [...agentDraft.resources];
          resources[index] = { ...resources[index], content: value };
          setAgentDraft({ ...agentDraft, resources });
          acceptValue();
        } catch (cause: any) {
          setDocumentError(errorText(cause, 'The current reference file cannot be located safely'));
        }
        return;
      }
      setAgentDraft((current) => {
        if (!current || String(current.agentId) !== String(documentTarget.assetId)) return current;
        if (documentTarget.documentKind === 'agent-system') {
          return { ...current, mainMarkdown: value, systemPrompt: value, instruction: value };
        }
        return current;
      });
      acceptValue();
      return;
    }
    if (!skillDraft || String(skillDraft.skillId) !== String(documentTarget.assetId)) return;
    if (documentTarget.documentKind === 'skill-reference') {
      try {
        const index = findUniqueReferenceIndex(skillDraft.resources, documentTarget.path);
        const resources = [...skillDraft.resources];
        resources[index] = { ...resources[index], content: value };
        setSkillDraft({ ...skillDraft, resources });
        acceptValue();
      } catch (cause: any) {
        setDocumentError(errorText(cause, 'The current reference file cannot be located safely'));
      }
      return;
    }
    setSkillDraft((current) => {
      if (!current || String(current.skillId) !== String(documentTarget.assetId)) return current;
      if (documentTarget.documentKind === 'skill-main') return { ...current, skillMarkdown: value };
      if (documentTarget.documentKind === 'skill-system') return { ...current, systemPrompt: value };
      return current;
    });
    acceptValue();
  };

  const saveDraft = async () => {
    if (savingRef.current) return;
    if (!requireAssetContext('Save draft')) return;
    savingRef.current = true;
    setSaving(true);
    try {
      if (documentTarget?.assetKind === 'agent' && agentDraft) {
        const response = await saveRuntimeAgentDraft({
          ...agentPayload(agentDraft),
          draftId: agentDraft.draftId,
          draftDigest: agentDraft.draftDigest
        });
        validateAgentFiles(response.data, 'Server save result');
        const normalized = normalizedAgentDraft(response.data);
        const resolved = resolveDocumentTarget(documentTarget, normalized.resources, true);
        setAgentDraft(normalized);
        setDocumentTarget(resolved.target);
        setSelectedKey(resolved.target.key);
        setEditorValue(readTargetContent(resolved.target, normalized));
        if (resolved.missingReferencePath) {
          message.warning(`The saved Agent draft does not contain ${resolved.missingReferencePath}; opened SP.md`);
        }
      } else if (documentTarget?.assetKind === 'skill' && skillDraft) {
        const response = await saveSkillDraft({
          ...skillPayload(skillDraft),
          draftId: skillDraft.draftId,
          draftDigest: skillDraft.draftDigest
        });
        validateSkillFiles(response.data, 'Server save result');
        const normalized = normalizedSkillDraft(response.data);
        const resolved = resolveDocumentTarget(documentTarget, normalized.resources, true);
        setSkillDraft(normalized);
        setDocumentTarget(resolved.target);
        setSelectedKey(resolved.target.key);
        setEditorValue(readTargetContent(resolved.target, normalized));
        if (resolved.missingReferencePath) {
          message.warning(`The saved Skill draft does not contain ${resolved.missingReferencePath}; opened SKILL.md`);
        }
      } else throw new Error('No draft to save');
      setDirty(false);
      setValidation(undefined);
      message.success('Draft saved');
    } catch (cause: any) {
      showAuthoringError(cause, 'Failed to save draft');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const convertAgentToFollowupVersion = async () => {
    if (savingRef.current || publishingRef.current) return;
    if (!requireAssetContext('Convert next-version draft')) return;
    const target = documentTarget;
    const currentDraft = agentDraft;
    if (target?.assetKind !== 'agent' || readonlyVersion || !canAgentEdit
      || !currentDraft?.packageVersionCode) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const response = await saveRuntimeAgentDraft({
        ...agentPayload(currentDraft),
        packageVersionCode: null,
        draftId: currentDraft.draftId,
        draftDigest: currentDraft.draftDigest
      });
      validateAgentFiles(response.data, 'Server conversion result');
      if (response.data.packageVersionCode || !response.data.draftDigest
        || response.data.draftDigest === currentDraft.draftDigest) {
        throw new Error('The server returned no new draft digest with the version lock removed. Refresh and retry');
      }
      const latest = referenceContextRef.current;
      if (!latest.assetContextReady || latest.readonlyVersion || !latest.canAgentEdit
        || latest.agentDraft !== currentDraft || latest.documentTarget?.assetKind !== 'agent'
        || String(latest.documentTarget.assetId) !== String(target.assetId)) {
        message.warning('Next-version draft saved; page context changed, reopen this Agent');
        return;
      }
      const normalized = normalizedAgentDraft(response.data);
      const resolved = resolveDocumentTarget(target, normalized.resources, true);
      setAgentDraft(normalized);
      setDocumentTarget(resolved.target);
      setSelectedKey(resolved.target.key);
      setEditorValue(readTargetContent(resolved.target, normalized));
      setDirty(false);
      setValidation(undefined);
      setPublishOpen(false);
      publishForm.resetFields();
      if (resolved.missingReferencePath) {
        message.warning(`The converted Agent draft does not contain ${resolved.missingReferencePath}; opened SP.md`);
      }
      message.success('Converted to a next-version draft; enter the next version number and validate again');
    } catch (cause: any) {
      showAuthoringError(cause, 'Failed to convert to next-version draft');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const requestConvertAgentToFollowupVersion = () => {
    if (!agentDraft?.packageVersionCode) return;
    Modal.confirm({
      title: 'Convert to next-version draft?',
      content: `The current draft is pinned to built-in package version ${agentDraft.packageVersionCode}. Conversion saves all current configuration and reference files with a digest concurrency check and unpins the version; released history versions do not change. After converting, enter the next version number and validate again.`,
      okText: 'Save and convert',
      cancelText: 'Cancel',
      onOk: () => convertAgentToFollowupVersion()
    });
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's'
        && dirty && !readonlyVersion && !editorUnavailable) {
        event.preventDefault();
        void saveDraft();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const validateDraft = async () => {
    if (!requireAssetContext('Validate draft')) return;
    const target = documentTarget;
    const draft = target?.assetKind === 'agent' ? agentDraft : skillDraft;
    const isCurrent = () => {
      const latest = referenceContextRef.current;
      return target && draft && latest.assetContextReady && !latest.readonlyVersion
        && latest.documentTarget?.assetKind === target.assetKind
        && String(latest.documentTarget.assetId) === String(target.assetId)
        && (target.assetKind === 'agent' ? latest.agentDraft === draft && latest.canAgentEdit
          : latest.skillDraft === draft && latest.canSkillEdit);
    };
    setValidating(true);
    try {
      const result = target?.assetKind === 'agent' && draft
        ? (await validateRuntimeAgentDraft(agentPayload(draft as RuntimeAgentDraft))).data
        : target?.assetKind === 'skill' && draft
          ? (await validateSkillDraft(skillPayload(draft as SkillDraftDetail), { force: true })).data
          : undefined;
      if (!result) throw new Error('No draft to validate');
      if (isCurrent()) setValidation(result);
    } catch (cause: any) {
      if (isCurrent()) showAuthoringError(cause, 'Draft validation failed');
    } finally {
      setValidating(false);
    }
  };

  const changeVersion = async (value: string) => {
    if (!documentTarget) return;
    if (!requireAssetContext('Switch version')) return;
    if (value === 'draft') {
      await loadDocument(documentTarget);
      return;
    }
    await loadImmutableDocument(documentTarget, value);
  };

  const requestVersionChange = (value: string) => {
    if (savingRef.current) {
      message.warning('Draft is saving; please wait');
      return;
    }
    if (publishingRef.current) {
      message.warning('Draft is publishing; please wait');
      return;
    }
    if (value === viewVersionId) return;
    if (!dirty) {
      void changeVersion(value);
      return;
    }
    Modal.confirm({
      title: 'Discard unsaved changes?',
      content: 'Switching draft or history version loses changes in the current working document.',
      okText: 'Discard and switch',
      cancelText: 'Keep editing',
      onOk: () => void changeVersion(value)
    });
  };

  const publish = async () => {
    if (publishingRef.current) return;
    if (!requireAssetContext('Publish draft')) return;
    publishingRef.current = true;
    setPublishing(true);
    const target = documentTarget;
    const targetSequence = documentSequence.current;
    try {
      const { versionCode } = await publishForm.validateFields();
      let publishedVersion: SkillVersionDetail | RuntimeAgentVersion;
      if (documentTarget?.assetKind === 'agent' && agentDraft?.draftId && agentDraft.draftDigest) {
        publishedVersion = (await publishRuntimeAgentDraft(
          agentDraft.draftId, agentDraft.draftDigest, versionCode
        )).data;
      } else if (documentTarget?.assetKind === 'skill' && skillDraft?.draftId && skillDraft.draftDigest) {
        publishedVersion = (await publishSkillDraft(
          skillDraft.draftId, skillDraft.draftDigest, versionCode
        )).data;
      } else throw new Error('Save the draft first');
      message.success('Immutable version published; you still need to switch and enable it explicitly');
      setPublishOpen(false);
      publishForm.resetFields();
      if (target && targetSequence === documentSequence.current) {
        void loadVersionHistory(target);
        await loadImmutableDocument(target, String(publishedVersion.id), publishedVersion);
      }
    } catch (cause: any) {
      if (!cause?.errorFields) {
        const text = errorText(cause, 'Publish failed');
        publishForm.setFields([{ name: 'versionCode', errors: [text] }]);
        showAuthoringError(cause, 'Publish failed');
      }
    } finally {
      publishingRef.current = false;
      setPublishing(false);
    }
  };

  const activateViewedVersion = async () => {
    if (!documentTarget || viewVersionId === 'draft') return;
    if (!requireAssetContext('Switch current version')) return;
    const target = documentTarget;
    const targetSequence = documentSequence.current;
    try {
      if (documentTarget.assetKind === 'agent') {
        if (!selectedAgent || String(selectedAgent.id) !== String(documentTarget.assetId)) {
          throw new Error('Current Agent identity does not match the viewed version');
        }
        await activateRuntimeAgentVersion(selectedAgent.id, viewVersionId, selectedAgent.currentVersionId);
      } else {
        if (!selectedSkill || String(selectedSkill.id) !== String(documentTarget.assetId)) {
          throw new Error('Current Skill identity does not match the viewed version');
        }
        await activateSkillVersion(selectedSkill.id, viewVersionId, selectedSkill.currentVersionId ?? null);
      }
      message.success('Current execution version switched');
      await loadCatalog(true);
      if (targetSequence === documentSequence.current) await loadVersionHistory(target);
    } catch (cause: any) {
      showAuthoringError(cause, 'Failed to switch version');
    }
  };

  const toggleAssetStatus = async () => {
    if (!documentTarget || !requireAssetContext('Update enabled status')) return;
    const agent = selectedAgent;
    const skill = selectedSkill;
    try {
      if (documentTarget.assetKind === 'agent' && agent
        && String(agent.id) === String(documentTarget.assetId)) {
        await setRuntimeAgentStatus(agent.id, agent.status === '0' ? '1' : '0');
      } else if (documentTarget.assetKind === 'skill' && skill
        && String(skill.id) === String(documentTarget.assetId)) {
        await updateSkillStatus(skill.id, skill.status === '0' ? '1' : '0');
      } else throw new Error('Current identity does not match the opened content');
      message.success((agent || skill)?.status === '0' ? 'Disabled' : 'Enabled');
      await loadCatalog(true);
    } catch (cause: any) {
      showAuthoringError(cause, 'Failed to update status');
    }
  };

  const openCreate = (kind: AssetKind) => {
    setCreateKind(kind);
    createForm.resetFields();
    createForm.setFieldsValue(
      kind === 'agent' ? { visibility: 'PRIVATE' } : { visibility: 'PRIVATE', invocationScope: 'ENTRYPOINT' }
    );
  };

  const createAsset = async () => {
    setCreating(true);
    try {
      const values = await createForm.validateFields();
      if (createKind === 'agent')
        await createRuntimeAgent({
          agentCode: values.code,
          name: values.name,
          description: values.description,
          visibility: values.visibility
        });
      else
        await createSkill({
          skillCode: values.code,
          name: values.name,
          description: values.description,
          visibility: 'PRIVATE',
          invocationScope: values.invocationScope
        });
      message.success(`${createKind === 'agent' ? 'Agent' : 'Skill'} created and kept disabled`);
      setCreateKind(undefined);
      await loadCatalog(true);
    } catch (cause: any) {
      if (!cause?.errorFields) showAuthoringError(cause, 'Creation failed');
    } finally {
      setCreating(false);
    }
  };

  const identityBusy = identitySaving || identityCoverUploading || identitySyncing;

  const setIdentityFields = (agent?: RuntimeAgentSummary, skill?: AdminSkillSummary) => {
    if (agent) {
      identityForm.setFieldsValue({
        name: agent.name,
        description: agent.description,
        iconUrl: agent.iconUrl,
        visibility: agent.visibility
      });
    } else if (skill) {
      identityForm.setFieldsValue({
        name: skill.name,
        description: skill.description,
        capabilityDescription: skill.capabilityDescription,
        iconUrl: skill.iconUrl,
        visibility: skill.visibility,
        invocationScope: skill.invocationScope,
        cacheToDisk: skill.cacheToDisk
      });
    }
  };

  const openIdentity = () => {
    if (!requireAssetContext('Edit identity info') || (!selectedAgent && !selectedSkill)) return;
    identitySavingRef.current = false;
    identityCoverUploadingRef.current = false;
    identitySyncingRef.current = false;
    setIdentityCoverUploading(false);
    setIdentitySyncing(false);
    setIdentityFields(selectedAgent, selectedSkill);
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
    if (identitySavingRef.current) return;
    if (identityCoverUploadingRef.current || identitySyncingRef.current) {
      message.warning('Cover is uploading or syncing; save identity info later');
      return;
    }
    const agent = selectedAgent;
    const skill = selectedSkill;
    if (!requireAssetContext('Save identity info') || (!agent && !skill)) return;
    identitySavingRef.current = true;
    setIdentitySaving(true);
    try {
      const values = await identityForm.validateFields();
      if (agent) {
        await editRuntimeAgentIdentity({
          id: agent.id,
          name: values.name,
          description: values.description,
          iconUrl: values.iconUrl,
          visibility: values.visibility
        });
      } else if (skill) {
        await editSkillIdentity({
          id: skill.id,
          name: values.name,
          description: values.description,
          capabilityDescription: values.capabilityDescription,
          iconUrl: values.iconUrl,
          visibility: values.visibility,
          invocationScope: values.invocationScope,
          cacheToDisk: skill.ownerType === 'PLATFORM'
            ? values.cacheToDisk : false,
          status: skill.status
        });
      }
      const catalog = await loadCatalog(true);
      const authoritativeAgent = agent && catalog?.agents?.find((item) => String(item.id) === String(agent.id));
      const authoritativeSkill = skill && catalog?.skills?.find((item) => String(item.id) === String(skill.id));
      setIdentityFields(authoritativeAgent, authoritativeSkill);
      setIdentityOpen(false);
      message.success('Identity info saved');
    } catch (cause: any) {
      if (!cause?.errorFields) showAuthoringError(cause, 'Failed to save identity');
    } finally {
      identitySavingRef.current = false;
      setIdentitySaving(false);
    }
  };

  const openReferenceEditor = () => {
    if (!requireAssetContext('Edit reference file')) return;
    if (!documentTarget
      || (documentTarget.documentKind !== 'agent-reference'
        && documentTarget.documentKind !== 'skill-reference')) return;
    const resources = documentTarget.assetKind === 'agent' ? agentDraft?.resources : skillDraft?.resources;
    if (!resources) return;
    try {
      const index = findUniqueReferenceIndex(resources, documentTarget.path);
      const resource = resources[index];
      referenceDialogSequence.current += 1;
      setReferenceEditingPath(documentTarget.path);
      referenceForm.setFieldsValue({ resourceKey: resource.resourceKey, filePath: resource.filePath });
      setReferenceOpen(true);
    } catch (cause: any) {
      showAuthoringError(cause, 'The current reference file cannot be located safely');
    }
  };

  const saveReference = async () => {
    if (savingRef.current || publishingRef.current || readonlyVersion || documentLoading || documentError) return;
    if (!requireAssetContext('Save reference file')) return;
    const editingAgent = Boolean(documentTarget?.assetKind === 'agent' && selectedAgent && agentDraft
      && String(documentTarget.assetId) === String(agentDraft.agentId));
    const editingSkill = Boolean(documentTarget?.assetKind === 'skill' && selectedSkill && skillDraft
      && String(documentTarget.assetId) === String(skillDraft.skillId));
    if (!editingAgent && !editingSkill) return;
    const targetSequence = documentSequence.current;
    const dialogSequence = referenceDialogSequence.current;
    const workingDraft = editingAgent ? agentDraft! : skillDraft!;
    try {
      const values = await referenceForm.validateFields();
      const latest = referenceContextRef.current;
      if (targetSequence !== documentSequence.current || dialogSequence !== referenceDialogSequence.current
        || !latest.assetContextReady || latest.readonlyVersion
        || savingRef.current || publishingRef.current
        || (editingAgent ? !latest.canAgentEdit || latest.agentDraft !== workingDraft
          : !latest.canSkillEdit || latest.skillDraft !== workingDraft)) {
        referenceForm.setFields([{ name: 'filePath', errors: ['The draft or permissions changed. Reopen the reference file'] }]);
        return;
      }
      const currentResources = editingAgent ? agentDraft!.resources : skillDraft!.resources;
      validateReferencePaths(currentResources, 'Current draft');
      const editingIndex = referenceEditingPath == null
        ? undefined
        : findUniqueReferenceIndex(currentResources, referenceEditingPath);
      const duplicateKey = currentResources.some(
        (resource, index) => index !== editingIndex && resource.resourceKey === values.resourceKey
      );
      const duplicatePath = currentResources.some(
        (resource, index) => index !== editingIndex && resource.filePath === values.filePath
      );
      if (duplicateKey || duplicatePath) {
        if (duplicateKey) referenceForm.setFields([{ name: 'resourceKey', errors: ['Resource key already exists'] }]);
        if (duplicatePath) referenceForm.setFields([{ name: 'filePath', errors: ['Logical file path already exists'] }]);
        return;
      }
      const previous = editingIndex == null ? undefined : currentResources[editingIndex];
      const common = {
        ...previous,
        resourceKey: values.resourceKey,
        filePath: values.filePath,
        mimeType: previous?.mimeType || (values.filePath.endsWith('.txt') ? 'text/plain' : 'text/markdown'),
        content: previous?.content ?? '',
        routeJson: previous?.routeJson ?? '{}'
      };
      const assetKind = editingAgent ? 'agent' : 'skill';
      const documents = previous && previous.filePath !== common.filePath
        ? renamePackageDocument(packageDocuments(assetKind, workingDraft), previous.filePath, common.filePath)
        : packageDocuments(assetKind, workingDraft);
      let nextDocument: RuntimeAgentDraft | SkillDraftDetail;
      if (editingAgent) {
        const next = common as RuntimeAgentPackageResource;
        const resources = [...agentDraft!.resources];
        if (editingIndex == null) resources.push(next);
        else resources[editingIndex] = next;
        nextDocument = rewrittenDraft('agent', { ...agentDraft!, resources }, documents);
        setAgentDraft(nextDocument);
      } else {
        const next = { ...common, resourceType: (previous as any)?.resourceType || 'REFERENCE' };
        const resources = [...skillDraft!.resources];
        if (editingIndex == null) resources.push(next);
        else resources[editingIndex] = next;
        nextDocument = rewrittenDraft('skill', { ...skillDraft!, resources }, documents);
        setSkillDraft(nextDocument);
      }
      setReferenceOpen(false);
      referenceDialogSequence.current += 1;
      setReferenceEditingPath(undefined);
      setDirty(true);
      setValidation(undefined);
      setReferenceBlockers([]);
      referenceForm.resetFields();
      const assetId = documentTarget!.assetId;
      const target: DocumentTarget = {
        key: referenceDocumentKey(assetKind, assetId, common.filePath),
        assetKind,
        assetId,
        documentKind: editingAgent ? 'agent-reference' : 'skill-reference',
        path: common.filePath
      };
      documentSequence.current += 1;
      setDocumentTarget(target);
      setSelectedKey(target.key);
      setEditorValue(readTargetContent(target, nextDocument));
    } catch (cause: any) {
      if (!cause?.errorFields) referenceForm.setFields([{ name: 'filePath', errors: [errorText(cause, 'Failed to save reference file')] }]);
    }
  };

  const deleteReference = (confirmed = false) => {
    if (savingRef.current || publishingRef.current || readonlyVersion || documentLoading || documentError) return;
    if (!requireAssetContext('Delete reference file')) return;
    if (!documentTarget
      || (documentTarget.documentKind !== 'agent-reference'
        && documentTarget.documentKind !== 'skill-reference')) return;
    const isAgent = documentTarget.assetKind === 'agent';
    if (isAgent ? !canAgentEdit : !canSkillEdit) return;
    const draft = isAgent ? agentDraft : skillDraft;
    if (!draft) return;
    try {
      findUniqueReferenceIndex(draft.resources, documentTarget.path);
      const blockers = collectPackageDocumentReferences(packageDocuments(documentTarget.assetKind, draft))
        .filter((reference) => reference.sourcePath !== documentTarget.path
          && (reference.invalidReason || reference.targetPath === documentTarget.path));
      setReferenceBlockers(blockers);
      if (blockers.length) return;
      if (!confirmed) {
        const expectedTarget = documentTarget;
        const expectedSequence = documentSequence.current;
        Modal.confirm({
          title: 'Delete this reference file from the current draft?',
          content: documentTarget.path,
          okText: 'Delete file',
          okButtonProps: { danger: true },
          cancelText: 'Cancel',
          onOk: () => {
            const latest = referenceContextRef.current;
            if (documentSequence.current !== expectedSequence || latest.documentTarget !== expectedTarget
              || (isAgent ? latest.agentDraft : latest.skillDraft) !== draft
              || !latest.assetContextReady || latest.readonlyVersion
              || savingRef.current || publishingRef.current
              || (isAgent ? !latest.canAgentEdit : !latest.canSkillEdit)) {
              message.warning('The draft or permissions changed. Confirm deletion again');
              return;
            }
            deleteReference(true);
          }
        });
        return;
      }
      if (isAgent) {
        const agent = draft as RuntimeAgentDraft;
        const index = findUniqueReferenceIndex(agent.resources, documentTarget.path);
        setAgentDraft({
          ...agent,
          resources: agent.resources.filter((_, resourceIndex) => resourceIndex !== index)
        });
      } else {
        const skill = draft as SkillDraftDetail;
        const index = findUniqueReferenceIndex(skill.resources, documentTarget.path);
        setSkillDraft({
          ...skill,
          resources: skill.resources.filter((_, resourceIndex) => resourceIndex !== index)
        });
      }
    } catch (cause: any) {
      showAuthoringError(cause, 'The current reference file cannot be located safely');
      return;
    }
    setDirty(true);
    setValidation(undefined);
    const target = entryDocumentTarget(
      isAgent ? 'agent' : 'skill',
      isAgent ? (draft as RuntimeAgentDraft).agentId : (draft as SkillDraftDetail).skillId
    );
    documentSequence.current += 1;
    setDocumentTarget(target);
    setSelectedKey(target.key);
    setEditorValue(readTargetContent(target, draft));
  };

  const deleteSkill = async () => {
    if (!requireAssetContext('Delete Skill') || !selectedSkill) return;
    if (dirty) {
      message.warning('Save or copy unsaved content before deleting the Skill');
      return;
    }
    try {
      await removeSkill(selectedSkill.id);
      message.success('Skill soft-deleted');
      setSelectedKey(undefined);
      setDocumentTarget(undefined);
      await loadCatalog(true);
    } catch (cause: any) {
      if (!showReferenceConflict(cause, 'Skill still has active references')) showAuthoringError(cause, 'Delete failed');
    }
  };

  const deleteAgent = async () => {
    if (!requireAssetContext('Delete Agent') || !selectedAgent) return;
    if (dirty) {
      message.warning('Save or copy unsaved content before deleting the Agent');
      return;
    }
    try {
      await removeRuntimeAgent(selectedAgent.id);
      message.success('Agent soft-deleted');
      setSelectedKey(undefined);
      setDocumentTarget(undefined);
      await loadCatalog(true);
    } catch (cause: any) {
      showAuthoringError(cause, 'Delete failed');
    }
  };

  const restoreDeletedIdentity = async (kind: AssetKind, id: RuntimeId | SkillId) => {
    const key = `${kind}:${String(id)}`;
    setRestoringKey(key);
    try {
      if (kind === 'agent') await restoreRuntimeAgent(id);
      else await restoreSkill(id);
      message.success(`${kind === 'agent' ? 'Agent' : 'Skill'} restored and kept disabled`);
      await loadCatalog(true);
    } catch (cause: any) {
      showAuthoringError(cause, 'Restore failed');
    } finally {
      setRestoringKey('');
    }
  };

  const moderateSkill = async () => {
    if (!requireAssetContext('Take down Skill') || !selectedSkill) return;
    try {
      const { reason } = await moderationForm.validateFields();
      await unpublishUserSkill(selectedSkill.id, reason.trim());
      setModerationOpen(false);
      moderationForm.resetFields();
      message.success('User Skill made private and reason recorded');
      await loadCatalog(true);
    } catch (cause: any) {
      if (!cause?.errorFields) showAuthoringError(cause, 'Takedown failed');
    }
  };

  const changePublicationSetting = async (checked: boolean) => {
    setSettingsSaving(true);
    try {
      await saveSkillPublicationSettings({ allowUserPublicSkills: checked });
      setAllowUserPublicSkills(checked);
      message.success('User public Skill policy saved');
    } catch (cause: any) {
      showAuthoringError(cause, 'Failed to save policy');
    } finally {
      setSettingsSaving(false);
    }
  };

  const closeAdvanced = () => {
    advancedSequence.current += 1;
    advancedTargetId.current = undefined;
    setAdvancedCatalog(undefined);
    setAdvancedError('');
    setAdvancedLoading(false);
    setAdvancedOpen(false);
  };

  const loadAdvancedCatalog = async (targetId: RuntimeId) => {
    const sequence = ++advancedSequence.current;
    advancedTargetId.current = targetId;
    setAdvancedCatalog(undefined);
    setAdvancedLoading(true);
    setAdvancedError('');
    try {
      const [modelsResponse, skillsResponse, toolsResponse] = await Promise.all([
        listRuntimeAgentModels(),
        listRuntimeAgentSkills(),
        listRuntimeAgentTools()
      ]);
      if (sequence !== advancedSequence.current || String(advancedTargetId.current) !== String(targetId)) return;
      if (!Array.isArray(modelsResponse.data)
        || !Array.isArray(skillsResponse.data)
        || !Array.isArray(toolsResponse.data)) {
        throw new Error('Invalid model, Skill or Tool catalog response format');
      }
      const modelCodes = new Set<string>();
      modelsResponse.data.forEach((item) => {
        if (modelCodes.has(item.modelCode)) throw new Error(`Model catalog contains duplicate codes: ${item.modelCode}`);
        modelCodes.add(item.modelCode);
      });
      const emptyBindingResolution = resolveRuntimeAgentBindings([], [], skillsResponse.data, toolsResponse.data);
      if (emptyBindingResolution.duplicateCatalogSkillVersionIds.length > 0
        || emptyBindingResolution.duplicateCatalogToolCodes.length > 0
        || emptyBindingResolution.invalidCatalogSkillEntries > 0
        || emptyBindingResolution.invalidCatalogToolEntries > 0) {
        throw new Error('Skill or Tool catalog contains duplicate or empty IDs / codes');
      }
      setAdvancedCatalog({
        targetId,
        sequence,
        models: modelsResponse.data,
        skills: skillsResponse.data,
        tools: toolsResponse.data
      });
    } catch (cause: any) {
      if (sequence === advancedSequence.current && String(advancedTargetId.current) === String(targetId)) {
        setAdvancedCatalog(undefined);
        setAdvancedError(errorText(cause, 'Model, Skill or Tool catalog not ready'));
      }
    } finally {
      if (sequence === advancedSequence.current && String(advancedTargetId.current) === String(targetId)) {
        setAdvancedLoading(false);
      }
    }
  };

  const openAdvanced = () => {
    if (savingRef.current || !requireAssetContext('Edit Agent advanced configuration') || !agentDraft || !selectedAgent) return;
    const targetId = selectedAgent.id;
    setAdvancedOpen(true);
    agentAdvancedForm.setFieldsValue({
      ...agentDraft,
      responsePolicy: normalizeRuntimeAgentResponsePolicy(agentDraft.responsePolicy, agentDraft.protocolVersion),
      selectedSkillVersionIds: (agentDraft.skillBindings || []).map((item) => String(item.skillVersionId)),
      selectedToolCodes: (agentDraft.toolBindings || []).map((item) => item.toolCode)
    });
    void loadAdvancedCatalog(targetId);
  };

  const retryAdvancedCatalog = () => {
    if (!requireAssetContext('Retry advanced config catalog') || !selectedAgent || documentTarget?.assetKind !== 'agent'
      || String(selectedAgent.id) !== String(documentTarget.assetId)) return;
    void loadAdvancedCatalog(selectedAgent.id);
  };

  const applyAdvanced = async () => {
    if (savingRef.current) return;
    if (!requireAssetContext('Apply Agent advanced configuration')) return;
    if (!agentDraft || !selectedAgent
      || String(advancedTargetId.current) !== String(selectedAgent.id)) return;
    const catalog = advancedCatalog;
    if (!advancedCatalogReady || !catalog) {
      message.warning(advancedError || 'Finish reading the Agent’s model, Skill and Tool catalogs first');
      return;
    }
    try {
      const values = await agentAdvancedForm.validateFields();
      if (catalog.sequence !== advancedSequence.current
        || String(catalog.targetId) !== String(advancedTargetId.current)
        || String(catalog.targetId) !== String(selectedAgent.id)
        || documentTarget?.assetKind !== 'agent'
        || String(catalog.targetId) !== String(documentTarget.assetId)) {
        message.warning('Advanced config catalog is stale. Reopen or retry the catalog');
        return;
      }
      if (!values.selectableModelCodes.includes(values.defaultModelCode)) throw new Error('Default model must be among the allowed models');
      const { selectedSkillVersionIds, selectedToolCodes, ...draftValues } = values;
      const bindingResolution = resolveRuntimeAgentBindings(
        selectedSkillVersionIds || [],
        selectedToolCodes || [],
        catalog.skills,
        catalog.tools
      );
      if (!bindingResolution.complete) {
        message.warning('Explicitly remove all unavailable historical bindings in the selectors first');
        return;
      }
      setAgentDraft({
        ...agentDraft,
        ...draftValues,
        responsePolicy: normalizeRuntimeAgentResponsePolicy({
          ...agentDraft.responsePolicy,
          ...values.responsePolicy
        }, values.protocolVersion),
        skillBindings: bindingResolution.skillBindings,
        toolBindings: bindingResolution.toolBindings
      });
      closeAdvanced();
      setDirty(true);
      setValidation(undefined);
    } catch (cause: any) {
      if (!cause?.errorFields) showAuthoringError(cause, 'Invalid advanced configuration');
    }
  };

  useEffect(() => {
    if (!advancedOpen || advancedTargetId.current == null) return;
    const targetMatches = documentTarget?.assetKind === 'agent'
      && String(documentTarget.assetId) === String(advancedTargetId.current)
      && String(selectedAgent?.id) === String(advancedTargetId.current)
      && String(agentDraft?.agentId) === String(advancedTargetId.current);
    if (targetMatches && assetContextReady) return;
    advancedSequence.current += 1;
    advancedTargetId.current = undefined;
    setAdvancedCatalog(undefined);
    setAdvancedLoading(false);
    setAdvancedError(assetContextIssue || 'The current Agent changed. Close advanced config and reopen');
  }, [
    advancedOpen,
    agentDraft?.agentId,
    assetContextIssue,
    assetContextReady,
    documentTarget?.assetId,
    documentTarget?.assetKind,
    selectedAgent?.id
  ]);

  const canEditCurrent = assetContextReady
    && (selectedAgent ? canAgentEdit : selectedSkill ? canSkillEdit : false);
  const editorUnavailable = saving || publishing || documentLoading || !!documentError
    || !assetContextReady
    || !(documentTarget?.assetKind === 'agent' ? canAgentEdit : canSkillEdit);
  const referenceEditable = !editorUnavailable && !readonlyVersion;
  const overview = !!selectedSkill && documentTarget?.key === 'skill:' + selectedSkill.id;
  const referenceFolder = !!selectedSkill && documentTarget?.key === 'skill:' + selectedSkill.id + ':references';
  const currentVersionId = selectedAgent?.currentVersionId ?? selectedSkill?.currentVersionId;
  const currentDraftDigest = documentTarget?.assetKind === 'agent' ? agentDraft?.draftDigest : skillDraft?.draftDigest;
  const publishReady = !dirty && !!validation?.valid && !!validation.draftDigest
    && validation.draftDigest === currentDraftDigest;
  const displayedVersions = [...versions];
  if (immutableDocument
    && String(immutableDocument.assetId) === String(documentTarget?.assetId)
    && !displayedVersions.some((version) => String(version.id) === String(immutableDocument.data.id))) {
    displayedVersions.unshift(immutableDocument.data);
  }
  const versionOptions = [
    { value: 'draft', label: 'Draft (editable)' },
    ...displayedVersions.map((version) => ({
      value: String(version.id),
      label: `${version.versionCode}${version.current ? ' · Current' : ''}`
    }))
  ];

  return (
    <div className="app-container skill-authoring" style={{
      '--skill-accent': token.colorPrimary, '--skill-tint': token.colorPrimaryBg,
      '--skill-line': token.colorBorderSecondary, '--skill-muted': token.colorTextSecondary,
      '--skill-panel': token.colorBgContainer, '--skill-fill': token.colorFillQuaternary,
      '--skill-text': token.colorText, '--skill-success': token.colorSuccessText
    } as React.CSSProperties}>
      <PageHeader title={scope === 'skill' ? 'Skill Management' : authoringTitle(scope)}
        desc={undefined} />
      <div className="skill-authoring__toolbar">
        <Space wrap>
          <Input.Search
            allowClear
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            onSearch={value => { if (value.trim() !== deferredKeyword) changeDirectory(() => setSearchKeyword(value.trim())); }}
            placeholder={scope === 'agent' ? 'Search Assistant Agents' : scope === 'skill' ? 'Search platform or user Skills' : 'Search Agents, platform Skills or user Skills'}
            className="skill-authoring__search"
          />
          {scope !== 'agent' && <Radio.Group optionType="button" buttonStyle="solid" value={skillOwnerType || 'ALL'}
            options={[{ label: 'All', value: 'ALL' }, { label: 'Platform Skill', value: 'PLATFORM' }, { label: 'User Skill', value: 'USER' }]}
            onChange={event => {
              const owner = event.target.value;
              changeDirectory(() => {
                setSkillOwnerType(owner === 'ALL' ? undefined : owner);
                setSkillOwnerUserId(''); setOwnerFilter('');
              });
            }} />}
          {scope === 'skill' && <Select aria-label="Status" allowClear placeholder="Status" style={{ width: 105 }} value={skillStatus} onChange={value => changeDirectory(() => setSkillStatus(value))}
            options={[{ label: 'Enabled', value: '0' }, { label: 'Disabled', value: '1' }]} />}
          {skillOwnerType === 'USER' && <Input.Search
            onSearch={value => { if (value !== deferredOwnerUserId) changeDirectory(() => setOwnerFilter(value)); }}
            allowClear
            value={skillOwnerUserId}
            placeholder="User ID (kept as string)"
            onChange={(event) => setSkillOwnerUserId(event.target.value.replace(/\D/g, ''))}
            className="skill-authoring__owner-id"
          />}
          <Space size={6}>
            <Text type="secondary">Show deleted</Text>
            <Switch size="small" checked={showDeleted} onChange={value => changeDirectory(() => setShowDeleted(value))} />
          </Space>
          <Button icon={<ReloadOutlined />} loading={loading} onClick={() => void loadCatalog(true)}>
            Refresh catalog
          </Button>
          {onRuns && <Button onClick={() => onRuns()}>All run audits</Button>}
          {canAgentEdit && (
            <Button icon={<PlusOutlined />} onClick={() => openCreate('agent')}>
              New Agent
            </Button>
          )}
          {canSkillEdit && (
            <Button type="primary" icon={<PlusOutlined />} onClick={onCreateSkill || (() => openCreate('skill'))}>
              New Skill
            </Button>
          )}
        </Space>
        {canSkillQuery && (
          <Space className="skill-authoring__publication-setting">
            <Text>Allow users to publish Skills</Text>
            {allowUserPublicSkills == null ? (
              <Tooltip title="Config API not ready or no read permission">
                <Tag>Not ready</Tag>
              </Tooltip>
            ) : (
              <Switch
                checked={allowUserPublicSkills}
                disabled={!canSkillEdit || settingsSaving}
                loading={settingsSaving}
                onChange={(checked) => void changePublicationSetting(checked)}
              />
            )}
          </Space>
        )}
      </div>
      {!canAgentList && !canSkillList && <Alert type="warning" showIcon
        message="No Agent or Skill authoring catalog permission" description="Assign the corresponding list and detail permissions to this role." />}
      {loadError && <Alert type="error" showIcon message="Failed to read catalog" description={loadError} />}
      {locatedSkill && !documentTarget && catalogReady && !loading && !loadError &&
        !targetMap.has('skill:' + locatedSkill + ':main') &&
        <Alert type="warning" showIcon message="This Skill is not found in the current catalog" />}
      <div className="skill-authoring__workspace">
        <Card size="small" className="skill-authoring__tree-card" styles={{ body: { padding: 8 } }}>
          <Spin spinning={loading}>
            <Tree
              showIcon
              blockNode
              expandedKeys={expanded}
              onExpand={setExpanded}
              treeData={treeData}
              selectedKeys={selectedKey ? [selectedKey] : []}
              onSelect={(keys) => {
                const target = targetMap.get(String(keys[0] || ''));
                if (target) {
                  setExpanded(current => [...new Set([...current, target.assetKind + ':' + target.assetId])]);
                  requestSelect(target);
                }
              }}
            />
            {locatedSkill && <Tag closable onClose={event => { event.preventDefault(); changeDirectory(() => {}); }}>Located the specified Skill</Tag>}
            {!loading && activeAgents.length === 0 && activeSkills.length === 0 && (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={skillOwnerType === 'USER' ? 'No matching user Skills' : deferredKeyword ? 'No matching active identities' : 'Active catalog is empty'} />
            )}
            {showDeleted && (deletedAgents.length > 0 || deletedSkills.length > 0) && (
              <Card size="small" title={`Deleted identities (${deletedAgents.length + deletedSkills.length})`}
                styles={{ body: { padding: 8 } }} style={{ marginTop: 8 }}>
                <Space direction="vertical" size={6} style={{ width: '100%' }}>
                  {deletedAgents.map((agent) => {
                    const key = `agent:${String(agent.id)}`;
                    return <Space key={key} wrap style={{ justifyContent: 'space-between', width: '100%' }}>
                      <Space size={6} wrap>
                        <Tag color="red">Agent deleted</Tag>
                        <Text>{agent.name}</Text>
                        <Text type="secondary">{agent.agentCode}</Text>
                      </Space>
                      <Button size="small" disabled={!canAgentEdit}
                        loading={restoringKey === key}
                        onClick={() => void restoreDeletedIdentity('agent', agent.id)}>
                        Restore
                      </Button>
                    </Space>;
                  })}
                  {deletedSkills.map((skill) => {
                    const key = `skill:${String(skill.id)}`;
                    return <Space key={key} wrap style={{ justifyContent: 'space-between', width: '100%' }}>
                      <Space size={6} wrap>
                        <Tag color="red">Skill deleted</Tag>
                        <Text>{skill.name}</Text>
                        <Text type="secondary">{skill.skillCode}</Text>
                      </Space>
                      <Button size="small" disabled={!canSkillRestore}
                        loading={restoringKey === key}
                        onClick={() => void restoreDeletedIdentity('skill', skill.id)}>
                        Restore
                      </Button>
                    </Space>;
                  })}
                </Space>
              </Card>
            )}
          </Spin>
          {canSkillList && skillTotal > skillPageSize && <Pagination size="small" simple showSizeChanger={false}
            aria-label="Skill catalog pagination" current={skillPage} pageSize={skillPageSize} total={skillTotal}
            onChange={page => { if (page !== skillPage) changeDirectory(() => {}, page); }} />}
        </Card>
        <Card size="small" className={'skill-authoring__editor-card' + (overview ? ' skill-summary' : '')} styles={{ body: { padding: 0 } }}>
          {!documentTarget ? (
            <Empty className="skill-authoring__empty" description="Select an item on the left to manage" />
          ) : (
            <>
              <header className="skill-authoring__editor-header">
                {overview && <span className="skill-summary__mark" aria-hidden="true"><AppstoreOutlined /></span>}
                <div className="skill-authoring__file-title">
                  <Text strong ellipsis={{ tooltip: documentTarget.path }}>
                    {overview ? selectedSkill?.name : referenceFolder ? 'Reference file' : documentTarget.path}
                  </Text>
                  <Space size={6} wrap>
                    {overview && selectedSkill ? <span className="skill-summary__status" data-enabled={selectedSkill.status === '0'}>
                      {selectedSkill.status === '0' ? 'Enabled' : 'Disabled'}
                    </span> : <Tag>{documentTarget.assetKind === 'agent' ? 'Agent' : 'Skill'}</Tag>}
                    {currentAsset && (
                      <Tooltip title={(currentAsset as any).agentCode || (currentAsset as any).skillCode}>
                        <Text type="secondary" className="skill-authoring__code">
                          {(currentAsset as any).agentCode || (currentAsset as any).skillCode}
                        </Text>
                      </Tooltip>
                    )}
                    {selectedSkill?.ownerType === 'USER' && (
                      <Tag color="purple">User #{selectedSkill.ownerUserId == null ? 'Unknown' : String(selectedSkill.ownerUserId)}</Tag>
                    )}
                    {selectedSkill?.moderationReason && (
                      <Tooltip title={`${selectedSkill.moderationReason}${selectedSkill.moderatedBy
                        ? ` · Admin ${selectedSkill.moderatedBy}` : ''}${selectedSkill.moderatedAt
                        ? ` · ${selectedSkill.moderatedAt}` : ''}`}>
                        <Tag color="orange">Has takedown audit</Tag>
                      </Tooltip>
                    )}
                    {dirty && <Tag color="warning">Unsaved</Tag>}
                  </Space>
                  {overview && selectedSkill?.description && <p className="skill-summary__description">{selectedSkill.description}</p>}
                </div>
                <Space wrap className="skill-authoring__editor-actions">
                  <Select
                    aria-label="View draft or version"
                    value={viewVersionId}
                    options={versionOptions}
                    className="skill-authoring__version-select"
                    loading={versionsLoading}
                    disabled={saving || publishing || documentLoading || !assetContextReady}
                    onChange={requestVersionChange}
                  />
                  {readonlyVersion && assetContextReady && String(viewVersionId) !== String(currentVersionId) && (
                    <Button
                      disabled={saving || documentLoading
                        || (documentTarget.assetKind === 'agent' ? !canAgentActivate : !canSkillEdit)}
                      onClick={() => void activateViewedVersion()}
                    >
                      Set as current version
                    </Button>
                  )}
                  {!readonlyVersion && (
                    <Button
                      icon={<SaveOutlined />}
                      type="primary"
                      loading={saving}
                      disabled={editorUnavailable || !dirty}
                      onClick={() => void saveDraft()}
                    >
                      Save draft
                    </Button>
                  )}
                  {!readonlyVersion && (
                    <Button
                      icon={<CheckCircleOutlined />}
                      loading={validating}
                      disabled={editorUnavailable}
                      onClick={() => void validateDraft()}
                    >
                      Validate
                    </Button>
                  )}
              {!readonlyVersion && (!selectedSkill || overview) && <Tooltip title={assetContextIssue
                || (publishReady ? undefined : 'Save the draft and complete server validation of the current digest first')}>
                <span><Button
                    icon={<RocketOutlined />}
                    disabled={!assetContextReady || !publishReady
                      || (documentTarget.assetKind === 'agent' ? !canAgentPublish : !canSkillEdit)}
                    onClick={() => {
                      publishForm.setFieldsValue({ versionCode: documentTarget?.assetKind === 'agent'
                        ? agentDraft?.packageVersionCode || suggestVersion(versions) : suggestVersion(versions) });
                      setPublishOpen(true);
                    }}
                  >
                    Publish
                  </Button></span>
              </Tooltip>}
                </Space>
              </header>
              {assetContextIssue && (
                <Alert
                  type="warning"
                  showIcon
                  message="Current identity status unavailable"
                  description={`${assetContextIssue}${dirty ? ' The unsaved local working copy stays in the editor.' : ''}`}
                />
              )}
              {!readonlyVersion && assetContextReady && documentTarget.assetKind === 'agent'
                && agentDraft?.packageVersionCode && (
                <Alert
                  type="info"
                  showIcon
                  message={`The current draft is pinned to built-in package version ${agentDraft.packageVersionCode}`}
                  description="Publishing with the original version keeps it pinned. To publish the next version, convert explicitly first; conversion saves all current draft content, releases the version lock and invalidates old validation results."
                  action={<Button
                    size="small"
                    loading={saving}
                    disabled={editorUnavailable}
                    onClick={requestConvertAgentToFollowupVersion}
                  >Convert to next version</Button>}
                />
              )}
              <div className="skill-authoring__asset-bar">
                <Space wrap>
                {(!selectedSkill || overview) && <>
                <Button size="small" icon={<SettingOutlined />} disabled={!canEditCurrent || saving} onClick={openIdentity}>
                    Basic info
                  </Button>
                  {selectedSkill && onRuns && <Button size="small" onClick={() => onRuns(selectedSkill.id)}>Run records</Button>}
                  {selectedSkill && (
                    <Button size="small" disabled={!assetContextReady || saving || publishing} onClick={openSkillPackage}>
                      Parameters, samples & version management
                    </Button>
                  )}
                  {selectedAgent && (
                  <Button size="small" disabled={!assetContextReady || !canAgentEdit || saving || readonlyVersion || !agentDraft}
                    onClick={() => void openAdvanced()}>
                      Model, schema & bindings
                    </Button>
                  )}
              {selectedAgent && <>
              <Tooltip title={assetContextIssue || (currentAsset?.status === '1' && currentVersionId == null
                ? 'Publish and switch to a current version first' : undefined)}>
                <span><Button size="small" disabled={!canEditCurrent
                  || saving || (currentAsset?.status === '1' && currentVersionId == null)}
                  onClick={() => void toggleAssetStatus()}>
                  {currentAsset?.status === '0' ? 'Disabled' : currentAsset ? 'Enabled' : 'Status unavailable'}
                </Button></span>
              </Tooltip>
              </>}
                </>}
              {!readonlyVersion && (!selectedSkill || overview || referenceFolder) && assetContextReady && ((selectedSkill && canSkillEdit && skillDraft)
                || (selectedAgent && canAgentEdit && agentDraft)) && (
                <Button
                  size="small"
                  icon={<PlusOutlined />}
                  disabled={saving}
                  onClick={() => {
                    referenceDialogSequence.current += 1;
                    setReferenceEditingPath(undefined);
                    referenceForm.setFieldsValue({ resourceKey: '', filePath: 'references/' });
                    setReferenceOpen(true);
                  }}
                    >
                      New reference file
                    </Button>
                  )}
              {!readonlyVersion
                && (documentTarget.documentKind === 'skill-reference'
                  || documentTarget.documentKind === 'agent-reference')
                && canEditCurrent && (
                <Button size="small" disabled={saving} onClick={openReferenceEditor}>Rename / properties</Button>
              )}
              {!readonlyVersion
                && (documentTarget.documentKind === 'skill-reference'
                  || documentTarget.documentKind === 'agent-reference')
                && canEditCurrent && (
                      <Button size="small" danger disabled={saving || publishing} icon={<DeleteOutlined />}
                        onClick={() => deleteReference()}>
                        Delete file
                      </Button>
                  )}
                  {overview && assetContextReady && selectedSkill?.ownerType === 'USER'
                    && selectedSkill.visibility === 'PUBLIC' && canSkillEdit && (
                    <Button size="small" danger disabled={saving} onClick={() => setModerationOpen(true)}>
                      Make private
                    </Button>
                  )}
                  {overview && <Popover trigger="click" placement="bottomRight" content={<Space direction="vertical">
              <Tooltip title={assetContextIssue || (currentAsset?.status === '1' && currentVersionId == null
                ? 'Publish and switch to a current version first' : undefined)}>
                <span><Button size="small" disabled={!canEditCurrent
                  || saving || (currentAsset?.status === '1' && currentVersionId == null)}
                  onClick={() => void toggleAssetStatus()}>
                  {currentAsset?.status === '0' ? 'Disabled' : currentAsset ? 'Enabled' : 'Status unavailable'}
                </Button></span>
              </Tooltip>
                  {overview && assetContextReady && selectedSkill && canSkillRemove && (
                    <Tooltip title={dirty ? 'Save or copy unsaved content before deleting the Skill' : undefined}>
                      <span>
                        <Popconfirm
                          disabled={dirty}
                          title="Soft-delete this Skill?"
                          description="If active references exist, the server blocks deletion and returns their locations."
                          onConfirm={() => void deleteSkill()}
                        >
                          <Button size="small" danger disabled={saving || dirty} icon={<DeleteOutlined />}>
                            Delete Skill
                          </Button>
                        </Popconfirm>
                      </span>
                    </Tooltip>
                  )}
                  </Space>}><Button size="small">More actions</Button></Popover>}
                  {assetContextReady && selectedAgent && canAgentEdit && (
                    <Tooltip title={dirty ? 'Save or copy unsaved content before deleting the Agent' : undefined}>
                      <span>
                        <Popconfirm
                          disabled={dirty}
                          title="Soft-delete this Agent?"
                          description="The server refuses deletion when active module bindings, unclosed runs or tasks with unknown acceptance exist."
                          onConfirm={() => void deleteAgent()}
                        >
                          <Button size="small" danger disabled={saving || publishing || dirty} icon={<DeleteOutlined />}>
                            Delete Agent
                          </Button>
                        </Popconfirm>
                      </span>
                    </Tooltip>
                  )}
                </Space>
              </div>
              {selectedSkill && !overview && <Button onClick={() => { const target = targetMap.get('skill:' + selectedSkill.id); if (target) requestSelect(target); }}>Back to Skill details</Button>}
              {referenceBlockers.length > 0 && (
                <Alert
                  className="skill-authoring__reference-blockers"
                  type="error"
                  showIcon
                  message={referenceBlockers.some((reference) => reference.invalidReason)
                    ? 'The current draft has invalid in-package links; fix them before deleting'
                    : 'The reference file is still referenced by the current draft and cannot be deleted'}
                  description={<div className="skill-authoring__reference-locations" role="list">
                    {referenceBlockers.map((reference) => (
                      <div key={`${reference.sourcePath}:${reference.line}:${reference.column}`} role="listitem">
                        <Button type="link" size="small" disabled={saving || publishing || !assetContextReady || readonlyVersion} onClick={() => {
                          const target = [...targetMap.values()].find((item) => item.assetKind === documentTarget.assetKind
                            && String(item.assetId) === String(documentTarget.assetId) && item.path === reference.sourcePath);
                          if (!target) return;
                          requestSelect(target);
                          setReferenceJump({ assetKind: target.assetKind, assetId: target.assetId,
                            versionId: viewVersionId, path: reference.sourcePath, line: reference.line });
                        }}>{reference.sourcePath}  · line  {reference.line} </Button>
                        {reference.invalidReason && <Text type="danger">: {reference.invalidReason}</Text>}
                      </div>
                    ))}
                  </div>}
                />
              )}
              {versionsError && (
                <Alert
                  type="warning"
                  showIcon
                  message="Failed to read immutable version list"
                  description={versionsError}
                  action={
                    <Button size="small" loading={versionsLoading} disabled={!assetContextReady}
                      onClick={() => void loadVersionHistory(documentTarget)}>
                      Retry version list
                    </Button>
                  }
                />
              )}
              <Spin spinning={documentLoading} className="skill-authoring__editor-spin">
                {documentError && (
                  <Alert
                    type="error"
                    showIcon
                    message="Content not ready"
                    description={documentError}
                    action={
                      <Button size="small" disabled={!assetContextReady}
                        onClick={() => void loadDocument(documentTarget)}>
                        Retry
                      </Button>
                    }
                  />
                )}
                {overview && selectedSkill && <section className="skill-summary__body">
                  <h2>Run configuration</h2>
                  <dl className="skill-summary__facts">
                    <div><dt><BranchesOutlined />Effective version</dt><dd>{versions.find(v => String(v.id) === String(currentVersionId))?.versionCode || (currentVersionId ? String(currentVersionId) : 'No version enabled yet')}</dd></div>
                    <div><dt><DeploymentUnitOutlined />Current model</dt><dd>{selectedSkill.modelCode || 'Not specified'}</dd></div>
                    <div><dt><TeamOutlined />Owner</dt><dd>{selectedSkill.ownerType === 'USER' ? 'User #' + selectedSkill.ownerUserId : 'Platform'}</dd></div>
                  </dl>
                  <h2>Working files</h2>
                  <div className="skill-summary__documents">
                    {[
                      { suffix: 'main', title: 'Instructions', path: 'SKILL.md', icon: <FileMarkdownOutlined /> },
                      { suffix: 'system', title: 'System prompt', path: 'system_prompt.md', icon: <CodeOutlined /> },
                      { suffix: 'references', title: 'Reference file', path: 'references/', icon: <FolderOpenOutlined /> }
                    ].map(file => <button type="button" key={file.suffix} onClick={() => {
                      const target = targetMap.get('skill:' + selectedSkill.id + ':' + file.suffix);
                      if (target) requestSelect(target);
                    }}>
                      <span className="skill-summary__file-icon">{file.icon}</span>
                      <span><strong>{file.title}</strong><small>{file.path}</small></span>
                      <RightOutlined />
                    </button>)}
                  </div>
                </section>}
                {referenceFolder && <Space direction="vertical" style={{ padding: 20 }}>
                  {(visibleSkillResources || []).length === 0 && <Text type="secondary">No reference files</Text>}
                  {(visibleSkillResources || []).map(file => <Button key={file.filePath} type="link" onClick={() => {
                    const target = selectedSkill && targetMap.get(referenceDocumentKey('skill', selectedSkill.id, file.filePath));
                    if (target) requestSelect(target);
                  }}>{file.filePath}</Button>)}
                </Space>}
                {!overview && !referenceFolder && !documentError && (
                  <div className="skill-authoring__editor-body">
                    <Input.TextArea
                      ref={editorRef}
                      aria-label={`${documentTarget.path} content editor`}
                      value={editorValue}
                      disabled={editorUnavailable}
                      readOnly={readonlyVersion && !editorUnavailable}
                      spellCheck={false}
                      onChange={(event) => {
                        if (!readonlyVersion && !editorUnavailable) applyEditorValue(event.target.value);
                      }}
                      placeholder="Enter file content here"
                      className="skill-authoring__textarea"
                    />
                    <footer className="skill-authoring__editor-footer">
                      <Text type="secondary">{new TextEncoder().encode(editorValue).length.toLocaleString()}  bytes</Text>
                      <Text type="secondary">{readonlyVersion ? 'Immutable version · read-only' : 'Draft · Ctrl/Cmd + S to save'}</Text>
                    </footer>
                    {validationContent(validation)}
                  </div>
                )}
              </Spin>
            </>
          )}
        </Card>
      </div>

      <Modal
        title={`New ${createKind === 'agent' ? 'Agent' : 'Skill'}`}
        open={!!createKind}
        onCancel={() => setCreateKind(undefined)}
        onOk={() => void createAsset()}
        confirmLoading={creating}
        destroyOnClose
      >
        <Form form={createForm} layout="vertical">
          <Form.Item
            name="code"
            label="Stable code"
            rules={[
              { required: true },
              createKind === 'skill'
                ? { pattern: /^[a-z][a-z0-9_]{1,63}$/, message: 'Start with a lowercase letter, 2–64 chars, lowercase letters, digits and underscores only' }
                : { pattern: /^[a-z][a-z0-9._-]{1,63}$/, message: 'Start with a lowercase letter, 2–64 chars; lowercase letters, digits, dots, underscores and hyphens allowed' }
            ]}
          >
            <Input autoFocus maxLength={64} />
          </Form.Item>
          <Form.Item name="name" label="Name" rules={[{ required: true }]}>
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input.TextArea maxLength={1000} showCount rows={3} />
          </Form.Item>
          {createKind === 'skill' && <Alert type="info" showIcon style={{ marginBottom: 16 }}
            message="The Skill is first created as a private identity"
            description="After creation, upload a real cover bound to this Skill ID; keep it disabled and set it public, then the first publish creates a public version, after which switch current version and enable." />}
        <Form.Item name="visibility" label="Visibility" rules={[{ required: true }]}>
          <Select
            disabled={createKind === 'skill'}
            options={createKind === 'skill'
              ? [{ value: 'PRIVATE', label: 'Private' }]
              : [{ value: 'PRIVATE', label: 'Private' }, { value: 'PUBLIC', label: 'Public' }]}
          />
          </Form.Item>
          {createKind === 'skill' && (
            <Form.Item name="invocationScope" label="Invocation scope" rules={[{ required: true }]}>
              <Select
                options={[
                  { value: 'ENTRYPOINT', label: 'Directly runnable' },
                  { value: 'INTERNAL', label: 'Internal calls only' }
                ]}
              />
            </Form.Item>
          )}
        </Form>
      </Modal>

      <Modal
        title="Edit stable identity"
        open={identityOpen}
        onCancel={closeIdentity}
        onOk={() => void saveIdentity()}
        confirmLoading={identitySaving || identitySyncing}
        okButtonProps={{ disabled: !canEditCurrent || identityBusy }}
        cancelButtonProps={{ disabled: identityBusy }}
        maskClosable={!identityBusy}
        keyboard={!identityBusy}
        destroyOnClose
      >
        <Form form={identityForm} layout="vertical" disabled={!canEditCurrent || identityBusy}>
          <Form.Item name="name" label="Name" rules={[{ required: true }]}>
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input.TextArea rows={3} maxLength={1000} showCount />
          </Form.Item>
          {selectedSkill && (
            <Form.Item name="capabilityDescription" label="Capability description">
              <Input.TextArea rows={3} maxLength={2000} showCount />
            </Form.Item>
          )}
          {selectedSkill ? (
            <Form.Item noStyle shouldUpdate={(before, after) => before.visibility !== after.visibility}>
              {({ getFieldValue }) => (
                <Form.Item
                  name="iconUrl"
                  label="Cover"
                  extra="Binds to the current Skill immediately after upload; public identities must keep a server-verified cover."
                  rules={[
                    {
                      validator: (_, value) =>
                        getFieldValue('visibility') === 'PUBLIC' && !value
                          ? Promise.reject(new Error('Public Skills require a cover'))
                          : Promise.resolve()
                    }
                  ]}
                >
                  <ImageUpload action={COVER_UPLOAD} extraData={{ skillId: String(selectedSkill.id) }}
                    name="file" maxCount={1} maxSize={5} accept="image/*"
                    disabled={identityBusy}
                    onUploadingChange={(uploading) => {
                      identityCoverUploadingRef.current = uploading;
                      setIdentityCoverUploading(uploading);
                    }}
                    onUploadSuccess={async (url) => {
                      const skillId = selectedSkill.id;
                      identitySyncingRef.current = true;
                      setIdentitySyncing(true);
                      identityForm.setFieldValue('iconUrl', url);
                      setSkills((current) => current.map((item) =>
                        String(item.id) === String(skillId) ? { ...item, iconUrl: url } : item));
                      try {
                        const catalog = await loadCatalog(true);
                        const authoritative = catalog?.skills?.find((item) => String(item.id) === String(skillId));
                        if (authoritative) identityForm.setFieldValue('iconUrl', authoritative.iconUrl);
                      } finally {
                        identitySyncingRef.current = false;
                        setIdentitySyncing(false);
                      }
                    }} />
                </Form.Item>
              )}
            </Form.Item>
          ) : (
            <Form.Item name="iconUrl" label="Icon URL">
              <Input maxLength={500} />
            </Form.Item>
          )}
          <Form.Item name="visibility" label="Visibility" rules={[{ required: true }]}
            extra={selectedSkill?.ownerType === 'USER' && selectedSkill.visibility === 'PUBLIC'
              ? 'For a user’s public Skill, use “Make private” in the workbench and enter an audit reason.'
              : selectedSkill?.ownerType === 'USER' && allowUserPublicSkills === false
                ? 'The global “Allow users to publish Skills” is currently off.'
                : selectedSkill && selectedSkill.currentVersionId == null
                  ? 'First publication order: upload a real cover → keep disabled and set public → publish public version → switch current version → enable.'
                : undefined}>
            <Select
              disabled={selectedSkill?.ownerType === 'USER' && selectedSkill.visibility === 'PUBLIC'}
              options={[
                { value: 'PRIVATE', label: 'Private' },
                {
                  value: 'PUBLIC',
                  label: selectedSkill?.ownerType === 'USER' && allowUserPublicSkills === false
                    ? 'Public (globally off)'
                    : 'Public',
                  disabled: selectedSkill?.ownerType === 'USER' && allowUserPublicSkills === false
                }
              ]}
            />
          </Form.Item>
          {selectedSkill && (
            <>
              <Form.Item name="invocationScope" label="Invocation scope" rules={[{ required: true }]}>
                <Select
                  options={[
                    { value: 'ENTRYPOINT', label: 'Directly runnable' },
                    { value: 'INTERNAL', label: 'Internal calls only' }
                  ]}
                />
              </Form.Item>
              {selectedSkill?.ownerType === 'PLATFORM'
                ? <Form.Item name="cacheToDisk" label="Cache to local disk" valuePropName="checked"><Switch /></Form.Item>
                : <Form.Item label="Cache to local disk" extra="Only platform Skills can enable this"><Switch checked={false} disabled /></Form.Item>}

            </>
          )}
        </Form>
      </Modal>

      <Modal
      title={referenceEditingPath == null ? 'New reference file' : 'Rename reference file'}
      open={referenceOpen}
      onCancel={() => { referenceDialogSequence.current += 1; setReferenceOpen(false); setReferenceEditingPath(undefined); }}
      onOk={() => void saveReference()}
        okButtonProps={{ disabled: !referenceEditable }}
        destroyOnClose
      >
        <Alert type="info" showIcon message="The logical path is validated by the server and written to object storage; the browser never touches server file paths." />
        <Form form={referenceForm} layout="vertical" style={{ marginTop: 16 }} disabled={!referenceEditable}>
          <Form.Item
            name="resourceKey"
            label="Resource key"
            rules={[
              { required: true },
              { pattern: /^[a-z0-9][a-z0-9._-]{0,99}$/, message: 'Lowercase letters, digits, dots, underscores and hyphens only' }
            ]}
          >
            <Input placeholder="example-guide" />
          </Form.Item>
          <Form.Item
            name="filePath"
            label="Logical file path"
            extra="Only safe lowercase relative paths under references/ up to 192 characters; extension is determined by MIME type."
            rules={[
              { required: true },
              {
                validator: (_, value) => isSafeReferencePath(value)
                  ? Promise.resolve()
                  : Promise.reject(new Error('Enter a safe lowercase relative path under references/ of at most 192 characters'))
              }
            ]}
          >
            <Input maxLength={MAX_REFERENCE_PATH_LENGTH} placeholder="references/example-guide.md" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Make user’s public Skill private"
        open={moderationOpen}
        onCancel={() => setModerationOpen(false)}
        onOk={() => void moderateSkill()}
        okButtonProps={{ danger: true, disabled: !assetContextReady }}
        okText="Confirm make private"
        destroyOnClose
      >
        <Alert type="warning" showIcon message="User content is kept; the reason and admin info go to the audit." />
        <Form form={moderationForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="reason"
            label="Handling reason"
            rules={[
              { required: true, whitespace: true },
              { min: 4, max: 500 }
            ]}
          >
            <Input.TextArea rows={4} showCount maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Publish immutable version"
        open={publishOpen}
        onCancel={() => setPublishOpen(false)}
        onOk={() => void publish()}
        confirmLoading={publishing}
        okButtonProps={{ disabled: !assetContextReady }}
        destroyOnClose
      >
        <Alert type="warning" showIcon message="Publishing does not automatically switch the current version or enable the identity." />
        <Form form={publishForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="versionCode"
            label="Version number"
            extra={documentTarget?.assetKind === 'agent' && agentDraft?.packageVersionCode
              ? 'Built-in package drafts stay version-pinned; for a new version, first run “Convert to next version” in the editor.'
              : undefined}
            rules={[{ required: true }, { pattern: SEMVER, message: 'Enter a SemVer, e.g. 1.0.0' }]}
          >
            <Input disabled={documentTarget?.assetKind === 'agent' && Boolean(agentDraft?.packageVersionCode)} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Agent advanced configuration"
        width="min(960px, 100vw)"
        open={advancedOpen}
        onCancel={closeAdvanced}
        onOk={() => void applyAdvanced()}
        confirmLoading={advancedLoading}
        okButtonProps={{
          disabled: saving || advancedLoading || !assetContextReady
            || !advancedCatalogReady || advancedHasMissingBindings
        }}
        destroyOnClose
      >
        {advancedLoading && <Alert type="info" showIcon message="Reading the current Agent’s authoritative config catalog" />}
        {advancedError && (
          <Alert
            type="error"
            showIcon
            message="Catalog not ready; advanced configuration cannot be applied"
            description={advancedError}
            action={<Button size="small" onClick={retryAdvancedCatalog}>Retry catalog</Button>}
          />
        )}
        {advancedCatalogReady && advancedHasMissingBindings && (
          <Alert
            type="warning"
            showIcon
            message="Some historical bindings cannot be resolved in the current catalog"
            description={(
              <div>
                <div>The draft has not changed yet. Explicitly remove the unavailable items below in the selectors before applying:</div>
                {missingAdvancedSkillLabels.length > 0 && (
                  <div>
                    <Text strong>Skill: </Text>
                    {missingAdvancedSkillLabels.map((label) => (
                      <Tag key={label} color="warning" style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                        {label}
                      </Tag>
                    ))}
                  </div>
                )}
                {missingAdvancedToolLabels.length > 0 && (
                  <div>
                    <Text strong>Tool: </Text>
                    {missingAdvancedToolLabels.map((label) => (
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
        <Form form={agentAdvancedForm} layout="vertical" className="skill-authoring__advanced-form"
          disabled={advancedLoading || saving || !assetContextReady || !advancedCatalogReady}>
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="selectableModelCodes"
                label="Allowed models"
                rules={[{ required: true, type: 'array', min: 1 }]}
              >
                <Select
                  mode="multiple"
                  showSearch
                  optionFilterProp="searchText"
                  options={removableAgentModels(agentModels, advancedSelectedModelCodes).map((model) => ({
                    value: model.modelCode,
                    searchText: `${model.modelName || ''} ${model.modelCode} ${model.providerName || ''}`,
                    label: modelOptionLabel(model)
                  }))}
                  onChange={(codes: string[]) => {
                    const defaultCode = agentAdvancedForm.getFieldValue('defaultModelCode');
                    if (!codes.includes(defaultCode)) agentAdvancedForm.setFieldValue('defaultModelCode', undefined);
                  }}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="defaultModelCode" label="Default model" rules={[{ required: true }]}>
                <Select
                  showSearch
                  optionFilterProp="searchText"
                  options={agentModels.filter((model) => model.available && advancedSelectedModelCodes.includes(model.modelCode)).map((model) => ({
                    value: model.modelCode,
                    searchText: `${model.modelName || ''} ${model.modelCode} ${model.providerName || ''}`,
                    label: modelOptionLabel(model)
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>
          <RuntimeAgentResponsePolicyFields />
          <Form.Item
            name="selectedSkillVersionIds"
            label="Pinned Skill versions"
            validateStatus={missingAdvancedSkillIds.length > 0 ? 'error' : undefined}
            help={missingAdvancedSkillIds.length > 0 ? 'Explicitly remove Skill versions marked “Unavailable historical binding”' : undefined}
          >
            <Select
              mode="multiple"
              showSearch
              optionFilterProp="label"
              options={agentSkillSelectOptions}
            />
          </Form.Item>
          <Form.Item
            name="selectedToolCodes"
            label="Controlled Tool"
            validateStatus={missingAdvancedToolCodes.length > 0 ? 'error' : undefined}
            help={missingAdvancedToolCodes.length > 0 ? 'Explicitly remove Tools marked “Unavailable historical binding”' : undefined}
          >
            <Select
              mode="multiple"
              showSearch
              optionFilterProp="label"
              options={agentToolSelectOptions}
            />
          </Form.Item>
          <Row gutter={16}>
            <Col xs={12} md={6}>
              <Form.Item name="maxTurns" label="Max rounds" rules={[{ required: true }]}>
                <InputNumber min={1} max={64} />
              </Form.Item>
            </Col>
            <Col xs={12} md={6}>
              <Form.Item name="maxToolCalls" label="Tool calls" rules={[{ required: true }]}>
                <InputNumber min={1} max={64} />
              </Form.Item>
            </Col>
            <Col xs={12} md={6}>
              <Form.Item name="temperatureBasisPoints" label="Temperature base" rules={[{ required: true }]}>
                <InputNumber min={0} max={200} />
              </Form.Item>
            </Col>
            <Col xs={12} md={6}>
              <Form.Item name="checkpointPolicy" label="Checkpoints" rules={[{ required: true }]}>
                <Select
                  options={[
                    { value: 'TURN_BOUNDARY', label: 'Round boundary' },
                    { value: 'TOOL_BOUNDARY', label: 'Tool boundary' }
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
          <Collapse
            items={[
              {
                key: 'input',
                label: 'Input schema',
                children: (
                  <Form.Item name="inputSchemaJson" noStyle>
                    <SchemaFieldEditor />
                  </Form.Item>
                )
              },
              {
                key: 'output',
                label: 'Output schema',
                children: (
                  <Form.Item name="outputSchemaJson" noStyle>
                    <SchemaFieldEditor />
                  </Form.Item>
                )
              }
            ]}
          />
          <Paragraph type="secondary" style={{ marginTop: 12 }}>
            Unknown config is kept by the server draft merge policy; only displayed fields and pinned binding digests are submitted here.
          </Paragraph>
        </Form>
      </Modal>

      <SkillPackageManager
        open={!!packageSkill}
        skill={packageSkill}
        canEdit={canSkillEdit && assetContextReady
          && !!selectedSkill && String(selectedSkill.id) === String(packageSkill?.id)}
        onClose={() => setPackageSkill(undefined)}
        onChanged={async () => {
          const target = documentTarget;
          const catalog = await loadCatalog(true);
          const stillVisible = target?.assetKind === 'skill'
            && catalog?.skills?.some((item) => String(item.id) === String(target.assetId));
          if (target && stillVisible) await loadDocument(target);
        }}
      />
    </div>
  );
}
