import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Empty, Modal, Spin, message } from 'antd';
import { confirmModelPoolRemoval } from '../funcconfig/confirmModelPoolRemoval';
import {
  getProvider, addProvider, updateProvider, updateProviderStatus, delProvider,
  listManagementProviders, listManagementModels, listManagementPools,
  getModel, addModel, updateModel, getModelPoolBindings, bindModelsToPools, unbindModelsFromPools,
  listModelReferences,
  type ModelPoolBindingSnapshot, type ModelPoolCapabilitySelection, type ManagementModelQuery
} from '@/api/aid/aimanage';
import {
  getModelRetirementImpact,
  retireModel,
  type OrchestrationImpact
} from '@/api/aid/orchestration';
import ProviderPanel from './ProviderPanel';
import OfficialRelayTable, { type RelayRow } from './OfficialRelayTable';
import { compareProviders, isOfficialRelay } from './providerCategory';
import { isTokenDanceProvider } from './recommendedProvider';
import type { ModelPoolBindingMode } from './ModelPoolBindingModal';
import { invalidateManagementListing, useManagementListing } from './useManagementListing';
import RetirementModal from '@/views/aid/orchestration/RetirementModal';
import { ReferenceDetailsModal, showReferenceConflict, type ApiErrorDetails } from '@/utils/apiErrorDetails';
import type { Model, Provider } from './types';
import './style.less';

const TokenDanceAccountModal = lazy(() => import('./TokenDanceAccountModal'));
const TokenDanceCatalogModal = lazy(() => import('./TokenDanceCatalogModal'));
const ProviderDialog = lazy(() => import('./ProviderDialog'));
const ModelDialog = lazy(() => import('./ModelDialog'));
const ModelPoolBindingModal = lazy(() => import('./ModelPoolBindingModal'));
const RealModelOverviewDrawer = lazy(() => import('./RealModelOverviewDrawer'));
const ModelTable = lazy(() => import('./ModelTable'));

const EMPTY_PROVIDERS: (Provider & { modelCount: number })[] = [];
const EMPTY_MODELS: Model[] = [];
const EMPTY_QUERY: ManagementModelQuery = { modelType: null, generateMode: null, inputRequirement: null, poolId: null, keyword: '' };
const PAGE_SIZE = 20;

