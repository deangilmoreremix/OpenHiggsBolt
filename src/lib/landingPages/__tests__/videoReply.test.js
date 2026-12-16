import { describe, it, expect, vi, beforeEach } from 'vitest';
import { pickReplyMime, replyCapabilities, checkReply, replyBaseMime, replyPath, isReplyPathOf, replyClock, REPLY_MAX_BYTES, REPLY_KEY } from '../videoReply.js';

vi.mock('../server/pages.js', () => ({
  getPublishedPage: vi.fn(), getOwnedPage: vi.fn(), submitLead: vi.fn(), validPageId: (id) => /^[A-Za-z0-9_-]{6,64}$/.test(String(id)),
}));
import { getPublishedPage, getOwnedPage, submitLead } from '../server/pages.js';
import { saveVideoReply, signVideoReply, sniffReply } from '../server/videoReply.js';

const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5]);
const MP4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0]);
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
    expect(path).toBe(`${PAGE}/${uuid}.webm`);
    expect(isReplyPathOf(PAGE, path)).toBe(true);
    expect(isReplyPathOf('otherpage99', path)).toBe(false);
    expect(isReplyPathOf(PAGE, `${PAGE}/../x/${uuid}.webm`)).toBe(false);
    expect(isReplyPathOf(PAGE, `${PAGE}/${uuid}.exe`)).toBe(false);
    expect(isReplyPathOf(PAGE, '')).toBe(false);
  });
  it('formats the timer', () => { expect(replyClock(0)).toBe('0:00'); expect(replyClock(65.9)).toBe('1:05'); expect(replyClock(-3)).toBe('0:00'); });
});

const storage = () => {
  const calls = { upload: [], remove: [], sign: [] };
  const bucket = {
    upload: async (path, bytes, opts) => { calls.upload.push({ path, size: bytes.length, opts }); return { error: null }; },
    remove: async (paths) => { calls.remove.push(paths); return { error: null }; },
    createSignedUrl: async (path, s) => { calls.sign.push({ path, s }); return { data: { signedUrl: `https://files.test/${path}?t=1` }, error: null }; },
  };
  return { db: { storage: { from: (b) => { calls.bucket = b; return bucket; } } }, calls };
};

describe('saveVideoReply', () => {
  beforeEach(() => { vi.clearAllMocks(); getPublishedPage.mockResolvedValue({ id: PAGE }); submitLead.mockResolvedValue({ status: 'stored', contactId: null, data: {}, kind: 'lead-form' }); });

  it('stores the video privately and saves a lead that carries its path', async () => {
    const { db, calls } = storage();
    const out = await saveVideoReply(db, PAGE, { bytes: WEBM, mime: 'video/webm;codecs=vp8,opus', name: 'Ann', email: 'ann@example.com', submissionId: 's1' });
    expect(calls.bucket).toBe('page-responses');
    expect(calls.upload[0].path).toMatch(new RegExp(`^${PAGE}/[a-f0-9-]{36}\\.webm$`));
    expect(calls.upload[0].opts).toMatchObject({ contentType: 'video/webm', upsert: false });
    const [, pageId, contactId, data, kind] = submitLead.mock.calls[0];
    expect(pageId).toBe(PAGE); expect(contactId).toBeNull(); expect(kind).toBe('lead-form');
    expect(data[REPLY_KEY]).toBe(calls.upload[0].path);
    expect(data).toMatchObject({ name: 'Ann', email: 'ann@example.com', message: 'Video reply' });
    expect(out.status).toBe('stored');
  });
  it('refuses a page that is not published, before storing anything', async () => {
    getPublishedPage.mockResolvedValue(null);
    const { db, calls } = storage();
    await expect(saveVideoReply(db, PAGE, { bytes: WEBM, mime: 'video/webm' })).rejects.toMatchObject({ status: 404 });
    expect(calls.upload).toEqual([]);
  });
  it('refuses a file that is not really the video type it claims, and one that is too big or the wrong type', async () => {
    const { db, calls } = storage();
    expect(sniffReply(MP4, 'video/mp4')).toBe(true);
    expect(sniffReply(WEBM, 'video/mp4')).toBe(false);
    await expect(saveVideoReply(db, PAGE, { bytes: new TextEncoder().encode('<script>alert(1)</script>'), mime: 'video/webm' })).rejects.toMatchObject({ code: 'BAD_VIDEO' });
    await expect(saveVideoReply(db, PAGE, { bytes: WEBM, mime: 'text/html' })).rejects.toMatchObject({ code: 'BAD_VIDEO' });
    await expect(saveVideoReply(db, PAGE, { bytes: new Uint8Array(REPLY_MAX_BYTES + 1), mime: 'video/webm' })).rejects.toMatchObject({ code: 'TOO_LARGE' });
    await expect(saveVideoReply(db, PAGE, { bytes: WEBM, mime: 'video/webm', email: 'not-an-email' })).rejects.toMatchObject({ code: 'BAD_EMAIL' });
    expect(calls.upload).toEqual([]);
  });
  it('deletes the upload when the lead cannot be saved or is a repeat of an earlier send', async () => {
    const a = storage();
    submitLead.mockRejectedValueOnce(Object.assign(new Error('db'), { status: 500 }));
    await expect(saveVideoReply(a.db, PAGE, { bytes: WEBM, mime: 'video/webm' })).rejects.toThrow('db');
    expect(a.calls.remove[0]).toEqual([a.calls.upload[0].path]);
    const b = storage();
    submitLead.mockResolvedValueOnce({ status: 'duplicate', contactId: null, data: {}, kind: 'lead-form' });
    const out = await saveVideoReply(b.db, PAGE, { bytes: WEBM, mime: 'video/webm', submissionId: 'same' });
    expect(out.status).toBe('duplicate');
    expect(b.calls.remove[0]).toEqual([b.calls.upload[0].path]);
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
