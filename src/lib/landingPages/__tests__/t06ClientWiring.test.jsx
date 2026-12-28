// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

vi.hoisted(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
import { LeadForm, leadErrorText } from '../puck/components.jsx';
import { PageContext } from '../puck/context.js';
import { CtaPresetPicker, CtaButtonRow } from '../puck/CtaPresetFields.jsx';
import { presetPatch, ctaDestinationError, storeDestination } from '../puck/ctaPresets.js';
import { resolveCtaBar } from '../puck/CtaPresetFields.jsx';
import { CTA_PRESETS } from '../templates.js';

const ctx = (extra = {}) => ({ page: { id: 'page1234' }, tokens: {}, handlers: {}, preview: false, ...extra });
const roots = [];
const mount = (c, node) => { const root = document.createElement('div'); document.body.appendChild(root); const r = createRoot(root); roots.push(r); act(() => r.render(c ? <PageContext.Provider value={c}>{node}</PageContext.Provider> : node)); return root; };
const submit = async (root) => { await act(async () => { root.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }); };
const FIELDS = [{ key: 'name', label: 'Name', type: 'text' }, { key: 'email', label: 'Email', type: 'email', required: true }];
const setVal = (el, v) => { el.value = v; };
beforeEach(() => { roots.splice(0).forEach((r) => { try { act(() => r.unmount()); } catch { /* gone */ } }); document.body.innerHTML = ''; localStorage.clear(); });

describe('Task 06 public lead form', () => {
  it('has an off-screen, aria-hidden honeypot named website that is not display:none', () => {
    const root = mount(ctx(), <LeadForm fields={FIELDS} />);
    const hp = root.querySelector('input[name=website]');
    expect(hp).not.toBeNull();
    expect(hp.tabIndex).toBe(-1); expect(hp.getAttribute('autocomplete')).toBe('off');
    expect(hp.parentElement.getAttribute('aria-hidden')).toBe('true');
    expect(hp.parentElement.style.display).not.toBe('none'); expect(hp.parentElement.style.left).toBe('-10000px');
  });
  it('sends the honeypot value but never as a form field', async () => {
    const onLead = vi.fn(async () => ({}));
    const root = mount(ctx({ handlers: { onLead } }), <LeadForm fields={FIELDS} />);
    setVal(root.querySelector('input[name=email]'), 'a@b.co'); setVal(root.querySelector('input[name=website]'), 'http://spam');
    await submit(root);
    const [data, meta] = onLead.mock.calls[0];
    expect(meta.honeypot).toBe('http://spam'); expect(Object.keys(data).join()).not.toMatch(/website/i);
  });
  it('shows no honeypot value when untouched', async () => {
    const onLead = vi.fn(async () => ({}));
    const root = mount(ctx({ handlers: { onLead } }), <LeadForm fields={FIELDS} />);
    await submit(root); expect(onLead.mock.calls[0][1].honeypot).toBeUndefined(); expect(onLead.mock.calls[0][1].consent).toBeUndefined();
  });
  it('gates on the consent notice and sends consent', async () => {
    const onLead = vi.fn(async () => ({}));
    const root = mount(ctx({ page: { id: 'p', consent: { notice: 'I agree to be contacted' } }, handlers: { onLead } }), <LeadForm fields={FIELDS} />);
    const box = root.querySelector('input[name=pk-consent]');
    expect(box.required).toBe(true); expect(root.textContent).toContain('I agree to be contacted');
    await submit(root);
    expect(onLead).not.toHaveBeenCalled(); expect(root.querySelector('[role=status]').textContent).toMatch(/consent/i);
    await act(async () => { box.click(); });
    await submit(root);
    expect(onLead.mock.calls[0][1].consent).toBe(true);
  });
  it('no consent box when the page has no notice', () => {
    expect(mount(ctx(), <LeadForm fields={FIELDS} />).querySelector('input[name=pk-consent]')).toBeNull();
  });
  it('uses constraint validation: required and type=email, with readable error text on invalid', () => {
    const root = mount(ctx(), <LeadForm fields={FIELDS} />);
    const em = root.querySelector('input[name=email]');
    expect(em.required).toBe(true); expect(em.type).toBe('email');
    act(() => { em.dispatchEvent(new Event('invalid', { bubbles: false, cancelable: true })); });
    expect(root.querySelector('[role=status]').textContent.length).toBeGreaterThan(0);
  });
  it('reuses one submissionId across a failed send and its retry, and disables the button while pending', async () => {
    let release; const gate = new Promise((r) => { release = r; });
    const onLead = vi.fn()
      .mockResolvedValueOnce({ error: 'x', code: 'NETWORK' })
      .mockImplementationOnce(async () => { await gate; return {}; });
    const root = mount(ctx({ handlers: { onLead } }), <LeadForm fields={FIELDS} />);
    await submit(root);
    expect(root.querySelector('[role=status]').textContent).toBe(leadErrorText({ code: 'NETWORK' }));
    await submit(root);   // retry, left pending
    expect(root.querySelector('button[type=submit]').disabled).toBe(true);
    await submit(root);   // a double click while pending sends nothing more
    expect(onLead).toHaveBeenCalledTimes(2);
    expect(onLead.mock.calls[0][1].submissionId).toBeTruthy();
    expect(onLead.mock.calls[1][1].submissionId).toBe(onLead.mock.calls[0][1].submissionId);
    await act(async () => { release(); });
  });
  it('maps server errors to non-leaking visitor messages', () => {
    expect(leadErrorText({ code: 'MISSING_FIELD', error: 'Please fill in Email' })).toBe('Please fill in Email');
    expect(leadErrorText({ code: 'CONSENT' })).toMatch(/consent/i);
    expect(leadErrorText({ status: 429, error: 'rate limit key abc' })).toMatch(/Too many/);
    expect(leadErrorText({ code: 'NETWORK' })).toMatch(/connection/);
    expect(leadErrorText({ error: 'PGRST301 stack trace' })).toBe('Could not send. Please try again.');
  });
  it('shows the confirmation and the booking button after success', async () => {
    const root = mount(ctx({ handlers: { onLead: async () => ({}) } }), <LeadForm fields={FIELDS} successMessage="Got it" options={{}} />);
    await submit(root);
    expect(root.querySelector('.pk-thanks').textContent).toBe('Got it');
  });
});

describe('Task 06 CTA presets', () => {
  it('lists the eight presets and fills label and kind', () => {
    const root = mount(null, <CtaPresetPicker preset="" url="" onPick={() => {}} />);
    expect([...root.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['Custom', ...CTA_PRESETS.map((p) => p.label)]);
    expect(CTA_PRESETS).toHaveLength(8);
    expect(presetPatch({ label: 'Button', url: '' }, 'call')).toEqual({ ctaPreset: 'call', label: 'Call business', url: '' });
    expect(presetPatch({ label: 'Hello', url: '' }, 'quote')).toMatchObject({ label: 'Hello', url: '#lead' });
    expect(presetPatch({ label: 'Hello', url: 'https://x.com' }, 'website').url).toBeUndefined();
  });
  it('validates destinations per type and stores clean links', () => {
    expect(ctaDestinationError('book', 'http://insecure.com')).not.toBe('');
    expect(ctaDestinationError('book', 'https://calendly.com/a/b')).toBe('');
    expect(ctaDestinationError('call', 'abc')).not.toBe('');
    expect(storeDestination('call', '+1 (555) 123-4567')).toBe('tel:+15551234567');
    expect(storeDestination('email', 'hi@acme.com')).toBe('mailto:hi@acme.com');
    expect(ctaDestinationError('website', 'javascript:alert(1)')).not.toBe('');
  });
  it('the row shows an inline error for an invalid link, keeps text and link editable, and leaves old buttons alone', () => {
    const onChange = vi.fn();
    const root = mount(null, <CtaButtonRow id="b0" item={{ label: 'Old', url: 'https://old.com', style: 'primary' }} onChange={onChange} onRemove={() => {}} />);
    expect(root.querySelector('[role=alert]')).toBeNull(); expect(root.querySelector('select').value).toBe('');
    const bad = mount(null, <CtaButtonRow id="b1" item={{ ctaPreset: 'book', label: 'Book a call', url: 'javascript:alert(1)' }} onChange={onChange} onRemove={() => {}} />);
    expect(bad.querySelector('[role=alert]').textContent).toMatch(/https/);
    expect(bad.querySelector('#b1-label').disabled).toBe(false); expect(bad.querySelector('#b1-url').disabled).toBe(false);
  });
  it('CtaBar resolveData fills the label when the type changes only', () => {
    expect(resolveCtaBar({ props: { label: 'Button', url: '', ctaPreset: 'offer' } }, { changed: { ctaPreset: true } }).props.label).toBe('View offer');
    const same = { label: 'Mine', url: '#lead' };
    expect(resolveCtaBar({ props: same }, { changed: {} }).props).toBe(same);
  });
});

describe('Task 06 browser pass: EmailSignup and List Builder form share the guards', () => {
  it('EmailSignup: honeypot, consent, one submission id across a retry', async () => {
    const { EmailSignup } = await import('../puck/components.jsx');
    const onLead = vi.fn().mockResolvedValueOnce({ error: 'x', code: 'NETWORK' }).mockResolvedValue({});
    const root = mount(ctx({ page: { id: 'p', consent: { notice: 'OK to email me' } }, handlers: { onLead } }), <EmailSignup source="t" />);
    expect(root.querySelector('input[name=website]').tabIndex).toBe(-1);
    setVal(root.querySelector('input[name=email]'), 'a@b.co');
    await submit(root);
    expect(onLead).not.toHaveBeenCalled(); expect(root.querySelector('[role=status]').textContent).toMatch(/consent/i);
    await act(async () => { root.querySelector('input[name=pk-consent]').click(); });
    await submit(root);
    expect(root.querySelector('[role=status]').textContent).toMatch(/Could not reach/);
    await submit(root);
    const [[, m1], [, m2]] = onLead.mock.calls;
    expect(m1.consent).toBe(true); expect(m1.submissionId).toBeTruthy(); expect(m2.submissionId).toBe(m1.submissionId);
  });
  it('EmailSignup sends a filled honeypot as meta.honeypot, not as data', async () => {
    const { EmailSignup } = await import('../puck/components.jsx');
    const onLead = vi.fn(async () => ({}));
    const root = mount(ctx({ handlers: { onLead } }), <EmailSignup source="t" />);
    setVal(root.querySelector('input[name=email]'), 'a@b.co'); setVal(root.querySelector('input[name=website]'), 'spam');
    await submit(root);
    expect(onLead.mock.calls[0][1].honeypot).toBe('spam'); expect(Object.keys(onLead.mock.calls[0][0])).not.toContain('website');
  });
  it('rawAnswers drops the guard keys', async () => {
    const { rawAnswers } = await import('../puck/optinForm.jsx');
    expect(rawAnswers({ 'FIRST NAME': 'A', website: 'x', 'pk-consent': 'on' })).toEqual({ 'FIRST NAME': 'A' });
  });
  it('List Builder form: honeypot + consent box, blocked until ticked, meta carries them', async () => {
    const { ListBuilderForm } = await import('../puck/optinForm.jsx');
    const { defaultListBuilder } = await import('../optin/listBuilder.js');
    const onLead = vi.fn(async () => ({}));
    const root = mount(ctx({ page: { id: 'p', consent: { notice: 'I agree' } }, handlers: { onLead } }), <ListBuilderForm config={defaultListBuilder('list-builder')} />);
    const form = root.querySelector('form');
    expect(form.querySelector('input[name=website]').tabIndex).toBe(-1);
    form.querySelectorAll('input:not([type=checkbox]):not([name=website])').forEach((i) => { i.value = i.type === 'email' ? 'a@b.co' : 'Ann'; });
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(onLead).not.toHaveBeenCalled(); expect(root.querySelector('.addon-optin__status').textContent).toMatch(/consent/i);
    await act(async () => { form.querySelector('input[name=pk-consent]').click(); });
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    const [data, meta] = onLead.mock.calls[0];
    expect(meta.consent).toBe(true); expect(meta.submissionId).toBeTruthy(); expect(Object.keys(data).join()).not.toMatch(/website|consent/);
  });
});

describe('List Builder form click-demo pointer', () => {
  it('is a layer over the form that goes away on a tap and after its seconds (it used to stay for ever)', async () => {
    vi.useFakeTimers();
    try {
      const { ListBuilderForm } = await import('../puck/optinForm.jsx');
      const { defaultListBuilder } = await import('../optin/listBuilder.js');
      const root = mount(ctx(), <ListBuilderForm config={{ ...defaultListBuilder('list-builder'), pointerEnabled: true, hintDuration: 5 }} />);
      const hint = root.querySelector('.overlay-arrow');
      expect(hint).not.toBeNull();
      {
        expect(hint.classList.contains('on')).toBe(true);
        act(() => { vi.advanceTimersByTime(5100); });
        expect(hint.classList.contains('off')).toBe(true);
      }
      const again = mount(ctx(), <ListBuilderForm config={{ ...defaultListBuilder('list-builder'), pointerEnabled: true, hintDuration: 0 }} />);
      const h2 = again.querySelector('.overlay-arrow');
      if (h2) { act(() => { vi.advanceTimersByTime(60000); }); expect(h2.classList.contains('on')).toBe(true); act(() => { h2.click(); }); expect(h2.classList.contains('off')).toBe(true); }
    } finally { vi.useRealTimers(); }
  });
});

describe('bottom button bar: button types', () => {
  it('a placeholder text is replaced by the preset, the owner\'s own text is kept', () => {
    expect(presetPatch({ label: 'Book a Free Consultation', url: '#lead' }, 'call').label).toBe('Call business');
    expect(presetPatch({ label: 'Button', url: '' }, 'email').label).toBe('Send email');
    expect(presetPatch({ label: 'Talk to Ana today', url: '' }, 'call').label).toBe('Talk to Ana today');
    expect(presetPatch({ label: 'Call business', url: '' }, 'email').label).toBe('Send email');
  });
  it('renders a typed phone number or e-mail address of a call / e-mail bar as tel: / mailto:, and a bad one falls back to the form', async () => {
    const { CtaBar } = await import('../puck/components.jsx');
    const href = (props) => mount(ctx(), <CtaBar label="Go" text="" icon="" icons={[]} {...props} />).querySelector('a').getAttribute('href');
    expect(href({ ctaPreset: 'call', url: '+1 555 123 4567' })).toBe('tel:+15551234567');
    expect(href({ ctaPreset: 'email', url: 'hello@biz.com' })).toBe('mailto:hello@biz.com');
    expect(href({ ctaPreset: 'book', url: 'https://calendly.com/a/b' })).toBe('https://calendly.com/a/b');
    expect(href({ ctaPreset: 'call', url: 'javascript:alert(1)' })).toBe('#lead');
    expect(href({ url: 'javascript:alert(1)' })).toBe('#lead');
    expect(href({ url: 'tel:+15551234567' })).toBe('tel:+15551234567');
  });
});

describe('button link typed key by key', () => {
  it('a stored tel: / mailto: value is accepted by the same check (no false error after reopening)', () => {
    expect(ctaDestinationError('call', 'tel:+15559876543')).toBe('');
    expect(ctaDestinationError('call', '+1 555 987 6543')).toBe('');
    expect(ctaDestinationError('call', 'abc')).not.toBe('');
    expect(ctaDestinationError('email', 'mailto:hello@biz.com')).toBe('');
  });
  it('the typed value is kept as typed until the box is left, then stored clean; the public button uses the clean link', async () => {
    let current = null;
    const Row = () => { const [it, setIt] = React.useState({ ctaPreset: 'call', label: 'Call business', url: '', style: 'primary' }); current = it; return <CtaButtonRow id="b0" item={it} onChange={setIt} onRemove={() => {}} />; };
    const root = mount(null, <Row />);
    const box = root.querySelector('#b0-url');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    for (const typed of ['+', '+1', '+1 5', '+1 55', '+1 555', '+1 5559', '+1 55598']) { setter.call(box, typed); act(() => { box.dispatchEvent(new Event('input', { bubbles: true })); }); expect(current.url).toBe(typed); }
    act(() => { box.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
    expect(current.url).toBe('tel:+155598');
    const { buttonHref } = await import('../puck/ctaPresets.js');
    expect(buttonHref({ ctaPreset: 'call', url: '+1 555 987 6543' })).toBe('tel:+15559876543');
    expect(buttonHref({ url: 'https://x.com' })).toBe('https://x.com');
  });
});
