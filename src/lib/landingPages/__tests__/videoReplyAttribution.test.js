// Which prospect replied (OpenHiggsBolt's own reply path: bucket `page-responses`, saved as a landing_page_leads row).
// The reply row carries the personal-link contact (`?c=`) when it is one of the page's contacts and nothing otherwise, exactly like the
// remix `video-response` function does for landing_page_video_responses (attribution.contactId). A reply is itself the lead row here,
// so there is no "lead not submitted yet" gap on this path.
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../server/pages.js', () => ({
  getPublishedPage: vi.fn(), getOwnedPage: vi.fn(), submitLead: vi.fn(), validPageId: (id) => /^[A-Za-z0-9_-]{6,64}$/.test(String(id)),
}));
import { getPublishedPage, submitLead } from '../server/pages.js';
import { saveVideoReply } from '../server/videoReply.js';
import { knownContactId, clearKnownContactCache } from '../server/knownContact.js';
import { replyHeaders, parseReplyHeaders } from '../videoReply.js';

const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x8b, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d, 0x18, 0x53, 0x80, 0x67, 0x81, 0, 0, 0, 0]);
const PAGE = 'page123456';
// The visitor ticked the consent box: the form sends the wording, the server refuses a reply without it (same shape as videoReply.test.js).
const CONSENT = { consentText: 'I agree', durationS: 12 };
const storageDb = () => ({ rpc: async () => ({ data: null, error: null }), storage: { from: () => ({ upload: async () => ({ error: null }), remove: async () => ({ error: null }) }) }, from: () => { const q = { select: () => q, eq: () => q, gte: () => q, contains: () => q, insert: () => q, update: () => q, delete: () => q, single: async () => ({ data: { id: 'reply1' }, error: null }), maybeSingle: async () => ({ data: { clerk_user_id: 'user_1' }, error: null }), limit: async () => ({ data: [], error: null }) }; return q; } });

describe('OpenHiggsBolt video reply: contact attribution', () => {
  beforeEach(() => { vi.clearAllMocks(); getPublishedPage.mockResolvedValue({ id: PAGE }); submitLead.mockResolvedValue({ status: 'stored', contactId: null, data: {}, kind: 'lead-form' }); });

  it('passes the personal-link contact and the campaign attribution through to the saved reply row', async () => {
    await saveVideoReply(storageDb(), PAGE, { bytes: WEBM, mime: 'video/webm', ...CONSENT, contactId: 'cSunshine1', email: 'ann@prospect.example', submissionId: 'sub12345', attribution: { source: 'mail', medium: 'email' } });
    const [, pageId, contactId, , , extra] = submitLead.mock.calls[0];
    expect(pageId).toBe(PAGE); expect(contactId).toBe('cSunshine1');
    expect(extra).toMatchObject({ submissionId: 'sub12345', attribution: { source: 'mail', medium: 'email' } });
  });
  it('without a ?c= the reply is stored with no contact (unchanged behaviour)', async () => {
    await saveVideoReply(storageDb(), PAGE, { bytes: WEBM, mime: 'video/webm', ...CONSENT });
    expect(submitLead.mock.calls[0][2]).toBeNull();
  });
  it('the headers a browser sends carry the contact end to end (browser -> server fields)', () => {
    const sent = replyHeaders({ contactId: 'cSunshine1', attribution: { source: 'mail' } });
    const back = parseReplyHeaders((n) => sent[n] ?? null);
    expect(back.contactId).toBe('cSunshine1'); expect(back.attribution).toEqual({ source: 'mail' });
    expect(parseReplyHeaders((n) => replyHeaders({ name: 'Ann' })[n] ?? null).contactId).toBe('');
  });
});

describe('knownContactId: only a contact of THIS page is kept', () => {
  const dbWith = (contacts) => ({ from: () => { const f = []; const q = { select: () => q, eq: (c, v) => { f.push([c, v]); return q; }, maybeSingle: async () => ({ data: contacts.find((r) => f.every(([c, v]) => r[c] === v)) ?? null, error: null }) }; return q; } });
  beforeEach(() => clearKnownContactCache());
  it('keeps the page\'s own contact, ignores a made-up id and another page\'s contact', async () => {
    const db = dbWith([{ id: 'cSunshine1', page_id: PAGE }, { id: 'cOtherPage', page_id: 'pageOther99' }]);
    expect(await knownContactId(db, PAGE, 'cSunshine1')).toBe('cSunshine1');
    expect(await knownContactId(db, PAGE, 'inventedXYZ')).toBeNull();
    expect(await knownContactId(db, PAGE, 'cOtherPage')).toBeNull();
  });
});