export default function AimanagePage() {
  const [selectedProviderId, setSelectedProviderId] = useState<number>();
  const [relayReturn, setRelayReturn] = useState<Provider | null>(null);
  const [relayRevision, setRelayRevision] = useState(0);
  const [providerRevision, setProviderRevision] = useState(0);
  const [modelRevision, setModelRevision] = useState(0);
  const [modelPage, setModelPage] = useState(1);
  const [modelQuery, setModelQuery] = useState<ManagementModelQuery>(EMPTY_QUERY);
  const [keyword, setKeyword] = useState('');
  const [loadPoolOptions, setLoadPoolOptions] = useState(false);
  const [selection, setSelection] = useState<Model[]>([]);
  const selectedModelIds = selection.flatMap(model => model.id == null ? [] : [model.id]);
  const [binding, setBinding] = useState<{ mode: ModelPoolBindingMode; snapshot: ModelPoolBindingSnapshot; models: Model[] }>();
  const [poolBindingLoading, setPoolBindingLoading] = useState(false);
  const [poolBindingSubmitting, setPoolBindingSubmitting] = useState(false);
  const poolBindingSubmitRef = useRef<Promise<void> | null>(null);
  const relayOwnerNavigation = useRef<number>();
  const bindingRequest = useRef<object>();
  const [tokenDanceAction, setTokenDanceAction] = useState<'account' | 'catalog' | null>(null);
  const providerRequest = useManagementListing('providers', async () => (await listManagementProviders()).data ?? [], providerRevision);
  // SmartDrama: the upstream project's paid relay is not offered.
  const providerList = useMemo(() => (providerRequest.data ?? EMPTY_PROVIDERS).filter(provider => !isOfficialRelay(provider)).sort(compareProviders), [providerRequest.data]);
  const providerLoading = providerRequest.loading;
  const relayProvider = providerList.find(isOfficialRelay);
  const activeProvider = providerList.find(provider => provider.id === selectedProviderId)
    ?? relayProvider ?? providerList.find(provider => provider.status === '0') ?? providerList[0] ?? null;
  const showingRelay = isOfficialRelay(activeProvider);
  const tokenDanceProvider = providerList.find(isTokenDanceProvider) ?? null;
  const modelCounts = useMemo(() => Object.fromEntries(providerList.map(provider =>
    [provider.id, provider.modelCount])), [providerList]);
  const providerId = activeProvider?.id;
  const modelKey = providerId != null && !showingRelay
    ? `models:${providerId}:${modelPage}:${JSON.stringify(modelQuery)}` : null;
  const modelRequest = useManagementListing(modelKey, async () =>
    (await listManagementModels(providerId!, modelPage, modelQuery)).data!, modelRevision);
  const modelList = modelRequest.data?.rows ?? EMPTY_MODELS;
  const modelTotal = modelRequest.data?.total ?? 0;
  const pageModelIds = modelList.flatMap(model => model.id == null ? [] : [model.id]);
  const poolKey = modelKey && (pageModelIds.length || loadPoolOptions) ? 'pools:' + pageModelIds.join(',') : null;
  const poolRequest = useManagementListing(poolKey, async () => (await listManagementPools(pageModelIds)).data!, modelRevision);
  const [providerDlg, setProviderDlg] = useState<{ open: boolean; title: string; data?: any }>({ open: false, title: '' });
  const [modelDlg, setModelDlg] = useState<{ open: boolean; title: string; data?: any }>({ open: false, title: '' });
  const [retireState, setRetireState] = useState<{
    open: boolean;
    loading: boolean;
    submitting: boolean;
    row?: Model;
    impact?: OrchestrationImpact;
  }>({ open: false, loading: false, submitting: false });
  const [referenceState, setReferenceState] = useState<{
    open: boolean; modelId?: number; modelName?: string; page: number; pageSize: number;
    loading: boolean; details?: ApiErrorDetails;
  }>({ open: false, page: 1, pageSize: 20, loading: false });

  useEffect(() => {
    const term = keyword.trim();
    if (term === modelQuery.keyword) return;
    const timer = setTimeout(() => {
      setModelQuery(current => ({ ...current, keyword: term }));
      setModelPage(1);
      setSelection([]);
    }, 250);
    return () => clearTimeout(timer);
  }, [keyword, modelQuery.keyword]);

  useEffect(() => {
    if (!modelRequest.data) return;
    const last = Math.max(1, Math.ceil(modelRequest.data.total / PAGE_SIZE));
    if (modelPage > last) setModelPage(last);
  }, [modelRequest.data, modelPage]);

  const refreshModels = (id?: number) => {
    invalidateManagementListing(id != null ? `models:${id}:` : 'models:');
    invalidateManagementListing('pools:');
    setModelRevision(value => value + 1);
  };

  const refreshProviders = (id?: number) => {
    invalidateManagementListing('providers');
    setProviderRevision(value => value + 1);
    refreshModels(id);
  };

  const setActiveProvider = (provider: Provider | null) => {
    relayOwnerNavigation.current = undefined;
    setSelectedProviderId(provider?.id);
    setModelQuery(EMPTY_QUERY);
    setKeyword('');
    setModelPage(1);
    setLoadPoolOptions(false);
    setSelection([]);
    bindingRequest.current = undefined;
    setPoolBindingLoading(false);
  };

  const changeQuery = (query: ManagementModelQuery) => {
    setModelQuery({ ...query, keyword: modelQuery.keyword });
    setModelPage(1);
    setSelection([]);
  };

  const changeSelection = (ids: number[]) => {
    const chosen = new Set(ids.map(String));
    const visible = new Map(modelList.map(model => [String(model.id), model]));
    setSelection(previous => [
      ...previous.filter(model => chosen.has(String(model.id)) && !visible.has(String(model.id))),
      ...modelList.filter(model => chosen.has(String(model.id)))
    ]);
  };

  const handleAddProvider = () => setProviderDlg({ open: true, title: 'Add provider', data: { status: '0' } });
  const handleEditProvider = async () => {
    if (!activeProvider) return;
    const res: any = await getProvider(activeProvider.id);
    setProviderDlg({ open: true, title: 'Edit provider', data: res.data });
  };
  const handleDeleteProvider = () => {
    if (!activeProvider) return;
    Modal.confirm({
      title: 'Confirm delete',
      content: `Delete provider [${activeProvider.providerName}]?`,
      okType: 'danger',
      onOk: async () => {
        await delProvider(activeProvider.id);
        message.success('Deleted successfully');
        setActiveProvider(null);
        refreshProviders(activeProvider.id);
      }
    });
  };
  const handleProviderSubmit = async (values: any) => {
    if (values.id) { await updateProvider(values); message.success('Updated successfully'); }
    else { await addProvider(values); message.success('Added successfully'); }
    setProviderDlg({ open: false, title: '' });
    if (isOfficialRelay(activeProvider) && activeProvider?.id === values.id) {
      setRelayRevision(current => current + 1);
      refreshProviders();
    } else {
      refreshProviders(values.id);
    }
  };

  /** 行内开关直接启停服务商：只提交 id + status，其余字段不动 */
  const handleToggleProviderStatus = async (p: Provider, enabled: boolean) => {
    const status = enabled ? '0' : '1';
    await updateProviderStatus({ id: p.id, status });
    setRelayRevision(value => value + 1);
    if (enabled && relayOwnerNavigation.current === p.id && relayProvider) setActiveProvider(relayProvider);
    message.success(enabled ? `Enabled [${p.providerName}]` : `Disabled [${p.providerName}]`);
    refreshProviders(p.id);
  };

  const handleEditModel = async (row: Model) => {
    const res: any = await getModel(row.id);
    setModelDlg({ open: true, title: 'Edit model', data: res.data });
  };
  const handleEditRelayModel = async (row: RelayRow) => {
    if (!relayProvider || !row.modelId) return;
    const owner = providerList.find((provider) => String(provider.id) === row.providerId);
    const res: any = await getModel(row.modelId);
    if (!owner || String(res.data?.id) !== row.modelId || String(res.data?.providerId) !== row.providerId) {
      throw new Error('Model ownership changed. Reload the catalog');
    }
    setRelayReturn(relayProvider);
    setActiveProvider(owner);
    setModelDlg({ open: true, title: 'Edit model', data: res.data });
  };

  const closeModelDialog = () => {
    setModelDlg({ open: false, title: '' });
    if (relayReturn) {
      setActiveProvider(relayReturn);
      setRelayReturn(null);
    }
  };

  const handleAddModel = () => {
    setModelDlg({ open: true, title: 'Add model', data: { providerId: activeProvider?.id, status: '0', billingMode: 'FIXED', priority: 1, billingMultiplier: 1, isFree: false } });
  };
  /** 行内开关直接启停模型：modelCode 用于通过后端更新校验 */
  const handleToggleModelStatus = async (row: Model, enabled: boolean) => {
    if (row.id == null) return;
    try {
      const status = enabled ? '0' : '1';
      let current = row;
      if (current.configVersion == null) {
        const currentResponse: any = await getModel(row.id);
        current = currentResponse.data;
      }
      await updateModel({ id: row.id, modelCode: current.modelCode,
        status, configVersion: current.configVersion }, true);
      message.success(enabled ? `Enabled [${row.modelName}]` : `Disabled [${row.modelName}]`);
      refreshModels(row.providerId);
    } catch (cause: any) {
      if (!showReferenceConflict(cause, 'The model still has active references')) message.error(cause?.message || 'Failed to update model status');
    }
  };
  const handleDeleteModel = async (row: Model) => {
    if (row.id == null) return;
    try {
      const references = await listModelReferences({ modelIds: [row.id], page: 1, pageSize: 20 });
      if ((references.data?.totalReferences || 0) > 0) {
        setReferenceState({ open: true, modelId: row.id, modelName: row.modelName,
          page: 1, pageSize: 20, loading: false, details: references.data });
        return;
      }
    } catch (cause: any) {
      message.error(cause?.message || 'Failed to query model references');
      return;
    }
    setRetireState({ open: true, loading: true, submitting: false, row });
    try {
      const res: any = await getModelRetirementImpact(row.id);
      setRetireState({ open: true, loading: false, submitting: false, row, impact: res.data });
    } catch {
      setRetireState({ open: false, loading: false, submitting: false });
    }
  };

  const loadReferencePage = async (page: number, pageSize: number) => {
    if (!referenceState.modelId) return;
    setReferenceState((state) => ({ ...state, page, pageSize, loading: true }));
    try {
      const response = await listModelReferences({ modelIds: [referenceState.modelId], page, pageSize });
      setReferenceState((state) => ({ ...state, details: response.data, loading: false }));
    } catch (cause: any) {
      message.error(cause?.message || 'Failed to load reference details');
      setReferenceState((state) => ({ ...state, loading: false }));
    }
  };

  const handleOpenPoolBinding = async (mode: ModelPoolBindingMode, targetModels = selection) => {
    if (bindingRequest.current) return;
    if (targetModels.length === 0) {
      message.warning('Select a model first');
      return;
    }
    if (mode === 'bind' && new Set(targetModels.map((model) => model.modelType)).size > 1) {
      message.warning('Select models of the same type first');
      return;
    }
    const requested = {};
    bindingRequest.current = requested;
    setPoolBindingLoading(true);
    try {
      const ids = targetModels.flatMap(model => model.id == null ? [] : [model.id]);
      const response = await getModelPoolBindings(ids);
      if (bindingRequest.current === requested && response.data) setBinding({ mode, snapshot: response.data, models: targetModels });
    } finally {
      if (bindingRequest.current === requested) {
        bindingRequest.current = undefined;
        setPoolBindingLoading(false);
      }
    }
  };

  const handleRelayPoolBinding = async (row: RelayRow, mode: ModelPoolBindingMode) => {
    if (row.kind !== 'OWN' || !row.modelId || !relayProvider || String(relayProvider.id) !== row.providerId) return;
    const response = await getModel(row.modelId);
    const model = response.data as Model | undefined;
    if (!model || String(model.id) !== row.modelId || String(model.providerId) !== row.providerId) {
      throw new Error('Model ownership changed. Reload the catalog');
    }
    await handleOpenPoolBinding(mode, [model]);
  };

  const handlePoolBindingSubmit = (poolIds: number[], capabilitySelections: ModelPoolCapabilitySelection[]) => {
    if (!binding || poolBindingSubmitRef.current) return poolBindingSubmitRef.current || Promise.resolve();
    const operation = binding.mode;
    const bindingModelIds = binding.models.flatMap(model => model.id == null ? [] : [model.id]);
    const task = (async () => {
      setPoolBindingSubmitting(true);
      try {
        const replacements = operation === 'unbind' ? await confirmModelPoolRemoval(bindingModelIds, poolIds) : {};
        if (!replacements) return;
        const response: any = operation === 'bind'
          ? await bindModelsToPools(bindingModelIds, poolIds, capabilitySelections)
          : await unbindModelsFromPools(bindingModelIds, poolIds, replacements);
        const result = response.data;
        message.success(result?.changedRelationCount > 0
          ? `Already ${operation === 'bind' ? 'bound' : 'removed'} ${result.changedRelationCount} relations`
          : 'Current relations need no change');
        setBinding(undefined);
        setSelection([]);
        refreshModels(providerId);
        if (showingRelay) setRelayRevision(current => current + 1);
      } finally {
        setPoolBindingSubmitting(false);
      }
    })();
    poolBindingSubmitRef.current = task;
    void task.finally(() => {
      if (poolBindingSubmitRef.current === task) poolBindingSubmitRef.current = null;
    }).catch(() => undefined);
    return task;
  };

  const confirmRetireModel = async () => {
    if (retireState.row?.id == null) return;
    setRetireState((state) => ({ ...state, submitting: true }));
    try {
      await retireModel(retireState.row.id);
      message.success('Model retired');
      setRetireState({ open: false, loading: false, submitting: false });
      setSelection([]);
      refreshProviders(retireState.row.providerId);
    } catch (cause: any) {
      if (!showReferenceConflict(cause, 'The model still has active references')) message.error(cause?.message || 'Failed to retire model');
    } finally {
      setRetireState((state) => state.open ? { ...state, submitting: false } : state);
    }
  };

  // ==================== 真实模型总览 ====================
  const [overviewOpen, setOverviewOpen] = useState(false);

  return (
    <>
      <Suspense fallback={null}>
        {tokenDanceAction === 'account' && <TokenDanceAccountModal open provider={tokenDanceProvider} onClose={() => setTokenDanceAction(null)} />}
        {tokenDanceAction === 'catalog' && <TokenDanceCatalogModal open provider={tokenDanceProvider} onClose={() => setTokenDanceAction(null)} onImported={async () => refreshProviders(tokenDanceProvider?.id)} />}
      </Suspense>
      <div className="aimanage">
      <ProviderPanel
        list={providerList}
        loading={providerLoading}
        active={activeProvider}
        modelCounts={modelCounts}
        onSelect={setActiveProvider}
        onAdd={handleAddProvider}
        onEdit={handleEditProvider}
        onDelete={handleDeleteProvider}
        onToggleStatus={handleToggleProviderStatus}
        onTokenDanceAction={setTokenDanceAction}
        onProviderChanged={() => refreshProviders(providerId)}
      />
      {relayProvider && (
        <OfficialRelayTable key={relayProvider.id} provider={relayProvider} visible={showingRelay}
          onToggle={handleToggleProviderStatus} onEdit={handleEditRelayModel} onEditProvider={handleEditProvider}
          onLocateOwner={id => {
            const owner = providerList.find(p => String(p.id) === id);
            if (owner) {
              setActiveProvider(owner);
              relayOwnerNavigation.current = owner.id;
            }
          }}
          onRoutingChanged={() => refreshModels()}
          onOpenPoolBinding={handleRelayPoolBinding} poolBindingLoading={poolBindingLoading} revision={relayRevision} />
      )}
      {providerRequest.failed && !activeProvider && <Alert type="error" showIcon message="Failed to load provider list"
        action={<Button onClick={() => refreshProviders()}>Retry</Button>} />}
      {!providerLoading && !providerRequest.failed && !activeProvider && <div className="aimanage-content"><Empty description="No visible providers" /></div>}
      {activeProvider && !showingRelay && <Suspense fallback={<Spin />}><ModelTable
        provider={activeProvider}
        list={modelList}
        loading={modelRequest.loading}
        failed={modelRequest.failed}
        onRetry={() => refreshModels(providerId)}
        page={modelPage}
        total={modelTotal}
        pageSize={PAGE_SIZE}
        onPageChange={setModelPage}
        query={{ ...modelQuery, keyword }}
        onQueryChange={changeQuery}
        onKeywordChange={setKeyword}
        onAdd={handleAddModel}
        onEdit={handleEditModel}
        onDelete={handleDeleteModel}
        onToggleStatus={handleToggleModelStatus}
        onOpenOverview={() => setOverviewOpen(true)}
        poolListing={poolRequest.data}
        poolFailed={poolRequest.failed}
        onOpenPoolOptions={() => setLoadPoolOptions(true)}
        onRetryPool={() => { invalidateManagementListing('pools:'); setModelRevision(value => value + 1); }}
        poolBindingLoading={poolBindingLoading}
        selectedModelIds={selectedModelIds}
        onSelectionChange={changeSelection}
        onOpenPoolBinding={(mode) => { void handleOpenPoolBinding(mode).catch(() => undefined); }}
        onMigrationComplete={() => refreshProviders()}
      /></Suspense>}
      <Suspense fallback={null}>
      {binding && <ModelPoolBindingModal
        open
        mode={binding.mode}
        models={binding.models}
        snapshot={binding.snapshot}
        submitting={poolBindingSubmitting}
        onCancel={() => setBinding(undefined)}
        onSubmit={(poolIds, capabilitySelections) => { void handlePoolBindingSubmit(poolIds, capabilitySelections); }}
      />}
      {providerDlg.open && <ProviderDialog
        open
        title={providerDlg.title}
        data={providerDlg.data}
        onCancel={() => setProviderDlg({ open: false, title: '' })}
        onOk={handleProviderSubmit}
      />}
      {modelDlg.open && <ModelDialog
        open
        title={modelDlg.title}
        provider={activeProvider}
        data={modelDlg.data}
        onCancel={closeModelDialog}
        onOk={async (values) => {
          try {
            if (values.id) { await updateModel(values, true); message.success('Updated successfully'); }
            else { await addModel(values); message.success('Added successfully'); }
            closeModelDialog();
            if (showingRelay && !relayReturn) setRelayRevision((revision) => revision + 1);
            refreshProviders(providerId);
          } catch (cause: any) {
            if (!showReferenceConflict(cause, 'Model capability still has active references'))
              message.error(cause?.message || 'Failed to save model');
          }
        }}
      />}
      </Suspense>
      <RetirementModal
        open={retireState.open}
        loading={retireState.loading}
        submitting={retireState.submitting}
        impact={retireState.impact}
        onCancel={() => setRetireState({ open: false, loading: false, submitting: false })}
        onConfirm={confirmRetireModel}
      />
      <ReferenceDetailsModal open={referenceState.open}
        title={`${referenceState.modelName || 'Model'} · Active references`}
        details={referenceState.details} loading={referenceState.loading}
        page={referenceState.page} pageSize={referenceState.pageSize}
        onPage={loadReferencePage}
        onClose={() => setReferenceState({ open: false, page: 1, pageSize: 20, loading: false })} />
      <Suspense fallback={null}>{overviewOpen && <RealModelOverviewDrawer
        open
        onClose={() => setOverviewOpen(false)}
        onStatusChanged={() => refreshProviders()}
      />}</Suspense>
      </div>
    </>
  );
}
