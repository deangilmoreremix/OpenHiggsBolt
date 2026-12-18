/**
 * GO AI Studio: DynamicModelForm
 *
 * Renders a schema-driven form for the selected model.
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { loadModelSchema } from './svStudio/modelRegistry';
import { normalizeSchema, type SmartField, type NormalizedSchema } from './svStudio/schemaNormalizer';
import { useCostEstimate } from './svStudio/useCostEstimate';
import SmartFieldRenderer from './SmartFieldRenderer';
import { hasInvalidInput, withoutInvalidInput } from './svStudio/invalidInput';
import type { ModelMeta } from './svStudio/modelRegistry';
import { formatUsd, enhancePromptText } from './svStudio/format';

const ACTION_PILL_CLASS =
  'flex items-center gap-1.5 md:gap-2.5 px-3 md:px-4 py-2 md:py-2.5 bg-white/5 hover:bg-white/10 rounded-xl md:rounded-2xl transition-all border border-white/5 group whitespace-nowrap';

interface FormState {
  [key: string]: unknown;
}

interface DynamicModelFormProps {
  modelId: string;
  onGenerate: (params: { modelId: string; values: Record<string, unknown>; cost: number }) => void;
  onReset?: () => void;
  /** Tells the studio whether Enhance is on, so the prompt it submits (from either Generate button) is the enhanced one. */
  onEnhanceChange?: (on: boolean) => void;
  /** True once this model's own schema has loaded and its defaults are in the values; false while loading, on a failed load, and when the form goes away. */
  onReadyChange?: (ready: boolean) => void;
  /** True while the studio is running a generation from anywhere, so both Generate buttons stay locked. */
  busy?: boolean;
  /** Reports the current form values (the studio's bottom prompt bar sends them too). */
  onValuesChange?: (values: Record<string, unknown>) => void;
}

/** The values the form starts with: every field's schema default. Reset returns to these, so what the form shows is what is sent. */
function defaultsFor(normalized: NormalizedSchema): FormState {
  const defaults: FormState = {};
  for (const field of normalized.fields) {
    if (field.defaultValue !== undefined) defaults[field.key] = field.defaultValue;
  }
  return defaults;
}

