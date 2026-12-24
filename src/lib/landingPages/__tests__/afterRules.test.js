import { describe, expect, it } from 'vitest';
import { sanitizeAfterRules, matchAfterRule, MAX_AFTER_RULES } from '../enhance/sales.js';
import { afterSubmitPlan, normalizeOptions, formOptionsField, FORM_OPTION_DEFAULTS } from '../puck/formOptions.jsx';

const rule = (o = {}) => ({ key: 'budget', op: 'is', value: 'over-20k', action: 'redirect', url: 'https://cal.example.com/vip', buttonText: 'Book the VIP call', ...o });

describe('conversion action rules (VP-090)', () => {
  it('keeps only complete, safe rules (https destination, a real box key) and at most five', () => {
    const out = sanitizeAfterRules([rule(), rule({ url: 'http://insecure.example.com' }), rule({ url: 'javascript:alert(1)' }), rule({ key: 'bad key!' }), rule({ value: '' }), rule({ op: 'has_answer', value: '', key: 'phone' }), null, 'x']);
    expect(out.map((r) => r.key)).toEqual(['budget', 'phone']);
    expect(out[1]).toMatchObject({ op: 'has_answer', value: '' });
    expect(sanitizeAfterRules(Array.from({ length: 12 }, (_, i) => rule({ key: `k${i}` }))).length).toBe(MAX_AFTER_RULES);
    expect(sanitizeAfterRules('nope')).toEqual([]);
  });
  it('refuses a rule that would send visitors back to this page', () => {
    expect(sanitizeAfterRules([rule({ url: 'https://smartvid.app/p/abc123' })], { pageUrl: 'https://smartvid.app/p/abc123' })).toEqual([]);
  });
  it('matches on what the visitor typed, ignoring case and spaces, and the first match wins', () => {
    const rules = sanitizeAfterRules([rule({ key: 'budget', value: 'Over 20K' }), rule({ key: 'company', op: 'contains', value: 'dental', url: 'https://cal.example.com/dentists' }), rule({ key: 'phone', op: 'has_answer', value: '', url: 'https://cal.example.com/phone' }), rule({ key: 'plan', op: 'is_not', value: 'free', url: 'https://cal.example.com/paid' })]);
    expect(matchAfterRule(rules, { budget: '  over   20k ' })?.key).toBe('budget');
    expect(matchAfterRule(rules, { budget: 'small', company: 'Harbor Dental Care' })?.url).toBe('https://cal.example.com/dentists');
    expect(matchAfterRule(rules, { budget: 'small', phone: '555 0100' })?.key).toBe('phone');
    expect(matchAfterRule(rules, { budget: 'small', company: 'Bikes', phone: '', plan: 'free' })).toBeNull();
    expect(matchAfterRule(rules, { plan: '' })?.key).toBe('plan');   // "is not free": an empty answer is not "free"
    expect(matchAfterRule(rules, {})?.key).toBe('plan');
    expect(matchAfterRule([], { a: 'b' })).toBeNull();
  });
  it('an empty "is" value never matches an empty answer', () => {
    expect(matchAfterRule([{ key: 'x', op: 'is', value: '', action: 'button', url: 'https://a.example' }], { x: '' })).toBeNull();
  });
  it('the plan after sending follows the first matching rule, otherwise the form\'s normal thank-you', () => {
    const o = normalizeOptions({ afterAction: 'button', afterUrl: 'https://thanks.example.com', afterButtonText: 'Thanks', afterRules: [rule(), rule({ key: 'size', value: 'solo', action: 'button', url: 'https://cal.example.com/solo', buttonText: 'Solo plan' })] });
    expect(o.afterRules.length).toBe(2);
    expect(afterSubmitPlan(o, { action: 'message', url: '' }, { budget: 'over-20k' })).toMatchObject({ action: 'redirect', url: 'https://cal.example.com/vip' });
    expect(afterSubmitPlan(o, { action: 'message', url: '' }, { size: 'Solo' })).toMatchObject({ action: 'button', url: 'https://cal.example.com/solo', text: 'Solo plan' });
    expect(afterSubmitPlan(o, { action: 'message', url: '' }, { budget: 'small' })).toEqual({ action: 'button', url: 'https://thanks.example.com', text: 'Thanks' });
    expect(afterSubmitPlan(o, { action: 'message', url: '' })).toEqual({ action: 'button', url: 'https://thanks.example.com', text: 'Thanks' });
  });
  it('forms saved before rules existed are unchanged, and the editor offers the rules field', () => {
    expect(normalizeOptions(undefined).afterRules).toEqual([]); expect(FORM_OPTION_DEFAULTS.afterRules).toEqual([]);
    expect(normalizeOptions({ afterRules: 'x' }).afterRules).toEqual([]);
    const f = formOptionsField().objectFields.afterRules;
    expect(f.type).toBe('array'); expect(f.max).toBe(MAX_AFTER_RULES); expect(Object.keys(f.arrayFields)).toEqual(['key', 'op', 'value', 'action', 'url', 'buttonText']);
  });
});
