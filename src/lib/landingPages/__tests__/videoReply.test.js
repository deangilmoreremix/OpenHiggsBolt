import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readVideoDuration, pickReplyMime, replyCapabilities, checkReply, replyBaseMime, replyPath, isReplyPathOf, replyClock, replyHeaders, parseReplyHeaders, capAttribution, replyRecorderOptions, REPLY_MAX_BYTES, REPLY_KEY, REPLY_HEADER_MAX, REPLY_ATTRIBUTION_MAX, REPLY_PAGE_HOURLY_MAX, REPLY_STOP_BYTES } from '../videoReply.js';

vi.mock('../server/pages.js', () => ({
  getPublishedPage: vi.fn(), getOwnedPage: vi.fn(), submitLead: vi.fn(), validPageId: (id) => /^[A-Za-z0-9_-]{6,64}$/.test(String(id)),
}));
import { getPublishedPage, getOwnedPage, submitLead } from '../server/pages.js';
import { saveVideoReply, signVideoReply, sniffReply, readBodyCapped } from '../server/videoReply.js';
import { removePageReplies } from '../server/replyStorage.js';

const ebml = (docType) => { const d = [...docType].map((c) => c.charCodeAt(0)); return new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x80 | (3 + d.length), 0x42, 0x82, 0x80 | d.length, ...d, 0x18, 0x53, 0x80, 0x67, 0x81, 0, 0, 0, 0]); };
const WEBM = ebml('webm');
const mp4 = (brand) => new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, ...[...brand].map((c) => c.charCodeAt(0)), 0, 0, 0, 0, 0, 0, 0, 0]);
const MP4 = mp4('isom');
const PAGE = 'page123456';

describe('video reply helpers', () => {
  it('only accepts WebM or MP4 and reduces codecs to the container', () => {
    expect(replyBaseMime('video/webm;codecs=vp9,opus')).toBe('video/webm');
    expect(replyBaseMime('VIDEO/MP4')).toBe('video/mp4');
    expect(replyBaseMime('video/x-msvideo')).toBe('');
    expect(replyBaseMime('text/html')).toBe('');
  });
  it('picks the first supported recording type, or lets the browser choose', () => {
    expect(pickReplyMime({ isTypeSupported: (m) => m === 'video/webm' })).toBe('video/webm');
    expect(pickReplyMime({ isTypeSupported: () => false })).toBe('');
    expect(pickReplyMime(undefined)).toBe('');
    expect(pickReplyMime({ isTypeSupported: () => { throw new Error('x'); } })).toBe('');
  });
  it('detects recording support by feature, and explains why not', () => {
    const ok = { navigator: { mediaDevices: { getUserMedia() {} } }, MediaRecorder: function MR() {}, isSecureContext: true, FormData() {}, Blob() {} };
    expect(replyCapabilities(ok).record).toBe(true);
    expect(replyCapabilities({ ...ok, isSecureContext: false })).toMatchObject({ record: false, upload: true, reason: expect.stringMatching(/secure/) });
    expect(replyCapabilities({ ...ok, navigator: {} })).toMatchObject({ record: false, reason: expect.stringMatching(/camera/) });
    expect(replyCapabilities({ ...ok, MediaRecorder: undefined })).toMatchObject({ record: false, reason: expect.stringMatching(/record video/) });
  });
  it('rejects empty, oversized, over-long and wrong-type recordings', () => {
    expect(checkReply({ size: 1000, type: 'video/webm', seconds: 30 }).ok).toBe(true);
    expect(checkReply({ size: 0, type: 'video/webm' }).ok).toBe(false);
    expect(checkReply({ size: REPLY_MAX_BYTES + 1, type: 'video/webm' }).error).toMatch(/too large/);
    expect(checkReply({ size: 10, type: 'video/webm', seconds: 500 }).ok).toBe(false);
    expect(checkReply({ size: 10, type: 'image/png' }).ok).toBe(false);
  });
  it('keeps a reply path inside its own page folder', () => {
    const uuid = '123e4567-e89b-12d3-a456-426614174000';
    const path = replyPath(PAGE, uuid, 'video/webm;codecs=vp8');
    expect(path).toBe(`${PAGE}/123e4567e89b12d3a456426614174000.webm`);
    expect(isReplyPathOf(PAGE, `${PAGE}/${uuid}.webm`)).toBe(true);   // an old-bucket path stays valid
    expect(isReplyPathOf(PAGE, path)).toBe(true);
    expect(isReplyPathOf('otherpage99', path)).toBe(false);
    expect(isReplyPathOf(PAGE, `${PAGE}/../x/${uuid}.webm`)).toBe(false);
    expect(isReplyPathOf(PAGE, `${PAGE}/${uuid}.exe`)).toBe(false);
    expect(isReplyPathOf(PAGE, '')).toBe(false);
  });
  it('formats the timer', () => { expect(replyClock(0)).toBe('0:00'); expect(replyClock(65.9)).toBe('1:05'); expect(replyClock(-3)).toBe('0:00'); });
});

