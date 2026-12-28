import { describe, it, expect } from 'vitest';
import { fakeDb } from './helpers/fakeLandingDb.js';
import { submitLead, getOwnedPage } from '../server/pages.js';
import { pageLeads } from '../server/leadsHeat.js';
import { clearKnownContactCache } from '../server/knownContact.js';
import { safeBookingUrl, cleanEmail, ctaHref, CTA_KINDS, CTA_PRESETS, isCalendarUrl } from '../templates.js';
import { sanitizeAfterSubmit } from '../enhance/sales.js';

const PID = 'pageAAAA1234';
const page = (config = {}) => ({ id: PID, clerk_user_id: 'ownerA', user_id: 'ownerA', published: true, config });
const form = { enabled: true, fields: [{ key: 'name', label: 'Name', required: true }, { key: 'email', label: 'Email', required: true }, { key: 'phone', label: 'Phone' }] };

describe('Task 06 lead capture', () => {
  it('validates required fields on the server', async () => {
    const db = fakeDb({ pages: [page({ form })] });
    await expect(submitLead(db, PID, null, { email: 'a@b.co' })).rejects.toMatchObject({ code: 'MISSING_FIELD' });
    await expect(submitLead(db, PID, null, { name: 'A', email: 'nope' })).rejects.toMatchObject({ code: 'BAD_EMAIL' });
    const r = await submitLead(db, PID, null, { name: 'A', email: 'a@b.co' });
    expect(r.status).toBe('stored');
    expect(db.tables.landing_page_leads[0].page_id).toBe(PID);
  });
  it('stores the prospect from a personal link and never another', async () => {
    clearKnownContactCache();
    const db = fakeDb({ pages: [page({ form })] });
    db.tables.landing_page_contacts = [{ id: 'contactAAA1', page_id: PID, fields: {} }, { id: 'contactBBB1', page_id: 'otherPage123', fields: {} }];
    expect((await submitLead(db, PID, 'contactAAA1', { name: 'A', email: 'a@b.co' })).contactId).toBe('contactAAA1');
    expect((await submitLead(db, PID, 'contactBBB1', { name: 'B', email: 'b@b.co' })).contactId).toBeNull(); // another page's contact is never attributed
    expect(db.tables.landing_page_leads[0].contact_id).toBe('contactAAA1');
  });
  it('treats double submit and retry with the same id as one row', async () => {
    const db = fakeDb({ pages: [page({ form })] });
    const d = { name: 'A', email: 'a@b.co' };
    expect((await submitLead(db, PID, null, d, 'lead-form', { submissionId: 'sub-12345678' })).status).toBe('stored');
    expect((await submitLead(db, PID, null, d, 'lead-form', { submissionId: 'sub-12345678' })).status).toBe('duplicate');
    expect((await submitLead(db, PID, null, d, 'lead-form', { submissionId: 'sub-other-9999' })).status).toBe('duplicate');
    expect(db.tables.landing_page_leads).toHaveLength(1);
  });
  it('honeypot stores nothing; declined consent is refused', async () => {
    const db = fakeDb({ pages: [page({ form, consent: { notice: 'I agree' } })] });
    const r = await submitLead(db, PID, null, { name: 'Bot', email: 'b@b.co' }, 'lead-form', { honeypot: 'http://spam' });
    expect(r.status).toBe('ignored'); expect(db.tables.landing_page_leads).toHaveLength(0);
    await expect(submitLead(db, PID, null, { name: 'A', email: 'a@b.co' }, 'lead-form', { consent: false })).rejects.toMatchObject({ code: 'CONSENT' });
  });
  it('stores script/oversized values as capped plain text', async () => {
    const db = fakeDb({ pages: [page({ form })] });
    await submitLead(db, PID, null, { name: '<script>alert(1)</script>' + 'x'.repeat(900), email: 'a@b.co' });
    const v = db.tables.landing_page_leads[0].data.name;
    expect(v.length).toBe(500); expect(v.startsWith('<script>')).toBe(true); // stored as inert text; React escapes on display
  });
  it('owner-only lead reads', async () => {
    const db = fakeDb({ pages: [page({ form })] });
    await expect(pageLeads(db, 'ownerB', PID)).rejects.toMatchObject({ status: 404 });
    await expect(pageLeads(db, '', PID)).rejects.toBeTruthy();
    await expect(getOwnedPage(db, 'ownerB', PID)).rejects.toMatchObject({ status: 404 });
  });
});

describe('Task 06 booking and CTA links', () => {
  it('accepts normal booking links', () => {
    for (const u of ['https://calendly.com/a/30min', 'https://cal.com/a/intro', 'https://calendar.app.google/abc', 'https://example.com/book']) expect(safeBookingUrl(u)).toBeTruthy();
    expect(isCalendarUrl('https://calendly.com/a')).toBe(true);
  });
  it('rejects unsafe booking links', () => {
    for (const u of ['javascript:alert(1)', 'data:text/html,x', 'http://calendly.com/a', 'https://user:pw@calendly.com/a', 'https://cal.com/a\nb', 'https://cal.com/a b', 'ftp://x.com']) expect(safeBookingUrl(u)).toBe('');
    expect(safeBookingUrl('http://localhost:3000/book')).toBeTruthy();
    expect(ctaHref('calendar', 'https://u:p@cal.com/a')).toBe('');
    expect(isCalendarUrl('https://cal.com/a\nb')).toBe(false);
  });
  it('supports all eight CTA kinds as presets', () => {
    expect(CTA_PRESETS.map((p) => p.label)).toEqual(['Book a call', 'Request a consultation', 'Get a quote', 'Contact us', 'Visit website', 'View offer', 'Call business', 'Send email']);
    CTA_PRESETS.forEach((p) => expect(CTA_KINDS).toContain(p.kind));
  });
  it('builds tel and mailto only from clean owner values', () => {
    expect(ctaHref('phone', '+1 (555) 123-4567')).toBe('tel:+15551234567');
    expect(ctaHref('phone', '555;rm')).toBe('');
    expect(ctaHref('email', 'hi@acme.com')).toBe('mailto:hi@acme.com');
    expect(ctaHref('email', 'hi@acme.com?bcc=evil@x.com')).toBe('');
    expect(ctaHref('link', 'mailto:a@b.co?cc=x@y.z')).toBe('');
    expect(ctaHref('link', 'javascript:alert(1)')).toBe('');
    expect(ctaHref('link', 'https://a:b@x.com')).toBe('');
    expect(cleanEmail('a b@c.d')).toBe('');
  });
});

describe('Task 06 thank-you', () => {
  it('redirects only to validated https, never loops, never open', () => {
    expect(sanitizeAfterSubmit({ kind: 'redirect', url: 'https://acme.com/thanks' }).kind).toBe('redirect');
    for (const url of ['javascript:alert(1)', 'http://acme.com', '//evil.com', 'https://u:p@acme.com']) expect(sanitizeAfterSubmit({ kind: 'redirect', url }).kind).toBe('message');
    expect(sanitizeAfterSubmit({ kind: 'calendar', url: 'https://calendly.com/a' }).kind).toBe('calendar');
    expect(sanitizeAfterSubmit({ kind: 'calendar', url: 'https://evil.com/a' }).kind).toBe('message');
  });
});
