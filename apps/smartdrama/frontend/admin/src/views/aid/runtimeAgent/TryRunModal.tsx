import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Descriptions, Form, Input, InputNumber, Modal, Select, Space, Tag, Typography, message } from 'antd';
import { request, wasRequestErrorReported } from '@/utils/request';
import { listSkillTextModels, type SkillTextModelOption } from '@/api/aid/skill';
import { listRuntimeAgentModelOptions, type GenericRuntimeTryRunReceipt,
  type RuntimeTryRunReceipt, type RuntimeTryRunRecordTarget } from '@/api/aid/legacyRuntimePlanAgent';
import StructuredValueEditor from '@/views/aid/skill/StructuredValueEditor';
import { useUserStore } from '@/store/useUserStore';
import RuntimeRunMedia from './RuntimeRunMedia';

const TRY_RUN_TIMEOUT_MS = 360_000;

interface Props {
  open: boolean;
  memberType: 'SKILL' | 'AGENT';
  memberId?: number | string;
  draftId?: number | string;
  draftDigest?: string;
  defaultModelCode?: string;
  allowedModelCodes?: string[];
  outputKind?: 'TEXT' | 'IMAGE' | 'VIDEO';
  onClose: () => void;
  onOpenRunRecords?: (target: RuntimeTryRunRecordTarget) => void;
}

interface Values {
  grantId: string;
  prompt: string;
  modelCode: string;
  capabilityCode?: string;
  projectId?: string;
  size?: string;
  aspectRatio?: string;
  expectedImageCount?: number;
  durationSeconds?: number;
}

interface TryRunRequestData {
  draftId: number | string;
  draftDigest: string;
  grantId: string;
  clientRequestId: string;
  modelCode: string;
  capabilityCode?: string;
  prompt: string;
  projectId?: string;
  size?: string;
  aspectRatio?: string;
  expectedImageCount?: number;
  durationSeconds?: number;
}

interface PendingSubmission {
  sessionKey: string;
  signature: string;
  values: Values;
  data: TryRunRequestData;
}

type SubmissionState = 'idle' | 'uncertain' | 'recovery' | 'completed';

function hasId(value: unknown) {
  return (typeof value === 'string' && /^[1-9][0-9]*$/.test(value))
    || (typeof value === 'number' && Number.isSafeInteger(value) && value > 0);
}

function invalidReceipt(messageText: string, uncertain: boolean) {
  const error = new Error(messageText) as Error & { submissionUncertain?: boolean };
  error.submissionUncertain = uncertain;
  return error;
}

function parseReceipt(value: unknown, pending: PendingSubmission): RuntimeTryRunReceipt {
  if (!value || typeof value !== 'object') throw invalidReceipt('The server returned no valid trial run receipt', true);
  const receipt = value as Record<string, unknown>;
  if (receipt.accepted !== true) {
    throw invalidReceipt('The server receipt lacks a valid acceptance confirmation; verify this submission via recovery', true);
  }
  if (receipt.requestClientRequestId !== pending.data.clientRequestId) {
    throw invalidReceipt('The server receipt does not match the current request ID and cannot be linked to this trial run', true);
  }
  if (typeof receipt.recoveryRequired !== 'boolean') {
    throw invalidReceipt('The server receipt lacks recovery status', true);
  }
  if (receipt.runType === 'GENERIC_RUNTIME') {
    if (!hasId(receipt.id)) throw invalidReceipt('General Runtime receipt lacks Run ID', true);
    if (receipt.recoveryRequired) {
      if (typeof receipt.clientRequestId !== 'string' || !receipt.clientRequestId.trim()) {
        throw invalidReceipt('General Runtime limited receipt lacks a persisted request identifier', true);
      }
    } else if (typeof receipt.status !== 'string' || !receipt.status.trim()) {
      throw invalidReceipt('General Runtime full receipt lacks run status', true);
    }
    return value as RuntimeTryRunReceipt;
  }
  if (receipt.runType === 'SKILL_ORCHESTRATOR') {
    if (!hasId(receipt.legacyRunId) || !hasId(receipt.runId)
      || String(receipt.legacyRunId) !== String(receipt.runId)) {
      throw invalidReceipt('Delegated Skill receipt lacks a consistent Legacy Run ID', true);
    }
    if (!receipt.recoveryRequired && (typeof receipt.status !== 'string' || !receipt.status.trim())) {
      throw invalidReceipt('Delegated Skill full receipt lacks run status', true);
    }
    return value as RuntimeTryRunReceipt;
  }
  throw invalidReceipt('The server returned an unknown trial run type', true);
}

