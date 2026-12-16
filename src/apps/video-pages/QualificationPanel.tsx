'use client'

import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { FIELD_TYPES, MAX_STEPS, QUALIFICATION_PRESETS, SHOW_OPS, normalizeFields, scoreLead, stepsOf } from '@/src/lib/landingPages/enhance/formRules.js'
import { VIDEO_REPLY_KEY } from '@/src/lib/landingPages/videoResponse.js'
import { ui } from './ui'

export type FormField = { key: string; label: string; type: string; required?: boolean; step?: number; options?: { label: string; value: string }[]; showIf?: { key: string; op: string; value: string | string[] } }
export type ScoringRule = { id: string; key: string; op: string; value: string | string[]; points: number; reason?: string }
/** The `qualification` block of the page config: `fields` are the questions, `rules` the owner's own scoring criteria. */
export type QualificationForm = { fields?: FormField[]; rules?: ScoringRule[]; [k: string]: unknown }

const MAX_FIELDS = 16
const MAX_RULES = 20
const NO_VALUE_OPS = ['exists', 'notExists']

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 40)
export const uniqueKey = (label: string, taken: string[]) => {
  const base = slug(label) || 'field'
  let k = base; let n = 2
  while (taken.includes(k)) { k = `${base}${n}`; n += 1 }
  return k
}

/** A rule may only refer to a field that comes EARLIER in the form; anything else is cleared so it can never be saved. */
export function fixReferences(fields: FormField[]): FormField[] {
  const seen = new Set<string>()
  return fields.map((f) => {
    const showIf = f.showIf && seen.has(f.showIf.key) ? f.showIf : undefined
    seen.add(f.key)
    if (showIf || !f.showIf) return f
    const rest = { ...f }
    delete rest.showIf
    return rest
  })
}

/** Plain-language problems with the form as it stands (shown to the owner; nothing is hidden or silently dropped). */
export function fieldIssues(fields: FormField[]): string[] {
  const out: string[] = []
  const keys = new Set<string>()
  fields.forEach((f, i) => {
    const name = f.label || `Field ${i + 1}`
    if (!f.label.trim()) out.push(`Field ${i + 1} needs a label`)
    if (f.type === 'select' && !(f.options || []).length) out.push(`${name} needs at least one option`)
    if (f.showIf && (!keys.has(f.showIf.key))) out.push(`${name} depends on a field that does not come before it`)
    if (f.showIf && !NO_VALUE_OPS.includes(f.showIf.op) && !String(Array.isArray(f.showIf.value) ? f.showIf.value.join('') : f.showIf.value).trim()) out.push(`${name} needs a value for its condition`)
    keys.add(f.key)
  })
  return out
}

const OP_LABEL: Record<string, string> = { equals: 'is', notEquals: 'is not', in: 'is one of', exists: 'is filled in', notExists: 'is empty', contains: 'contains' }
const TYPE_LABEL: Record<string, string> = { text: 'Short text', email: 'Email', tel: 'Phone', textarea: 'Long text', select: 'Choice', checkbox: 'Checkbox' }

const valueText = (v: unknown) => (Array.isArray(v) ? v.join(', ') : String(v ?? ''))
const toValue = (op: string, text: string) => (op === 'in' ? text.split(',').map((x) => x.trim()).filter(Boolean) : text)

