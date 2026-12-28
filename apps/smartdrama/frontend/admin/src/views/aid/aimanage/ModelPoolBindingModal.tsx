import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Empty, Modal, Select, Space, Table, Tag, Typography } from 'antd';
import type {
  ModelPoolBindingPool,
  ModelPoolBindingSnapshot,
  ModelPoolCapability,
  ModelPoolCapabilitySelection
} from '@/api/aid/aimanage';
import { GENERATE_MODE_OPTIONS, MODEL_TYPE_OPTIONS, getLabelByValue } from '@/utils/enums';
import type { Model } from './types';

export type ModelPoolBindingMode = 'bind' | 'unbind';

interface Props {
  open: boolean;
  mode: ModelPoolBindingMode;
  models: Model[];
  snapshot: ModelPoolBindingSnapshot;
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (poolIds: number[], capabilitySelections: ModelPoolCapabilitySelection[]) => void;
}

interface PoolRow extends ModelPoolBindingPool {
  selectedBindingCount: number;
  unavailableReason?: string;
}

interface CapabilityRow {
  key: string;
  modelId: number;
  modelName: string;
  poolId: number;
  poolName: string;
  poolFuncCode: string;
  capabilities: ModelPoolCapability[];
}

interface CapabilityChoice {
  capabilityCodes: string[];
  defaultCapabilityCode?: string;
}

const relationKey = (modelId: number, poolId: number) => `${modelId}:${poolId}`;

