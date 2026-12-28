// Saving a finished take to the device. Where the browser has the File System Access API (Chrome, Edge) the person picks the
// place and the bytes are streamed to the file, so a long recording is not copied into memory a second time; everywhere else
// (Firefox, Safari) it is an ordinary download. Nothing is uploaded.

/**
 * Write `blob` to a File System Access file handle. On success the file is closed (committed). When the write or the close fails the stream is
 * ABORTED, so no partial file is left behind, and the ORIGINAL write error is rethrown (an abort() failure never masks it).
 */
export async function writeBlobToHandle(handle, blob) {
  const writable = await handle.createWritable();
  try {
    await writable.write(blob);
    await writable.close(); // a failed commit (quota, disk error, revoked permission) is a failed write too: the stream is aborted below
  } catch (err) {
    try { await writable.abort?.(err); } catch { /* the write error below is the one that matters */ }
    throw Object.assign(err instanceof Error ? err : new Error(String(err)), { writeFailed: true });
  }
}

/** Save `blob` as `name`. Resolves to 'picker' | 'download' | 'cancelled'. */
export async function saveBlobToDevice(blob, name, { win = globalThis.window, doc = globalThis.document, makeUrl = (b) => URL.createObjectURL(b), revokeUrl = (u) => URL.revokeObjectURL(u) } = {}) {
  if (typeof win?.showSaveFilePicker === 'function') {
    try {
      const ext = (name.match(/\.[a-z0-9]+$/i) || ['.webm'])[0];
      const handle = await win.showSaveFilePicker({ suggestedName: name, types: [{ description: 'Recording', accept: { [blob.type?.split(';')[0] || 'video/webm']: [ext] } }] });
      await writeBlobToHandle(handle, blob);
      return 'picker';
    } catch (err) {
      if (err?.name === 'AbortError' && !err.writeFailed) return 'cancelled'; // the person closed the dialog
      // A failed write (the stream was aborted, so no partial file is left) or a browser that refuses the picker here (no user gesture left, sandboxed frame) falls through to a normal download.
    }
  }
  const url = makeUrl(blob);
  const a = doc.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => revokeUrl(url), 10000);
  return 'download';
}
