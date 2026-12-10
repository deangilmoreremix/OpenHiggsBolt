'use client'

import { Plus, Trash2 } from 'lucide-react'
import { hasDifference } from '@/src/lib/landingPages/enhance/experiments.js'
import Disclosure from './Disclosure'
import { ui } from './ui'

export type Arm = { id: string; label: string; weight: number; changes?: { headline?: string; subhead?: string; ctaLabel?: string } }
export type Experiment = { id: string; name: string; goal: string; status: string; arms: Arm[] }

const MAX_TESTS = 3
const MAX_ARMS = 4
const GOALS: [string, string][] = [['lead', 'Someone sends the form'], ['play', 'Someone starts the video'], ['complete', 'Someone finishes the video'], ['cta', 'Someone clicks a button']]
const STATUS: [string, string][] = [['draft', 'Not started'], ['running', 'Running'], ['stopped', 'Stopped']]
const ARM_IDS = ['a', 'b', 'c', 'd']

const newTest = (taken: string[]): Experiment => {
  let n = 1
  while (taken.includes(`test${n}`)) n += 1
  return { id: `test${n}`, name: `Test ${n}`, goal: 'lead', status: 'draft', arms: [{ id: 'a', label: 'Original page', weight: 50 }, { id: 'b', label: 'Version B', weight: 50, changes: {} }] }
}

/** Plain-language reasons a test cannot be started yet. */
export function experimentIssues(e: Experiment): string[] {
  const out: string[] = []
  if (!hasDifference(e)) out.push('Change at least one thing in a version (headline, sub headline or button text) so visitors can see a difference.')
  if (e.arms.filter((a) => a.weight > 0).length < 2) out.push('Give at least two versions a share above 0.')
  return out
}

/**
 * Set up A/B tests for the live page: the original is always the first version; the others change a headline, sub headline or
 * button text. Visitors are split by the shares, keep the same version for their visit, and personal links never take part.
 * The tests are saved with the page (Save), and show on the live page once it is published and a test is set to Running.
 */