const storage = () => {
  const calls = { upload: [], remove: [], sign: [], rows: [], updates: [], deletes: [], buckets: [] };
  const bucket = {
    upload: async (path, bytes, opts) => { calls.upload.push({ path, size: bytes.length, opts }); return { error: null }; },
    remove: async (paths) => { calls.remove.push(paths); return { error: null }; },
    createSignedUrl: async (path, s) => { calls.sign.push({ path, s }); return { data: { signedUrl: `https://files.test/${path}?t=1` }, error: null }; },
  };
  const recent = [];   // rows the page-rate query sees
  const state = { insertError: null, existing: null, leadExists: true };
  const chain = (done) => { const c = { eq: () => c, then: (res) => res(done) }; return c; };
  const from = (table) => {
    const q = {
      select: () => q, eq: () => q, gte: () => q, contains: () => q,
      limit: () => ({ then: (res) => res({ data: recent, error: null }), maybeSingle: async () => ({ data: state.leadExists ? { id: 7 } : null, error: null }) }),
      maybeSingle: async () => ({ data: table === 'landing_pages' ? { clerk_user_id: 'user_1' } : table === 'landing_page_video_responses' ? state.existing : null, error: null }),
      insert: (row) => { calls.rows.push({ table, row }); return { select: () => ({ single: async () => (state.insertError ? { data: null, error: state.insertError } : { data: { id: 'row1' }, error: null }) }) }; },
      update: (patch) => { calls.updates.push({ table, patch }); return chain({ error: null }); },
      delete: () => { calls.deletes.push(table); return chain({ error: null }); },
    };
    return q;
  };
  return { db: { from, storage: { from: (b) => { calls.bucket = b; calls.buckets.push(b); return bucket; } } }, calls, recent, state };
};
const REPLY = { consentText: 'I agree', durationS: 12 };

