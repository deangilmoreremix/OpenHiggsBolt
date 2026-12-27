import { qaSummary, type QaCheck, type QaStatus } from '../localAI/qa/spokenLineQa'
import { C } from './tokens'

const ICON: Record<QaStatus, string> = { pass: '✓', warn: '!', fail: '✕', review: '?', 'not-checked': '–' }
const COLOR: Record<QaStatus, string> = { pass: '#5fd38d', warn: '#ffb84d', fail: '#ff6b6b', review: '#6bb7ff', 'not-checked': C.muted2 }
const ORDER: Record<QaStatus, number> = { fail: 0, warn: 1, review: 2, 'not-checked': 3, pass: 4 }

export function summaryText(checks: readonly QaCheck[]): string {
  const s = qaSummary(checks)
  return [`${s.pass} passed`, s.fail ? `${s.fail} to fix` : '', s.warn ? `${s.warn} to look at` : '', s.review ? `${s.review} to listen to` : '', s.notChecked ? `${s.notChecked} not checked` : ''].filter(Boolean).join(' · ')
}

/** Compact quality list for one spoken line: what is not a pass first (worst first), the passes folded below. */
export function SpokenLineQaList({ checks }: { checks: readonly QaCheck[] }): React.JSX.Element {
  const open = [...checks].filter((c) => c.status !== 'pass').sort((a, b) => ORDER[a.status] - ORDER[b.status])
  const passed = checks.filter((c) => c.status === 'pass')
  return (
    <div data-testid="spoken-qa" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div data-testid="spoken-qa-summary" role="status" style={{ fontSize: 11, color: C.text, fontWeight: 600 }}>Quality check · {summaryText(checks)}</div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 4 }}>
        {open.map((c) => (
          <li key={c.id} data-testid={`spoken-qa-${c.id}`} data-status={c.status} style={{ display: 'flex', gap: 6, fontSize: 11, lineHeight: 1.35, alignItems: 'flex-start' }}>
            <b aria-hidden style={{ color: COLOR[c.status], width: 14, textAlign: 'center', flex: 'none' }}>{ICON[c.status]}</b>
            <span style={{ flex: 1, minWidth: 0 }}>
              <strong>{c.label}.</strong> {c.status === 'not-checked' ? <em style={{ fontStyle: 'normal', opacity: 0.8 }}>Not checked. </em> : null}{c.detail}
              {c.fix ? <em style={{ display: 'block', opacity: 0.75, fontStyle: 'normal' }}>{c.fix}</em> : null}
            </span>
          </li>
        ))}
        {!open.length && <li style={{ fontSize: 11, color: COLOR.pass }}>✓ Every check that could be run passed.</li>}
      </ul>
      {passed.length > 0 && (
        <details data-testid="spoken-qa-passed" style={{ fontSize: 10, color: C.muted2 }}>
          <summary style={{ cursor: 'pointer' }}>{passed.length} passed</summary>
          <ul style={{ margin: '4px 0 0', paddingLeft: 16 }}>{passed.map((c) => <li key={c.id} data-testid={`spoken-qa-pass-${c.id}`}><strong>{c.label}.</strong> {c.detail}</li>)}</ul>
        </details>
      )}
    </div>
  )
}
