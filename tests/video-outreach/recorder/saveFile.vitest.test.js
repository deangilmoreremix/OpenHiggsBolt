// @vitest-environment node
// VO-06 review: a failed picker write must not leave a partial file and must keep the ORIGINAL error (close() must not mask it).
import { describe, it, expect, vi } from 'vitest';
import { writeBlobToHandle, saveBlobToDevice } from '@vo/lib/recorder/saveFile.js';

const handleWith = (writable) => ({ createWritable: async () => writable });

describe('writeBlobToHandle', () => {
  it('commits (close) after a good write and never aborts', async () => {
    const w = { write: vi.fn(async () => {}), close: vi.fn(async () => {}), abort: vi.fn(async () => {}) };
    await writeBlobToHandle(handleWith(w), new Blob(['x']));
    expect(w.close).toHaveBeenCalledTimes(1); expect(w.abort).not.toHaveBeenCalled();
  });
  it('aborts the stream (no partial file), does not close it, and rethrows the original write error', async () => {
    const original = new Error('disk full');
    const w = { write: vi.fn(async () => { throw original; }), close: vi.fn(async () => { throw new Error('close masks it'); }), abort: vi.fn(async () => {}) };
    await expect(writeBlobToHandle(handleWith(w), new Blob(['x']))).rejects.toBe(original);
    expect(w.abort).toHaveBeenCalledTimes(1); expect(w.close).not.toHaveBeenCalled();
  });
  it('a close() that fails (quota, disk error, revoked permission) aborts the file and rethrows the original close error', async () => {
    const original = new Error('commit failed');
    const w = { write: vi.fn(async () => {}), close: vi.fn(async () => { throw original; }), abort: vi.fn(async () => {}) };
    await expect(writeBlobToHandle(handleWith(w), new Blob(['x']))).rejects.toMatchObject({ message: 'commit failed', writeFailed: true });
    expect(w.abort).toHaveBeenCalledTimes(1);
  });
  it('an abort() that also fails does not replace the original error', async () => {
    const original = new Error('quota');
    const w = { write: async () => { throw original; }, abort: async () => { throw new Error('abort failed'); } };
    await expect(writeBlobToHandle(handleWith(w), new Blob(['x']))).rejects.toBe(original);
  });
});

describe('saveBlobToDevice with a failing picker write', () => {
  it('aborts the file and still delivers the recording as a normal download', async () => {
    const w = { write: async () => { throw new Error('disk full'); }, close: vi.fn(), abort: vi.fn(async () => {}) };
    const a = { click: vi.fn() }; const doc = { createElement: () => a };
    const win = { showSaveFilePicker: async () => handleWith(w) };
    const r = await saveBlobToDevice(new Blob(['x'], { type: 'video/webm' }), 'r.webm', { win, doc, makeUrl: () => 'blob:u', revokeUrl: () => {} });
    expect(r).toBe('download'); expect(w.abort).toHaveBeenCalled(); expect(w.close).not.toHaveBeenCalled(); expect(a.click).toHaveBeenCalled();
  });
  it('a write error that is named AbortError is not mistaken for the person closing the dialog', async () => {
    const w = { write: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); }, abort: async () => {} };
    const a = { click: vi.fn() };
    const r = await saveBlobToDevice(new Blob(['x']), 'r.webm', { win: { showSaveFilePicker: async () => handleWith(w) }, doc: { createElement: () => a }, makeUrl: () => 'blob:u', revokeUrl: () => {} });
    expect(r).toBe('download');
  });
});