describe('saveVideoReply', () => {
  beforeEach(() => { vi.clearAllMocks(); getPublishedPage.mockResolvedValue({ id: PAGE }); submitLead.mockResolvedValue({ status: 'stored', contactId: null, data: {}, kind: 'lead-form' }); });

  it('stores the video privately and saves a lead that carries its path', async () => {
    const { db, calls } = storage();
    const out = await saveVideoReply(db, PAGE, { ...REPLY, bytes: WEBM, mime: 'video/webm;codecs=vp8,opus', name: 'Ann', email: 'ann@example.com', submissionId: 's1' });
    expect(calls.bucket).toBe('page-video-responses');
    expect(calls.upload[0].path).toMatch(new RegExp(`^${PAGE}/[a-z0-9]{32}\\.webm$`));
    expect(calls.upload[0].opts).toMatchObject({ contentType: 'video/webm', upsert: false });
    const [, pageId, contactId, data, kind] = submitLead.mock.calls[0];
    expect(pageId).toBe(PAGE); expect(contactId).toBeNull(); expect(kind).toBe('lead-form');
    expect(data[REPLY_KEY]).toBe(calls.upload[0].path);
    expect(data).toMatchObject({ name: 'Ann', email: 'ann@example.com', message: 'Video reply' });
    expect(out.status).toBe('stored');
  });
  it('returns the real page id even when the visitor used a custom link name', async () => {
    getPublishedPage.mockResolvedValue({ id: PAGE });
    const { db } = storage();
    const out = await saveVideoReply(db, 'my-custom-link', { ...REPLY, bytes: WEBM, mime: 'video/webm' });
    expect(out.pageId).toBe(PAGE);
    expect(submitLead.mock.calls[0][1]).toBe(PAGE);
  });
  it('refuses with 429 once the page took its hourly cap of replies, before storing anything', async () => {
    const { db, calls, recent } = storage();
    for (let i = 0; i < REPLY_PAGE_HOURLY_MAX - 1; i++) recent.push({ data: { [REPLY_KEY]: `${PAGE}/x${i}.webm` } });
    recent.push({ data: { name: 'plain lead, not a reply' } });
    await saveVideoReply(db, PAGE, { ...REPLY, bytes: WEBM, mime: 'video/webm' });     // 29 replies: still room
    recent.push({ data: { [REPLY_KEY]: `${PAGE}/last.webm` } });
    await expect(saveVideoReply(db, PAGE, { ...REPLY, bytes: WEBM, mime: 'video/webm' })).rejects.toMatchObject({ status: 429 });
    expect(calls.upload).toHaveLength(1);
  });
  it('refuses a page that is not published, before storing anything', async () => {
    getPublishedPage.mockResolvedValue(null);
    const { db, calls } = storage();
    await expect(saveVideoReply(db, PAGE, { ...REPLY, bytes: WEBM, mime: 'video/webm' })).rejects.toMatchObject({ status: 404 });
    expect(calls.upload).toEqual([]);
  });
  it('refuses a file that is not really the video type it claims, and one that is too big or the wrong type', async () => {
    const { db, calls } = storage();
    expect(sniffReply(MP4, 'video/mp4')).toBe(true);
    expect(sniffReply(WEBM, 'video/mp4')).toBe(false);
    await expect(saveVideoReply(db, PAGE, { ...REPLY, bytes: new TextEncoder().encode('<script>alert(1)</script>'), mime: 'video/webm' })).rejects.toMatchObject({ code: 'BAD_VIDEO' });
    await expect(saveVideoReply(db, PAGE, { bytes: WEBM, mime: 'text/html' })).rejects.toMatchObject({ code: 'BAD_VIDEO' });
    await expect(saveVideoReply(db, PAGE, { ...REPLY, bytes: new Uint8Array(REPLY_MAX_BYTES + 1), mime: 'video/webm' })).rejects.toMatchObject({ code: 'TOO_LARGE' });
    await expect(saveVideoReply(db, PAGE, { ...REPLY, bytes: WEBM, mime: 'video/webm', email: 'not-an-email' })).rejects.toMatchObject({ code: 'BAD_EMAIL' });
    expect(calls.upload).toEqual([]);
  });
  it('deletes the upload when the lead cannot be saved or is a repeat of an earlier send', async () => {
    const a = storage();
    submitLead.mockRejectedValueOnce(Object.assign(new Error('db'), { status: 500 }));
    await expect(saveVideoReply(a.db, PAGE, { ...REPLY, bytes: WEBM, mime: 'video/webm' })).rejects.toThrow('db');
    expect(a.calls.remove[0]).toEqual([a.calls.upload[0].path]);
    const b = storage();
    submitLead.mockResolvedValueOnce({ status: 'duplicate', contactId: null, data: {}, kind: 'lead-form' });
    const out = await saveVideoReply(b.db, PAGE, { ...REPLY, bytes: WEBM, mime: 'video/webm', submissionId: 'same' });
    expect(out.status).toBe('duplicate');
    expect(b.calls.remove[0]).toEqual([b.calls.upload[0].path]);
  });
  it('keeps the original error when the clean-up itself fails or throws, and never fails a stored reply because of it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const a = storage();
    a.db.storage.from = () => ({ upload: async () => ({ error: null }), remove: () => { throw new Error('boom'); } });
    submitLead.mockRejectedValueOnce(Object.assign(new Error('db down'), { status: 500 }));
    await expect(saveVideoReply(a.db, PAGE, { ...REPLY, bytes: WEBM, mime: 'video/webm' })).rejects.toThrow('db down');
    const b = storage();
    b.db.storage.from = () => ({ upload: async () => ({ error: null }), remove: async () => ({ error: { message: 'nope' } }) });
    submitLead.mockResolvedValueOnce({ status: 'duplicate', contactId: null, data: {}, kind: 'lead-form' });
    await expect(saveVideoReply(b.db, PAGE, { ...REPLY, bytes: WEBM, mime: 'video/webm' })).resolves.toMatchObject({ status: 'duplicate' });
    const c = storage();
    const removed = [];
    c.db.storage.from = () => ({ upload: async () => { throw new Error('network'); }, remove: async (p) => { removed.push(p); return { error: null }; } });
    await expect(saveVideoReply(c.db, PAGE, { ...REPLY, bytes: WEBM, mime: 'video/webm' })).rejects.toMatchObject({ code: 'UPLOAD_FAILED' });
    expect(removed).toHaveLength(1);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('sniffReply', () => {
  it('accepts MP4 with a video brand and refuses image, audio, QuickTime and unknown brands', () => {
    for (const brand of ['isom', 'iso2', 'mp41', 'mp42', 'avc1', 'dash', 'M4V ']) expect(sniffReply(mp4(brand), 'video/mp4'), brand).toBe(true);
    for (const brand of ['heic', 'mif1', 'M4A ', 'qt  ', 'abcd']) expect(sniffReply(mp4(brand), 'video/mp4'), brand).toBe(false);
    expect(sniffReply(new Uint8Array([0, 0, 0, 8, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0]), 'video/mp4')).toBe(false);   // box too small
    expect(sniffReply(mp4('isom').subarray(0, 10), 'video/mp4')).toBe(false);
  });
  it('accepts WebM only when the EBML DocType is "webm"', () => {
    expect(sniffReply(ebml('webm'), 'video/webm')).toBe(true);
    expect(sniffReply(ebml('matroska'), 'video/webm')).toBe(false);
    expect(sniffReply(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]), 'video/webm')).toBe(false);   // magic only, no DocType
    expect(sniffReply(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x00, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'video/webm')).toBe(false);   // bad length marker
    expect(sniffReply(new Uint8Array(0), 'video/webm')).toBe(false);
    expect(sniffReply(WEBM, 'text/html')).toBe(false);
  });
});

describe('readBodyCapped', () => {
  const stream = (chunks) => new ReadableStream({ start(c) { chunks.forEach((x) => c.enqueue(new Uint8Array(x))); c.close(); } });
  it('joins the chunks in order', async () => {
    const out = await readBodyCapped(stream([[1, 2], [3], [4, 5, 6]]), 10);
    expect([...out]).toEqual([1, 2, 3, 4, 5, 6]);
    expect((await readBodyCapped(null, 10)).length).toBe(0);
  });
  it('stops with 413 as soon as more than the cap arrived, and cancels the stream', async () => {
    let cancelled = false; let pulled = 0;
    const body = new ReadableStream({ pull(c) { pulled++; c.enqueue(new Uint8Array(4)); }, cancel() { cancelled = true; } });
    await expect(readBodyCapped(body, 10)).rejects.toMatchObject({ status: 413, code: 'TOO_LARGE' });
    expect(cancelled).toBe(true); expect(pulled).toBeLessThan(10);
  });
  it('allows exactly the cap', async () => { expect((await readBodyCapped(stream([[1, 2, 3, 4, 5]]), 5)).length).toBe(5); });
});

describe('reply headers (no personal data in the URL)', () => {
  it('round-trips the answers URL-encoded, including non-ASCII text', () => {
    const h = replyHeaders({ contactId: 'c123', name: 'Zoë Müller 李', email: 'zoe@example.com', message: 'Video reply', submissionId: 'abc12345', session: 'sess1234', attribution: { source: 'news letter', medium: 'email' } });
    expect(Object.values(h).every((v) => /^[\x21-\x7e]+$/.test(v))).toBe(true);   // plain ASCII, safe as header values
    const back = parseReplyHeaders((n) => h[n] ?? h[Object.keys(h).find((k) => k.toLowerCase() === n.toLowerCase())] ?? null);
    expect(back).toMatchObject({ contactId: 'c123', name: 'Zoë Müller 李', email: 'zoe@example.com', message: 'Video reply', submissionId: 'abc12345', session: 'sess1234', attribution: { source: 'news letter', medium: 'email' } });
  });
  it('cuts raw values to their cap, skips empty ones, and never throws on a lone surrogate', () => {
    const h = replyHeaders({ name: 'x'.repeat(500), email: '', contactId: null, message: '\ud800' });
    expect(decodeURIComponent(h['X-Reply-Name'])).toHaveLength(120);
    expect(h['X-Reply-Email']).toBeUndefined(); expect(h['X-Reply-Contact']).toBeUndefined(); expect(h['X-Reply-Message']).toBeUndefined();
  });
  it('ignores a header over the size cap or one that cannot be decoded', () => {
    const get = (n) => ({ 'X-Reply-Name': 'a'.repeat(REPLY_HEADER_MAX + 1), 'X-Reply-Email': '%E0%A4%A', 'X-Reply-Attribution': '%7Bnot%20json' }[n] ?? null);
    expect(parseReplyHeaders(get)).toMatchObject({ name: '', email: '', attribution: undefined });
  });
  it('caps attribution by DROPPING whole fields, never by cutting the JSON', () => {
    const big = { source: 'a'.repeat(250), medium: 'b'.repeat(250), campaign: 'c'.repeat(250), term: 'short' };
    const capped = capAttribution(big);
    expect(JSON.stringify(capped).length).toBeLessThanOrEqual(REPLY_ATTRIBUTION_MAX);
    expect(capped).toEqual({ source: 'a'.repeat(250), medium: 'b'.repeat(250), term: 'short' });       // campaign did not fit and was dropped whole
    expect(JSON.parse(JSON.stringify(capped))).toEqual(capped);
    expect(capAttribution({ nested: { a: 1 }, list: [1], n: 3 })).toEqual({ n: 3 });
    expect(capAttribution(null)).toBeNull(); expect(capAttribution([1])).toBeNull(); expect(capAttribution({ source: 'x'.repeat(2000) })).toBeNull();
    const h = replyHeaders({ attribution: big });
    expect(JSON.parse(decodeURIComponent(h['X-Reply-Attribution']))).toEqual(capped);
  });
});

describe('recorder settings', () => {
  it('sets the bitrates so the longest take stays under the upload limit, and stops before the limit', () => {
    const o = replyRecorderOptions('video/webm');
    expect(o).toEqual({ mimeType: 'video/webm', videoBitsPerSecond: 1_500_000, audioBitsPerSecond: 64_000 });
    expect(replyRecorderOptions('')).not.toHaveProperty('mimeType');
    expect(((o.videoBitsPerSecond + o.audioBitsPerSecond) / 8) * 120).toBeLessThan(REPLY_MAX_BYTES);
    expect(REPLY_STOP_BYTES).toBeLessThan(REPLY_MAX_BYTES);
  });
});

describe('removePageReplies', () => {
  const bucketOf = (files, { failList = false, failRemove = false } = {}) => {
    const calls = { list: [], remove: [] };
    return { calls, db: { storage: { from: () => ({
      list: async (prefix, opts) => { calls.list.push({ prefix, ...opts }); return failList ? { data: null, error: new Error('list failed') } : { data: files.filter((f) => f.startsWith(`${prefix}/`)).map((f) => ({ name: f.slice(prefix.length + 1) })).slice(opts.offset, opts.offset + opts.limit), error: null }; },
      remove: async (paths) => { calls.remove.push(paths); if (failRemove) return { error: new Error('remove failed') }; paths.forEach((p) => files.splice(files.indexOf(p), 1)); return { error: null }; },
    }) } } };
  };
  it('lists and removes every file of the page folder in batches, and nothing of other pages', async () => {
    const files = [...Array.from({ length: 230 }, (_, i) => `${PAGE}/f${i}.webm`), 'otherpage99/keep.webm'];
    const { db, calls } = bucketOf(files);
    const out = await removePageReplies(db, PAGE);
    expect(out).toEqual({ removed: 230 });
    expect(files).toEqual(['otherpage99/keep.webm']);
    expect(calls.remove.map((r) => r.length)).toEqual([100, 100, 30]);
    expect(calls.remove.flat().every((p) => p.startsWith(`${PAGE}/`))).toBe(true);
  });
  it('reports a warning instead of throwing when listing or removing fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await removePageReplies(bucketOf([`${PAGE}/a.webm`], { failList: true }).db, PAGE)).toMatchObject({ removed: 0, warning: expect.stringMatching(/could not be removed.*list failed/) });
    expect(await removePageReplies(bucketOf([`${PAGE}/a.webm`], { failRemove: true }).db, PAGE)).toMatchObject({ warning: expect.stringMatching(/remove failed/) });
    expect(await removePageReplies({}, PAGE)).toMatchObject({ warning: expect.any(String) });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('signVideoReply', () => {
  const path = `${PAGE}/123e4567-e89b-12d3-a456-426614174000.webm`;
  beforeEach(() => { vi.clearAllMocks(); getOwnedPage.mockResolvedValue({ id: PAGE }); });
  it('gives the owner a ten-minute link', async () => {
    const { db, calls } = storage();
    const out = await signVideoReply(db, 'user_1', PAGE, path);
    expect(getOwnedPage).toHaveBeenCalledWith(db, 'user_1', PAGE);
    expect(out.url).toContain(path); expect(calls.sign[0].s).toBe(600);
  });
  it('refuses a path from another page folder or a malformed one, and a non-owner', async () => {
    const { db, calls } = storage();
    await expect(signVideoReply(db, 'user_1', PAGE, `otherpage99/${path.split('/')[1]}`)).rejects.toMatchObject({ code: 'BAD_PATH' });
    await expect(signVideoReply(db, 'user_1', PAGE, '../secret')).rejects.toMatchObject({ code: 'BAD_PATH' });
    getOwnedPage.mockRejectedValueOnce(Object.assign(new Error('nf'), { status: 404 }));
    await expect(signVideoReply(db, 'someone_else', PAGE, path)).rejects.toMatchObject({ status: 404 });
    expect(calls.sign).toEqual([]);
  });
});

describe('unified reply store (page-video-responses + landing_page_video_responses)', () => {
  beforeEach(() => { vi.clearAllMocks(); getPublishedPage.mockResolvedValue({ id: PAGE }); submitLead.mockResolvedValue({ status: 'stored', contactId: 'c1', data: {}, kind: 'lead-form' }); });
  const send = (db, extra = {}) => saveVideoReply(db, PAGE, { ...REPLY, bytes: WEBM, mime: 'video/webm', name: 'Ann', submissionId: 'sub_12345', attribution: { utm_campaign: 'spring' }, ...extra });

  it('writes the shared row: owner, consent, duration, size, retry key, attribution; then links personal link and lead', async () => {
    const { db, calls } = storage();
    await send(db, { contactId: 'c1' });
    const { table, row } = calls.rows[0];
    expect(table).toBe('landing_page_video_responses');
    expect(row).toMatchObject({ page_id: PAGE, clerk_user_id: 'user_1', storage_path: calls.upload[0].path, mime: 'video/webm', duration_s: 12, size_bytes: WEBM.length, consent_text: 'I agree', submission_id: 'sub_12345', attribution: { utm_campaign: 'spring' } });
    expect(row.consent_at).toEqual(expect.any(String));
    expect(calls.updates.find((u) => u.table === 'landing_page_video_responses').patch).toEqual({ contact_id: 'c1', lead_id: 7 });
  });
  it('refuses a reply with no consent wording or no usable duration, storing nothing', async () => {
    const { db, calls } = storage();
    await expect(send(db, { consentText: '' })).rejects.toMatchObject({ code: 'CONSENT_REQUIRED' });
    await expect(send(db, { durationS: 0 })).rejects.toMatchObject({ code: 'BAD_DURATION' });
    await expect(send(db, { durationS: 400 })).rejects.toMatchObject({ code: 'TOO_LONG' });
    expect(calls.upload).toEqual([]); expect(calls.rows).toEqual([]);
  });
  it('a repeated send of a FINISHED reply is acknowledged as a duplicate: the new file is removed and no lead is written', async () => {
    const { db, calls, state } = storage();
    state.insertError = { code: '23505' }; state.existing = { id: 'row0', lead_id: 7, storage_path: `${PAGE}/first.webm` };
    const out = await send(db);
    expect(out.status).toBe('duplicate');
    expect(calls.remove[0]).toEqual([calls.upload[0].path]);
    expect(submitLead).not.toHaveBeenCalled();
  });
  it('a repeat while the first send is still running (or failed) is NOT acknowledged: 409 so the visitor retries, and its own file is removed', async () => {
    const { db, calls, state } = storage();
    state.insertError = { code: '23505' }; state.existing = { id: 'row0', lead_id: null, storage_path: `${PAGE}/first.webm` }; state.leadExists = false;
    await expect(send(db)).rejects.toMatchObject({ status: 409, code: 'IN_PROGRESS' });
    expect(calls.remove[0]).toEqual([calls.upload[0].path]);
    expect(calls.deletes).toEqual([]);            // the first request's row is left alone: it owns it
    expect(submitLead).not.toHaveBeenCalled();
  });
  it('a finished first send whose lead link was not recorded is still recognised through its lead', async () => {
    const { db, state } = storage();
    state.insertError = { code: '23505' }; state.existing = { id: 'row0', lead_id: null, storage_path: `${PAGE}/first.webm` }; state.leadExists = true;
    expect((await send(db)).status).toBe('duplicate');
  });
  it('removes the row and the file when the lead cannot be saved', async () => {
    const { db, calls } = storage();
    submitLead.mockRejectedValueOnce(Object.assign(new Error('db'), { status: 500 }));
    await expect(send(db)).rejects.toThrow('db');
    expect(calls.deletes).toContain('landing_page_video_responses');
    expect(calls.remove[0]).toEqual([calls.upload[0].path]);
  });
  it('the owner is signed from the new bucket for new paths and from the legacy bucket for old uuid paths', async () => {
    getOwnedPage.mockResolvedValue({ id: PAGE });
    const a = storage();
    await signVideoReply(a.db, 'user_1', PAGE, `${PAGE}/${'a1b2c3d4'.repeat(4)}.webm`);
    expect(a.calls.buckets).toEqual(['page-video-responses']);
    const b = storage();
    await signVideoReply(b.db, 'user_1', PAGE, `${PAGE}/123e4567-e89b-12d3-a456-426614174000.mp4`);
    expect(b.calls.buckets).toEqual(['page-responses']);
  });
  it('deleting a page sweeps both buckets', async () => {
    const seen = [];
    const db = { storage: { from: (b) => { seen.push(b); return { list: async () => ({ data: [], error: null }), remove: async () => ({ error: null }) }; } } };
    await removePageReplies(db, PAGE);
    expect(seen).toEqual(['page-video-responses', 'page-responses']);
  });
});

describe('readVideoDuration (recorder WebM reports Infinity until seeked)', () => {
  const FILE = new Blob([new Uint8Array(4)], { type: 'video/webm' });
  const opts = (video, extra = {}) => ({ createVideo: () => video, createUrl: () => 'blob:x', revokeUrl: () => {}, timeoutMs: 50, ...extra });
  it('seeks past the end when the first duration is Infinity, then returns the real one', async () => {
    const v = { duration: Infinity, set src(_) { queueMicrotask(() => v.onloadedmetadata()); }, set currentTime(t) { v._seek = t; v.duration = 12.5; queueMicrotask(() => v.ondurationchange?.()); } };
    expect(await readVideoDuration(FILE, opts(v))).toBe(12.5);
    expect(v._seek).toBeGreaterThan(1e6);
  });
  it('returns a finite duration straight away without seeking', async () => {
    const v = { duration: 7, set src(_) { queueMicrotask(() => v.onloadedmetadata()); }, set currentTime(_t) { throw new Error('should not seek'); } };
    expect(await readVideoDuration(FILE, opts(v))).toBe(7);
  });
  it('gives NaN (so the picker rejects) only when it still cannot be determined: stays Infinity, errors, or fires nothing', async () => {
    const stuck = { duration: Infinity, set src(_) { queueMicrotask(() => stuck.onloadedmetadata()); }, set currentTime(_t) { queueMicrotask(() => stuck.ontimeupdate?.()); } };
    expect(await readVideoDuration(FILE, opts(stuck))).toBeNaN();
    const bad = { duration: NaN, set src(_) { queueMicrotask(() => bad.onerror()); } };
    expect(await readVideoDuration(FILE, opts(bad))).toBeNaN();
    const silent = { duration: NaN, set src(_) {} };
    expect(await readVideoDuration(FILE, opts(silent))).toBeNaN();
  });
});
