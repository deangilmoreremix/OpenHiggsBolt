// @vitest-environment jsdom
// Optional inline booking embed: host allow-list, default plain button, always-present fallback link, timeout message, CSP.
import { describe, it, expect, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

vi.hoisted(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; });
import { bookingEmbedUrl, wantsEmbed } from '../enhance/bookingEmbed.js';
import { BookingEmbed, ButtonBookingEmbeds } from '../puck/bookingEmbed.jsx';
import { afterSubmitPlan, normalizeOptions } from '../puck/formOptions.jsx';
import { withEmbedProviders } from '../../../../lib/pageCsp.js';

const mount = async (node) => { const el = document.createElement('div'); document.body.appendChild(el); const root = createRoot(el); await act(async () => { root.render(node); }); return { el, root }; };

describe('bookingEmbedUrl allow-list', () => {
  it('accepts Calendly, Cal.com and Google Calendar appointment pages over https', () => {
    expect(bookingEmbedUrl('https://calendly.com/acme/30min')).toBe('https://calendly.com/acme/30min');
    expect(bookingEmbedUrl('https://cal.com/acme/intro')).toBe('https://cal.com/acme/intro');
    expect(bookingEmbedUrl('https://app.cal.com/acme')).toBe('https://app.cal.com/acme');
    expect(bookingEmbedUrl('https://calendar.google.com/calendar/appointments/schedules/AcZssZ1abc_-9')).toContain('calendar.google.com/calendar/appointments/schedules/');
    expect(bookingEmbedUrl('https://calendar.google.com/calendar/u/0/appointments/schedules/AcZ123')).toBeTruthy();
  });
  it('refuses everything else', () => {
    for (const bad of ['http://calendly.com/acme', 'https://evil.com/calendly.com/x', 'https://calendly.com.evil.com/x', 'https://evilcalendly.com/x', 'https://sub.calendly.com/x', 'https://user:pw@calendly.com/x',
      'https://calendly.com:8443/x', 'javascript:alert(1)', 'data:text/html,hi', 'https://calendar.google.com/calendar/r', 'https://calendar.google.com/', 'https://calendly.com/', 'https://example.com/book', '', null, undefined, 'https://calendly.com/a b'])
      expect(bookingEmbedUrl(bad)).toBe('');
  });
  it('wantsEmbed is opt-in only', () => { expect(wantsEmbed('yes')).toBe(true); expect(wantsEmbed(true)).toBe(true); for (const v of [undefined, 'no', '', false, 'true']) expect(wantsEmbed(v)).toBe(false); });
});

describe('BookingEmbed component', () => {
  it('renders nothing for a non-allow-listed address', async () => {
    const { el } = await mount(<BookingEmbed url="https://example.com/book" />);
    expect(el.querySelector('iframe')).toBeNull(); expect(el.querySelector('a')).toBeNull();
  });
  it('lazy-loads: no iframe until it nears the viewport; sandbox, src host and the fallback link are right', async () => {
    let cb; globalThis.IntersectionObserver = class { constructor(f) { cb = f; } observe() {} disconnect() {} };
    const { el } = await mount(<BookingEmbed url="https://calendly.com/acme/30min" />);
    expect(el.querySelector('iframe')).toBeNull();
    const link = el.querySelector('a[data-booking-fallback]');
    expect(link.textContent).toBe('Open the booking page'); expect(link.getAttribute('href')).toBe('https://calendly.com/acme/30min'); expect(link.getAttribute('target')).toBe('_blank'); expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    await act(async () => { cb([{ isIntersecting: true }]); });
    const f = el.querySelector('iframe');
    expect(new URL(f.getAttribute('src')).host).toBe('calendly.com');
    expect(f.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin allow-forms allow-popups'); expect(f.getAttribute('loading')).toBe('lazy');
    expect(el.querySelector('[data-booking-failed]')).toBeNull(); expect(el.querySelector('a[data-booking-fallback]')).toBeTruthy();
  });
  it('shows a message (and keeps the link) when the frame errors or never loads', async () => {
    delete globalThis.IntersectionObserver;
    vi.useFakeTimers();
    const { el } = await mount(<BookingEmbed url="https://cal.com/acme/intro" timeoutMs={500} />);
    expect(el.querySelector('iframe')).toBeTruthy();
    await act(async () => { vi.advanceTimersByTime(600); });
    expect(el.querySelector('[data-booking-failed]').textContent).toMatch(/could not load/); expect(el.querySelector('iframe')).toBeNull(); expect(el.querySelector('a[data-booking-fallback]').getAttribute('href')).toBe('https://cal.com/acme/intro');
    vi.useRealTimers();
    const two = await mount(<BookingEmbed url="https://cal.com/acme/intro" />);
    await act(async () => { two.el.querySelector('iframe').dispatchEvent(new Event('error')); });
    expect(two.el.querySelector('[data-booking-failed]')).toBeTruthy();
  });
  it('a loaded frame does not time out', async () => {
    delete globalThis.IntersectionObserver; vi.useFakeTimers();
    const { el } = await mount(<BookingEmbed url="https://cal.com/acme/intro" timeoutMs={500} />);
    await act(async () => { el.querySelector('iframe').dispatchEvent(new Event('load')); vi.advanceTimersByTime(900); });
    expect(el.querySelector('[data-booking-failed]')).toBeNull(); expect(el.querySelector('iframe')).toBeTruthy(); vi.useRealTimers();
  });
});

describe('opt-in wiring', () => {
  it('buttons are plain unless the owner opts in and the link is embeddable', async () => {
    delete globalThis.IntersectionObserver;
    const plain = await mount(<ButtonBookingEmbeds buttons={[{ label: 'Book', url: 'https://calendly.com/acme/30min' }, { label: 'x', url: 'https://example.com', embed: 'yes' }]} />);
    expect(plain.el.innerHTML).toBe('');
    const on = await mount(<ButtonBookingEmbeds buttons={[{ label: 'Book', url: 'https://calendly.com/acme/30min', embed: 'yes' }]} />);
    expect(on.el.querySelector('iframe')).toBeTruthy();
  });
  it('thank-you plan carries embed only when chosen; default unchanged', () => {
    const base = { afterAction: 'button', afterUrl: 'https://calendly.com/acme/30min' };
    expect(afterSubmitPlan(normalizeOptions(base))).toEqual({ action: 'button', url: base.afterUrl, text: 'Continue' });
    expect(afterSubmitPlan(normalizeOptions({ ...base, afterEmbed: true })).embed).toBe(true);
    expect(normalizeOptions({ afterEmbed: 'yes' }).afterEmbed).toBe(false);
  });
});

describe('CSP', () => {
  it('adds frame-src for only the booking hosts, on published pages and the studio only', () => {
    const csp = "default-src 'self'; frame-src 'self' https://clerk.go.smartvid.app; img-src 'self' https:";
    const page = withEmbedProviders(csp, '/p/x'); const fs = page.split('; ').find((d) => d.startsWith('frame-src '));
    for (const h of ['calendly.com', 'www.calendly.com', 'cal.com', 'www.cal.com', 'app.cal.com', 'calendar.google.com']) expect(fs).toContain(`https://${h}`);
    expect(page.split('; ').find((d) => d.startsWith('img-src '))).toBe("img-src 'self' https:"); expect(page).not.toMatch(/\*/);
    expect(withEmbedProviders(csp, '/pricing')).toBe(csp);
  });
});
