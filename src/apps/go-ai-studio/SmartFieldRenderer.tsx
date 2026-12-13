/**
 * GO AI Studio: SmartFieldRenderer
 *
 * Renders individual form fields based on their normalized type.
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { INVALID_INPUT, isInvalidInput } from './svStudio/invalidInput';
import { localUploadLimit, tooLargeMessage } from './svStudio/muapiClient';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SmartFieldType =
  | 'text'
  | 'textarea'
  | 'negative-prompt'
  | 'image-upload'
  | 'multi-image-upload'
  | 'video-upload'
  | 'audio-upload'
  | 'reference-image'
  | 'first-frame'
  | 'last-frame'
  | 'mask-picker'
  | 'select'
  | 'multi-select'
  | 'slider'
  | 'number'
  | 'toggle'
  | 'seed'
  | 'lora'
  | 'camera-motion'
  | 'duration'
  | 'aspect-ratio'
  | 'resolution'
  | 'quality'
  | 'output-count'
  | 'fps'
  | 'output-format'
  | 'voice'
  | 'repeater'
  | 'json'
  | 'unknown';

export interface SmartField {
  key: string;
  rawKey: string;
  normalizedKey: string;
  type: SmartFieldType;
  label: string;
  section: string;
  advanced: boolean;
  required: boolean;
  schema: Record<string, unknown>;
  defaultValue?: unknown;
  options?: string[];
  min?: number;
  max?: number;
  step?: number;
  repeaterFields?: SmartField[];
  repeaterLabel?: string;
  visibleWhen?: { field: string; value: unknown }[];
}

// ---------------------------------------------------------------------------
// Field Components
// ---------------------------------------------------------------------------

function TextField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  return (
    <input
      type="text"
      value={String(value ?? '')}
      onChange={e => onChange(e.target.value)}
      placeholder={field.schema.description ? String(field.schema.description) : `Enter ${field.label}...`}
      className="smart-field-input"
      aria-label={field.label}
    />
  );
}

function TextAreaField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  return (
    <textarea
      value={String(value ?? '')}
      onChange={e => onChange(e.target.value)}
      placeholder={field.schema.description ? String(field.schema.description) : `Enter ${field.label}...`}
      className="smart-field-textarea"
      aria-label={field.label}
    />
  );
}

function NegativePromptField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  return (
    <div className="smart-field-negative">
      <textarea
        value={String(value ?? '')}
        onChange={e => onChange(e.target.value)}
        placeholder="Enter negative prompt..."
        className="smart-field-textarea"
        aria-label={field.label}
      />
    </div>
  );
}

/** Keeps the files within what can be uploaded and says so for any that are left out. */
function splitOversized(files: File[]): { ok: File[]; notice: string } {
  const big = files.filter(f => f.size > localUploadLimit(f));
  // One file names itself and its own cap; several may sit under different caps, so say them all.
  const notice = big.length === 1
    ? tooLargeMessage(big[0].name, localUploadLimit(big[0]))
    : big.length > 1
      ? `${big.length} files are over the most that can be uploaded from your device (50 MB for video, 10 MB for pictures and audio). Paste a link to them instead, or use smaller files.`
      : '';
  return { ok: files.filter(f => f.size <= localUploadLimit(f)), notice };
}

function SizeNotice({ text }: { text: string }) {
  return text ? <p className="smart-field-error" role="alert">{text}</p> : null;
}

