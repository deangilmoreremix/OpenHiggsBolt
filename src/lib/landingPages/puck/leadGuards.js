/**
 * Spam and consent handling every public lead form shares (LeadFormBody, the List Builder form and its gate, EmailSignup):
 * the off-screen honeypot box `website`, the consent checkbox when the page has a consent notice, and the visitor-facing error words.
 * The server enforces the same rules (honeypot filled => lead ignored, consent false => CONSENT), see server/pages.js submitLead.
 */

/** Visitor-facing text for a failed lead send. Never echoes server internals; MISSING_FIELD carries the owner's own field label. */
export function leadErrorText(res) {
  if (res?.code === 'MISSING_FIELD') return res.error || 'Please fill in the required boxes.';
  if (res?.code === 'CONSENT') return 'Please accept the consent notice to continue.';
  if (res?.status === 429 || res?.code === 'RATE_LIMITED') return 'Too many attempts. Please wait a few minutes and try again.';
  if (res?.code === 'BAD_EMAIL') return 'Enter a valid email.';
  if (res?.code === 'NETWORK') return 'Could not reach the server. Check your connection and try again; nothing was sent twice.';
  return 'Could not send. Please try again.';
}

// Off-screen (not display:none, so bots still fill it); hidden from people and screen readers.
export const HONEYPOT_STYLE = { position: 'absolute', left: '-10000px', top: 'auto', width: 1, height: 1, overflow: 'hidden' };

/** Form keys that are guards, not answers. */
export const GUARD_KEYS = new Set(['website', 'pk-consent']);

/**
 * Adds the honeypot (and, with a notice, the consent checkbox) to a form built as DOM (the timeline's List Builder form).
 * Returns readers for the submit handler. Safe to call once per form.
 * @returns {{ honeypot: () => string, consent: () => boolean | undefined, check: () => string }} check() is '' or the message to show
 */
export function addLeadGuards(form, { notice = '' } = {}) {
  const doc = form.ownerDocument;
  const trap = doc.createElement('div');
  trap.setAttribute('aria-hidden', 'true');
  Object.assign(trap.style, { position: 'absolute', left: '-10000px', top: 'auto', width: '1px', height: '1px', overflow: 'hidden' });
  const box = doc.createElement('input');
  Object.assign(box, { type: 'text', name: 'website', tabIndex: -1, autocomplete: 'off', defaultValue: '' });
  trap.appendChild(box);
  let tick = null;
  const text = String(notice || '').trim();
  const submit = form.querySelector('button[type="submit"]');
  if (text) {
    const label = doc.createElement('label');
    label.className = 'pk-optin-consent';
    Object.assign(label.style, { display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13px', margin: '8px 0', color: 'inherit' });
    tick = doc.createElement('input'); tick.type = 'checkbox'; tick.name = 'pk-consent';
    Object.assign(tick.style, { width: '20px', height: '20px', flex: '0 0 auto' });
    const span = doc.createElement('span'); span.textContent = text;
    label.append(tick, span);
    (submit?.parentNode || form).insertBefore(label, submit || null);
  }
  (submit?.parentNode || form).insertBefore(trap, submit || null);
  return {
    honeypot: () => box.value || '',
    consent: () => (tick ? tick.checked : undefined),
    check: () => (tick && !tick.checked ? leadErrorText({ code: 'CONSENT' }) : ''),
  };
}
