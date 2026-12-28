/**
 * GO AI Studio
 *
 * A model-first generation studio: pick a mode (Image, Video, Audio, Avatar, 3D, Tools), pick any model from the
 * live MuAPI catalog, fill in its form and generate. It runs on the signed-in user's own MuAPI key through this
 * app's /api/v1 proxy (see svStudio/muapiClient.ts).
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { syncCatalog, getModelsForTab, getModelById, loadModelSchema, setActiveClient, STUDIO_TABS, OUTPUT_TYPE_BY_TAB, type ModelMeta } from './svStudio/modelRegistry';
import { MuapiClient, normalizeStatus, pollUntilDone, type HistoryItem } from './svStudio/muapiClient';
import ModeRail from './ModeRail';
import ModelSelector from './ModelSelector';
import DynamicModelForm from './DynamicModelForm';
import GenerationsPanel from './GenerationsPanel';
import { submitGeneration, missingRequired, type GenerationJob } from './svStudio/generationGateway';
import { saveCompletedToAccount } from '../../lib/accountGenerations.js';
import { formatUsd, enhancePromptText } from './svStudio/format';
import { detectOutputType, extensionOutputType } from './svStudio/outputRenderer';
import { useCostEstimate } from './svStudio/useCostEstimate';
import { hasInvalidInput, withoutInvalidInput } from './svStudio/invalidInput';
import './goAiStudio.css';

export interface GoAiStudioProps {
  /** The signed-in user's own MuAPI key. Empty shows the "Connect your MuAPI key" screen. */
  apiKey?: string;
  /** Opens the app's own key modal. */
  onRequestApiKey?: () => void;
  /**
   * Renders the shared Personalization Modal trigger. The app root owns that module, so it is injected here
   * instead of imported. Called with `{ placement: 'toolbar' }` for the prompt bar's always-visible control.
   */
  renderPersonalizeAction?: (options: unknown, context?: { placement?: 'toolbar' }) => React.ReactNode;
}

/** The catalog's own schema for a model, only when the catalog entry is complete (it also confirmed the endpoint). */
function completeCatalogSchema(modelId: string): Record<string, unknown> | null {
  const meta = getModelById(modelId);
  return meta && meta.endpoint_confirmed && meta.input_schema ? meta.input_schema : null;
}

/** A short, non-reversible tag for the key, so hidden-job ids are remembered per account without storing the key. */
export function scopeOfKey(key: string): string {
  if (!key) return '';
  let a = 2166136261;
  let b = 16777619;
  for (let i = 0; i < key.length; i++) {
    a = Math.imul(a ^ key.charCodeAt(i), 16777619) >>> 0;
    b = Math.imul(b ^ key.charCodeAt(key.length - 1 - i), 2246822507) >>> 0;
  }
  return `${a.toString(36)}${b.toString(36)}`;
}

const HIDDEN_KEY = 'go-ai-studio:hidden:v1';