function ImageUploadField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'upload' | 'url'>('upload');
  const urls = Array.isArray(value) ? value : value ? [String(value)] : [];
  const [urlInput, setUrlInput] = useState('');
  const [sizeNotice, setSizeNotice] = useState('');

  const isMulti = field.normalizedKey === 'reference_image' || field.normalizedKey === 'multi-image-upload' || field.schema.type === 'array';

  // A single-image input holds one picture: a new one replaces the old one.
  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const { ok, notice } = splitOversized(Array.from(files));
    setSizeNotice(notice);
    if (!ok.length) return;
    const newUrls = ok.map(f => URL.createObjectURL(f));
    onChange(isMulti ? [...urls, ...newUrls] : newUrls[0]);
  };

  const addUrl = () => {
    if (!urlInput.trim()) return;
    onChange(isMulti ? [...urls, urlInput.trim()] : urlInput.trim());
    setUrlInput('');
  };

  const removeUrl = (idx: number) => {
    const rest = urls.filter((_: unknown, i: number) => i !== idx);
    onChange(isMulti ? rest : rest[0]);
  };

  return (
    <div className="smart-field-upload">
      <div className="smart-field-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'upload'}
          className={`smart-field-tab ${tab === 'upload' ? 'is-active' : ''}`}
          onClick={() => setTab('upload')}
        >
          Upload
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'url'}
          className={`smart-field-tab ${tab === 'url' ? 'is-active' : ''}`}
          onClick={() => setTab('url')}
        >
          URL
        </button>
      </div>

      {tab === 'upload' && (
        <div
          className="smart-field-upload-zone"
          onDragOver={e => { e.preventDefault(); e.stopPropagation(); }}
          onDrop={e => {
            e.preventDefault();
            e.stopPropagation();
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          aria-label={`Upload ${field.label}`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple={isMulti}
            onChange={e => handleFiles(e.target.files)}
            className="hidden"
          />
          <div className="smart-field-upload-icon">📁</div>
          <p className="smart-field-upload-text">Drop image or click to upload</p>
        </div>
      )}

      <SizeNotice text={sizeNotice} />

      {tab === 'url' && (
        <div className="smart-field-url">
          <input
            type="url"
            value={urlInput}
            onChange={e => setUrlInput(e.target.value)}
            placeholder="https://example.com/image.jpg"
            className="smart-field-input"
            onKeyDown={e => e.key === 'Enter' && addUrl()}
          />
          <button type="button" onClick={addUrl} className="smart-btn-secondary" disabled={!urlInput.trim()}>
            Add URL
          </button>
        </div>
      )}

      {urls.length > 0 && (
        <div className="smart-field-upload-preview">
          {urls.map((url, idx) => (
            <div key={idx} className="smart-field-upload-thumb">
              <img src={url} alt={`Upload ${idx + 1}`} />
              <button
                type="button"
                onClick={() => removeUrl(idx)}
                className="smart-field-upload-remove"
                aria-label={`Remove image ${idx + 1}`}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function VideoUploadField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'upload' | 'url'>('upload');
  const isMulti = field.schema.type === 'array';
  const urls = Array.isArray(value) ? value.map(String) : value ? [String(value)] : [];
  const current = urls[0] || '';
  const [urlInput, setUrlInput] = useState('');
  const [sizeNotice, setSizeNotice] = useState('');

  const handleFiles = (files: FileList | File[] | null) => {
    // A drop can carry any file type; keep only video so the field never holds something MuAPI would reject.
    const { ok: picked, notice } = splitOversized(Array.from(files || []).filter(file => file.type.startsWith('video/')));
    setSizeNotice(notice);
    if (!picked.length) return;
    const made = picked.map(file => URL.createObjectURL(file));
    onChange(isMulti ? [...urls, ...made] : made[0]);
  };

  const addUrl = () => {
    if (!urlInput.trim()) return;
    onChange(isMulti ? [...urls, urlInput.trim()] : urlInput.trim());
    setUrlInput('');
  };

  return (
    <div className="smart-field-upload">
      <div className="smart-field-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'upload'}
          className={`smart-field-tab ${tab === 'upload' ? 'is-active' : ''}`}
          onClick={() => setTab('upload')}
        >
          Upload
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'url'}
          className={`smart-field-tab ${tab === 'url' ? 'is-active' : ''}`}
          onClick={() => setTab('url')}
        >
          URL
        </button>
      </div>

      {tab === 'upload' && (
        <div
          className="smart-field-upload-zone"
          onDragOver={e => { e.preventDefault(); e.stopPropagation(); }}
          onDrop={e => {
            // Stop the drop reaching the app shell, which would hand the file to another studio.
            e.preventDefault();
            e.stopPropagation();
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          aria-label={`Upload ${field.label}`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="video/*"
            multiple={isMulti}
            onChange={e => handleFiles(e.target.files)}
            className="hidden"
          />
          <div className="smart-field-upload-icon">🎬</div>
          <p className="smart-field-upload-text">Drop video or click to upload</p>
        </div>
      )}

      <SizeNotice text={sizeNotice} />

      {tab === 'url' && (
        <div className="smart-field-url">
          <input
            type="url"
            value={urlInput}
            onChange={e => setUrlInput(e.target.value)}
            placeholder="https://example.com/video.mp4"
            className="smart-field-input"
            onKeyDown={e => e.key === 'Enter' && addUrl()}
          />
          <button type="button" onClick={addUrl} className="smart-btn-secondary" disabled={!urlInput.trim()}>
            Add URL
          </button>
        </div>
      )}

      {urls.map((url, idx) => (
        <div key={idx} className="smart-field-upload-item">
          <video src={url} controls className="smart-field-upload-preview-video" />
          <button
            type="button"
            onClick={() => { const rest = urls.filter((_, i) => i !== idx); onChange(isMulti ? rest : rest[0]); }}
            className="smart-field-upload-remove"
            aria-label={`Remove video ${idx + 1}`}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

function AudioUploadField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'upload' | 'url'>('upload');
  const isMulti = field.schema.type === 'array';
  const urls = Array.isArray(value) ? value.map(String) : value ? [String(value)] : [];
  const current = urls[0] || '';
  const [urlInput, setUrlInput] = useState('');
  const [sizeNotice, setSizeNotice] = useState('');

  const handleFiles = (files: FileList | File[] | null) => {
    // A drop can carry any file type; keep only audio so the field never holds something MuAPI would reject.
    const { ok: picked, notice } = splitOversized(Array.from(files || []).filter(file => file.type.startsWith('audio/')));
    setSizeNotice(notice);
    if (!picked.length) return;
    const made = picked.map(file => URL.createObjectURL(file));
    onChange(isMulti ? [...urls, ...made] : made[0]);
  };

  const addUrl = () => {
    if (!urlInput.trim()) return;
    onChange(isMulti ? [...urls, urlInput.trim()] : urlInput.trim());
    setUrlInput('');
  };

  return (
    <div className="smart-field-upload">
      <div className="smart-field-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'upload'}
          className={`smart-field-tab ${tab === 'upload' ? 'is-active' : ''}`}
          onClick={() => setTab('upload')}
        >
          Upload
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'url'}
          className={`smart-field-tab ${tab === 'url' ? 'is-active' : ''}`}
          onClick={() => setTab('url')}
        >
          URL
        </button>
      </div>

      {tab === 'upload' && (
        <div
          className="smart-field-upload-zone"
          onDragOver={e => { e.preventDefault(); e.stopPropagation(); }}
          onDrop={e => {
            // Stop the drop reaching the app shell, which would hand the file to another studio.
            e.preventDefault();
            e.stopPropagation();
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          aria-label={`Upload ${field.label}`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="audio/*"
            multiple={isMulti}
            onChange={e => handleFiles(e.target.files)}
            className="hidden"
          />
          <div className="smart-field-upload-icon">🎵</div>
          <p className="smart-field-upload-text">Drop audio or click to upload</p>
        </div>
      )}

      <SizeNotice text={sizeNotice} />

      {tab === 'url' && (
        <div className="smart-field-url">
          <input
            type="url"
            value={urlInput}
            onChange={e => setUrlInput(e.target.value)}
            placeholder="https://example.com/audio.mp3"
            className="smart-field-input"
            onKeyDown={e => e.key === 'Enter' && addUrl()}
          />
          <button type="button" onClick={addUrl} className="smart-btn-secondary" disabled={!urlInput.trim()}>
            Add URL
          </button>
        </div>
      )}

      {urls.map((url, idx) => (
        <div key={idx} className="smart-field-upload-item">
          <audio src={url} controls className="smart-field-upload-preview-audio" />
          <button
            type="button"
            onClick={() => { const rest = urls.filter((_, i) => i !== idx); onChange(isMulti ? rest : rest[0]); }}
            className="smart-field-upload-remove"
            aria-label={`Remove audio ${idx + 1}`}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

function ReferenceImageField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  return <ImageUploadField field={field} value={value} onChange={onChange} />;
}

function FirstFrameField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  return <ImageUploadField field={field} value={value} onChange={onChange} />;
}

function LastFrameField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  return <ImageUploadField field={field} value={value} onChange={onChange} />;
}

function MaskPickerField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  return <ImageUploadField field={field} value={value} onChange={onChange} />;
}

function SelectField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const options = field.options || [];
  return (
    <select
      value={String(value ?? '')}
      onChange={e => onChange(e.target.value)}
      className="smart-field-select"
      aria-label={field.label}
    >
      <option value="">Select...</option>
      {options.map(opt => (
        <option key={opt} value={opt}>{opt}</option>
      ))}
    </select>
  );
}

function MultiSelectField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const selected = Array.isArray(value) ? value : [];
  const options = field.options || [];

  const toggle = (opt: string) => {
    const next = selected.includes(opt) ? selected.filter((v: string) => v !== opt) : [...selected, opt];
    onChange(next);
  };

  return (
    <div className="smart-field-multiselect">
      {options.map(opt => (
        <button
          key={opt}
          type="button"
          onClick={() => toggle(opt)}
          className={`smart-field-multiselect-option ${selected.includes(opt) ? 'is-selected' : ''}`}
        >
          {opt}
        </button>
      ))}
    </div>
  );
}

function SliderField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const num = typeof value === 'number' ? value : (typeof field.defaultValue === 'number' ? field.defaultValue : 0);
  return (
    <div className="smart-field-slider">
      <input
        type="range"
        min={field.min ?? 0}
        max={field.max ?? 100}
        step={field.step ?? 1}
        value={num}
        onChange={e => onChange(Number(e.target.value))}
        className="smart-field-slider-input"
        aria-label={field.label}
      />
      <span className="smart-field-slider-value">{num}</span>
    </div>
  );
}

function NumberField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  return (
    <input
      type="number"
      // Whole numbers step by one; a decimal field accepts any fraction unless the model declares a step.
      step={field.schema.type === 'integer' || field.schema.step || field.schema.multipleOf ? (field.step ?? 1) : 'any'}
      value={typeof value === 'number' ? value : ''}
      onChange={e => onChange(e.target.value ? Number(e.target.value) : '')}
      placeholder={String(field.defaultValue ?? '')}
      className="smart-field-input"
      aria-label={field.label}
    />
  );
}

function ToggleField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const checked = Boolean(value);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={field.label}
      onClick={() => onChange(!checked)}
      className={`smart-field-toggle ${checked ? 'is-on' : ''}`}
    >
      <span className="smart-field-toggle-thumb" />
    </button>
  );
}

function SeedField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const [randomizing, setRandomizing] = useState(false);

  const randomize = () => {
    setRandomizing(true);
    // Stay inside the model's declared range; with none declared, 0..2147483647 is accepted by signed 32-bit seeds.
    const num = (a: unknown, b: unknown) => (typeof a === 'number' ? a : typeof b === 'number' ? b : undefined);
    const lo = Math.ceil(num(field.schema.minimum, field.schema.min) ?? 0);
    const hi = Math.floor(num(field.schema.maximum, field.schema.max) ?? 2147483647);
    onChange(hi > lo ? lo + Math.floor(Math.random() * (hi - lo + 1)) : lo);
    setTimeout(() => setRandomizing(false), 300);
  };

  return (
    <div className="smart-field-seed">
      <input
        type="number"
        value={typeof value === 'number' ? value : ''}
        onChange={e => onChange(e.target.value ? Number(e.target.value) : '')}
        placeholder="Random"
        className="smart-field-input"
        aria-label={field.label}
      />
      <button
        type="button"
        onClick={randomize}
        className={`smart-field-seed-btn ${randomizing ? 'is-randomizing' : ''}`}
        aria-label="Randomize seed"
      >
        🎲
      </button>
    </div>
  );
}

function LoraField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  return (
    <input
      type="text"
      value={String(value ?? '')}
      onChange={e => onChange(e.target.value)}
      placeholder="LoRA model name or URL"
      className="smart-field-input"
      aria-label={field.label}
    />
  );
}

function CameraMotionField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const options = field.options || ['none', 'zoom-in', 'zoom-out', 'pan-left', 'pan-right'];
  return (
    <select
      value={String(value ?? '')}
      onChange={e => onChange(e.target.value)}
      className="smart-field-select"
      aria-label={field.label}
    >
      <option value="">Select motion...</option>
      {options.map(opt => (
        <option key={opt} value={opt}>{opt}</option>
      ))}
    </select>
  );
}

function DurationField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  // A model that lists its durations accepts only those: offer them instead of a free number.
  const allowed = (field.options ?? (Array.isArray(field.schema.enum) ? field.schema.enum : undefined)) as unknown[] | undefined;
  if (allowed && allowed.length > 0) {
    return (
      <div className="smart-field-duration">
        <select
          value={value === undefined || value === null ? '' : String(value)}
          onChange={e => onChange(e.target.value === '' ? '' : Number(e.target.value))}
          className="smart-field-select"
          aria-label={field.label}
        >
          <option value="">Select...</option>
          {allowed.map(opt => (
            <option key={String(opt)} value={String(opt)}>{String(opt)}</option>
          ))}
        </select>
        <span className="smart-field-unit">sec</span>
      </div>
    );
  }
  return (
    <div className="smart-field-duration">
      <input
        type="number"
        value={typeof value === 'number' ? value : ''}
        onChange={e => onChange(e.target.value ? Number(e.target.value) : '')}
        min={field.min ?? 1}
        max={field.max ?? 60}
        className="smart-field-input"
        aria-label={field.label}
      />
      <span className="smart-field-unit">sec</span>
    </div>
  );
}

function AspectRatioField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const options = field.options || ['1:1', '16:9', '9:16', '4:3', '3:4'];
  return (
    <div className="smart-field-aspect-ratio">
      <select
        value={String(value ?? '')}
        onChange={e => onChange(e.target.value)}
        className="smart-field-select"
        aria-label={field.label}
      >
        <option value="">Select ratio...</option>
        {options.map(opt => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </select>
    </div>
  );
}

function ResolutionField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const options = field.options || ['720p', '1080p', '4K'];
  return (
    <select
      value={String(value ?? '')}
      onChange={e => onChange(e.target.value)}
      className="smart-field-select"
      aria-label={field.label}
    >
      <option value="">Select resolution...</option>
      {options.map(opt => (
        <option key={opt} value={opt}>{opt}</option>
      ))}
    </select>
  );
}

function QualityField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const options = field.options || ['standard', 'high', 'ultra'];
  return (
    <select
      value={String(value ?? '')}
      onChange={e => onChange(e.target.value)}
      className="smart-field-select"
      aria-label={field.label}
    >
      <option value="">Select quality...</option>
      {options.map(opt => (
        <option key={opt} value={opt}>{opt}</option>
      ))}
    </select>
  );
}

function OutputCountField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  return (
    <div className="smart-field-output-count">
      <input
        type="number"
        value={typeof value === 'number' ? value : ''}
        onChange={e => onChange(e.target.value ? Number(e.target.value) : '')}
        min={1}
        max={field.max ?? 4}
        className="smart-field-input"
        aria-label={field.label}
      />
    </div>
  );
}

function FpsField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const options = field.options || ['24', '30', '60'];
  return (
    <select
      value={String(value ?? '')}
      onChange={e => onChange(e.target.value)}
      className="smart-field-select"
      aria-label={field.label}
    >
      <option value="">Select FPS...</option>
      {options.map(opt => (
        <option key={opt} value={opt}>{opt}</option>
      ))}
    </select>
  );
}

function OutputFormatField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const options = field.options || ['mp4', 'webm', 'mov'];
  return (
    <select
      value={String(value ?? '')}
      onChange={e => onChange(e.target.value)}
      className="smart-field-select"
      aria-label={field.label}
    >
      <option value="">Select format...</option>
      {options.map(opt => (
        <option key={opt} value={opt}>{opt}</option>
      ))}
    </select>
  );
}

function VoiceField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const options = field.options || ['male', 'female', 'neutral'];
  return (
    <select
      value={String(value ?? '')}
      onChange={e => onChange(e.target.value)}
      className="smart-field-select"
      aria-label={field.label}
    >
      <option value="">Select voice...</option>
      {options.map(opt => (
        <option key={opt} value={opt}>{opt}</option>
      ))}
    </select>
  );
}

function RepeaterField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const [items, setItems] = useState<Record<string, unknown>[]>(
    Array.isArray(value) && value.length > 0 ? value as Record<string, unknown>[] : [{}]
  );

  const updateItem = useCallback((index: number, key: string, val: unknown) => {
    setItems(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [key]: val };
      onChange(next);
      return next;
    });
  }, [onChange]);

  const addItem = useCallback(() => {
    setItems(prev => {
      const next = [...prev, {}];
      onChange(next);
      return next;
    });
  }, [onChange]);

  const removeItem = useCallback((index: number) => {
    setItems(prev => {
      const next = prev.filter((_, i) => i !== index);
      onChange(next);
      return next;
    });
  }, [onChange]);

  return (
    <div className="smart-field-repeater">
      <div className="smart-field-repeater-header">
        <span className="smart-field-label">{field.label}</span>
        <button
          type="button"
          onClick={addItem}
          className="smart-field-repeater-add"
          aria-label={`Add ${field.repeaterLabel || 'item'}`}
        >
          + Add {field.repeaterLabel || 'Item'}
        </button>
      </div>

      {items.map((item, idx) => (
        <div key={idx} className="smart-field-repeater-item">
          <div className="smart-field-repeater-item-header">
            <span>Item {idx + 1}</span>
            {items.length > 1 && (
              <button
                type="button"
                onClick={() => removeItem(idx)}
                className="smart-field-repeater-remove"
                aria-label={`Remove item ${idx + 1}`}
              >
                Remove
              </button>
            )}
          </div>
          <div className="smart-field-repeater-fields">
            {field.repeaterFields?.map(subField => (
              <SmartFieldRenderer
                key={subField.key}
                field={subField}
                value={item[subField.normalizedKey] ?? subField.defaultValue}
                onChange={(val) => updateItem(idx, subField.normalizedKey, val)}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function JsonField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  const initial = value === undefined || value === null || isInvalidInput(value) ? '' : typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  const [text, setText] = useState(initial);
  const [error, setError] = useState('');
  // Remounted while holding an unusable draft whose text is gone: clear it so Generate is not stuck.
  useEffect(() => { if (isInvalidInput(value)) onChange(undefined); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const wantsArray = field.schema.type === 'array';
  const items = field.schema.items as { properties?: Record<string, unknown> } | undefined;
  const itemKeys = items?.properties ? Object.keys(items.properties) : [];

  const commit = (next: string) => {
    setText(next);
    if (!next.trim()) { setError(''); onChange(undefined); return; }
    try {
      const parsed = JSON.parse(next);
      if (wantsArray && !Array.isArray(parsed)) throw new Error('This input takes a JSON list, like [ ... ]');
      if (!wantsArray && (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed))) throw new Error('This input takes a JSON object, like { ... }');
      setError('');
      onChange(parsed);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid JSON');
      // Not the same as clearing the box: the draft is unusable, so Generate must wait for a fix.
      onChange(INVALID_INPUT);
    }
  };

  return (
    <div className="smart-field-json">
      <textarea
        value={text}
        onChange={e => commit(e.target.value)}
        placeholder={wantsArray ? '[ { "text": "Hello" } ]' : '{ }'}
        className="smart-field-textarea"
        aria-label={field.label}
        aria-invalid={!!error}
        spellCheck={false}
      />
      {itemKeys.length > 0 && <p className="smart-field-hint">Each item: {itemKeys.join(', ')}</p>}
      {error && <p className="smart-field-error" role="alert">{error}</p>}
    </div>
  );
}

function UnknownField({ field, value, onChange }: { field: SmartField; value: unknown; onChange: (val: unknown) => void }) {
  return (
    <div className="smart-field-unknown">
      <input
        type="text"
        value={String(value ?? '')}
        onChange={e => onChange(e.target.value)}
        placeholder={field.rawKey}
        className="smart-field-input"
        aria-label={`${field.label} (unsupported)`}
      />
      <span className="smart-field-unknown-badge">Custom</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Field router
// ---------------------------------------------------------------------------

const FIELD_COMPONENTS: Record<SmartFieldType, React.FC<{
  field: SmartField;
  value: unknown;
  onChange: (val: unknown) => void;
}>> = {
  text: TextField,
  textarea: TextAreaField,
  'negative-prompt': NegativePromptField,
  'image-upload': ImageUploadField,
  'multi-image-upload': ImageUploadField,
  'video-upload': VideoUploadField,
  'audio-upload': AudioUploadField,
  'reference-image': ReferenceImageField,
  'first-frame': FirstFrameField,
  'last-frame': LastFrameField,
  'mask-picker': MaskPickerField,
  select: SelectField,
  'multi-select': MultiSelectField,
  slider: SliderField,
  number: NumberField,
  toggle: ToggleField,
  seed: SeedField,
  lora: LoraField,
  'camera-motion': CameraMotionField,
  duration: DurationField,
  'aspect-ratio': AspectRatioField,
  resolution: ResolutionField,
  quality: QualityField,
  'output-count': OutputCountField,
  fps: FpsField,
  'output-format': OutputFormatField,
  voice: VoiceField,
  repeater: RepeaterField,
  json: JsonField,
  unknown: UnknownField,
};

// ---------------------------------------------------------------------------
// Main renderer
// ---------------------------------------------------------------------------

export default function SmartFieldRenderer({ field, value, onChange }: {
  field: SmartField;
  value: unknown;
  onChange: (val: unknown) => void;
}) {
  const Component = FIELD_COMPONENTS[field.type] || UnknownField;
  const coerced = value ?? field.defaultValue;

  return (
    <div className={`smart-field smart-field--${field.type} ${field.advanced ? 'smart-field--advanced' : ''}`}>
      <label className="smart-field-label">
        {field.label}
        {field.required && <span className="smart-field-required">*</span>}
        {field.advanced && <span className="smart-field-advanced-tag">Advanced</span>}
      </label>
      <Component field={field} value={coerced} onChange={onChange} />
    </div>
  );
}
