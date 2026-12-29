import { allSkillVersions, suggestVersion } from '../authoring/suggestVersion';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Avatar, Button, Card, Col, Descriptions, Divider, Drawer, Form, Input, InputNumber,
  List, Modal, Popconfirm, Row, Select, Space, Spin, Steps, Table, Tabs, Tag,
  Typography, message
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CheckCircleOutlined, EyeOutlined, ReloadOutlined, RocketOutlined, SaveOutlined } from '@ant-design/icons';

import {
  activateSkillVersion, discardSkillDraft, getSkillDependencyLabels, getSkillDraft, getSkillVersion,
  listSkillTextModels, listSkillVersions, publishSkillDraft, saveSkillDraft, validateSkillDraft,
  type AdminSkillSummary, type SkillDraftDetail, type SkillId, type SkillPackagePayload,
  type SkillTextModelOption, type SkillValidationIssue, type SkillValidationResult,
  type SkillVersionDetail, type SkillVersionSummary
} from '@/api/aid/skill';
import { validateSkillSchema } from './SchemaFieldEditor';
import ContractEditor, { skillTextOutputMode, withSkillTextOutputMode } from './ContractEditor';
import StructuredValueEditor from './StructuredValueEditor';
import SkillRelationEditor from './SkillRelationEditor';
import SkillResourceEditor from './SkillResourceEditor';
import { isSafeReferencePath, validateResourceContentBytes } from './skillPackageUtils';
import TryRunModal from '@/views/aid/runtimeAgent/TryRunModal';

interface SkillPackageManagerProps {
  open: boolean;
  skill?: AdminSkillSummary;
  canEdit: boolean;
  onClose: () => void;
  onChanged?: () => void | Promise<void>;
  onOpenRunRecords?: (runId: SkillId) => void;
}

interface PublishFormValues {
  versionCode: string;
}

const SEMVER_PATTERN = /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:-(?:0|[1-9][0-9]*|[0-9A-Za-z-]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9][0-9]*|[0-9A-Za-z-]*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

function parseJson(value: string | undefined, label: string, objectOnly = false) {
  if (!value?.trim()) return objectOnly ? `${label} is required` : undefined;
  try {
    const parsed = JSON.parse(value) as unknown;
    if (objectOnly && (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))) {
      return `${label}Root node must be an object`;
    }
    return undefined;
  } catch {
    return `${label}is not valid JSON`;
  }
}

function validateResources(resources: SkillPackagePayload['resources'] | undefined) {
  if ((resources || []).length > 64) return 'Reference resources cannot exceed 64 items';
  const keys = new Set<string>();
  for (const [index, resource] of (resources || []).entries()) {
    const field = `Resource ${index + 1}`;
    if (!/^[a-z0-9][a-z0-9._-]{0,99}$/.test(resource.resourceKey || '')) return `${field}ID is invalid`;
    if (!isSafeReferencePath(resource.filePath)) return `${field}path must be a safe lowercase relative path under references/ of at most 192 characters`;
    if (keys.has(resource.resourceKey)) return `Resource ID ${resource.resourceKey} is duplicated`;
    keys.add(resource.resourceKey);
    if (!resource.content?.trim()) return `${field}content cannot be empty`;
    if ((resource.routeJson || '').length > 8000) return `${field}routes cannot exceed 8000 characters`;
    const routeError = parseJson(resource.routeJson || '{}', `${field}routes`, true);
    if (routeError) return routeError;
    const route = JSON.parse(resource.routeJson || '{}') as Record<string, unknown>;
    if (route.always !== undefined && typeof route.always !== 'boolean') return `${field}route always must be a boolean`;
    for (const key of ['operations', 'keywords'] as const) {
      const items = route[key];
      if (items !== undefined && (!Array.isArray(items) || items.some((item) =>
        typeof item !== 'string' || !item.trim() || item.length > 100))) {
        return `${field}route ${key} must be a non-empty string array with items of at most 100 characters`;
      }
    }
  }
  return validateResourceContentBytes(resources || []);
}

function issueList(title: string, issues: SkillValidationIssue[], color: string) {
  if (!issues.length) return null;
  return <Card size="small" title={<Typography.Text style={{ color }}>{title} ({issues.length})</Typography.Text>}>
    <List size="small" dataSource={issues} renderItem={(issue) => <List.Item>
      <Space align="start"><Typography.Text code>{issue.field || 'package'}</Typography.Text>
        <Typography.Text>{issue.message}</Typography.Text></Space>
    </List.Item>} />
  </Card>;
}

function readonlyRelations(relations: SkillVersionDetail['relations']) {
  if (!relations.length) return <Typography.Text type="secondary">No fixed child Skills</Typography.Text>;
  return <List size="small" dataSource={relations} renderItem={(relation) => <List.Item>
    <Space wrap>
      <Tag>{relation.relationKey}</Tag>
      <Typography.Text>{relation.childSkillCode || relation.childSkillId}</Typography.Text>
      <Typography.Text type="secondary">@ {relation.childVersionCode || relation.childVersionId}</Typography.Text>
      {relation.requiredFlag && <Tag color="blue">Required</Tag>}
    </Space>
  </List.Item>} />;
}

function normalizedDraft(draft: SkillDraftDetail) {
  return {
    ...draft,
    inputSchemaJson: draft.inputSchemaJson?.trim() ? draft.inputSchemaJson : '{}',
    outputSchemaJson: draft.outputSchemaJson?.trim() ? draft.outputSchemaJson : '{}',
    defaultModelCode: draft.defaultModelCode || draft.modelCode,
    selectableModelCodes: draft.selectableModelCodes?.length
      ? draft.selectableModelCodes : draft.modelCode ? [draft.modelCode] : [],
    definitionJson: draft.definitionJson?.trim() ? draft.definitionJson : '{"outputKind":"TEXT"}',
    skillMarkdown: draft.skillMarkdown || '',
    resources: draft.resources || [],
    relations: draft.relations || []
  };
}

function assertAuthoringDraft(draft: SkillDraftDetail) {
  if (typeof draft.skillMarkdown !== 'string'
    || (draft.resources || []).some((resource) => !resource.filePath)) {
    throw new Error('The server has not returned SKILL.md or controlled reference file paths. Upgrade the companion storage API first');
  }
  return normalizedDraft(draft);
}