/** Form-and-scoring editor: fields, steps, conditional visibility, qualification presets and owner-defined scoring rules. */
export default function QualificationPanel({ form, onChange }: { form: QualificationForm; onChange: (next: QualificationForm) => void }) {
  const fields = useMemo<FormField[]>(() => (Array.isArray(form?.fields) ? (form.fields as FormField[]) : []), [form?.fields])
  const rules = useMemo<ScoringRule[]>(() => (Array.isArray(form?.rules) ? (form.rules as ScoringRule[]) : []), [form?.rules])
  const [sample, setSample] = useState<Record<string, string>>({})

  const setFields = (next: FormField[]) => onChange({ ...form, fields: fixReferences(next) })
  const setRules = (next: ScoringRule[]) => onChange({ ...form, rules: next })
  const patchField = (i: number, patch: Partial<FormField>) => setFields(fields.map((f, j) => (j === i ? { ...f, ...patch } : f)))
  const removeField = (i: number) => {
    const gone = fields[i].key
    setFields(fields.filter((_, j) => j !== i))
    if (rules.some((r) => r.key === gone)) setRules(rules.filter((r) => r.key !== gone))
  }
  const move = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= fields.length) return
    const next = [...fields]; [next[i], next[j]] = [next[j], next[i]]
    setFields(next)
  }
  const addField = () => setFields([...fields, { key: uniqueKey('field', fields.map((f) => f.key)), label: '', type: 'text', required: false, step: 1 }])
  const addPreset = (name: keyof typeof QUALIFICATION_PRESETS) => {
    const p = QUALIFICATION_PRESETS[name] as FormField
    if (fields.some((f) => f.key === p.key) || fields.length >= MAX_FIELDS) return
    setFields([...fields, { ...p, step: 1 }])
  }
  const addRule = () => {
    if (!fields.length || rules.length >= MAX_RULES) return
    setRules([...rules, { id: uniqueKey('rule', rules.map((r) => r.id)), key: fields[0].key, op: 'equals', value: '', points: 10, reason: '' }])
  }
  /** One-click rule: points for a lead that sent a video reply (the Leads tab gives such a lead the answer video_reply = yes). */
  const addVideoReplyRule = () => {
    if (rules.length >= MAX_RULES || rules.some((r) => r.key === VIDEO_REPLY_KEY)) return
    setRules([...rules, { id: uniqueKey('videoreply', rules.map((r) => r.id)), key: VIDEO_REPLY_KEY, op: 'equals', value: 'yes', points: 15, reason: 'Sent a video reply' }])
  }
  const patchRule = (i: number, patch: Partial<ScoringRule>) => setRules(rules.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  const issues = useMemo(() => fieldIssues(fields), [fields])
  const clean = useMemo(() => normalizeFields(fields), [fields])
  const steps = useMemo(() => stepsOf(clean, sample), [clean, sample])
  const result = useMemo(() => scoreLead(rules, sample), [rules, sample])
  const taken = fields.map((f) => f.key)

  return (
    <section className={`${ui.panel} flex flex-col gap-4`} aria-label="Form and scoring">
      <div>
        <h3 className="text-sm font-extrabold uppercase tracking-wide text-white">Form and scoring</h3>
        <p className="text-xs text-white/40 mt-1">Choose the questions on your form, group them into up to {MAX_STEPS} steps, and show a question only when an earlier answer calls for it. Scores use only the rules you write here.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Qualification questions">
        <span className={ui.label}>Add a qualification question</span>
        {(Object.keys(QUALIFICATION_PRESETS) as (keyof typeof QUALIFICATION_PRESETS)[]).map((k) => (
          <button key={k} type="button" className={ui.ghost} disabled={taken.includes(QUALIFICATION_PRESETS[k].key) || fields.length >= MAX_FIELDS} onClick={() => addPreset(k)}><Plus size={12} /> {QUALIFICATION_PRESETS[k].label}</button>
        ))}
      </div>

      {!fields.length ? <p className="text-xs text-white/40">No questions yet. Add one below or use a qualification question above.</p> : null}
      <ol className="flex flex-col gap-3">
        {fields.map((f, i) => {
          const earlier = fields.slice(0, i)
          return (
            <li key={`${f.key}-${i}`} className="rounded-lg border border-white/5 p-3 flex flex-col gap-2">
              <div className="grid gap-2 md:grid-cols-[1fr_9rem_6rem_auto]">
                <input className={ui.input} aria-label={`Label for field ${i + 1}`} placeholder="Question" value={f.label}
                  onChange={(e) => patchField(i, { label: e.target.value })}
                  onBlur={() => { if (f.label.trim() && /^field\d*$/.test(f.key)) { const k = uniqueKey(f.label, taken.filter((x) => x !== f.key)); if (k !== f.key) { const old = f.key; setFields(fields.map((x, j) => (j === i ? { ...x, key: k } : x.showIf?.key === old ? { ...x, showIf: { ...x.showIf, key: k } } : x))); if (rules.some((r) => r.key === old)) setRules(rules.map((r) => (r.key === old ? { ...r, key: k } : r))) } } }} />
                <select className={ui.input} aria-label={`Type of field ${i + 1}`} value={f.type} onChange={(e) => patchField(i, { type: e.target.value, ...(e.target.value === 'select' && !f.options?.length ? { options: [{ label: 'Option 1', value: 'option1' }] } : {}) })}>
                  {FIELD_TYPES.map((t: string) => <option key={t} value={t}>{TYPE_LABEL[t] || t}</option>)}
                </select>
                <select className={ui.input} aria-label={`Step of field ${i + 1}`} value={f.step || 1} onChange={(e) => patchField(i, { step: Number(e.target.value) })}>
                  {Array.from({ length: MAX_STEPS }, (_, s) => <option key={s} value={s + 1}>Step {s + 1}</option>)}
                </select>
                <div className="flex items-center gap-1">
                  <button type="button" className={ui.ghost} aria-label={`Move field ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={12} /></button>
                  <button type="button" className={ui.ghost} aria-label={`Move field ${i + 1} down`} disabled={i === fields.length - 1} onClick={() => move(i, 1)}><ArrowDown size={12} /></button>
                  <button type="button" aria-label={`Remove field ${i + 1}`} className="text-red-400 hover:text-red-400 px-1" onClick={() => removeField(i)}><Trash2 size={14} /></button>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-white/70"><input type="checkbox" checked={!!f.required} onChange={(e) => patchField(i, { required: e.target.checked })} /> Required (only while it is shown)</label>
              {f.type === 'select' ? (
                <label className="flex flex-col gap-1 text-xs text-white/70">
                  <span>Options, one per line</span>
                  <textarea className={ui.input} rows={3} aria-label={`Options for field ${i + 1}`} value={(f.options || []).map((o) => o.label).join('\n')}
                    onChange={(e) => patchField(i, { options: e.target.value.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 12).map((label) => ({ label, value: slug(label) || label })) })} />
                </label>
              ) : null}
              <div className="flex flex-wrap items-center gap-2 text-xs text-white/70">
                <span>Show this when</span>
                <select className={`${ui.input} max-w-[10rem]`} aria-label={`Show field ${i + 1} when`} value={f.showIf?.key || ''}
                  onChange={(e) => (e.target.value ? patchField(i, { showIf: { key: e.target.value, op: f.showIf?.op || 'equals', value: f.showIf?.value ?? '' } }) : patchField(i, { showIf: undefined }))}>
                  <option value="">Always</option>
                  {earlier.map((x) => <option key={x.key} value={x.key}>{x.label || x.key}</option>)}
                </select>
                {f.showIf ? (
                  <>
                    <select className={`${ui.input} max-w-[9rem]`} aria-label={`Condition for field ${i + 1}`} value={f.showIf.op} onChange={(e) => patchField(i, { showIf: { ...f.showIf!, op: e.target.value, value: toValue(e.target.value, valueText(f.showIf!.value)) } })}>
                      {SHOW_OPS.map((o: string) => <option key={o} value={o}>{OP_LABEL[o] || o}</option>)}
                    </select>
                    {NO_VALUE_OPS.includes(f.showIf.op) ? null : (
                      <input className={`${ui.input} max-w-[12rem]`} aria-label={`Condition value for field ${i + 1}`} placeholder={f.showIf.op === 'in' ? 'a, b, c' : 'value'} value={valueText(f.showIf.value)} onChange={(e) => patchField(i, { showIf: { ...f.showIf!, value: toValue(f.showIf!.op, e.target.value) } })} />
                    )}
                  </>
                ) : null}
                {i === 0 ? <span className="text-white/50">(the first question is always shown)</span> : null}
              </div>
            </li>
          )
        })}
      </ol>
      <div><button type="button" className={ui.ghost} disabled={fields.length >= MAX_FIELDS} onClick={addField}><Plus size={12} /> Add a question</button> <span className="text-[11px] text-white/40 ml-2">{fields.length} of {MAX_FIELDS}</span></div>
      {issues.length ? <ul className={`${ui.error} list-disc pl-6`} role="alert" aria-label="Form problems">{issues.map((m) => <li key={m}>{m}</li>)}</ul> : null}

      <div className="flex flex-col gap-2">
        <div className={ui.label}>Scoring rules</div>
        <p className="text-[11px] text-white/40">Each rule adds or removes points when an answer matches. The score shows how well a lead matches your own criteria. It does not predict whether they will buy.</p>
        {rules.map((r, i) => (
          <div key={r.id} className="flex flex-wrap items-center gap-2 text-xs text-white/70">
            <select className={`${ui.input} max-w-[10rem]`} aria-label={`Rule ${i + 1} question`} value={r.key} onChange={(e) => patchRule(i, { key: e.target.value })}>
              {fields.map((f) => <option key={f.key} value={f.key}>{f.label || f.key}</option>)}
              {r.key === VIDEO_REPLY_KEY ? <option value={VIDEO_REPLY_KEY}>Sent a video reply</option> : null}
            </select>
            <select className={`${ui.input} max-w-[9rem]`} aria-label={`Rule ${i + 1} condition`} value={r.op} onChange={(e) => patchRule(i, { op: e.target.value, value: toValue(e.target.value, valueText(r.value)) })}>
              {SHOW_OPS.map((o: string) => <option key={o} value={o}>{OP_LABEL[o] || o}</option>)}
            </select>
            {NO_VALUE_OPS.includes(r.op) ? null : <input className={`${ui.input} max-w-[10rem]`} aria-label={`Rule ${i + 1} value`} placeholder="value" value={valueText(r.value)} onChange={(e) => patchRule(i, { value: toValue(r.op, e.target.value) })} />}
            <input type="number" min={-100} max={100} className={`${ui.input} max-w-[5rem]`} aria-label={`Rule ${i + 1} points`} value={r.points} onChange={(e) => patchRule(i, { points: Math.max(-100, Math.min(100, Number(e.target.value) || 0)) })} />
            <input className={`${ui.input} max-w-[14rem]`} aria-label={`Rule ${i + 1} reason`} placeholder="Reason shown with the score" value={r.reason || ''} onChange={(e) => patchRule(i, { reason: e.target.value })} />
            <button type="button" aria-label={`Remove rule ${i + 1}`} className="text-red-400 hover:text-red-400 px-1" onClick={() => setRules(rules.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2"><button type="button" className={ui.ghost} disabled={!fields.length || rules.length >= MAX_RULES} onClick={addRule}><Plus size={12} /> Add a scoring rule</button><button type="button" className={ui.ghost} disabled={rules.length >= MAX_RULES || rules.some((r) => r.key === VIDEO_REPLY_KEY)} onClick={addVideoReplyRule}><Plus size={12} /> Points for a video reply</button></div>
      </div>

      {fields.length ? (
        <div className="flex flex-col gap-2" aria-label="Preview">
          <div className={ui.label}>Try it with a sample answer set</div>
          <div className="grid gap-2 md:grid-cols-2">
            {clean.map((f: FormField) => (
              <label key={f.key} className="flex flex-col gap-1 text-xs text-white/70">
                <span>{f.label}</span>
                {f.type === 'select' ? (
                  <select className={ui.input} aria-label={`Sample answer: ${f.label}`} value={sample[f.key] || ''} onChange={(e) => setSample((s) => ({ ...s, [f.key]: e.target.value }))}>
                    <option value="">(no answer)</option>
                    {(f.options || []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                ) : <input className={ui.input} aria-label={`Sample answer: ${f.label}`} value={sample[f.key] || ''} onChange={(e) => setSample((s) => ({ ...s, [f.key]: e.target.value }))} />}
              </label>
            ))}
          </div>
          <div className="text-xs text-white/70" role="status">
            {steps.length ? steps.map((s: { index: number; fields: FormField[] }) => <div key={s.index}>Step {s.index + 1}: {s.fields.map((f) => f.label).join(', ')}</div>) : 'No questions would be shown.'}
          </div>
          {rules.length ? (
            <div className="text-xs text-white/80" role="status" aria-label="Score preview">
              <strong>Score {result.score} of {result.max}, band {result.band}.</strong>{' '}
              {result.reasons.length ? result.reasons.map((r: { id: string; points: number; reason: string }) => `${r.points > 0 ? '+' : ''}${r.points} ${r.reason}`).join('; ') : 'No rule matched.'}
              <div className="text-[11px] text-white/40 mt-1">This measures how well the answers match your own criteria, not how likely the person is to buy.</div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