export default function DynamicModelForm({ modelId, onGenerate, onReset, onValuesChange, onEnhanceChange, onReadyChange, busy = false }: DynamicModelFormProps) {
  const [schema, setSchema] = useState<NormalizedSchema | null>(null);
  const [, setCapabilities] = useState<ModelMeta['capabilities'] | null>(null);
  const [values, setValues] = useState<FormState>({});
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  // Bumped on Reset so every field (the JSON editor and upload boxes keep their own text) starts clean.
  const [resetCount, setResetCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  // Set only when this model's schema could not be loaded; a failed generation also sets `error` but leaves the form usable.
  const [loadError, setLoadError] = useState(false);
  const [enhancePrompt, setEnhancePrompt] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Load schema when model changes
  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      setLoadError(false);
      setValues({});

      try {
        const [inputSchema, meta] = await Promise.all([
          loadModelSchema(modelId),
          import('./svStudio/modelRegistry').then(m => m.getModelById(modelId)),
        ]);

        if (cancelled) return;

        if (!meta) {
          setError(`Model "${modelId}" not found.`);
          setLoadError(true);
          setLoading(false);
          return;
        }

        const normalized = normalizeSchema(inputSchema, meta.capabilities);
        setSchema(normalized);
        setCapabilities(meta.capabilities);

        // Set default values
        const defaults = defaultsFor(normalized);
        setValues(defaults);

      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Failed to load model schema');
          setLoadError(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => { cancelled = true; };
  }, [modelId]);

  // Price what Generate will send: the form's values, with the enhanced prompt when Enhance is on.
  const submitValues = useMemo(() => {
    if (!schema) return null;
    const key = schema.fields.find(f => f.normalizedKey === 'prompt' || f.normalizedKey === 'text')?.normalizedKey;
    const sendable = withoutInvalidInput(values);
    const text = key ? sendable[key] : undefined;
    if (!enhancePrompt || !key || typeof text !== 'string' || !text.trim()) return sendable;
    return { ...sendable, [key]: enhancePromptText(text.trim()) };
  }, [schema, values, enhancePrompt]);
  const costEstimate = useCostEstimate(modelId, submitValues);

  useEffect(() => {
    onValuesChange?.(values);
  }, [values, onValuesChange]);

  const handleChange = useCallback((key: string, val: unknown) => {
    setValues(prev => ({ ...prev, [key]: val }));
  }, []);

  const handleGenerate = useCallback(async () => {
    if (hasInvalidInput(values)) {
      setError('Fix the input marked in red before generating.');
      return;
    }
    setGenerating(true);
    setError(null);

    try {
      await onGenerate({ modelId, values, cost: costEstimate?.cost ?? 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Generation failed');
    } finally {
      setGenerating(false);
    }
  }, [modelId, values, costEstimate, onGenerate]);

  const handleReset = useCallback(() => {
    setValues(schema ? defaultsFor(schema) : {});
    setResetCount(n => n + 1);
    onReset?.();
  }, [onReset, schema]);

  // Get example prompts from current model
  const promptFieldKey = useMemo(
    () => schema?.fields.find(f => f.normalizedKey === 'prompt' || f.normalizedKey === 'text')?.normalizedKey ?? 'prompt',
    [schema],
  );
  const examplePrompts = useMemo(() => {
    if (!schema) return [];
    const promptField = schema.fields.find(f => f.normalizedKey === 'prompt' || f.normalizedKey === 'text');
    if (!promptField) return [];
    const examples = promptField.schema.examples as string[] | undefined;
    return examples || [];
  }, [schema]);

  const enhancedPrompt = useMemo(() => {
    if (!enhancePrompt) return null;
    const promptValue = String(values['prompt'] ?? values['text'] ?? '');
    if (!promptValue.trim()) return null;
    return enhancePromptText(promptValue);
  }, [enhancePrompt, values]);

  useEffect(() => {
    onEnhanceChange?.(enhancePrompt);
    return () => onEnhanceChange?.(false);
  }, [enhancePrompt, onEnhanceChange]);

  // Tell the studio when the schema and the defaults are both in, so its prompt bar never sends a half-built form.
  useEffect(() => {
    onReadyChange?.(!loading && !loadError && !!schema);
  }, [loading, loadError, schema, onReadyChange]);
  useEffect(() => () => onReadyChange?.(false), [onReadyChange]);

  const handleEnhancePrompt = useCallback(() => {
    setEnhancePrompt(prev => !prev);
  }, []);

  const renderPromptEnhancer = useCallback((sectionFields: SmartField[]) => {
    const hasPrompt = sectionFields.some(f => f.normalizedKey === 'prompt' || f.normalizedKey === 'text');
    if (!hasPrompt || !enhancePrompt || !enhancedPrompt) return null;

    return (
      <div className="smart-prompt-enhancer">
        <div className="smart-prompt-enhancer-label">Enhanced Prompt</div>
        <div className="smart-prompt-enhancer-text">{enhancedPrompt}</div>
      </div>
    );
  }, [enhancePrompt, enhancedPrompt]);

  const isFieldVisible = useCallback((field: SmartField): boolean => {
    if (!field.visibleWhen || field.visibleWhen.length === 0) return true;
    return field.visibleWhen.every(condition => {
      const dependentValue = values[condition.field];
      if (Array.isArray(condition.value)) {
        return condition.value.includes(dependentValue);
      }
      return dependentValue === condition.value;
    });
  }, [values]);

  const toggleAdvanced = useCallback(() => {
    setShowAdvanced(prev => !prev);
  }, []);

  // Only a prompt the model marks required blocks Generate; an optional one can stay empty.
  const requiresPrompt = useMemo(
    () => !!schema?.fields.some(f => (f.normalizedKey === 'prompt' || f.normalizedKey === 'text') && f.required),
    [schema],
  );

  const advancedFieldCount = useMemo(() => {
    return schema?.fields.filter(f => f.advanced).length ?? 0;
  }, [schema]);

  if (loading) {
    return (
      <div className="dynamic-form-loading">
        <div className="smart-skeleton" />
        <div className="smart-skeleton" />
        <div className="smart-skeleton" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="dynamic-form-error">
        <p>{error}</p>
        <button onClick={() => window.location.reload()} className="smart-btn-secondary">
          Retry
        </button>
      </div>
    );
  }

  if (!schema) {
    return (
      <div className="dynamic-form-empty">
        <p>Select a model to see its parameters.</p>
      </div>
    );
  }

  // Group fields by section
  const sections = schema.sections;
  const unknownFields = schema.fields.filter(f => f.type === 'unknown');

  return (
    <div className="dynamic-form">
      {/* Example Prompts */}
      {examplePrompts.length > 0 && (
        <div className="dynamic-form-examples">
          <div className="dynamic-form-examples-label">Example Prompts</div>
          <div className="dynamic-form-examples-list">
            {examplePrompts.slice(0, 4).map((example, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleChange(promptFieldKey, example)}
                className="dynamic-form-example-chip"
              >
                {example}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Form Sections */}
      {sections.map(section => {
        const fields = schema.fields.filter(f => {
          if (f.section !== section) return false;
          if (!isFieldVisible(f)) return false;
          if (f.advanced && !showAdvanced && !f.required) return false; // required inputs stay visible
          return true;
        });
        if (fields.length === 0) return null;

        const isPromptSection = section === 'prompt';
        const hasPrompt = fields.some(f => f.normalizedKey === 'prompt' || f.normalizedKey === 'text');

        return (
          <div key={section} className="dynamic-form-section">
            <div className="dynamic-form-section-header">
              <h3 className="dynamic-form-section-title">
                {section.charAt(0).toUpperCase() + section.slice(1)}
              </h3>
              {isPromptSection && hasPrompt && (
                <button
                  type="button"
                  onClick={handleEnhancePrompt}
                  className={`smart-enhance-btn ${enhancePrompt ? 'is-active' : ''}`}
                  aria-pressed={enhancePrompt}
                >
                  ✨ Enhance
                </button>
              )}
            </div>
            <div className="dynamic-form-fields">
              {fields.map(field => (
                <SmartFieldRenderer
                  key={`${field.key}:${resetCount}`}
                  field={field}
                  value={values[field.key]}
                  onChange={val => handleChange(field.key, val)}
                />
              ))}
              {renderPromptEnhancer(fields)}
            </div>
          </div>
        );
      })}

      {/* Additional Parameters */}
      {unknownFields.length > 0 && (
        <div className="dynamic-form-section">
          <h3 className="dynamic-form-section-title">Additional Parameters</h3>
          <div className="dynamic-form-fields">
            {unknownFields.map(field => (
              <SmartFieldRenderer
                key={`${field.key}:${resetCount}`}
                field={field}
                value={values[field.key]}
                onChange={val => handleChange(field.key, val)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Advanced Toggle */}
      {advancedFieldCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 md:gap-2.5">
          <button
            type="button"
            onClick={toggleAdvanced}
            className={ACTION_PILL_CLASS}
            aria-expanded={showAdvanced}
            data-tooltip="Show advanced options"
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="opacity-60 text-secondary"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 001.82-.33 1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-1.82.33A1.65 1.65 0 0019.4 9a1.65 1.65 0 00-1.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" /></svg>
            <span className="text-xs font-bold text-white group-hover:text-cyan-300 transition-colors">
              {showAdvanced ? 'Less' : 'Advanced'}
            </span>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" className="opacity-20 group-hover:opacity-100 transition-opacity"><path d="M6 9l6 6 6-6" /></svg>
          </button>
        </div>
      )}

      {/* Generating Status */}
      {generating && (
        <div className="dynamic-form-status">
          <div className="dynamic-form-status-spinner" />
          <span>Generating your creation...</span>
        </div>
      )}

      {error && <p className="dynamic-form-error-inline" role="alert">{error}</p>}

      {/* Footer Actions */}
      <div className="dynamic-form-footer">
        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating || busy || hasInvalidInput(values) || (requiresPrompt && !values['prompt'] && !values['text'])}
          className="dynamic-form-generate-btn"
        >
          {generating || busy ? 'Generating...' : 'Generate'}
        </button>
        <div className="dynamic-form-footer-meta">
          {costEstimate && costEstimate.cost > 0 && (
            <span className="dynamic-form-cost">~{formatUsd(costEstimate.cost)}</span>
          )}
          <button type="button" onClick={handleReset} className="smart-btn-ghost">
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