function outputKindOf(definitionJson?: string): 'TEXT' | 'IMAGE' | 'VIDEO' {
  try {
    const kind = (JSON.parse(definitionJson || '{}') as Record<string, unknown>).outputKind;
    return kind === 'IMAGE' || kind === 'VIDEO' ? kind : 'TEXT';
  } catch { return 'TEXT'; }
}

function withOutputKind(definitionJson: string | undefined, outputKind: 'TEXT' | 'IMAGE' | 'VIDEO') {
  const previous = JSON.parse(definitionJson?.trim() || '{}') as Record<string, unknown>;
  return JSON.stringify({ ...previous, outputKind });
}

function acceptsStyleImage(model: SkillTextModelOption) {
  const modalities = model.capability?.inputModalities;
  return Array.isArray(modalities) && modalities.some((value) => String(value).toUpperCase() === 'IMAGE');
}

const styleOutputExample = JSON.stringify({
  assetName: 'Soft watercolor',
  personalityDesc: 'Low saturation, fine paper grain, natural edge bleed',
  promptText: 'Low-saturation watercolor illustration, transparent layered washes, natural bleed, fine paper grain, soft diffuse light',
  remark: 'A style for unifying characters, props and scenes'
}, null, 2);

function modelCapabilityText(model: SkillTextModelOption) {
  const capability = model.capability || {};
  const modalities = Array.isArray(capability.inputModalities)
    ? capability.inputModalities.join(', ') : 'Text';
  const reasoning = capability.supportsReasoning ? `Thinking: ${Array.isArray(capability.allowedReasoningLevels)
    ? capability.allowedReasoningLevels.join('/') : 'Supported'}` : 'Thinking: not supported';
  return `Input: ${modalities || 'Text'}; ${reasoning}`;
}

function modelPriceText(model: SkillTextModelOption) {
  const billing = model.billing as { billingDesc?: string; isFree?: boolean } | undefined;
  if (billing?.isFree) return 'Free';
  return billing?.billingDesc || 'Price not configured';
}