function readHidden(scope: string): string[] {
  try {
    const raw = localStorage.getItem(`${HIDDEN_KEY}:${scope}`);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeHidden(scope: string, ids: string[]): void {
  try {
    localStorage.setItem(`${HIDDEN_KEY}:${scope}`, JSON.stringify(ids.slice(-500)));
  } catch { /* storage unavailable: the removal just lasts this session */ }
}

/** One row of MuAPI's account history as a job card. */
export function historyToJob(item: HistoryItem): GenerationJob {
  const out = item.output ?? {};
  const outputs = Array.isArray(out.outputs) ? out.outputs.filter((u) => typeof u === 'string') : [];
  const meta = getModelById(item.model);
  const status = normalizeStatus(item.status);
  const created = item.created_at && !Number.isNaN(Date.parse(item.created_at)) ? new Date(item.created_at).toISOString() : new Date(0).toISOString();
  const failure = out.error;
  return {
    id: item.request_id,
    requestId: item.request_id,
    modelId: item.model,
    modelName: meta?.display_name || item.model,
    status,
    input: (out.inputs as Record<string, unknown>) || {},
    output: outputs[0],
    outputs,
    outputType: meta ? OUTPUT_TYPE_BY_TAB[meta.tab] : outputs[0] ? detectOutputType(outputs[0], item.model) : undefined,
    mode: meta?.tab,
    error: status === 'failed' ? (typeof failure === 'string' ? failure : (failure as { message?: string } | undefined)?.message) || 'The generation failed.' : undefined,
    cost: out.cost?.amount_usd,
    createdAt: created,
    updatedAt: created,
  };
}

export default function GoAiStudio({ apiKey = '', onRequestApiKey, renderPersonalizeAction }: GoAiStudioProps) {
  const [keyRejected, setKeyRejected] = useState(false);
  // The registry, gateway and cost estimator use the active client, so it is set while rendering: the children's
  // effects (which load the catalog) run before this component's own.
  const client = useMemo(() => {
    const c = new MuapiClient({ apiKey, onKeyRejected: () => setKeyRejected(true) });
    setActiveClient(c.hasKey ? c : null);
    return c;
  }, [apiKey]);
  useEffect(() => { setKeyRejected(false); }, [client]);
  const scope = useMemo(() => scopeOfKey(apiKey), [apiKey]);

  const [activeTab, setActiveTab] = useState('image');
  const [selectedModel, setSelectedModel] = useState<ModelMeta | null>(null);
  const [modelsByTab, setModelsByTab] = useState<Record<string, ModelMeta[]>>({});
  const [loading, setLoading] = useState(true);
  const [jobs, setJobs] = useState<GenerationJob[]>([]);
  const [historyOwner, setHistoryOwner] = useState<unknown>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hidden, setHidden] = useState<string[]>([]);
  const [userBalance, setUserBalance] = useState<number | null>(null);
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const formValuesRef = useRef<Record<string, unknown>>({});
  const enhanceRef = useRef(false);
  const [enhanceOn, setEnhanceOn] = useState(false);
  const [formValues, setFormValues] = useState<Record<string, unknown>>({});
  const handleEnhanceChange = useCallback((on: boolean) => { enhanceRef.current = on; setEnhanceOn(on); }, []);
  const handleValuesChange = useCallback((values: Record<string, unknown>) => { formValuesRef.current = values; setFormValues(values); }, []);
  const abortRef = useRef<AbortController | null>(null);
  // Request id -> the client that is waiting on it, so an old key's poll can never touch a newer key's marker or rows.
  const polling = useRef<Map<string, unknown>>(new Map());
  // The client of the current key, so a history reply that belongs to an earlier key can be dropped.
  const clientRef = useRef(client);
  clientRef.current = client;
  // One paid run at a time, whichever Generate button or Retry started it.
  const runningRef = useRef<object | null>(null);

  // Stop waiting on running jobs when the studio closes or the key changes. MuAPI keeps them in the account history.
  useEffect(() => {
    const controller = new AbortController();
    const running = polling.current;
    abortRef.current = controller;
    // A key change detaches any run still waiting on the old key, so it cannot keep the new key's Generate locked.
    return () => { controller.abort(); running.clear(); runningRef.current = null; setGenerating(false); };
  }, [client]);

  useEffect(() => { setHidden(readHidden(scope)); }, [scope]);

  // Catalog
  useEffect(() => {
    if (!client.hasKey) return undefined;
    let cancelled = false;
    setLoading(true);
    setCatalogError(null);
    // The models of the previous key are gone from the registry: show none until this key's catalog has loaded, so a
    // form is never mounted against a registry that does not know its model.
    setModelsByTab({});
    (async () => {
      try {
        const all = await syncCatalog();
        if (cancelled) return;
        if (all.length === 0) setCatalogError('No models could be loaded. Check your connection and reload the page.');
        const byTab: Record<string, ModelMeta[]> = {};
        for (const tab of STUDIO_TABS) byTab[tab.id] = getModelsForTab(tab.id).filter(m => m.enabled);
        setModelsByTab(byTab);
        // Keep the user's pick by id, taking this key's own entry for it.
        setSelectedModel((prev: ModelMeta | null) => (prev ? Object.values(byTab).flat().find(m => m.id === prev.id) : null) ?? byTab[activeTab]?.[0] ?? null);
      } catch (e) {
        console.error('[GoAiStudio] Catalog load failed', e);
        if (!cancelled) setCatalogError(`The model catalog failed to load${e instanceof Error && e.message ? `: ${e.message}` : ''}. Reload the page to try again.`);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  const tabModels = useMemo(() => modelsByTab[activeTab] || [], [modelsByTab, activeTab]);
  // Only a model that belongs to the active tab can be generated with.
  const activeModel = selectedModel && tabModels.some(m => m.id === selectedModel.id) ? selectedModel : null;
  // The schema the form actually loaded (inline, or fetched into the registry cache for remote models).
  // Bumped when the user picks a model again after its schema failed to load, so the load is tried afresh.
  const [schemaAttempt, setSchemaAttempt] = useState(0);
  // The form for the active model has its schema and defaults in.
  const [formReady, setFormReady] = useState(false);
  const [loadedSchema, setLoadedSchema] = useState<{ id: string; client: MuapiClient; schema: Record<string, unknown> | null } | null>(null);
  useEffect(() => {
    if (!activeModel) return undefined;
    let stale = false;
    loadModelSchema(activeModel.id)
      .then((schema) => { if (!stale) setLoadedSchema({ id: activeModel.id, client, schema: schema || {} }); })
      .catch(() => {
        // A failed load is not an empty schema: keep the prompt bar off and let the next pick of the model retry.
        if (!stale) {
          setLoadedSchema({ id: activeModel.id, client, schema: null });
          setNotice('Could not load this model\'s inputs. Pick it again to retry.');
        }
      });
    return () => { stale = true; };
  }, [activeModel?.id, client, schemaAttempt]); // eslint-disable-line react-hooks/exhaustive-deps
  // A schema counts only for the key that loaded it; the same model id under another key loads its own.
  const activeSchema = activeModel
    ? (loadedSchema && loadedSchema.id === activeModel.id && loadedSchema.client === client ? loadedSchema.schema : completeCatalogSchema(activeModel.id))
    : null;
  // A catalog schema alone is not enough: the detail may still add the endpoint and the real inputs.
  const schemaReady = !!activeModel && !!activeSchema && formReady;
  // Which key the bottom prompt bar fills: undefined until the schema is known, null for models with no prompt.
  const promptKey: string | null | undefined = !activeModel || !activeSchema ? (activeModel ? undefined : null)
    : 'prompt' in activeSchema ? 'prompt' : 'text' in activeSchema ? 'text' : null;

  // What the bar's Generate button will send (the bar's text over the form's values, enhanced when that is on), so the
  // price shown beside it is for that request and not for the form's own prompt.
  const barValues = useMemo(() => {
    const text = prompt.trim();
    if (!activeModel || !promptKey || !text) return null;
    return { ...withoutInvalidInput(formValues), [promptKey]: enhanceOn ? enhancePromptText(text) : text };
  }, [activeModel, promptKey, prompt, formValues, enhanceOn]);
  const barCost = useCostEstimate(activeModel?.id ?? null, barValues, undefined, scope);

  useEffect(() => {
    if (tabModels.length > 0) {
      if (!tabModels.some(m => m.id === selectedModel?.id)) setSelectedModel(tabModels[0]);
    } else if (selectedModel && !loading) {
      // Empty mode: drop the previous tab's model so it cannot be submitted from here.
      setSelectedModel(null);
    }
  }, [tabModels, selectedModel, loading]);

  useEffect(() => { setNotice(null); }, [activeTab, selectedModel]);

  const handleModelSelect = useCallback((model: ModelMeta) => {
    setModelsByTab((prev) => {
      const fresh = getModelsForTab(activeTab).filter(m => m.enabled);
      const list = fresh.length ? fresh : (prev[activeTab] || []);
      return { ...prev, [activeTab]: list.some(m => m.id === model.id) ? list : [...list, model] };
    });
    // Picking the same model again after its inputs failed to load tries the load again.
    // The form loads the schema on its own, so a failed form load needs the same retry even when the studio's load worked.
    if (selectedModel?.id === model.id && ((loadedSchema?.id === model.id && loadedSchema.schema === null) || !formReady)) {
      setSchemaAttempt((n) => n + 1);
      setNotice(null);
    }
    setSelectedModel(model);
  }, [activeTab, selectedModel, loadedSchema, formReady]);

  // Balance
  const balanceSeq = useRef(0);
  const refreshBalance = useCallback(() => {
    if (!client.hasKey) return;
    // A reply for a previous key, or an older request that finishes late, must not show (or clear) the current balance.
    const mine = ++balanceSeq.current;
    const latest = () => clientRef.current === client && balanceSeq.current === mine;
    client.balance()
      .then((b) => { if (latest()) setUserBalance(b); })
      .catch(() => { if (latest()) setUserBalance(null); });
  }, [client]);
  useEffect(() => { setUserBalance(null); refreshBalance(); }, [refreshBalance]);

  // Past generations from the account (needs only the key). A refused route or key just leaves the list empty.
  const loadHistory = useCallback(async (more: boolean) => {
    if (!client.hasKey) return;
    if (more) setLoadingMore(true);
    try {
      const page = await client.history(more ? historyCursor ?? undefined : undefined);
      if (clientRef.current !== client) return;
      const items = Array.isArray(page?.items) ? page.items : [];
      setHistory((prev) => (more ? [...prev, ...items] : items));
      setHistoryOwner(client);
      setHistoryCursor(page?.next_cursor ?? null);
    } catch {
      if (clientRef.current !== client) return;
      if (!more) { setHistory([]); setHistoryCursor(null); }
    } finally {
      if (more && clientRef.current === client) setLoadingMore(false);
    }
  }, [client, historyCursor]);
  useEffect(() => {
    // This session's runs belong to the previous key's account too: drop them, so Retry never resends them on the new key.
    setJobs([]);
    setHistory([]);
    setHistoryOwner(null);
    setHistoryCursor(null);
    setLoadingMore(false);
    void loadHistory(false);
    // Only a new client (key) reloads the first page; paging is driven by the button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  // History rows that were still running when the page opened: wait for them.
  useEffect(() => {
    // These rows belong to the client that loaded them: never poll an earlier key's rows with the new key.
    if (historyOwner !== client) return;
    for (const item of history) {
      const status = normalizeStatus(item.status);
      if ((status !== 'pending' && status !== 'processing') || polling.current.has(item.request_id)) continue;
      polling.current.set(item.request_id, client);
      const signal = abortRef.current?.signal;
      pollUntilDone(client, item.request_id, { signal })
        .then((r) => {
          // The key changed while waiting: these rows belong to another account now.
          if (clientRef.current !== client || polling.current.get(item.request_id) !== client) return;
          // The wait ran out, not the generation: leave the row as listed so it is not marked failed.
          if (r.timedOut) return;
          setHistory((prev) => prev.map((h) => (h.request_id === item.request_id
            ? { ...h, status: r.status, output: { ...h.output, outputs: r.outputs, error: r.error, cost: r.cost !== undefined ? { amount_usd: r.cost } : h.output?.cost } }
            : h)));
          refreshBalance();
        })
        .catch(() => { /* aborted or unreachable: it stays as listed */ })
        .finally(() => {
          // Only the poll that set the marker removes it: a late finish from the old key must not clear the new key's.
          if (polling.current.get(item.request_id) === client) polling.current.delete(item.request_id);
        });
    }
  }, [history, historyOwner, client, refreshBalance]);

  // The list: this session's jobs first, then account history that is not already shown or hidden.
  const allJobs = useMemo(() => {
    const seen = new Set<string>();
    // A card whose polling was lost steps aside once the account history lists that same request.
    const historyIds = new Set(history.map((h) => h.request_id));
    const local = jobs.filter((j) => !(j.pollLost && j.requestId && historyIds.has(j.requestId)));
    for (const j of local) { seen.add(j.id); if (j.requestId) seen.add(j.requestId); }
    const hide = new Set(hidden);
    const fromHistory = history
      .filter((h) => !seen.has(h.request_id) && !hide.has(h.request_id))
      .map(historyToJob);
    return [...local.filter((j) => !hide.has(j.id) && !(j.requestId && hide.has(j.requestId))), ...fromHistory];
    // modelsByTab: history rows learn their mode once the catalog is in
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobs, history, hidden, modelsByTab]);

  // Personalization hand-off: the newest finished picture or video (allJobs is newest first), else nothing,
  // and the control then shows disabled.
  const personalizeOptions = useMemo(() => {
    for (const j of allJobs) {
      const url = j.status === 'completed' && typeof j.output === 'string' ? j.output : undefined;
      if (!url) continue;
      const type = extensionOutputType(url) || j.outputType || detectOutputType(url, j.modelId);
      if (type !== 'image' && type !== 'video') continue;
      return {
        originStudio: 'go-ai-studio' as const,
        studioProjectId: `${j.modelId}:${url.split('?')[0].split('/').pop() || 'result'}`,
        title: j.modelName || 'GO AI Studio result',
        media: { mediaType: type as 'image' | 'video', url, poster: null },
        prompt: { text: typeof j.input?.prompt === 'string' ? j.input.prompt : '', model: j.modelId, modelName: j.modelName },
      };
    }
    return {
      originStudio: 'go-ai-studio' as const,
      studioProjectId: 'no-result',
      title: 'GO AI Studio result',
      media: { mediaType: 'image' as const, url: null, poster: null },
      prompt: { text: '' },
    };
  }, [allJobs]);

  const handleDelete = useCallback((jobId: string) => {
    setJobs(prev => prev.filter(j => j.id !== jobId));
    setHidden((prev) => {
      const next = prev.includes(jobId) ? prev : [...prev, jobId];
      writeHidden(scope, next);
      return next;
    });
  }, [scope]);

  // Shows a "processing" card right away, then swaps in the finished (or failed) job.
  const runJob = useCallback(async (modelId: string, values: Record<string, unknown>) => {
    const now = new Date().toISOString();
    const tempId = `pending_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const meta = getModelById(modelId);
    const modelName = meta?.display_name || meta?.name || modelId;
    setJobs(prev => [{
      id: tempId, modelId, modelName, status: 'processing', input: values, mode: meta?.tab, createdAt: now, updatedAt: now,
    } as GenerationJob, ...prev]);
    let job: GenerationJob;
    try {
      job = await submitGeneration({ modelId, values }, { client, signal: abortRef.current?.signal });
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') {
        setJobs(prev => prev.filter(j => j.id !== tempId));
        throw e;
      }
      job = {
        id: tempId, modelId, modelName, status: 'failed', input: values,
        error: e instanceof Error ? e.message : String(e), createdAt: now, updatedAt: new Date().toISOString(),
      };
    }
    setJobs(prev => prev.map(j => (j.id === tempId ? job : j)));
    if (job.status === 'completed') {
      const mode = String(meta?.tab || '');
      void saveCompletedToAccount('muapi-studio', {
        outputs: job.outputs?.length ? job.outputs : [job.output],
        model: modelName,
        prompt: [values.prompt, values.text, values.lyrics].find((v) => typeof v === 'string') || '',
        type: ['image', 'video', 'audio'].includes(mode) ? mode : undefined,
      });
    }
    refreshBalance();
    if (job.pollLost) void loadHistory(false);
    return job;
  }, [client, refreshBalance, loadHistory]);

  const handleGenerate = useCallback(async (params: { modelId: string; values: Record<string, unknown>; cost?: number }, fromBar = false) => {
    if (!activeModel || params.modelId !== activeModel.id) {
      setNotice('Pick a model in this mode before generating.');
      return;
    }
    if (promptKey === undefined) {
      setNotice('The model form is still loading. Try again in a moment.');
      return;
    }
    const values = { ...formValuesRef.current, ...params.values };
    if (hasInvalidInput(values)) {
      setNotice('Fix the input marked in red before generating.');
      return;
    }
    // The bar's text is what the bar's Generate button sends; the form's Generate button sends the form's own prompt.
    if (fromBar && promptKey && prompt.trim()) values[promptKey] = prompt.trim();
    if (enhanceRef.current && promptKey && typeof values[promptKey] === 'string' && String(values[promptKey]).trim()) {
      values[promptKey] = enhancePromptText(String(values[promptKey]).trim());
    }
    const missing = missingRequired(activeSchema || undefined, values);
    if (missing) {
      setNotice(`${promptKey && missing === promptKey ? 'Enter a prompt first.' : `${missing} is required.`}`);
      return;
    }
    if (runningRef.current) return;
    const run = {};
    runningRef.current = run;
    setNotice(null);
    setGenerating(true);
    try {
      const submittedBarText = fromBar ? prompt.trim() : '';
      const job = await runJob(params.modelId, values);
      // Keep the prompt editable when the request was rejected, and keep anything typed while the run was in flight.
      if (job?.status !== 'failed') setPrompt((cur) => (submittedBarText && cur.trim() === submittedBarText ? '' : cur));
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return;
      console.error('[GoAiStudio] Generation failed', e);
      setNotice(`Generation failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      // Only the run that still owns the lock releases it: a late finish from the old key must not unlock the new one.
      if (runningRef.current === run) { runningRef.current = null; setGenerating(false); }
    }
  }, [activeModel, activeSchema, promptKey, prompt, runJob]);

  const submitFromBar = useCallback(() => {
    if (!activeModel) {
      setNotice('No models are available in this mode yet. Pick another mode on the left.');
      return;
    }
    // Enter reaches here without going through the disabled button, so the form must be ready here too.
    if (!schemaReady) {
      setNotice('The model form is still loading. Try again in a moment.');
      return;
    }
    void handleGenerate({ modelId: activeModel.id, values: {}, cost: 0 }, true);
  }, [activeModel, handleGenerate, schemaReady]);

  const handleRetry = useCallback(async (job: GenerationJob) => {
    if (runningRef.current) return;
    const run = {};
    runningRef.current = run;
    setGenerating(true);
    try {
      await runJob(job.modelId, job.input);
    } catch { /* closed while running */ } finally {
      if (runningRef.current === run) { runningRef.current = null; setGenerating(false); }
    }
  }, [runJob]);

  const handleUseAsInput = useCallback((job: GenerationJob) => {
    const text = job.input?.prompt ?? job.input?.text;
    if (typeof text === 'string' && text) setPrompt(text);
  }, []);

  const handleReset = useCallback(() => { setPrompt(''); }, []);

  if (!client.hasKey) {
    return (
      <div className="go-ai-studio go-ai-scope">
        <div className="go-ai-connect" role="region" aria-label="Connect your MuAPI key">
          <h2>Connect your MuAPI key</h2>
          <p>Add your MuAPI API key to browse models and generate. Your key stays with your own account and is only used for your own requests.</p>
          {onRequestApiKey && (
            <button type="button" className="go-ai-prompt-submit" onClick={onRequestApiKey}>Add API key</button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="go-ai-studio go-ai-scope">
      <header className="go-ai-studio-header">
        <div className="go-ai-studio-header-inner">
          <div className="go-ai-studio-header-logo">
            <span className="go-ai-studio-title">GO AI Studio</span>
          </div>
          <div className="go-ai-studio-header-actions">
            {userBalance !== null && (
              <div className="go-ai-balance" title="Account balance">
                <span className="go-ai-balance-label">Balance:</span>
                <span className="go-ai-balance-value">{formatUsd(userBalance)}</span>
              </div>
            )}
          </div>
        </div>
      </header>
      {keyRejected && (
        <div className="go-ai-key-alert" role="alert">
          <span>Your MuAPI key was rejected. Check it or add a new one.</span>
          {onRequestApiKey && <button type="button" className="generation-action-btn" onClick={onRequestApiKey}>Update key</button>}
        </div>
      )}
      <div className="go-ai-studio-body">
        <ModeRail activeTab={activeTab} onTabChange={setActiveTab} modelsByTab={modelsByTab} />
        <div className="go-ai-studio-config">
          <ModelSelector key={apiKey} tabId={activeTab} selectedModelId={selectedModel?.id || null} onSelect={handleModelSelect} />
          {catalogError ? (
            <div className="go-ai-no-model" role="alert"><p>{catalogError}</p></div>
          ) : activeModel ? (
            <DynamicModelForm
              key={`${scope}:${activeModel.id}:${schemaAttempt}`}
              modelId={activeModel.id}
              onGenerate={handleGenerate}
              onReset={handleReset}
              onValuesChange={handleValuesChange}
              onEnhanceChange={handleEnhanceChange}
              onReadyChange={setFormReady}
              busy={generating}
            />
          ) : (
            <div className="go-ai-no-model">
              <p>{loading
                ? 'Loading models...'
                : tabModels.length
                  ? 'Select a model to begin creating.'
                  : 'No models are available in this category yet. Pick another mode on the left.'}</p>
            </div>
          )}
        </div>
        <div className="go-ai-studio-main">
          <GenerationsPanel
            jobs={allJobs}
            loading={loading && allJobs.length === 0}
            onRetry={handleRetry}
            onDelete={handleDelete}
            onUseAsInput={handleUseAsInput}
            onLoadMore={historyCursor ? () => { void loadHistory(true); } : undefined}
            loadingMore={loadingMore}
          />
        </div>
      </div>
      <div className="go-ai-prompt-bar">
        <div className="go-ai-prompt-bar-inner">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Enter your prompt here..."
            className="go-ai-prompt-input"
            aria-label="Prompt"
            onKeyDown={(e) => {
              // Enter that confirms an IME candidate (Japanese, Chinese, Korean) is not a submit.
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (!generating) submitFromBar();
              }
            }}
          />
          {barCost && barCost.cost > 0 && <span className="go-ai-prompt-cost" aria-label="Estimated price">~{formatUsd(barCost.cost)}</span>}
          {renderPersonalizeAction?.(personalizeOptions, { placement: 'toolbar' })}
          <button
            type="button"
            onClick={submitFromBar}
            disabled={generating || !activeModel || !schemaReady || hasInvalidInput(formValues)}
            title={!activeModel ? 'No model selected for this mode' : hasInvalidInput(formValues) ? 'Fix the input marked in red first' : undefined}
            className="go-ai-prompt-submit"
          >
            {generating ? 'Generating...' : 'Generate'}
          </button>
        </div>
        {notice && <div className="go-ai-prompt-notice" role="status">{notice}</div>}
      </div>
    </div>
  );
}
