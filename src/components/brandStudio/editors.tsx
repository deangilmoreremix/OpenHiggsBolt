'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { panels, buttons, semantic } from '@/shared/styles/designTokens';
import { addUnique, addLine, addColor } from '@/src/lib/brandStudio/ui';

export const EMPTY_TEXT = 'None yet — add below.';

export function FieldLabel({ children }: { children: React.ReactNode }) {
  return <label className="block text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: semantic.textLabel }}>{children}</label>;
}

function AddRow({ placeholder, draft, setDraft, onAdd, label = 'Add' }: { placeholder: string; draft: string; setDraft: (v: string) => void; onAdd: () => void; label?: string }) {
  return (
    <div className="flex gap-2">
      <input value={draft} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onAdd(); } }} className="flex-1 rounded-lg px-3 py-1.5 text-sm outline-none" style={panels.card} />
      <button type="button" onClick={onAdd} className="px-3 py-1.5 rounded-lg text-sm" style={buttons.ghost}>{label}</button>
    </div>
  );
}

/** Chips with × remove; Enter adds; trimmed, empty and duplicate values ignored. */
export function ChipEditor({ label, values, onChange }: { label: string; values: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const add = () => { onChange(addUnique(values, draft)); setDraft(''); };
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <div className="flex flex-wrap gap-2 mb-3">
        {values.length === 0 && <span className="text-sm" style={{ color: semantic.textMuted }}>{EMPTY_TEXT}</span>}
        {values.map((v, i) => (
          <span key={`${v}-${i}`} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs" style={buttons.inactivePill}>
            {v}
            <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((_, j) => j !== i))} style={{ color: semantic.textMuted }}><X size={12} /></button>
          </span>
        ))}
      </div>
      <AddRow placeholder="Add and press Enter" draft={draft} setDraft={setDraft} onAdd={add} />
    </div>
  );
}

/** One editable line per message with × remove; duplicates allowed. */
export function LinesEditor({ label, values, onChange }: { label: string; values: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const add = () => { onChange(addLine(values, draft)); setDraft(''); };
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <div className="space-y-2 mb-3">
        {values.length === 0 && <span className="text-sm" style={{ color: semantic.textMuted }}>{EMPTY_TEXT}</span>}
        {values.map((v, i) => (
          <div key={i} className="flex gap-2">
            <input value={v} onChange={(e) => onChange(values.map((x, j) => (j === i ? e.target.value : x)))} className="flex-1 rounded-lg px-3 py-1.5 text-sm outline-none" style={panels.card} />
            <button type="button" aria-label="Remove message" onClick={() => onChange(values.filter((_, j) => j !== i))} style={{ color: semantic.textMuted }}><X size={14} /></button>
          </div>
        ))}
      </div>
      <AddRow placeholder="Add a key message" draft={draft} setDraft={setDraft} onAdd={add} />
    </div>
  );
}

/** Colour swatches edited in place with the native picker; add row accepts #rrggbb, rrggbb and #rgb. */
export function SwatchEditor({ label, values, onChange }: { label: string; values: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState('#');
  const add = () => { const next = addColor(values, draft); if (next !== values) onChange(next); setDraft('#'); };
  return (
    <div className="mb-4">
      <FieldLabel>{label}</FieldLabel>
      <div className="flex flex-wrap gap-2 mb-2">
        {values.length === 0 && <span className="text-sm" style={{ color: semantic.textMuted }}>{EMPTY_TEXT}</span>}
        {values.map((c, i) => (
          <div key={`${c}-${i}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5" style={panels.card}>
            <input type="color" aria-label={`Edit ${c}`} value={c} onChange={(e) => onChange(values.map((x, j) => (j === i ? e.target.value.toLowerCase() : x)))} className="h-6 w-6 rounded border-0 bg-transparent p-0 cursor-pointer" />
            <span className="text-xs font-mono">{c}</span>
            <button type="button" aria-label={`Remove ${c}`} onClick={() => onChange(values.filter((_, j) => j !== i))} style={{ color: semantic.textMuted }}><X size={12} /></button>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <input type="color" aria-label="Pick a colour" value={addColor([], draft)[0] || '#000000'} onChange={(e) => setDraft(e.target.value)} className="h-9 w-12 rounded cursor-pointer border-0 bg-transparent p-1" style={panels.card} />
        <input value={draft} placeholder="#3366ff" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} className="flex-1 rounded-lg px-3 py-1.5 text-sm font-mono outline-none" style={panels.card} />
        <button type="button" onClick={add} className="px-3 py-1.5 rounded-lg text-sm" style={buttons.ghost}>Add</button>
      </div>
    </div>
  );
}