/** 管理不可变 Skill 版本包：编辑草稿、校验、发布，再显式切换当前版本。 */
export default function SkillPackageManager({
  open, skill, canEdit, onClose, onChanged, onOpenRunRecords
}: SkillPackageManagerProps) {
  const [form] = Form.useForm<SkillPackagePayload>();
  const [publishForm] = Form.useForm<PublishFormValues>();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [validating, setValidating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [activatingId, setActivatingId] = useState<SkillId>();
  const [seedingVersionId, setSeedingVersionId] = useState<SkillId>();
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<SkillDraftDetail>();
  const [versions, setVersions] = useState<SkillVersionSummary[]>([]);
  const [versionTotal, setVersionTotal] = useState(0);
  const [versionPageNum, setVersionPageNum] = useState(1);
  const [versionPageSize, setVersionPageSize] = useState(20);
  const [versionLoading, setVersionLoading] = useState(false);
  const [currentVersionId, setCurrentVersionId] = useState<SkillId | null>(null);
  const [models, setModels] = useState<SkillTextModelOption[]>([]);
  const [relationSkillLabels, setRelationSkillLabels] = useState<Record<string, string>>({});
  const [relationVersionLabels, setRelationVersionLabels] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [validation, setValidation] = useState<SkillValidationResult>();
  const [publishOpen, setPublishOpen] = useState(false);
  const [tryRunOpen, setTryRunOpen] = useState(false);
  const [pendingActivationId, setPendingActivationId] = useState<SkillId>();
  const [versionDetail, setVersionDetail] = useState<SkillVersionDetail>();
  const [versionDetailLoading, setVersionDetailLoading] = useState(false);
  const loadSequence = useRef(0);
  const versionListSequence = useRef(0);
  const relationLabelSequence = useRef(0);
  const versionPageRef = useRef({ pageNum: 1, pageSize: 20 });
  const requestedVersionId = useRef<SkillId>();
  const versionDetailSequence = useRef(0);
  const activeSkillId = useRef<SkillId>();
  const packageActionRef = useRef<string>();
  const [packageAction, setPackageAction] = useState<string>();

  const beginPackageAction = (action: string) => {
    if (packageActionRef.current) return false;
    packageActionRef.current = action;
    setPackageAction(action);
    return true;
  };
  const endPackageAction = (action: string) => {
    if (packageActionRef.current !== action) return;
    packageActionRef.current = undefined;
    setPackageAction(undefined);
  };
  const packageBusy = !!packageAction;

  const rememberSkillLabel = useCallback((id: SkillId, label: string) => {
    setRelationSkillLabels((current) => current[id] === label ? current : { ...current, [id]: label });
  }, []);
  const rememberVersionLabel = useCallback((id: SkillId, label: string) => {
    setRelationVersionLabels((current) => current[id] === label ? current : { ...current, [id]: label });
  }, []);

  const hydrateRelationLabels = useCallback(async (nextDraft: SkillDraftDetail) => {
    const sequence = ++relationLabelSequence.current;
    const skillLabels: Record<string, string> = {};
    const versionLabels: Record<string, string> = {};
    for (const relation of nextDraft.relations || []) {
      skillLabels[relation.childSkillId] = relation.relationKey || `Skill #${relation.childSkillId}`;
      versionLabels[relation.childVersionId] = `Version #${relation.childVersionId}`;
    }
    setRelationSkillLabels({ ...skillLabels });
    setRelationVersionLabels({ ...versionLabels });
    const versionIds = [...new Set((nextDraft.relations || []).map((relation) => relation.childVersionId))];
    if (!versionIds.length) return;
    try {
      const response = await getSkillDependencyLabels(nextDraft.skillId, versionIds);
      if (sequence !== relationLabelSequence.current) return;
      for (const label of response.data || []) {
        skillLabels[label.childSkillId] = `${label.childSkillName} (${label.childSkillCode})`;
        versionLabels[label.childVersionId] = `${label.childVersionCode}${label.current ? ' (current)' : ''}`;
      }
    } catch {
      // 标签接口不可用时保留稳定 ID，不清空已选关系。
    }
    if (sequence !== relationLabelSequence.current) return;
    setRelationSkillLabels({ ...skillLabels });
    setRelationVersionLabels({ ...versionLabels });
  }, []);

  const loadVersionPage = useCallback(async (pageNum: number, pageSize: number, force = false) => {
    if (!open || !skill) return;
    const sequence = ++versionListSequence.current;
    setVersionLoading(true);
    try {
      const response = await listSkillVersions({ skillId: skill.id, pageNum, pageSize }, { force });
      if (sequence !== versionListSequence.current) return;
      const rows = response.data || [];
      setVersions(rows);
      setVersionTotal(Number(response.total || 0));
      setCurrentVersionId(response.currentVersionId ?? null);
    } catch (cause: any) {
      if (sequence === versionListSequence.current) message.error(cause?.message || 'Failed to load version list');
    } finally {
      if (sequence === versionListSequence.current) setVersionLoading(false);
    }
  }, [open, skill]);

  const load = useCallback(async (force = false) => {
    if (!open || !skill) return;
    const requestedSkillId = skill.id;
    const sequence = ++loadSequence.current;
    const versionSequence = ++versionListSequence.current;
    const { pageNum, pageSize } = versionPageRef.current;
    setLoading(true);
    setError('');
    try {
      const [versionResponse, draftResponse, modelResponse] = await Promise.all([
        listSkillVersions({ skillId: requestedSkillId, pageNum, pageSize }, { force }),
        getSkillDraft(requestedSkillId, undefined, { force }),
        listSkillTextModels({ force })
      ]);
      if (sequence !== loadSequence.current) return;
      const nextDraft = draftResponse.data;
      if (versionSequence === versionListSequence.current) {
        const rows = versionResponse.data || [];
        setVersions(rows);
        setVersionTotal(Number(versionResponse.total || 0));
        setCurrentVersionId(versionResponse.currentVersionId ?? null);
      }
      setModels((modelResponse.data || []).filter((item) => item.modelCode));
      setDraft(nextDraft);
      form.setFieldsValue(assertAuthoringDraft(nextDraft));
      await hydrateRelationLabels(nextDraft);
      setDirty(false);
      setValidation(undefined);
    } catch (cause: any) {
      if (sequence === loadSequence.current) setError(cause?.message || 'Failed to load version package');
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, [form, hydrateRelationLabels, open, skill]);

  useEffect(() => {
    if (open) {
      activeSkillId.current = skill?.id;
      versionDetailSequence.current += 1;
      requestedVersionId.current = undefined;
      setVersionDetail(undefined);
      setCurrentVersionId(skill?.currentVersionId ?? null);
      load();
    }
    else {
      loadSequence.current += 1;
      versionListSequence.current += 1;
      relationLabelSequence.current += 1;
      versionDetailSequence.current += 1;
      activeSkillId.current = undefined;
      requestedVersionId.current = undefined;
      versionPageRef.current = { pageNum: 1, pageSize: 20 };
      form.resetFields();
      publishForm.resetFields();
      setDraft(undefined);
      setVersions([]);
      setVersionTotal(0);
      setVersionPageNum(1);
      setVersionPageSize(20);
      setVersionLoading(false);
      setCurrentVersionId(null);
      packageActionRef.current = undefined;
      setPackageAction(undefined);
      setRelationSkillLabels({});
      setRelationVersionLabels({});
      setValidation(undefined);
      setPendingActivationId(undefined);
      setTryRunOpen(false);
      setVersionDetail(undefined);
      setDirty(false);
      setError('');
    }
  }, [form, load, open, publishForm, skill?.currentVersionId, skill?.id]);

  const fixedStyleContract = skill?.skillCode === 'style_reference_analysis';
  const definitionJson = Form.useWatch('definitionJson', form);
  const outputSchemaJson = Form.useWatch('outputSchemaJson', form);
  const executionOptions = useMemo(() => {
    try {
      return JSON.parse(definitionJson || '{}') || {};
    } catch {
      return {};
    }
  }, [definitionJson]);
  const changeExecutionOption = (key: 'stream' | 'structuredOutputEnabled', value: boolean) => {
    if (parseJson(definitionJson, 'Definition JSON', true)) {
      message.error('Fix the definition JSON first');
      return;
    }
    form.setFieldValue('definitionJson', key === 'structuredOutputEnabled'
      ? withSkillTextOutputMode(executionOptions, value ? 'JSON' : 'TEXT')
      : JSON.stringify({ ...executionOptions, stream: value }, null, 2));
    setDirty(true);
    setValidation(undefined);
  };

  const defaultModelCode = Form.useWatch('defaultModelCode', form);
  const outputKind = outputKindOf(definitionJson);
  const watchedModelCodes = Form.useWatch('selectableModelCodes', form);
  const selectableModelCodes = useMemo(() => watchedModelCodes || [], [watchedModelCodes]);
  const eligibleModels = useMemo(() => models.filter((model) =>
    !model.modelType || model.modelType.toUpperCase() === outputKind
    || selectableModelCodes.includes(model.modelCode)), [models, outputKind, selectableModelCodes]);
  const selectedModels = useMemo(() => selectableModelCodes
    .map((code: string) => models.find((item) => item.modelCode === code))
    .filter((item): item is SkillTextModelOption => !!item), [models, selectableModelCodes]);

  const packagePayload = async () => {
    if (!skill || !draft) throw new Error('Draft not loaded yet. Try again later');
    const values = await form.validateFields();
    const schemaError = parseJson(values.inputSchemaJson, 'Input schema', true)
      || parseJson(values.outputSchemaJson, 'Output schema', true)
      || (values.definitionJson?.trim() ? parseJson(values.definitionJson, 'Definition JSON', true) : undefined);
    if (schemaError) throw new Error(schemaError);
    const resourceError = validateResources(values.resources);
    if (resourceError) throw new Error(resourceError);
    if (values.maxOutputTokens + values.safetyMarginTokens >= values.contextWindowTokens) {
      form.setFields([{ name: 'contextWindowTokens', errors: ['Context window must exceed the sum of output limit and safety margin'] }]);
      throw new Error('Output limit and safety margin must be smaller than the context window');
    }
    const modelCodes = [...new Set(values.selectableModelCodes || [])];
    if (!values.defaultModelCode || !modelCodes.includes(values.defaultModelCode)) {
      form.setFields([{ name: 'defaultModelCode', errors: ['Default model must be among the selectable models'] }]);
      throw new Error('Default model must be among the selectable models');
    }
    const selectedKind = outputKindOf(values.definitionJson);
    if (modelCodes.some((code) => {
      const model = models.find((item) => item.modelCode === code);
      return model?.modelType && model.modelType.toUpperCase() !== selectedKind;
    })) {
      form.setFields([{ name: 'selectableModelCodes', errors: ['Selectable models do not match the output type'] }]);
      throw new Error('Selectable models do not match the output type; adjust the models first');
    }
    if (fixedStyleContract && modelCodes.some((code) => !models.some((model) =>
      model.modelCode === code && acceptsStyleImage(model)))) {
      form.setFields([{ name: 'selectableModelCodes', errors: ['Style analysis needs a text model that supports image input'] }]);
      throw new Error('Remove or replace models that do not support image input');
    }
    if (modelCodes.length > 20 || modelCodes.some((code) => !models.find((model) =>
      model.modelCode === code && model.available))) {
      form.setFields([{ name: 'selectableModelCodes', errors: ['Too many selectable models or disabled entries included'] }]);
      throw new Error('Selectable models include disabled ones; replace them first');
    }
    return {
      ...values, skillId: skill.id, baseVersionId: draft.baseVersionId,
      modelConfigJson: draft.modelConfigJson,
      modelCode: values.defaultModelCode, selectableModelCodes: modelCodes,
      resources: values.resources || [], relations: values.relations || []
    };
  };

  const saveDraft = async () => {
    if (!skill || !beginPackageAction('save')) return;
    setSaving(true);
    try {
      const payload = await packagePayload();
      const response = await saveSkillDraft({
        ...payload, draftId: draft?.draftId, draftDigest: draft?.draftDigest
      });
      const nextDraft = response.data;
      setDraft(nextDraft);
      form.setFieldsValue(assertAuthoringDraft(nextDraft));
      setDirty(false);
      setValidation(undefined);
      message.success('Draft saved; current execution version unchanged');
    } catch (cause: any) {
      message.error(cause?.message || 'Failed to save draft');
    } finally {
      setSaving(false);
      endPackageAction('save');
    }
  };

  const validateDraft = async () => {
    if (!beginPackageAction('validate')) return;
    setValidating(true);
    try {
      const payload = await packagePayload();
      const response = await validateSkillDraft(payload, { force: true });
      setValidation(response.data);
      if (response.data.valid) message.success('Draft validation passed');
      else message.error('Draft validation failed');
    } catch (cause: any) {
      message.error(cause?.message || 'Draft validation failed');
    } finally {
      setValidating(false);
      endPackageAction('validate');
    }
  };

  const discardDraft = async (baseVersionId?: SkillId, baseVersionCode?: string) => {
    if (!skill || !draft?.draftId || !draft.draftDigest || !beginPackageAction('discard')) return;
    setDiscarding(true);
    if (baseVersionId) setSeedingVersionId(baseVersionId);
    try {
      await discardSkillDraft(skill.id, draft.draftId, draft.draftDigest);
      const response = await getSkillDraft(skill.id, baseVersionId, { force: true });
      const nextDraft = response.data;
      setDraft(nextDraft);
      form.setFieldsValue(assertAuthoringDraft(nextDraft));
      await hydrateRelationLabels(nextDraft);
      setDirty(false);
      setValidation(undefined);
      if (nextDraft.draftId) {
        message.warning('New active draft detected; edit base version not switched');
      } else if (baseVersionId) {
        message.success(`Original draft discarded; editing based on ${baseVersionCode || nextDraft.baseVersionCode || baseVersionId} `);
      } else {
        message.success('Draft discarded and restored to the current version edit seed');
      }
    } catch (cause: any) {
      message.error(cause?.message || 'Failed to discard draft');
    } finally {
      setDiscarding(false);
      if (baseVersionId) setSeedingVersionId(undefined);
      endPackageAction('discard');
    }
  };

  const canPublish = !!draft?.draftId && !!draft.draftDigest && !dirty
    && validation?.valid === true && validation.draftDigest === draft.draftDigest;

  const publishDraft = async () => {
    if (!draft?.draftId || !draft.draftDigest || !beginPackageAction('publish')) return;
    setPublishing(true);
    try {
      const { versionCode } = await publishForm.validateFields();
      const response = await publishSkillDraft(draft.draftId, draft.draftDigest, versionCode.trim());
      setPendingActivationId(response.data.id);
      message.success('New version published; it runs only after you switch explicitly');
      setPublishOpen(false);
      setTryRunOpen(false);
      publishForm.resetFields();
      versionPageRef.current = { pageNum: 1, pageSize: versionPageRef.current.pageSize };
      setVersionPageNum(1);
      await load(true);
      await onChanged?.();
    } catch (cause: any) {
      message.error(cause?.message || 'Failed to publish version');
    } finally {
      setPublishing(false);
      endPackageAction('publish');
    }
  };

  const activateVersion = async (version: SkillVersionSummary) => {
    if (!skill || String(version.id) === String(currentVersionId) || !beginPackageAction('activate')) return;
    const expectedCurrentVersionId = currentVersionId;
    setActivatingId(version.id);
    try {
      await activateSkillVersion(skill.id, version.id, expectedCurrentVersionId);
      setCurrentVersionId(version.id);
      setVersions((current) => current.map((item) => ({ ...item, current: String(item.id) === String(version.id) })));
      if (String(pendingActivationId) === String(version.id)) setPendingActivationId(undefined);
      message.success(`Switched to ${version.versionCode}`);
      const page = versionPageRef.current;
      await loadVersionPage(page.pageNum, page.pageSize, true);
      await onChanged?.();
    } catch (cause: any) {
      message.error(cause?.message || 'Failed to switch version');
      const page = versionPageRef.current;
      await loadVersionPage(page.pageNum, page.pageSize, true);
    } finally {
      setActivatingId(undefined);
      endPackageAction('activate');
    }
  };

  const openVersion = async (version: SkillVersionSummary) => {
    if (!open || !skill) return;
    const skillId = skill.id;
    const sequence = ++versionDetailSequence.current;
    requestedVersionId.current = version.id;
    setVersionDetailLoading(true);
    try {
      const response = await getSkillVersion(version.id);
      if (sequence !== versionDetailSequence.current
        || String(activeSkillId.current) !== String(skillId)
        || String(requestedVersionId.current) !== String(version.id)) return;
      setVersionDetail(response.data);
    } catch (cause: any) {
      if (sequence === versionDetailSequence.current
        && String(activeSkillId.current) === String(skillId)
        && String(requestedVersionId.current) === String(version.id)) {
        message.error(cause?.message || 'Failed to load version details');
      }
    } finally {
      if (sequence === versionDetailSequence.current
        && String(activeSkillId.current) === String(skillId)
        && String(requestedVersionId.current) === String(version.id)) setVersionDetailLoading(false);
    }
  };

  const closeVersionDetail = () => {
    versionDetailSequence.current += 1;
    requestedVersionId.current = undefined;
    setVersionDetailLoading(false);
    setVersionDetail(undefined);
  };

  const loadVersionSeed = async (version: SkillVersionSummary) => {
    if (!skill) return;
    const sequence = ++loadSequence.current;
    setLoading(true);
    setSeedingVersionId(version.id);
    try {
      const response = await getSkillDraft(skill.id, version.id, { force: true });
      if (sequence !== loadSequence.current) return;
      const nextDraft = response.data;
      setDraft(nextDraft);
      form.setFieldsValue(assertAuthoringDraft(nextDraft));
      await hydrateRelationLabels(nextDraft);
      setDirty(false);
      setValidation(undefined);
      if (nextDraft.draftId) {
        message.warning(String(nextDraft.baseVersionId) === String(version.id)
          ? 'The server returned the current active draft; no new edit seed created'
          : 'There is still an active draft; not switched to the selected version. Discard the current draft first');
      } else {
        message.success(`Created from ${version.versionCode} an unsaved edit seed`);
      }
    } catch (cause: any) {
      if (sequence === loadSequence.current) message.error(cause?.message || 'Failed to load version edit seed');
    } finally {
      if (sequence === loadSequence.current) {
        setLoading(false);
        setSeedingVersionId(undefined);
      }
    }
  };

  const requestDraftReplacement = (
    title: string,
    content: string,
    action: () => void | Promise<void>,
    danger = false
  ) => {
    if (packageActionRef.current) {
      message.warning('A version operation is in progress. Please wait');
      return;
    }
    if (!dirty) {
      void action();
      return;
    }
    Modal.confirm({
      title,
      content,
      okText: 'Discard and continue',
      okButtonProps: danger ? { danger: true } : undefined,
      cancelText: 'Keep editing',
      onOk: action
    });
  };

  const startFromVersion = (version: SkillVersionSummary) => {
    if (draft?.draftId) {
      if (!draft.draftDigest) {
        message.error('Active draft lacks a digest. Refresh before acting');
        return;
      }
      Modal.confirm({
        title: 'An active draft exists. Confirm first',
        content: `Only after discarding the saved draft can you start a new edit from ${version.versionCode}. Unsaved changes are lost too.`,
        okText: 'Discard and continue',
        okButtonProps: { danger: true },
        cancelText: 'Keep draft',
        onOk: () => discardDraft(version.id, version.versionCode)
      });
      return;
    }
    requestDraftReplacement(
      `Discard unsaved changes and edit based on ${version.versionCode}?`,
      'The server allows only one active draft; continuing reuses it and creates no second one.',
      () => loadVersionSeed(version)
    );
  };

  const close = () => {
    requestDraftReplacement('Discard unsaved changes?', 'The draft keeps the content last saved on the server.', () => {
      closeVersionDetail();
      onClose();
    }, true);
  };

  const refresh = () => requestDraftReplacement(
    'Discard unsaved changes and refresh?',
    'Refreshing reloads the draft from the server; unsaved content is lost.',
    () => load(true),
    true
  );

  const versionColumns: ColumnsType<SkillVersionSummary> = [
    { title: 'Version', dataIndex: 'versionCode', render: (value, row) => <Space>
      <Typography.Text strong={String(row.id) === String(currentVersionId)}>{value}</Typography.Text>
      {String(row.id) === String(currentVersionId) && <Tag color="success">Current</Tag>}
    </Space> },
    { title: 'Publish status', dataIndex: 'publishStatus', width: 110, render: (value) => <Tag>{value}</Tag> },
    { title: 'Package digest', dataIndex: 'packageDigest', ellipsis: true, render: (value) => <Typography.Text
      type="secondary" copyable={{ text: value }}>{value?.slice(0, 12) || '--'}</Typography.Text> },
    { title: 'Published at', dataIndex: 'createTime', width: 170 },
    { title: 'Published by', dataIndex: 'createBy', width: 110, render: (value) => value || '--' },
    { title: 'Actions', key: 'action', width: 310, fixed: 'right', render: (_, row) => <Space>
      <Button type="link" icon={<EyeOutlined />} loading={versionDetailLoading}
        onClick={() => openVersion(row)}>View</Button>
      {canEdit && <Button type="link" disabled={packageBusy} loading={String(seedingVersionId) === String(row.id)}
        onClick={() => startFromVersion(row)}>Edit from this version</Button>}
      {canEdit && String(row.id) !== String(currentVersionId) && <Popconfirm title={`Switch ${row.versionCode} to the current execution version?`}
        description="Affects only new runs after switching; history runs stay bound to their version." onConfirm={() => activateVersion(row)}>
        <Button type="link" disabled={packageBusy}
          loading={String(activatingId) === String(row.id)}>Switch</Button>
      </Popconfirm>}
    </Space> }
  ];

  return <>
    <Drawer width="min(1180px, 100vw)" open={open} onClose={close} destroyOnClose={false}
      title={skill ? `${skill.name} · Version package` : 'Skill version package'}
      extra={<Button icon={<ReloadOutlined />} disabled={packageBusy} loading={loading}
        onClick={refresh}>Refresh</Button>}>
      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
      <Spin spinning={loading}>
        <Alert type="info" showIcon style={{ marginBottom: 16 }}
          message="Draft, publish and enable are independent"
          description="Saving a draft does not affect runs; after validation publish it as an immutable version, then still switch explicitly in version history." />
        <Steps size="small" style={{ marginBottom: 20 }} current={pendingActivationId
          ? 2 : validation?.valid && validation.draftDigest === draft?.draftDigest && !dirty ? 1 : 0} items={[
          { title: 'Save draft', description: 'Saves edits only' },
          { title: 'Validate and publish', description: 'Creates an immutable version' },
          { title: 'Explicit switch', description: 'New runs start using it' }
        ]} />
        {pendingActivationId && <Alert type="warning" showIcon style={{ marginBottom: 16 }}
          message="New version published but not enabled yet"
          description="Check the version content under “Current & history”, then switch." />}
        <Tabs items={[
          {
            key: 'draft', label: <Space><SaveOutlined />Edit draft</Space>, children: <>
              {draft && <Descriptions size="small" bordered column={4} style={{ marginBottom: 16 }} items={[
                { key: 'code', label: 'Stable code', children: draft.skillCode },
                { key: 'base', label: 'Based on version', children: draft.baseVersionCode || 'Unpublished' },
                { key: 'scope', label: 'Invocation scope', children: draft.invocationScope },
                { key: 'executor', label: 'Executor', children: draft.executorType },
                { key: 'digest', label: 'Draft digest', span: 3, children: <Typography.Text copyable>
                  {draft.draftDigest || 'Not saved yet'}</Typography.Text> },
                { key: 'time', label: 'Updated at', children: draft.updateTime || '--' }
              ]} />}
              <Form form={form} layout="vertical" disabled={!canEdit || !draft || packageBusy}
                onValuesChange={() => { setDirty(true); setValidation(undefined); }}>
                <Form.Item label="Output type" extra="Choose text, image or video; models are filtered by output type.">
                  <Select value={outputKind} options={[{ value: 'TEXT', label: 'Text' },
                    { value: 'IMAGE', label: 'Image' }, { value: 'VIDEO', label: 'Video' }]}
                    onChange={(next: 'TEXT' | 'IMAGE' | 'VIDEO') => {
                      form.setFieldValue('definitionJson', withOutputKind(form.getFieldValue('definitionJson'), next));
                      form.setFieldsValue({ selectableModelCodes: [], defaultModelCode: undefined });
                      setDirty(true); setValidation(undefined);
                    }} />
                </Form.Item>
                <Row gutter={16}>
                  <Col xs={24} md={12}><Form.Item name="selectableModelCodes" label="Selectable models (up to 20)"
                    rules={[{ required: true, message: 'Select at least one model' }]}>
                    <Select mode="multiple" showSearch optionFilterProp="label" maxCount={20}
                    onChange={(codes: string[]) => {
                        if (!codes.includes(form.getFieldValue('defaultModelCode'))) {
                          form.setFieldValue('defaultModelCode', codes.find((code) =>
                            models.find((model) => model.modelCode === code)?.available));
                        }
                      }} options={eligibleModels.filter((model) => !fixedStyleContract || acceptsStyleImage(model)
                        || selectableModelCodes.includes(model.modelCode)).map((model) => ({
                        value: model.modelCode,
                        disabled: (!model.available && !selectableModelCodes.includes(model.modelCode))
                          || (!!model.modelType && model.modelType.toUpperCase() !== outputKind),
                        label: `${model.modelName || model.modelCode} (${model.modelCode})${model.available
                          ? '' : ` · ${model.unavailableReason || 'Disabled, needs replacement'}`}`
                      }))} />
                  </Form.Item></Col>
                  <Col xs={24} md={12}><Form.Item name="defaultModelCode" label="Default model"
                    rules={[{ required: true, message: 'Select a default model' }]}>
                    <Select showSearch optionFilterProp="label" options={selectedModels.map((model) => ({
                      value: model.modelCode, disabled: !model.available || (fixedStyleContract && !acceptsStyleImage(model))
                        || (!!model.modelType && model.modelType.toUpperCase() !== outputKind),
                      label: `${model.modelName || model.modelCode}${model.available ? '' : ' (disabled, needs replacement)'}`
                    }))} />
                  </Form.Item></Col>
                </Row>
                {selectedModels.some((model) => !model.available) && <Alert type="warning" showIcon
                  style={{ marginBottom: 16 }} message="Referenced models include disabled ones"
                  description="Disabled models are kept only for history version audit; remove or replace them before validating and publishing." />}
                <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
                  {selectedModels.map((model) => <Col xs={24} md={12} key={model.modelCode}><Card size="small"
                    title={<Space><Avatar size="small" src={model.modelLogo || model.providerLogo} />
                      <Typography.Text>{model.modelName || model.modelCode}</Typography.Text>
                      {model.modelCode === defaultModelCode && <Tag color="blue">Default</Tag>}
                      {!model.available && <Tag color="error">Disabled</Tag>}</Space>}>
                    <Typography.Paragraph type="secondary" style={{ marginBottom: 4 }}>
                      {model.providerName || 'Unknown provider'} · {modelCapabilityText(model)}
                    </Typography.Paragraph>
                    <Typography.Text>{modelPriceText(model)}</Typography.Text>
                  </Card></Col>)}
                </Row>
                <Form.Item name="skillMarkdown" label="Main file · SKILL.md"
                  extra="Main document of skill description and usage boundaries; part of the immutable version after publishing."
                  rules={[{ required: true, whitespace: true, message: 'Enter SKILL.md content' }]}>
                  <Input.TextArea rows={14} maxLength={102400} showCount />
                </Form.Item>
                <Form.Item name="systemPrompt" label="System prompt · system_prompt.md" rules={[{ required: true, message: 'Enter the system prompt' }]}>
                  <Input.TextArea rows={12} maxLength={100000} showCount />
                </Form.Item>
                <Row gutter={16}>
                  <Col span={12}>
                    <Form.Item label="Streaming call">
                      <Select value={fixedStyleContract || executionOptions.stream === false ? 'complete' : 'stream'}
                        disabled={!canEdit || fixedStyleContract}
                        options={[{ value: 'stream', label: 'On' }, { value: 'complete', label: 'Close' }]}
                        onChange={(value) => changeExecutionOption('stream', value === 'stream')} />
                    </Form.Item>
                  </Col>
                  {outputKind === 'TEXT' && <Col span={12}>
                    <Form.Item label="Output format">
                      <Select value={fixedStyleContract ? 'JSON' : skillTextOutputMode(executionOptions, outputSchemaJson)}
                        disabled={!canEdit || fixedStyleContract}
                        options={[{ value: 'TEXT', label: 'Plain text body' }, { value: 'JSON', label: 'Structured JSON' }]}
                        onChange={(value) => changeExecutionOption('structuredOutputEnabled', value === 'JSON')} />
                    </Form.Item>
                  </Col>}
                </Row>
                {fixedStyleContract && <Card size="small" title="Fixed input and output" style={{ marginBottom: 16 }}>
                  <Typography.Paragraph type="secondary">
                    Input is an uploaded reference image. Edit the analysis prompt and choose a text model that supports image input.
                    Results include asset name, trait description, a style prompt reusable for scenes/characters/props, and usage notes.
                  </Typography.Paragraph>
                  <Typography.Text strong>Output example</Typography.Text>
                  <Input.TextArea value={styleOutputExample} readOnly rows={7} aria-label="Style analysis output example" />
                </Card>}
                <Button disabled={false} style={{ marginBottom: 16 }} onClick={() => setAdvancedOpen((current) => !current)}>
                  {advancedOpen ? 'Collapse advanced settings' : 'Expand advanced settings · schema, resources, steps and limits'}
                </Button>
                <div style={{ display: advancedOpen ? 'block' : 'none' }}>
                <Tabs items={[
                  { key: 'input', label: 'Input parameters', forceRender: true, children: <Form.Item name="inputSchemaJson"
                    rules={[{ validator: (_, value) => validateSkillSchema(value) }]}><ContractEditor
                      key={`${open}:${skill?.id}:${draft?.baseVersionId}:${draft?.draftId}`}
                      direction="Input" disabled={!canEdit} fixedFields={fixedStyleContract} /></Form.Item> },
                  { key: 'output', label: 'Output parameters', forceRender: true, children: <Form.Item name="outputSchemaJson"
                    rules={[{ validator: (_, value) => validateSkillSchema(value) }]}><ContractEditor
                      key={`${open}:${skill?.id}:${draft?.baseVersionId}:${draft?.draftId}`}
                      direction="Output" disabled={!canEdit} fixedFields={fixedStyleContract} /></Form.Item> },
                  { key: 'definition', label: 'Execution definition', forceRender: true, children: <Form.Item name="definitionJson"
                    rules={[{ validator: (_, value) => {
                      const errorMessage = value?.trim() ? parseJson(value, 'Definition JSON', true) : undefined;
                      return errorMessage ? Promise.reject(new Error(errorMessage)) : Promise.resolve();
                    } }]}>{fixedStyleContract ? <Input.TextArea readOnly rows={8} /> : <StructuredValueEditor objectOnly emptyText="Configure the execution definition by field; unmodified legacy fields are kept as is." />}</Form.Item> }
                ]} />
                <Row gutter={16}>
                  <Col xs={24} md={8}><Form.Item name="maxOutputTokens" label="Output token limit"
                    rules={[{ required: true }]}><InputNumber min={1} max={1600000} precision={0}
                      style={{ width: '100%' }} /></Form.Item></Col>
                  <Col xs={24} md={8}><Form.Item name="contextWindowTokens" label="Context window"
                    rules={[{ required: true }]}><InputNumber min={1024} max={1600000} precision={0}
                      style={{ width: '100%' }} /></Form.Item></Col>
                  <Col xs={24} md={8}><Form.Item name="safetyMarginTokens" label="Safety margin"
                    rules={[{ required: true }]}><InputNumber min={0} max={1600000} precision={0}
                      style={{ width: '100%' }} /></Form.Item></Col>
                </Row>
                <Divider orientation="left">Reference resources and routes</Divider>
                <Form.Item name="resources" rules={[{ validator: (_, value) => {
                  const resourceError = validateResources(value);
                  return resourceError ? Promise.reject(new Error(resourceError)) : Promise.resolve();
                } }]}><SkillResourceEditor /></Form.Item>
                <Divider orientation="left">Fixed child Skills</Divider>
                <Form.List name="relations">{(fields, { add, remove }) => <Space direction="vertical"
                  size={8} style={{ width: '100%' }}>
                  {skill && fields.map(({ key, name }) => <SkillRelationEditor key={key} name={name}
                      parentSkillId={skill.id} form={form} disabled={!canEdit || packageBusy}
                      skillLabels={relationSkillLabels} versionLabels={relationVersionLabels}
                      onSkillLabel={rememberSkillLabel} onVersionLabel={rememberVersionLabel}
                      onRemove={() => remove(name)} />)}
                  {canEdit && <Button type="dashed" block disabled={packageBusy || fields.length >= 16}
                    onClick={() => add({ requiredFlag: true })}>Add child Skill ({fields.length}/16)</Button>}
                  <Typography.Text type="secondary">Relations are fixed and immutable after publishing; the server still checks version ownership, invocation scope and availability.</Typography.Text>
                </Space>}</Form.List>
                </div>
              </Form>
              {validation && <Space direction="vertical" size={12} style={{ width: '100%', marginTop: 16 }}>
                <Alert type={validation.valid ? 'success' : 'error'} showIcon
                  message={validation.valid ? 'Draft validation passed' : 'Draft validation failed'}
                  description={<Typography.Text>Draft digest: {validation.draftDigest || '--'}</Typography.Text>} />
                {issueList('Error', validation.errors || [], '#cf1322')}
                {issueList('Warning', validation.warnings || [], '#d48806')}
              </Space>}
              {canEdit && <Space wrap style={{ marginTop: 20 }}>
                <Button type="primary" icon={<SaveOutlined />} disabled={packageBusy}
                  loading={saving} onClick={saveDraft}>Save draft</Button>
                {draft?.draftId && draft.draftDigest && <Popconfirm
                  title="Discard the saved draft?"
                  description="This cannot be undone; the saved draft and unsaved edits are lost, after which the current execution version is reloaded as the edit seed."
                  okText="Discard draft" okButtonProps={{ danger: true }} cancelText="Cancel"
                  onConfirm={() => discardDraft()}>
                  <Button danger disabled={packageBusy} loading={discarding}>Discard draft</Button>
                </Popconfirm>}
                <Button icon={<CheckCircleOutlined />} disabled={packageBusy}
                  loading={validating} onClick={validateDraft}>Validate current content</Button>
                <Button disabled={packageBusy || !canPublish}
                  onClick={() => setTryRunOpen(true)}>Sample trial run</Button>
                <Button icon={<RocketOutlined />} disabled={packageBusy || !canPublish}
                  onClick={async () => {
                    if (!skill) return;
                    const id = skill.id;
                    try {
                      const history = await allSkillVersions(id);
                      if (String(activeSkillId.current) !== String(id)) return;
                      publishForm.setFieldsValue({ versionCode: suggestVersion(history) });
                      setPublishOpen(true);
                    } catch { message.error('Failed to read version history. Please retry'); }
                  }}>Publish new version</Button>
                {!canPublish && <Typography.Text type="secondary">Save the draft and validate the saved digest first</Typography.Text>}
              </Space>}
            </>
          },
          {
            key: 'versions', label: `Current & history (${versionTotal})`, children: <Table
              rowKey="id" loading={versionLoading} dataSource={versions} columns={versionColumns}
              pagination={{ current: versionPageNum, pageSize: versionPageSize, total: versionTotal,
                showSizeChanger: true, showTotal: (total) => `Total ${total} versions`,
                onChange: (pageNum, pageSize) => {
                  versionPageRef.current = { pageNum, pageSize };
                  setVersionPageNum(pageNum);
                  setVersionPageSize(pageSize);
                  loadVersionPage(pageNum, pageSize);
                } }}
              scroll={{ x: 900 }} locale={{ emptyText: 'No published versions' }} />
          }
        ]} />
      </Spin>
    </Drawer>

    <TryRunModal open={tryRunOpen} memberType="SKILL" memberId={skill?.id} draftId={draft?.draftId}
      draftDigest={draft?.draftDigest} defaultModelCode={draft?.defaultModelCode || draft?.modelCode}
      allowedModelCodes={draft?.selectableModelCodes}
      outputKind={outputKind} onClose={() => setTryRunOpen(false)}
      onOpenRunRecords={onOpenRunRecords ? (target) => {
        if (target.kind !== 'GENERIC_RUNTIME' || target.memberType !== 'SKILL') {
          message.error('Skill draft returned a mismatched run record type');
          return;
        }
        setTryRunOpen(false);
        onOpenRunRecords(target.runId);
      } : undefined} />

    <Modal title="Publish immutable version" open={publishOpen} onCancel={() => setPublishOpen(false)}
      onOk={publishDraft} confirmLoading={publishing} okButtonProps={{ disabled: packageBusy }}
      cancelButtonProps={{ disabled: packageBusy }} okText="Publish (do not switch yet)" destroyOnClose>
      <Alert type="warning" showIcon style={{ marginBottom: 16 }} message="Content cannot be modified after publishing"
        description="Publishing only creates a version; it does not change the current execution version automatically." />
      <Form form={publishForm} layout="vertical">
        <Form.Item name="versionCode" label="Version number" rules={[
          { required: true, message: 'Enter a version number' },
          { pattern: SEMVER_PATTERN, message: 'Enter a strict SemVer 2.0.0 version number' }
        ]}><Input placeholder="e.g. 1.2.0" maxLength={64} /></Form.Item>
      </Form>
    </Modal>

    <Drawer width="min(980px, 100vw)" open={!!versionDetail} onClose={closeVersionDetail}
      title={versionDetail ? `${versionDetail.skillCode} @ ${versionDetail.versionCode}` : 'Version details'}>
      {versionDetail && <>
        <Descriptions bordered size="small" column={3} items={[
          { key: 'current', label: 'Current version', children: String(versionDetail.id) === String(currentVersionId)
            ? <Tag color="success">Yes</Tag> : 'No' },
          { key: 'status', label: 'Status', children: versionDetail.status === '0' ? 'Enabled' : 'Disabled' },
          { key: 'publish', label: 'Release scope', children: versionDetail.publishStatus },
          { key: 'outputKind', label: 'Output type', children: outputKindOf(versionDetail.definitionJson) },
          { key: 'model', label: 'Default model', children: versionDetail.defaultModelCode || versionDetail.modelCode },
          { key: 'models', label: 'Available models', span: 2, children: <Space wrap>
            {(versionDetail.selectableModelCodes?.length ? versionDetail.selectableModelCodes
              : [versionDetail.modelCode]).map((code) => <Tag key={code}
                color={code === versionDetail.defaultModelCode ? 'blue' : undefined}>{code}</Tag>)}
          </Space> },
          { key: 'scope', label: 'Invocation scope', children: versionDetail.invocationScope },
          { key: 'executor', label: 'Executor', children: versionDetail.executorType },
          { key: 'digest', label: 'Package digest', span: 3, children: <Typography.Text copyable>
            {versionDetail.packageDigest}</Typography.Text> }
        ]} />
        <Divider orientation="left">SKILL.md</Divider>
        <Typography.Paragraph copyable style={{ whiteSpace: 'pre-wrap', maxHeight: 360,
          overflow: 'auto', overflowWrap: 'anywhere' }}>
          {versionDetail.skillMarkdown || 'This history version has no SKILL.md data'}
        </Typography.Paragraph>
        <Divider orientation="left">System prompt</Divider>
        <Typography.Paragraph copyable style={{ whiteSpace: 'pre-wrap', maxHeight: 360, overflow: 'auto' }}>
          {versionDetail.systemPrompt}
        </Typography.Paragraph>
        <Divider orientation="left">Schema and definition</Divider>
        <Tabs items={[
          { key: 'input', label: 'Input parameters', children: <ContractEditor disabled direction="Input"
            value={versionDetail.inputSchemaJson} /> },
          { key: 'output', label: 'Output parameters', children: <ContractEditor disabled direction="Output"
            value={versionDetail.outputSchemaJson} /> },
          { key: 'definition', label: 'Execution definition', children: <StructuredValueEditor disabled objectOnly
            value={versionDetail.definitionJson || '{}'} /> },
          { key: 'manifest', label: 'Manifest', children: <StructuredValueEditor disabled objectOnly
            value={versionDetail.manifestJson} /> }
        ]} />
        <Divider orientation="left">Immutable resources</Divider>
        <SkillResourceEditor disabled value={(versionDetail.resources || []).map((resource) => ({
          ...resource, content: resource.content || '', routeJson: resource.routeJson || '{}'
        }))} />
        <Divider orientation="left">Fixed child Skills</Divider>
        {readonlyRelations(versionDetail.relations || [])}
      </>}
    </Drawer>
  </>;
}