/** 批量维护模型池关系；新增关系在同一弹窗中明确选择业务能力及默认能力。 */
export default function ModelPoolBindingModal({ open, mode, models, snapshot, submitting, onCancel, onSubmit }: Props) {
  const [selectedPoolIds, setSelectedPoolIds] = useState<React.Key[]>([]);
  const [capabilityChoices, setCapabilityChoices] = useState<Record<string, CapabilityChoice>>({});
  const modelIds = useMemo(() => models.map((model) => model.id).filter((id): id is number => id != null), [models]);
  const modelIdsKey = useMemo(() => modelIds.join(','), [modelIds]);
  const modelIdSet = useMemo(() => new Set(modelIds), [modelIds]);
  const selectedTypes = useMemo(() => new Set(models.map((model) => model.modelType)), [models]);
  const disabledModelCount = useMemo(() => models.filter((model) => model.status !== '0').length, [models]);
  const snapshotModelMap = useMemo(() => new Map(snapshot.models.map((model) => [model.id, model])), [snapshot.models]);
  const selectedPoolIdSet = useMemo(() => new Set(selectedPoolIds.map(Number)), [selectedPoolIds]);

  useEffect(() => {
    if (open) {
      setSelectedPoolIds([]);
      setCapabilityChoices({});
    }
  }, [open, mode, modelIdsKey]);

  const rows = useMemo<PoolRow[]>(() => snapshot.pools
    .map((pool) => {
      const selectedBindingCount = pool.modelIds.filter((id) => modelIdSet.has(id)).length;
      let unavailableReason: string | undefined;
      if (!pool.configurationValid) unavailableReason = 'Model pool configuration is invalid. Fix it on the model pool page first';
      else if (mode === 'bind' && (selectedTypes.size !== 1 || !selectedTypes.has(pool.modelType))) unavailableReason = 'Model categories do not match';
      else if (mode === 'unbind' && selectedBindingCount === 0) unavailableReason = 'None of the selected models are bound';
      else if (mode === 'unbind' && pool.status === '0' && selectedBindingCount === (pool.modelCount ?? pool.modelIds.length)) unavailableReason = 'An enabled model pool cannot have all models removed';
      return { ...pool, selectedBindingCount, unavailableReason };
    })
    .filter((pool) => mode === 'bind' || pool.selectedBindingCount > 0),
  [snapshot.pools, modelIdSet, mode, selectedTypes]);

  const capabilityRows = useMemo<CapabilityRow[]>(() => {
    if (mode !== 'bind') return [];
    const result: CapabilityRow[] = [];
    rows.filter((pool) => selectedPoolIdSet.has(pool.id)).forEach((pool) => {
      models.forEach((model) => {
        if (model.id == null || pool.modelIds.includes(model.id)) return;
        const definitions = snapshotModelMap.get(model.id)?.capabilities || [];
        if (definitions.length === 0) return;
        const isMultiStoryboardPool = pool.funcCode === 'main_storyboard_video'
          || pool.funcCode === 'main_storyboard_video_multi_pro';
        const capabilities = definitions.filter((capability) => capability.enabled
          && !(isMultiStoryboardPool && capability.generateMode === 'start_end_to_video'));
        result.push({
          key: relationKey(model.id, pool.id),
          modelId: model.id,
          modelName: model.modelName || model.modelCode,
          poolId: pool.id,
          poolName: pool.funcName,
          poolFuncCode: pool.funcCode,
          capabilities
        });
      });
    });
    return result;
  }, [mode, rows, selectedPoolIdSet, models, snapshotModelMap]);

  useEffect(() => {
    setCapabilityChoices((current) => {
      const next: Record<string, CapabilityChoice> = {};
      capabilityRows.forEach((row) => {
        const retained = current[row.key];
        if (retained && retained.capabilityCodes.every((code) => row.capabilities.some((item) => item.code === code))) {
          next[row.key] = retained;
          return;
        }
        const defaults = row.capabilities.filter((capability) => capability.defaultCapability);
        const requiresExplicitChoice = row.poolFuncCode === 'main_storyboard_video'
          || row.poolFuncCode === 'main_storyboard_video_multi_pro';
        const initial = row.capabilities.length === 1 ? row.capabilities[0]
          : !requiresExplicitChoice && defaults.length === 1 ? defaults[0] : undefined;
        next[row.key] = {
          capabilityCodes: initial ? [initial.code] : [],
          defaultCapabilityCode: initial?.code
        };
      });
      return next;
    });
  }, [capabilityRows]);

  const validationErrors = useMemo(() => capabilityRows.flatMap((row) => {
    const choice = capabilityChoices[row.key];
    if (row.capabilities.length === 0) return [`Model “${row.modelName}” and model pool “${row.poolName}” have no compatible capability`];
    if (!choice?.capabilityCodes.length || !choice.defaultCapabilityCode
      || !choice.capabilityCodes.includes(choice.defaultCapabilityCode)) {
      return [`Select capabilities and default capability of model “${row.modelName}” in model pool “${row.poolName}”`];
    }
    return [];
  }), [capabilityRows, capabilityChoices]);

  const poolColumns = [
    {
      title: 'Model pool', key: 'pool', render: (_: unknown, row: PoolRow) => (
        <div>
          <Space size={6} wrap>
            <Typography.Text strong>{row.funcName}</Typography.Text>
            <Tag>{row.funcCode}</Tag>
            {row.status === '1' && <Tag color="default">Disabled</Tag>}
            {row.staleModelCount > 0 && <Tag color="warning">Ignored  {row.staleModelCount}  invalid references</Tag>}
          </Space>
          <div style={{ marginTop: 4, color: '#64748b', fontSize: 12 }}>
            {getLabelByValue(MODEL_TYPE_OPTIONS, row.modelType)}
            {row.generateMode ? ` · ${getLabelByValue(GENERATE_MODE_OPTIONS, row.generateMode)}` : ''}
          </div>
        </div>
      )
    },
    {
      title: 'Current relation', key: 'binding', width: 140, render: (_: unknown, row: PoolRow) => {
        if (row.selectedBindingCount === modelIds.length && modelIds.length > 0) return <Tag color="success">All bound</Tag>;
        if (row.selectedBindingCount > 0) return <Tag color="gold">Bound  {row.selectedBindingCount}/{modelIds.length}</Tag>;
        return <Tag>Not bound yet</Tag>;
      }
    },
    { title: 'Models in pool', width: 90, render: (_, row) => `${row.modelCount ?? row.modelIds.length} ` },
    {
      title: 'Actionability', key: 'availability', width: 220,
      render: (_: unknown, row: PoolRow) => row.unavailableReason
        ? <Typography.Text type="danger">{row.unavailableReason}</Typography.Text>
        : <Typography.Text type="success">Actionable</Typography.Text>
    }
  ];

  const capabilityColumns = [
    {
      title: 'Model / model pool', key: 'relation', width: 280,
      render: (_: unknown, row: CapabilityRow) => (
        <Space direction="vertical" size={2}>
          <Typography.Text strong>{row.modelName}</Typography.Text>
          <Typography.Text type="secondary">{row.poolName}</Typography.Text>
        </Space>
      )
    },
    {
      title: 'Capability used', key: 'capabilities',
      render: (_: unknown, row: CapabilityRow) => (
        <Select
          aria-label={`${row.modelName} capability used by ${row.poolName} in `}
          mode="multiple"
          style={{ width: '100%' }}
          status={row.capabilities.length === 0 || !capabilityChoices[row.key]?.capabilityCodes.length ? 'error' : undefined}
          placeholder={row.capabilities.length === 0 ? 'No compatible capability' : 'Select capability'}
          disabled={row.capabilities.length === 0}
          value={capabilityChoices[row.key]?.capabilityCodes || []}
          options={row.capabilities.map((capability) => ({
            value: capability.code,
            label: capability.defaultCapability ? `${capability.label} (model default)` : capability.label
          }))}
          onChange={(capabilityCodes: string[]) => setCapabilityChoices((current) => {
            const previousDefault = current[row.key]?.defaultCapabilityCode;
            const declaredDefault = row.capabilities.find((item) => item.defaultCapability && capabilityCodes.includes(item.code))?.code;
            const defaultCapabilityCode = previousDefault && capabilityCodes.includes(previousDefault)
              ? previousDefault : declaredDefault || (capabilityCodes.length === 1 ? capabilityCodes[0] : undefined);
            return { ...current, [row.key]: { capabilityCodes, defaultCapabilityCode } };
          })}
        />
      )
    },
    {
      title: 'Default capability', key: 'default', width: 220,
      render: (_: unknown, row: CapabilityRow) => {
        const choice = capabilityChoices[row.key];
        return (
          <Select
            aria-label={`${row.modelName} capability used by ${row.poolName} default capability in `}
            style={{ width: '100%' }}
            status={!choice?.defaultCapabilityCode ? 'error' : undefined}
            placeholder="Select default capability"
            disabled={!choice?.capabilityCodes.length}
            value={choice?.defaultCapabilityCode}
            options={(choice?.capabilityCodes || []).map((code) => ({
              value: code,
              label: row.capabilities.find((capability) => capability.code === code)?.label || code
            }))}
            onChange={(defaultCapabilityCode) => setCapabilityChoices((current) => ({
              ...current,
              [row.key]: { ...(current[row.key] || { capabilityCodes: [] }), defaultCapabilityCode }
            }))}
          />
        );
      }
    }
  ];

  const submit = () => {
    const selections = capabilityRows.map((row) => ({
      modelId: row.modelId,
      poolId: row.poolId,
      capabilityCodes: capabilityChoices[row.key]?.capabilityCodes || [],
      defaultCapabilityCode: capabilityChoices[row.key]?.defaultCapabilityCode || ''
    }));
    onSubmit(selectedPoolIds.map(Number), selections);
  };

  return (
    <Modal
      open={open}
      title={mode === 'bind' ? `Bind model pools (${models.length} models)` : `Remove from model pools (${models.length} models)`}
      okText={mode === 'bind' ? 'Confirm binding' : 'Confirm removal'}
      cancelText="Cancel"
      width={1040}
      confirmLoading={submitting}
      okButtonProps={{ disabled: selectedPoolIds.length === 0 || validationErrors.length > 0 }}
      maskClosable={false}
      destroyOnClose
      onCancel={onCancel}
      onOk={submit}
    >
      <Alert
        type={mode === 'bind' ? 'info' : 'warning'}
        showIcon
        style={{ marginBottom: 14 }}
        message={mode === 'bind'
          ? 'After choosing model pools, configure capabilities for the new relations. Multi-reference storyboard pools with several usable capabilities require manual choice; existing business bindings stay unchanged.'
          : 'Removal does not delete models. If business references exist, the next step previews the impact and lets you pick a replacement text model from the pool; models are not swapped automatically, and enabled pools cannot be emptied.'}
      />
      {mode === 'bind' && disabledModelCount > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 14 }}
          message={`Among the selected models, ${disabledModelCount} are disabled; they can be bound in advance but are not scheduled until re-enabled.`}
        />
      )}
      <Table<PoolRow>
        rowKey="id"
        size="small"
        pagination={false}
        scroll={{ y: capabilityRows.length > 0 ? 260 : 420 }}
        dataSource={rows}
        columns={poolColumns}
        locale={{ emptyText: <Empty description={mode === 'bind' ? 'No model pool of the same type available' : 'Selected models are not bound to any model pool'} /> }}
        rowSelection={{
          selectedRowKeys: selectedPoolIds,
          onChange: setSelectedPoolIds,
          getCheckboxProps: (row) => ({ disabled: Boolean(row.unavailableReason), title: row.unavailableReason })
        }}
      />
      {mode === 'bind' && capabilityRows.length > 0 && (
        <section aria-label="New relation capability settings" style={{ marginTop: 18 }}>
          <Space direction="vertical" size={4} style={{ marginBottom: 10 }}>
            <Typography.Text strong>New relation capability</Typography.Text>
            <Typography.Text type="secondary">Affects only the new pool relations; verify the selected capabilities and default before binding.</Typography.Text>
          </Space>
          {validationErrors.length > 0 && (
            <Alert type="error" showIcon style={{ marginBottom: 10 }} message={validationErrors[0]} />
          )}
          <Table<CapabilityRow>
            rowKey="key"
            size="small"
            pagination={false}
            scroll={{ y: 260 }}
            dataSource={capabilityRows}
            columns={capabilityColumns}
          />
        </section>
      )}
    </Modal>
  );
}