function isCompleteGeneric(receipt: RuntimeTryRunReceipt): receipt is Extract<GenericRuntimeTryRunReceipt,
  { recoveryRequired: false }> {
  return receipt.runType === 'GENERIC_RUNTIME' && !receipt.recoveryRequired;
}

function newClientRequestId() {
  return crypto.randomUUID?.()
    || `admin-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isAmbiguousSubmissionError(cause: any) {
  const code = String(cause?.code || '').toUpperCase();
  const text = String(cause?.message || '').toLowerCase();
  const status = Number(cause?.response?.status || 0);
  return code === 'ECONNABORTED' || code === 'ETIMEDOUT' || code === 'ERR_NETWORK'
    || text === 'network error' || text.includes('timeout')
    || status >= 500;
}

/** 使用测试用户签发的一次性授权，对已保存草稿发起真实计费试运行。 */
export default function TryRunModal({ open, memberType, memberId, draftId, draftDigest, defaultModelCode,
  allowedModelCodes, outputKind = 'TEXT', onClose, onOpenRunRecords }: Props) {
  const adminUserId = useUserStore((state) => state.id);
  const [form] = Form.useForm<Values>();
  const [models, setModels] = useState<SkillTextModelOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<RuntimeTryRunReceipt>();
  const [submissionState, setSubmissionState] = useState<SubmissionState>('idle');
  const [submissionError, setSubmissionError] = useState('');
  const active = useRef(false);
  const modelSequence = useRef(0);
  const submissionStateRef = useRef<SubmissionState>('idle');
  const pendingSubmission = useRef<PendingSubmission>();
  const modelCode = Form.useWatch('modelCode', form);
  const selectedModel = models.find((item) => item.modelCode === modelCode);
  const capabilities = (selectedModel?.capabilities || []).filter((item) => item.enabled !== false);
  const sessionKey = `${memberType}:${String(memberId ?? '')}:${String(draftId ?? '')}:${draftDigest || ''}`;

  const changeSubmissionState = useCallback((state: SubmissionState) => {
    submissionStateRef.current = state;
    setSubmissionState(state);
  }, []);

  useEffect(() => {
    const sequence = ++modelSequence.current;
    if (!open) {
      setLoading(false);
      return;
    }
    const pending = pendingSubmission.current;
    const preserveUncertain = (submissionStateRef.current === 'uncertain'
      || submissionStateRef.current === 'recovery')
      && pending?.sessionKey === sessionKey;
    if (preserveUncertain && pending) {
      form.setFieldsValue(pending.values);
    } else {
      setModels([]);
      setReceipt(undefined);
      setSubmissionError('');
      changeSubmissionState('idle');
      pendingSubmission.current = undefined;
      form.resetFields();
      form.setFieldsValue({ modelCode: defaultModelCode, prompt: '', projectId: undefined,
        expectedImageCount: outputKind === 'IMAGE' ? 1 : undefined });
    }
    setLoading(true);
    void (memberType === 'SKILL' ? listSkillTextModels() : listRuntimeAgentModelOptions())
      .then((response) => {
        if (sequence === modelSequence.current) setModels(response.data || []);
      }, () => {
        if (sequence === modelSequence.current) setModels([]);
      })
      .finally(() => {
        if (sequence === modelSequence.current) setLoading(false);
      });
  }, [changeSubmissionState, defaultModelCode, form, memberType, open, outputKind, sessionKey]);

  const requestSubmission = async (pending: PendingSubmission) => {
    if (active.current) return;
    active.current = true;
    setSubmitting(true);
    setSubmissionError('');
    try {
      const response = await request<RuntimeTryRunReceipt>({
        url: memberType === 'SKILL' ? '/aid/skill/draft/try-run' : '/aid/runtime-plan-agent/draft/try-run',
        method: 'post',
        timeout: TRY_RUN_TIMEOUT_MS,
        headers: memberType === 'AGENT' ? { 'X-Aid-Runtime-Agent-Family': 'LEGACY_PLAN' } : undefined,
        data: pending.data
      });
      const nextReceipt = parseReceipt(response.data, pending);
      setReceipt(nextReceipt);
      if (nextReceipt.recoveryRequired) {
        setSubmissionError('The server accepted the run, but the full status projection is not returned yet. Explicitly recover run details with the original request.');
        changeSubmissionState('recovery');
        return;
      }
      changeSubmissionState('completed');
      const runId = nextReceipt.runType === 'GENERIC_RUNTIME'
        ? nextReceipt.id : nextReceipt.legacyRunId;
      message.success(`Trial run submitted, Run ID: ${String(runId)}`);
    } catch (cause: any) {
      if (cause?.errorFields) return;
      const acceptedReceipt = submissionStateRef.current === 'recovery'
        && receipt?.recoveryRequired === true;
      const restoringUncertain = submissionStateRef.current === 'uncertain';
      const uncertain = restoringUncertain || cause?.submissionUncertain || isAmbiguousSubmissionError(cause);
      const text = acceptedReceipt
        ? `Run accepted; recovering details failed this time: ${cause?.message || 'Request failed'}. Continue recovering with the original request later.`
        : restoringUncertain
        ? `This recovery could not confirm the original submission result: ${cause?.message || 'Request failed'}. The original request still needs verification; continue recovering or check the run records.`
        : uncertain
        ? 'Connection interrupted or timed out before the request returned; the server may have created the run. Explicitly recover the submission result with the original request.'
        : cause?.message || 'Trial run failed';
      if (!acceptedReceipt) setReceipt(undefined);
      setSubmissionError(text);
      changeSubmissionState(acceptedReceipt ? 'recovery' : uncertain ? 'uncertain' : 'idle');
      if (!wasRequestErrorReported(cause)) message.error(cause?.message || 'Trial run failed');
    } finally {
      active.current = false;
      setSubmitting(false);
    }
  };

  const submit = async () => {
    if (active.current || !draftId || !draftDigest) return;
    try {
      const values = await form.validateFields();
      if (active.current) return;
      setReceipt(undefined);
      const signature = JSON.stringify({ sessionKey, values });
      const previous = pendingSubmission.current;
      const clientRequestId = previous?.signature === signature
        ? previous.data.clientRequestId : newClientRequestId();
      const pending: PendingSubmission = { sessionKey, signature, values, data: {
        draftId, draftDigest, grantId: values.grantId, clientRequestId,
        modelCode: values.modelCode, capabilityCode: values.capabilityCode,
        prompt: values.prompt,
        projectId: values.projectId, size: values.size || undefined,
        aspectRatio: values.aspectRatio || undefined,
        expectedImageCount: outputKind === 'IMAGE' ? values.expectedImageCount : undefined,
        durationSeconds: outputKind === 'VIDEO' ? values.durationSeconds : undefined
      } };
      pendingSubmission.current = pending;
      await requestSubmission(pending);
    } catch (cause: any) {
      if (!cause?.errorFields && !wasRequestErrorReported(cause)) message.error(cause?.message || 'Trial run failed');
    }
  };

  const recover = () => {
    const pending = pendingSubmission.current;
    if (!pending || pending.sessionKey !== sessionKey) {
      setSubmissionError('The original submission context expired. Close and reopen the current draft');
      return;
    }
    void requestSubmission(pending);
  };

  const openRunRecords = () => {
    if (!receipt || !onOpenRunRecords) return;
    const target: RuntimeTryRunRecordTarget = receipt.runType === 'GENERIC_RUNTIME'
      ? { kind: 'GENERIC_RUNTIME', memberType, runId: receipt.id }
      : { kind: 'SKILL_ORCHESTRATOR', runId: receipt.legacyRunId };
    onOpenRunRecords(target);
  };

  const completeGeneric = receipt && isCompleteGeneric(receipt) ? receipt : undefined;
  const taskId = completeGeneric?.mediaTaskId || completeGeneric?.task?.taskId;
  const runId = receipt?.runType === 'GENERIC_RUNTIME' ? receipt.id : receipt?.legacyRunId;
  const formLocked = submitting || submissionState !== 'idle';

  return <Modal open={open} width={690} title="Trial run of saved draft" maskClosable={false}
    onCancel={() => { if (!submitting) onClose(); }}
    footer={<Space wrap>
      <Button disabled={submitting} onClick={onClose}>Close</Button>
      {receipt && onOpenRunRecords && <Button disabled={submitting} onClick={openRunRecords}>Open run record</Button>}
      <Button type="primary" loading={submitting} disabled={submissionState === 'completed'}
        onClick={submissionState === 'uncertain' || submissionState === 'recovery' ? recover : submit}>
        {submissionState === 'recovery' ? 'Recover run details'
          : submissionState === 'uncertain' ? 'Recover submission result' : 'Submit real run'}
      </Button>
    </Space>}>
    <Alert type="warning" showIcon style={{ marginBottom: 16 }} message="This really calls the model and bills the authorized test user account"
      description="Have the test client user issue a one-time authorization for this draft digest, then enter the authorization ID. Failures follow the server’s existing ledger." />
    {submitting && <Alert type="info" showIcon style={{ marginBottom: 16 }}
      message={submissionState === 'uncertain' || submissionState === 'recovery'
        ? 'Recovering original submission result' : 'Submitting real run'}
      description="Keep the dialog open. The page sends only this single controlled request." />}
    {submissionError && <Alert type={submissionState === 'uncertain' || submissionState === 'recovery'
      ? 'warning' : 'error'} showIcon style={{ marginBottom: 16 }}
      message={submissionState === 'recovery' ? 'Run accepted; details pending recovery'
        : submissionState === 'uncertain' ? 'Submission result to be confirmed' : 'Trial run not submitted'}
      description={<Space direction="vertical" size={4}>
        <Typography.Text>{submissionError}</Typography.Text>
        {(submissionState === 'uncertain' || submissionState === 'recovery')
          && pendingSubmission.current && <Typography.Text type="secondary">
          Recovery only replays the same request body and request ID; no new request identifier is created.
        </Typography.Text>}
        {(submissionState === 'uncertain' || submissionState === 'recovery')
          && pendingSubmission.current && <Typography.Text code copyable>
          {pendingSubmission.current.data.clientRequestId}
        </Typography.Text>}
      </Space>} />}
    <Descriptions size="small" bordered column={{ xs: 1, sm: 2 }} style={{ marginBottom: 16 }} items={[
      { key: 'admin', label: 'Admin ID', children: <Typography.Text copyable>{adminUserId}</Typography.Text> },
      { key: 'type', label: 'Member type', children: memberType },
      { key: 'member', label: 'Member ID', children: <Typography.Text copyable>{memberId}</Typography.Text> },
      { key: 'digest', label: 'Draft digest', span: 2, children:
        <Typography.Text copyable style={{ overflowWrap: 'anywhere' }}>{draftDigest}</Typography.Text> }
    ]} />
    <Form form={form} layout="vertical" disabled={formLocked}>
      <Form.Item name="grantId" label="Test user authorization ID" rules={[{ required: true, message: 'Enter the one-time authorization ID' },
        { pattern: /^[1-9][0-9]*$/, message: 'Authorization ID must be a positive integer string' }]}
        extra="Have the test user issue a one-time authorization using the admin, member and draft info above, then enter its number.">
        <Input inputMode="numeric" autoComplete="off" maxLength={30} />
      </Form.Item>
      <Form.Item name="prompt" label="Sample input" rules={[{ required: true, message: 'Enter a sample' }]}>
        <Input.TextArea autoSize={{ minRows: 4, maxRows: 12 }} maxLength={100000} showCount />
      </Form.Item>
      <Form.Item name="modelCode" label="Model" rules={[{ required: true, message: 'Select a model' }]}>
        <Select loading={loading} showSearch optionFilterProp="label"
          onChange={() => form.setFieldValue('capabilityCode', undefined)}
          options={models.filter((item) => (!item.modelType || item.modelType.toUpperCase() === outputKind)
            && (!allowedModelCodes?.length || allowedModelCodes.includes(item.modelCode))).map((item) => {
            const billing = item.billing as { isFree?: boolean; billingDesc?: string } | undefined;
            return { value: item.modelCode, label: `${item.modelName || item.modelCode} · ${item.providerName || item.modelCode}`
              + ` · ${billing?.isFree ? 'Free' : billing?.billingDesc || 'Price not configured'}`,
              disabled: !item.available || !!item.modelType && item.modelType.toUpperCase() !== outputKind };
          })} />
      </Form.Item>
      {outputKind !== 'TEXT' && <Form.Item name="capabilityCode" label="Real model capability"
        rules={[{ required: true, message: 'Select a capability code declared in the model catalog' }]}
        extra={capabilities.length ? 'Capability codes come from the current model catalog.' : 'This model has no selectable capabilities yet; refresh the model catalog configuration first.'}>
        <Select showSearch optionFilterProp="label" disabled={!capabilities.length}
          options={capabilities.map((item) => ({ value: item.code,
            label: `${item.label || item.code} · ${item.code}` }))} />
      </Form.Item>}
      <Form.Item name="projectId" label="Project ID (optional)" rules={[
        { pattern: /^[1-9][0-9]*$/, message: 'Project ID must be a positive integer string' }
      ]}><Input inputMode="numeric" maxLength={30} /></Form.Item>
      {outputKind !== 'TEXT' && <Space wrap align="start">
        <Form.Item name="size" label="Size"><Input placeholder="e.g. 1024x1024" /></Form.Item>
        <Form.Item name="aspectRatio" label="Aspect ratio"><Input placeholder="e.g. 16:9" /></Form.Item>
        {outputKind === 'IMAGE' && <Form.Item name="expectedImageCount" label="Image count">
          <InputNumber min={1} max={100} precision={0} /></Form.Item>}
        {outputKind === 'VIDEO' && <Form.Item name="durationSeconds" label="Duration (s)">
          <InputNumber min={1} max={3600} precision={0} /></Form.Item>}
      </Space>}
    </Form>
    {receipt && <>
      <Typography.Title level={5}>Submission receipt</Typography.Title>
      <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }} items={[
        { key: 'runType', label: 'Run type', children: <Tag>{receipt.runType === 'GENERIC_RUNTIME'
          ? 'General Runtime' : 'Delegated Skill Run'}</Tag> },
        { key: 'run', label: 'Run ID', children: <Typography.Text copyable>{runId}</Typography.Text> },
        { key: 'receipt', label: 'Receipt status', children: receipt.recoveryRequired
          ? <Tag color="warning">Details pending recovery</Tag> : <Tag color="success">Full receipt</Tag> },
        { key: 'request', label: 'Request ID', span: 2, children: <Typography.Text copyable>
          {receipt.requestClientRequestId}</Typography.Text> },
        ...(!receipt.recoveryRequired && receipt.runType === 'GENERIC_RUNTIME' ? [
          { key: 'status', label: 'Run status', children: <Tag>{receipt.status}</Tag> },
          { key: 'task', label: 'Media task ID', children: taskId
            ? <Typography.Text copyable>{taskId}</Typography.Text> : 'No media task yet' },
          { key: 'taskStatus', label: 'Media task status', children: receipt.task?.status || 'Not returned yet' },
          { key: 'billing', label: 'Run billing status', children: receipt.billingStatus || 'Not returned yet' },
          { key: 'cost', label: 'Actual run cost', children: receipt.actualCost ?? 'Not returned yet' }
        ] : []),
        ...(!receipt.recoveryRequired && receipt.runType === 'SKILL_ORCHESTRATOR' ? [
          { key: 'status', label: 'Run status', children: <Tag>{receipt.status}</Tag> },
          { key: 'stage', label: 'Stage', children: receipt.stage || 'Not returned yet' },
          { key: 'skill', label: 'Delegated Skill', children: receipt.skillCode || 'Not returned yet' },
          { key: 'version', label: 'Skill version ID', children: receipt.skillVersionId == null
            ? 'Not returned yet' : <Typography.Text copyable>{receipt.skillVersionId}</Typography.Text> }
        ] : [])
      ]} />
      {completeGeneric && <RuntimeRunMedia run={completeGeneric} />}
      {!receipt.recoveryRequired && <>
        <Typography.Title level={5}>Full result</Typography.Title>
        <StructuredValueEditor disabled value={JSON.stringify(receipt)} />
      </>}
    </>}
  </Modal>;
}
