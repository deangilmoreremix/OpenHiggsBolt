import { providerCategoryLabel } from './providerCategory';
import React from 'react';
import ModelMigrationModal from './ModelMigrationModal';
import ModelMigrationHistory from './ModelMigrationHistory';
import { Alert, Avatar, Button, Input, Pagination, Select, Space, Switch, Table, Tag, Tooltip, message } from 'antd';
import { DeleteOutlined, DisconnectOutlined, EditOutlined, GlobalOutlined, LinkOutlined, PlusOutlined, ExperimentOutlined, SearchOutlined } from '@ant-design/icons';
import type { ManagementModelQuery, ManagementPoolListing } from '@/api/aid/aimanage';
import type { Model, Provider } from './types';
import { MODEL_TYPE_OPTIONS, GENERATE_MODE_OPTIONS, INPUT_REQUIREMENT_OPTIONS, getLabelByValue, getAntdTagColor } from '@/utils/enums';
import { useModelGenerationTest } from './useModelGenerationTest';
import { useAuth } from '@/hooks/useAuth';
import { ModelBillingOverview } from './BillingOverview';
import ModelInputOverview from './ModelInputOverview';
import { resolveProviderLogo } from '@/utils/builtinImages';

interface Props {
  provider: Provider | null;
  list: Model[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  page: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  query: ManagementModelQuery;
  onQueryChange: (query: ManagementModelQuery) => void;
  onKeywordChange: (keyword: string) => void;
  onAdd: () => void;
  onEdit: (row: Model) => void;
  onDelete: (row: Model) => void;
  /** 行内开关：直接启用或停用模型，无需进入编辑弹窗 */
  onToggleStatus: (row: Model, enabled: boolean) => Promise<void>;
  /** 打开真实模型总览抽屉 */
  onOpenOverview?: () => void;
  poolListing?: ManagementPoolListing;
  poolFailed: boolean;
  onOpenPoolOptions: () => void;
  onRetryPool: () => void;
  poolBindingLoading: boolean;
  onMigrationComplete: () => void;
  selectedModelIds: number[];
  onSelectionChange: (ids: number[]) => void;
  onOpenPoolBinding: (mode: 'bind' | 'unbind') => void;
}

export default function ModelTable({ provider, list, loading, failed, onRetry, page, total, pageSize, onPageChange,
  query, onQueryChange, onKeywordChange, onAdd, onEdit, onDelete, onToggleStatus, onOpenOverview,
  poolListing, poolFailed, onOpenPoolOptions, onRetryPool, poolBindingLoading, selectedModelIds,
  onSelectionChange, onOpenPoolBinding, onMigrationComplete }: Props) {
  const [migrationOpen, setMigrationOpen] = React.useState(false);
  const [migrationHistoryOpen, setMigrationHistoryOpen] = React.useState(false);
  const { handleTestModel, testingId, dialogs } = useModelGenerationTest();
  const [togglingId, setTogglingId] = React.useState<number | null>(null);
  const [scrollContainer, setScrollContainer] = React.useState<HTMLDivElement | null>(null);
  const toggling = React.useRef(false);
  const { hasPermi } = useAuth();
  const canEditPools = hasPermi('aid:funcconfig:edit');
  const poolActionDisabledReason = loading ? 'Model list is loading, please wait' : undefined;
  const poolMap = React.useMemo(() => new Map(poolListing?.pools.map(pool => [String(pool.id), pool]) ?? []), [poolListing]);

  const handleToggleStatus = async (row: Model, enabled: boolean) => {
    if (toggling.current || row.id == null) return;
    toggling.current = true;
    setTogglingId(row.id);
    try {
      await onToggleStatus(row, enabled);
    } catch {
      // 请求失败由统一拦截器提示，列表保留原状态
    } finally {
      toggling.current = false;
      setTogglingId(null);
    }
  };

  if (!provider) {
    return <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>Select a provider on the left to view model configuration</div>;
  }

  const columns: any[] = [
    {
      title: 'Model name', dataIndex: 'modelName', width: 210,
      render: (name: string, row: Model) => <div className="model-table__model">
        <Avatar shape="square" size={34} src={row.logoUrl || resolveProviderLogo(provider.providerCode, provider.logoUrl)}>{(name || 'M').slice(0, 1)}</Avatar>
        <div className="model-table__model-label">
          <Tooltip title={name}><span>{name || 'Unnamed model'}</span></Tooltip>
          {row.relayed && <span className="model-table__relay-badge">Called via Relay</span>}
        </div>
      </div>
    },
    {
      title: 'Billing configuration', key: 'billingOverview', width: 330,
      render: (_: any, row: Model) => <ModelBillingOverview model={row} />
    },
    { title: 'Model code', dataIndex: 'modelCode', width: 155, ellipsis: true },
    { title: 'Real model name', dataIndex: 'realModelCode', width: 150, ellipsis: true, render: (v: string) => v || '--' },
    { title: 'Category', dataIndex: 'modelType', width: 80, render: (v: string) => <Tag color={getAntdTagColor(MODEL_TYPE_OPTIONS, v)}>{getLabelByValue(MODEL_TYPE_OPTIONS, v)}</Tag> },
    { title: 'Model capability', dataIndex: 'capabilities', width: 180, render: (_: unknown, row: Model) => row.capabilities?.length ? <Space size={[0, 4]} wrap>{row.capabilities.map((capability) => <Tag key={capability.code} color={capability.enabled ? 'blue' : undefined}>{capability.label}</Tag>)}</Space> : row.generateMode ? <Tag>{getLabelByValue(GENERATE_MODE_OPTIONS, row.generateMode)}</Tag> : '--' },
    { title: 'Input requirements', dataIndex: 'inputRequirement', width: 165, render: (_: unknown, row: Model) => <ModelInputOverview model={row} /> },
    {
      title: 'Model pool', key: 'pools', width: 190, render: (_: any, r: Model) => {
        if (!poolListing) return poolFailed ? <Button type="link" size="small" onClick={onRetryPool}>Retry</Button>
          : <span style={{ color: '#94a3b8' }}>Loading</span>;
        const pools = (poolListing.modelPools[String(r.id)] || []).map((id) => poolMap.get(String(id))).filter(Boolean);
        if (pools.length === 0) return <Tag color="default">Unbound</Tag>;
        const visible = pools.slice(0, 2);
        return <Space size={4} wrap>
          {visible.map((pool) => <Tag key={pool!.id} color={pool!.status === '0' ? 'blue' : 'default'}>{pool!.funcName}</Tag>)}
          {pools.length > visible.length && <Tooltip title={pools.slice(2).map((pool) => pool!.funcName).join(', ')}><Tag>+{pools.length - visible.length}</Tag></Tooltip>}
        </Space>;
      }
    },
    {
      title: 'Actions',
      key: 'ops',
      width: 250,
      fixed: 'right',
      render: (_: any, r: Model) => {
        const enabled = r.status === '0';
        return (
          <Space size={0}>
            {hasPermi('aid:aidmodel:edit') && <Tooltip title={r.relayed ? 'Currently called via Relay; disabling turns this model off' : enabled ? 'Click to disable' : 'Click to enable'}>
              <Switch
                size="small"
                checked={enabled}
                checkedChildren="Enabled"
                unCheckedChildren="Disabled"
                loading={togglingId === r.id}
                onChange={(checked) => handleToggleStatus(r, checked)}
              />
            </Tooltip>}
            {hasPermi('aid:aidmodel:edit') && <Button type="link" size="small" icon={<EditOutlined />} onClick={() => onEdit(r)}>Edit</Button>}
            <Tooltip title={provider?.integrationType === 'NEW_API' && r.protocol === 'openai-compatible-text' ? 'Generates a short real text upstream, consuming a small amount of quota' : undefined}>
              <Button type="link" size="small" icon={<ExperimentOutlined />} loading={testingId === r.id} onClick={() => handleTestModel(r)}>
                {provider?.integrationType === 'NEW_API' && ['openai-compatible-text', 'newapi-image'].includes(r.protocol || '') ? 'Live test' : 'Test'}
              </Button>
            </Tooltip>
            {hasPermi('aid:aidmodel:remove') && <Button type="link" size="small" danger icon={<DeleteOutlined />} onClick={() => onDelete(r)}>Retire</Button>}
          </Space>
        );
      }
    }
  ];

  return (
    <div className="model-table">
      <div className="model-table__header">
        <div className="model-table__identity">
          <div className="model-table__title">
          <h3 style={{ margin: 0 }}>{provider.providerName}</h3><Tag>{providerCategoryLabel(provider)}</Tag>
          <Tag>{provider.providerCode}</Tag>
          {provider.status === '1' && <Tag color="red">Disabled</Tag>}
          </div>
          <span className="model-table__subtitle">Model settings <span>·</span> {loading ? 'Loading' : `Current ${total} models`}</span>
        </div>
        <Space size={8} wrap>
          {hasPermi('aid:aidmodel:edit') && canEditPools && <Button size="small" onClick={() => setMigrationOpen(true)}>Unified model migration</Button>}
          {hasPermi('aid:aidmodel:edit') && canEditPools && <Button size="small" onClick={() => setMigrationHistoryOpen(true)}>Migration history</Button>}
          {onOpenOverview && <Button icon={<GlobalOutlined />} onClick={onOpenOverview}>Real model overview</Button>}
          <Button type="primary" icon={<PlusOutlined />} onClick={onAdd}>Add model</Button>
        </Space>
      </div>
      <div className="model-table__filters" role="group" aria-label="Filter models">
          <Select aria-label="Model category" style={{ width: 120 }} placeholder="Model category" allowClear value={query.modelType} onChange={(v) => onQueryChange({ ...query, modelType: v })} options={MODEL_TYPE_OPTIONS.map((o) => ({ label: o.label, value: o.value }))} />
          <Select aria-label="Generation mode" style={{ width: 140 }} placeholder="Generation mode" allowClear value={query.generateMode} onChange={(v) => onQueryChange({ ...query, generateMode: v })} options={GENERATE_MODE_OPTIONS.map((o) => ({ label: o.label, value: o.value }))} />
          <Select aria-label="Input requirements" style={{ width: 120 }} placeholder="Input requirements" allowClear value={query.inputRequirement} onChange={(v) => onQueryChange({ ...query, inputRequirement: v })} options={INPUT_REQUIREMENT_OPTIONS.map((o) => ({ label: o.label, value: o.value }))} />
          <Select
            aria-label="Model pool"
            showSearch
            optionFilterProp="label"
            style={{ width: 150 }}
            placeholder="Model pool"
            allowClear
            onOpenChange={(open) => { if (open) onOpenPoolOptions(); }}
            loading={!poolListing && !poolFailed}
            value={query.poolId}
            onChange={(v) => onQueryChange({ ...query, poolId: v ?? null })}
            options={[
              { label: 'Not in any pool', value: 'unbound' },
              ...(poolListing?.pools ?? []).map((pool) => ({ label: pool.funcName, value: pool.id }))
            ]}
          />
          <Input className="model-table__search" prefix={<SearchOutlined />} aria-label="Search models" placeholder="Search model name or code" allowClear maxLength={128} value={query.keyword} onChange={(e) => onKeywordChange(e.target.value)} />
      </div>
      <div className="model-table__toolbar">
        <span className="model-table__selection">{selectedModelIds.length > 0 ? `Selected ${selectedModelIds.length} models` : 'Model list'}
          {selectedModelIds.length > 0 && <Button type="link" size="small" onClick={() => onSelectionChange([])}>Clear selection</Button>}
        </span>
        <Space size={8} wrap>
          {canEditPools && (
            <>
              <Tooltip title={poolActionDisabledReason}>
              <Button size="small" icon={<LinkOutlined />} disabled={Boolean(poolActionDisabledReason) || poolBindingLoading || selectedModelIds.length === 0} onClick={() => onOpenPoolBinding('bind')}>
                Bind to model pool
              </Button>
              </Tooltip>
              <Tooltip title={poolActionDisabledReason}>
              <Button size="small" icon={<DisconnectOutlined />} disabled={Boolean(poolActionDisabledReason) || poolBindingLoading || selectedModelIds.length === 0} onClick={() => onOpenPoolBinding('unbind')}>
                Remove from model pool
              </Button>
              </Tooltip>
            </>
          )}
        </Space>
      </div>
      {failed && <Alert type="error" showIcon message="Failed to load model list" action={<Button onClick={onRetry}>Retry</Button>} />}
      {poolFailed && !poolListing && <Alert type="warning" showIcon message="Failed to load model pools" action={<Button onClick={onRetryPool}>Retry</Button>} />}
      <div ref={setScrollContainer} className="model-table__scroll" role="region" aria-label="Provider model list" tabIndex={0}>
      <Table
        rowKey="id"
        size="small"
        loading={loading}
        dataSource={list}
        rowClassName={(row) => row.relayed ? 'model-table__row--relayed' : ''}
        columns={columns}
        scroll={{ x: 1660 }}
        sticky={{ offsetScroll: 0, getContainer: () => scrollContainer || window }}
        pagination={false}
        rowSelection={canEditPools ? {
          selectedRowKeys: selectedModelIds,
          preserveSelectedRowKeys: true,
          onChange: (keys) => onSelectionChange(keys.map(Number)),
          getCheckboxProps: () => ({ disabled: loading || poolBindingLoading })
        } : undefined}
      />
      </div>
      {total > pageSize && <Pagination size="small" current={page} total={total} pageSize={pageSize}
        showSizeChanger={false} onChange={onPageChange} style={{ alignSelf: 'flex-end', padding: '12px 16px' }} />}
      <ModelMigrationModal open={migrationOpen} onClose={() => setMigrationOpen(false)} onComplete={onMigrationComplete} />
      <ModelMigrationHistory open={migrationHistoryOpen} onClose={() => setMigrationHistoryOpen(false)} onComplete={onMigrationComplete} />
      {dialogs}
    </div>
  );
}
