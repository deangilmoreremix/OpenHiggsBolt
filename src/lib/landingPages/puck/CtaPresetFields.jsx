import React from 'react';
import { CTA_PRESETS } from '../templates.js';
import { presetPatch, ctaDestinationError, ctaPlaceholder, storeDestination } from './ctaPresets.js';

const input = { width: '100%', boxSizing: 'border-box', padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', font: 'inherit' };
const btn = { padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer', font: 'inherit' };
const lab = { display: 'block', fontSize: 12, fontWeight: 600, margin: '6px 0 2px' };

/** The preset dropdown plus the inline destination error. Presentational: the parent owns the item. */
export function CtaPresetPicker({ id = 'cta', preset = '', url = '', onPick }) {
  const err = ctaDestinationError(preset, url);
  return (
    <div>
      <label htmlFor={`${id}-preset`} style={lab}>Button type</label>
      <select id={`${id}-preset`} style={input} value={preset || ''} onChange={(e) => onPick(e.target.value)}>
        <option value="">Custom</option>
        {CTA_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      {err ? <p role="alert" id={`${id}-err`} style={{ color: '#b91c1c', fontSize: 12, margin: '4px 0 0' }}>{err}</p> : null}
    </div>
  );
}

/** One button row: type, text, destination (validated for the type) and style. */
export function CtaButtonRow({ id, item, onChange, onRemove }) {
  const err = ctaDestinationError(item.ctaPreset, item.url);
  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 8, marginBottom: 8 }}>
      <CtaPresetPicker id={id} preset={item.ctaPreset} url={item.url} onPick={(pid) => onChange({ ...item, ...presetPatch(item, pid) })} />
      <label htmlFor={`${id}-label`} style={lab}>Text</label>
      <input id={`${id}-label`} style={input} value={item.label || ''} maxLength={60} onChange={(e) => onChange({ ...item, label: e.target.value })} />
      <label htmlFor={`${id}-url`} style={lab}>Link</label>
      <input id={`${id}-url`} style={input} value={item.url || ''} maxLength={2048} placeholder={item.ctaPreset ? ctaPlaceholder(item.ctaPreset) : 'https://, mailto: or tel:'} aria-invalid={err ? 'true' : undefined} aria-describedby={err ? `${id}-err` : undefined} onChange={(e) => onChange({ ...item, url: e.target.value })} onBlur={() => { const v = storeDestination(item.ctaPreset, item.url); if (v !== (item.url || '')) onChange({ ...item, url: v }); }} />
      <label htmlFor={`${id}-style`} style={lab}>Style</label>
      <select id={`${id}-style`} style={input} value={item.style || 'secondary'} onChange={(e) => onChange({ ...item, style: e.target.value })}>
        <option value="primary">Primary</option>
        <option value="secondary">Secondary</option>
      </select>
      <button type="button" style={{ ...btn, marginTop: 6 }} onClick={onRemove}>Remove button</button>
    </div>
  );
}

/** Puck field for a list of buttons (Hero): replaces the plain array so each row can take a preset. Saved buttons keep their shape. */
export function ctaButtonsField(label = 'Buttons') {
  return {
    type: 'custom',
    label,
    render: ({ value, onChange, name }) => {
      const list = Array.isArray(value) ? value : [];
      const set = (i, next) => onChange(list.map((x, k) => (k === i ? next : x)));
      return (
        <div>
          <span style={{ ...lab, marginTop: 0 }}>{label}</span>
          {list.map((b, i) => <CtaButtonRow key={i} id={`${name}-${i}`} item={b || {}} onChange={(n) => set(i, n)} onRemove={() => onChange(list.filter((_, k) => k !== i))} />)}
          <button type="button" style={btn} disabled={list.length >= 6} onClick={() => onChange([...list, { label: 'Button', url: '', style: 'secondary' }])}>+ Add a button</button>
        </div>
      );
    },
  };
}

// Reads the selected section's link through Puck's store; loaded on demand so the public page never pulls the editor in.
const WithUrl = React.lazy(() => import('./CtaBarPicker.jsx'));
function CtaBarPicker({ value, onChange, name }) {
  return <React.Suspense fallback={<CtaPresetPicker id={name || 'ctabar'} preset={value} url="" onPick={onChange} />}><WithUrl value={value} onChange={onChange} name={name} /></React.Suspense>;
}
/** Puck field for the bottom bar's button type; resolveCtaBar (below) then fills the text and destination. Editor only. */
export const ctaBarPresetField = { type: 'custom', label: 'Button type', render: (p) => <CtaBarPicker {...p} /> };

/** component resolveData: when the button type changes, fill the text and a fitting destination. */
export const resolveCtaBar = ({ props }, { changed } = {}) => (changed?.ctaPreset ? { props: { ...props, ...presetPatch(props, props.ctaPreset) } } : { props });