export default function ExperimentsPanel({ value, onChange }: { value: Experiment[]; onChange: (next: Experiment[]) => void }) {
  const tests = Array.isArray(value) ? value : []
  const set = (i: number, next: Experiment) => onChange(tests.map((t, j) => (j === i ? next : t)))
  const setArm = (i: number, k: number, patch: Partial<Arm>, changes?: Partial<NonNullable<Arm['changes']>>) => {
    const t = tests[i]
    set(i, { ...t, arms: t.arms.map((a, j) => (j === k ? { ...a, ...patch, ...(changes ? { changes: { ...(a.changes || {}), ...changes } } : {}) } : a)) })
  }
  return (
    <Disclosure title="A/B tests" hint={tests.some((t) => t.status === 'running') ? 'one is running' : 'compare two versions of this page'}>
      <div className="flex flex-col gap-4" aria-label="A/B tests">
        <p className="text-xs text-white/50">Show some visitors the page as it is and others a different headline or button text, then compare how many do what you want. Each visitor keeps the same version for their visit. Visitors who turn on Do Not Track, and people who open a personal link, always see the original.</p>
        {tests.map((t, i) => {
          const issues = experimentIssues(t)
          const share = t.arms.reduce((s, a) => s + (a.weight || 0), 0) || 1
          return (
            <div key={t.id} className={`${ui.card} flex flex-col gap-3`} role="group" aria-label={`Test ${t.name || t.id}`}>
              <div className="grid gap-3 md:grid-cols-3">
                <label className="flex flex-col gap-1"><span className={ui.label}>Name</span><input className={ui.input} value={t.name} maxLength={80} onChange={(e) => set(i, { ...t, name: e.target.value })} /></label>
                <label className="flex flex-col gap-1"><span className={ui.label}>It works when</span>
                  <select className={ui.input} value={t.goal} onChange={(e) => set(i, { ...t, goal: e.target.value })}>{GOALS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                </label>
                <label className="flex flex-col gap-1"><span className={ui.label}>Status</span>
                  <select className={ui.input} value={t.status} onChange={(e) => set(i, { ...t, status: e.target.value })}>{STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                </label>
              </div>
              {t.arms.map((a, k) => (
                <div key={a.id} className="rounded-xl border border-white/5 p-3 flex flex-col gap-2">
                  <div className="flex items-end gap-3">
                    <label className="flex flex-col gap-1 flex-1"><span className={ui.label}>{k === 0 ? 'First version (the page as it is)' : `Version ${a.id.toUpperCase()}`}</span>
                      <input className={ui.input} value={a.label} maxLength={60} aria-label={`Name of version ${a.id.toUpperCase()}`} onChange={(e) => setArm(i, k, { label: e.target.value })} /></label>
                    <label className="flex flex-col gap-1 w-28"><span className={ui.label}>Share</span>
                      <input className={ui.input} type="number" min={1} max={100} value={a.weight} aria-label={`Share of visitors for version ${a.id.toUpperCase()}`} onChange={(e) => setArm(i, k, { weight: Math.max(1, Math.min(100, Math.round(Number(e.target.value)) || 1)) })} /></label>
                    <span className="text-xs text-white/50 pb-2.5 w-12">{Math.round(((a.weight || 0) / share) * 100)}%</span>
                    {k > 1 ? <button type="button" className={ui.danger} aria-label={`Remove version ${a.id.toUpperCase()}`} onClick={() => set(i, { ...t, arms: t.arms.filter((_, j) => j !== k) })}><Trash2 size={14} /></button> : null}
                  </div>
                  {k > 0 ? (
                    <div className="grid gap-2 md:grid-cols-3">
                      <label className="flex flex-col gap-1"><span className={ui.label}>Headline</span><input className={ui.input} value={a.changes?.headline || ''} maxLength={160} placeholder="Leave empty to keep it" aria-label={`Headline for version ${a.id.toUpperCase()}`} onChange={(e) => setArm(i, k, {}, { headline: e.target.value })} /></label>
                      <label className="flex flex-col gap-1"><span className={ui.label}>Sub headline</span><input className={ui.input} value={a.changes?.subhead || ''} maxLength={300} placeholder="Leave empty to keep it" aria-label={`Sub headline for version ${a.id.toUpperCase()}`} onChange={(e) => setArm(i, k, {}, { subhead: e.target.value })} /></label>
                      <label className="flex flex-col gap-1"><span className={ui.label}>Button text</span><input className={ui.input} value={a.changes?.ctaLabel || ''} maxLength={60} placeholder="Leave empty to keep it" aria-label={`Button text for version ${a.id.toUpperCase()}`} onChange={(e) => setArm(i, k, {}, { ctaLabel: e.target.value })} /></label>
                    </div>
                  ) : null}
                </div>
              ))}
              {t.status === 'running' && issues.length ? <div className={ui.warn} role="alert">{issues.join(' ')} Until then the page shows the original to everyone.</div> : null}
              <div className="flex items-center gap-3">
                {t.arms.length < MAX_ARMS ? <button type="button" className={ui.ghost} onClick={() => set(i, { ...t, arms: [...t.arms, { id: ARM_IDS.find((x) => !t.arms.some((a) => a.id === x)) || `v${t.arms.length + 1}`, label: `Version ${ARM_IDS.find((x) => !t.arms.some((a) => a.id === x))?.toUpperCase() || ''}`.trim(), weight: 50, changes: {} }] })}><Plus size={14} aria-hidden /> Add a version</button> : null}
                <button type="button" className={ui.danger} onClick={() => onChange(tests.filter((_, j) => j !== i))}>Delete this test</button>
              </div>
            </div>
          )
        })}
        {tests.length < MAX_TESTS ? <button type="button" className={`${ui.ghost} self-start`} onClick={() => onChange([...tests, newTest(tests.map((t) => t.id))])}><Plus size={14} aria-hidden /> Add a test</button> : null}
        <p className="text-[11px] text-white/40">Tests are saved with the page. Save, then publish, and set a test to Running to start it. Results appear under Insights below.</p>
      </div>
    </Disclosure>
  )
}
