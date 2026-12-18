// The rail and its pop-out stage wear the SITE's palette (go.smartvid.app: primary #22d3ee, purple accent #a855f7,
// near-black surfaces), measured from the rendered page. The full personalization modal keeps its own tokens
// (guided/tokens, cyan #29d3f2); only the rail and stage use these, so they look like the page they sit on.
import { C as MODAL } from '../guided/tokens';

export const SITE_CYAN = '#22d3ee';

export const RC = Object.freeze({
  ...MODAL,
  cyan: SITE_CYAN,
  cyanSoft: 'rgba(34,211,238,.12)',
  cyanBorder: 'rgba(34,211,238,.45)',
  modal: '#0a0a0a',
  panel: '#0a0a0a',
  panelSoft: '#0a0a0a',
  field: '#141414',
  border: 'rgba(255,255,255,.10)',
  borderStrong: 'rgba(255,255,255,.16)',
});

export const chipStyle = (active) => ({
  minHeight: 34, padding: '0 12px', borderRadius: 999,
  border: `1px solid ${active ? RC.cyanBorder : RC.border}`,
  background: active ? RC.cyanSoft : 'transparent',
  color: active ? RC.cyan : RC.muted, fontSize: 11, fontWeight: 700, cursor: 'pointer',
});

export const primaryButtonStyle = {
  minHeight: 44, padding: '0 20px', border: `1px solid ${RC.cyan}`, borderRadius: 10, background: RC.cyan,
  color: '#041014', fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.04em', cursor: 'pointer',
};

export const secondaryButtonStyle = {
  minHeight: 44, padding: '0 18px', border: `1px solid ${RC.border}`, borderRadius: 10, background: RC.panel,
  color: RC.text, fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.04em', cursor: 'pointer',
};

export const labelStyle = { display: 'block', marginBottom: 4, color: RC.muted, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em' };
export const hintStyle = { margin: '4px 0 0', color: RC.muted, fontSize: 10, lineHeight: 1.5 };
export const inputStyle = { width: '100%', minHeight: 40, padding: '0 11px', border: `1px solid ${RC.border}`, borderRadius: 8, background: RC.field, color: RC.text, fontSize: 12, outline: 'none' };
