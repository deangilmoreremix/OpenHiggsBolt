// src/lib/outreach/uploadGuard.js
//
// What Video Outreach checks and does around an upload to the shared `uploads` storage bucket:
//   - the size limit, applied BEFORE any byte is sent (a video over the limit gets a clear message, not a timeout);
//   - a timeout that grows with the file instead of a fixed 60 seconds;
//   - an upload that reports progress and can be cancelled (XMLHttpRequest, since fetch cannot report upload progress).
//
// Limits (verified in supabase/migrations):
//   - Bucket `uploads`: file_size_limit = 104857600 (100 MB), set by 20260311021031 and kept by 20260803000000 and
//     20261009120000 (the latest migration that touches the bucket). allowed_mime_types is the allowlist in
//     20261009120000 (it includes every video type in UPLOAD_MIME_TYPES.video plus video/mpeg).
//   - Every other upload path caps a video at UPLOAD_LIMITS.video = 50 MB (src/lib/editor/uploadLimits.js).
// The effective limit is the smaller of the two, so a file passes here only if the bucket will take it.

import { UPLOAD_LIMITS, UPLOAD_EXTENSIONS } from '../editor/uploadLimits.js';
import { describeUploadError } from '../resultActions/storageUpload.js';

export const UPLOADS_BUCKET_LIMIT_BYTES = 104857600;
const MB = 1024 * 1024;

export const mb = (bytes) => (bytes / MB).toFixed(1);

/** Whether a file is a video, by its type or (when the browser gives no type) its extension. */
export function isVideoFile(file) {
  const type = String(file?.type || '').toLowerCase();
  if (type) return type.startsWith('video/');
  const ext = String(file?.name || '').split('.').pop().toLowerCase();
  return UPLOAD_EXTENSIONS.video.includes(ext);
}

/** The most bytes Video Outreach sends for this file: the smaller of the type's limit and the bucket's own limit. */
export function outreachLimitBytes(file) {
  return Math.min(isVideoFile(file) ? UPLOAD_LIMITS.video : Infinity, UPLOADS_BUCKET_LIMIT_BYTES);
}

const HINTS = {
  recording: 'Record a shorter clip, or record again at a lower quality, then use it.',
  file: 'Trim it or compress it (for example to 720p) in a video editor, then choose it again.',
  edit: 'Use a shorter video, or pick a lower quality under Edit, then apply your edits again.',
};

/**
 * @param {File|Blob} file
 * @param {{ kind?: 'recording'|'file'|'edit' }} [o] what the file is, so the message says what to do
 * @returns {{ ok: true } | { ok: false, message: string, size: number, limit: number }}
 */
export function checkUploadSize(file, { kind = 'file' } = {}) {
  const size = Number(file?.size) || 0;
  const limit = outreachLimitBytes(file);
  if (size <= limit) return { ok: true };
  const what = isVideoFile(file) ? 'This video' : 'This file';
  return {
    ok: false, size, limit,
    message: `${what} is ${mb(size)} MB, and the limit is ${mb(limit)} MB. ${HINTS[kind] || HINTS.file}`,
  };
}

/** Throws an error with code TOO_LARGE (never retried) when the file is over the limit. */
export function assertUploadSize(file, opts) {
  const r = checkUploadSize(file, opts);
  if (!r.ok) throw Object.assign(new Error(r.message), { code: 'TOO_LARGE', status: 413 });
}

/** Time allowed for one upload: 30 s plus the time at about 150 KB/s (a slow connection), between 60 s and 15 min. */
export function uploadTimeoutMs(size) {
  const s = Math.max(0, Number(size) || 0);
  return Math.min(15 * 60_000, Math.max(60_000, 30_000 + Math.round((s / (150 * 1024)) * 1000)));
}

const abortError = () => Object.assign(new Error('Upload cancelled.'), { name: 'AbortError', code: 'CANCELLED' });

/**
 * POST one file to a storage URL, reporting progress.
 * Rejects with: AbortError (cancelled); status 408 (timed out: "took too long"); status 0-less network error
 * (retryable); or the HTTP status with a plain message (4xx are never retried by withRetry).
 * @returns {Promise<{ status: number }>}
 */
export function uploadWithProgress(url, file, { headers = {}, signal, onProgress, timeoutMs = uploadTimeoutMs(file?.size), XHR = globalThis.XMLHttpRequest } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(abortError()); return; }
    if (!XHR) { reject(new Error('This browser cannot upload files here.')); return; }
    const xhr = new XHR();
    let done = false;
    const finish = (fn, v) => { if (done) return; done = true; signal?.removeEventListener?.('abort', onAbort); fn(v); };
    const onAbort = () => { try { xhr.abort(); } catch { /* already finished */ } finish(reject, abortError()); };
    xhr.open('POST', url);
    for (const [k, v] of Object.entries(headers)) if (v != null) xhr.setRequestHeader(k, v);
    xhr.timeout = timeoutMs;
    xhr.upload?.addEventListener?.('progress', (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded, e.total);
    });
    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) { onProgress?.(file.size, file.size); finish(resolve, { status: xhr.status }); return; }
      let body = {};
      try { body = JSON.parse(xhr.responseText || '{}'); } catch { /* not JSON */ }
      finish(reject, Object.assign(new Error(describeUploadError({ statusCode: xhr.status, message: body.message || body.error })), { status: xhr.status, code: 'UPLOAD_FAILED' }));
    });
    xhr.addEventListener('error', () => finish(reject, Object.assign(new Error('The connection dropped during the upload. Check your internet and try again.'), { code: 'NETWORK' })));
    xhr.addEventListener('timeout', () => finish(reject, Object.assign(new Error(`The upload took too long (over ${Math.round(timeoutMs / 1000)} seconds). Check your connection and try again.`), { status: 408, code: 'TIMEOUT' })));
    xhr.addEventListener('abort', () => finish(reject, abortError()));
    signal?.addEventListener?.('abort', onAbort, { once: true });
    xhr.send(file);
  });
}

/** "Uploading your video… 42% (21.0 of 50.0 MB)" */
export function progressText(loaded, total, label = 'Uploading your video') {
  const pct = total ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
  return `${label}… ${pct}% (${mb(loaded)} of ${mb(total)} MB)`;
}

