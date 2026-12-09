/**
 * Sales blocks: priced packages, a savings calculator and a countdown to one real deadline. The data rules live in
 * ../enhance/sales.js (typed, bounded, no eval); this file draws them. No payment details are ever handled here:
 * a package button is a plain link to a hosted checkout on an allow-listed provider.
 */
import { useEffect, useId, useMemo, useState } from 'react';
import { sanitizePackages, formatPrice, sanitizeCalculator, runCalculator, countdownState } from '../enhance/sales.js';
import { useTokens, SafeLink } from './components.jsx';
import { usePage } from './context.js';
import { parseJson } from './interactiveLayer.jsx';

const lines = (v) => (Array.isArray(v) ? v : String(v || '').split(/\r?\n/)).map((x) => String(x).trim()).filter(Boolean);
const yes = (v) => v === true || v === 'yes';

/** Ticks once a second after mount (never on the server, so the HTML matches the first client render). */
function useNow(active) {
  const [now, setNow] = useState(null);
  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

const pad = (n) => String(n).padStart(2, '0');

export function Countdown({ label, endsAt, expiredText }) {
  const t = useTokens();
  const enabled = !!String(endsAt || '').trim();
  const now = useNow(enabled);
  const st = countdownState({ enabled, endsAt }, now ?? Date.now());
  if (st.state === 'off') return null;
  if (now === null) return <p className="pk-count-wrap"><span className="pk-count">{label ? t(label) : 'Offer ends soon'}</span></p>;
  if (st.state === 'expired') return <p className="pk-count-wrap" role="status">{t(expiredText) || st.label}</p>;
  const p = st.parts;
  return (
    <p className="pk-count-wrap">
      {label ? <span>{t(label)} </span> : null}
      <span className="pk-count" role="timer">{p.days ? `${p.days}d ` : ''}{pad(p.hours)}:{pad(p.minutes)}:{pad(p.seconds)}</span>
      {st.when ? <small> (until {st.when})</small> : null}
    </p>
  );
}

export function PackagesCard({ title, text, plans, highlightLabel = 'Most popular', offerLabel, offerEndsAt }) {
  const t = useTokens();
  const { preview, handlers } = usePage();
  const list = sanitizePackages((Array.isArray(plans) ? plans : []).map((p) => ({ ...p, features: lines(p?.features), highlighted: yes(p?.highlighted) })));
  if (!list.length) return preview ? <section className="pk-packages"><p>Add a plan with a name to show packages.</p></section> : null;
  return (
    <section className="pk-packages-wrap" aria-label={title ? t(title) : 'Packages'}>
      {title || text ? <div className="pk-textblock pk-textblock--center">{title ? <h2 className="pk-h2">{t(title)}</h2> : null}{text ? <p className="pk-lede">{t(text)}</p> : null}</div> : null}
      {offerEndsAt ? <div className="pk-textblock pk-textblock--center"><Countdown label={offerLabel} endsAt={offerEndsAt} /></div> : null}
      <div className="pk-packages">
        {list.map((p) => (
          <article key={p.id} className={`pk-pkg${p.highlighted ? ' pk-pkg--hot' : ''}`}>
            {p.highlighted ? <span className="pk-pkg-flag">{t(highlightLabel) || 'Most popular'}</span> : null}
            <h3>{t(p.name)}</h3>
            <p className="pk-pkg-price">{formatPrice(p)}</p>
            {p.terms ? <p className="pk-pkg-terms">{t(p.terms)}</p> : null}
            {p.features.length ? <ul>{p.features.map((f, i) => <li key={i}>{t(f)}</li>)}</ul> : null}
            {p.url
              ? <SafeLink className={`pk-btn ${p.highlighted ? 'pk-btn--primary' : 'pk-btn--secondary'}`} href={p.url} onClick={() => { if (!preview) { handlers.onCta?.(); handlers.onInteraction?.('package', { id: p.id }); } }}>{p.price == null ? 'Contact us' : `Choose ${t(p.name)}`}</SafeLink>
              : <a className={`pk-btn ${p.highlighted ? 'pk-btn--primary' : 'pk-btn--secondary'}`} href="#lead">{p.price == null ? 'Contact us' : 'Get in touch'}</a>}
          </article>
        ))}
      </div>
    </section>
  );
}

const fmt = (n, decimals) => { try { return new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n); } catch { return String(n); } };

export function CalculatorBlock({ title, text, inputs, resultLabel, resultUnit, decimals, expression, assumptions }) {
  const t = useTokens();
  const { preview } = usePage();
  const uid = useId();
  const calc = useMemo(() => sanitizeCalculator({
    inputs,
    result: { label: resultLabel, unit: resultUnit, decimals, expr: parseJson(expression, null) },
    assumptions: lines(assumptions),
  }), [inputs, resultLabel, resultUnit, decimals, expression, assumptions]);
  const [values, setValues] = useState({});
  if (!calc) return preview ? <section className="pk-calc"><p>The calculator needs at least one input with a name and label, a formula, and one assumption line.</p></section> : null;
  const out = runCalculator(calc, values);
  const current = (i) => (values[i.key] !== undefined ? values[i.key] : i.default);
  return (
    <section className="pk-calc" aria-label={title ? t(title) : 'Calculator'}>
      {title ? <h2 className="pk-h2">{t(title)}</h2> : null}
      {text ? <p className="pk-lede">{t(text)}</p> : null}
      {calc.inputs.map((i) => (
        <div key={i.key} className="pk-calc-row">
          <label htmlFor={`${uid}-${i.key}`}>{t(i.label)}{i.unit ? ` (${i.unit})` : ''}</label>
          <input id={`${uid}-${i.key}`} type="range" min={i.min} max={i.max} step={i.step} value={current(i)} onChange={(e) => setValues((v) => ({ ...v, [i.key]: Number(e.target.value) }))} aria-valuetext={`${current(i)}${i.unit ? ` ${i.unit}` : ''}`} />
          <input className="pk-calc-num" type="number" min={i.min} max={i.max} step={i.step} value={current(i)} aria-label={`${i.label}, exact number`} onChange={(e) => setValues((v) => ({ ...v, [i.key]: e.target.value === '' ? i.default : Number(e.target.value) }))} />
        </div>
      ))}
      <div className="pk-calc-result" role="status" aria-live="polite" aria-atomic="true">
        <small>{t(calc.result.label)}</small>
        {out ? `${fmt(out.value, calc.result.decimals)}${calc.result.unit ? ` ${calc.result.unit}` : ''}` : 'Not enough information to work this out'}
      </div>
      <ul className="pk-calc-notes">{calc.assumptions.map((a, k) => <li key={k}>{t(a)}</li>)}</ul>
    </section>
  );
}
