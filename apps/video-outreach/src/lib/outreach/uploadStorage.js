// src/lib/outreach/uploadStorage.js
//
// Uploads one Video Outreach video to the `uploads` bucket with the size check, a size-scaled timeout, progress and
// cancel (see uploadGuard.js). The path and the identity rules are the shared upload service's (uploadService.js):
// `smartvideo/<Clerk id or 'anonymous'>/…`, the owner being the Clerk id only when its verified token is attached.
// A failure always throws; nothing is turned into a local copy that looks like a saved file.

import { assertUploadSize, uploadWithProgress, uploadTimeoutMs } from './uploadGuard.js';

/**
 * @param {File} file
 * @param {{ signal?: AbortSignal, onProgress?: (loaded:number,total:number)=>void, kind?: 'recording'|'file'|'edit',
 *   deps?: object }} [o] `deps` replaces the Supabase/session helpers in tests
 * @returns {Promise<string>} the public URL
 */
export async function uploadOutreachVideo(file, { signal, onProgress, kind, deps } = {}) {
  assertUploadSize(file, { kind });
  const d = deps || await loadDeps();
  const base = String(d.getSupabaseUrl() || '').replace(/\/+$/, '');
  const anon = d.getSupabaseAnonKey();
  if (!base || !anon) throw new Error('Upload service is not configured. Try again later.');

  // The identity step has no timeout of its own, so a cancel must be able to stop it too.
  let token = null;
  try {
    token = await Promise.race([
      d.primeSupabaseIdentity(),
      new Promise((_, reject) => {
        if (signal?.aborted) reject(Object.assign(new Error('Upload cancelled.'), { name: 'AbortError' }));
        signal?.addEventListener?.('abort', () => reject(Object.assign(new Error('Upload cancelled.'), { name: 'AbortError' })), { once: true });
      }),
    ]);
  } catch (e) {
    if (e?.name === 'AbortError') throw e;
    console.warn('[outreach upload] identity prime failed; uploading as anonymous', e?.message || e);
  }
  const owner = token ? d.getClerkUserId() || 'anonymous' : 'anonymous';
  const path = d.buildObjectPath(file, owner);
  const bucket = d.resolveSupabaseBucket();

  await uploadWithProgress(`${base}/storage/v1/object/${bucket}/${path}`, file, {
    signal, onProgress, timeoutMs: uploadTimeoutMs(file.size), XHR: d.XHR,
    headers: {
      apikey: anon,
      Authorization: `Bearer ${token || anon}`,
      'x-upsert': 'false',
      'cache-control': 'max-age=3600',
      'Content-Type': file.type || 'application/octet-stream',
    },
  });
  return `${base}/storage/v1/object/public/${bucket}/${path}`;
}

async function loadDeps() {
  const [sb, svc] = await Promise.all([import('../supabase.js'), import('../uploadService.js')]);
  return {
    getSupabaseUrl: sb.getSupabaseUrl, getSupabaseAnonKey: sb.getSupabaseAnonKey,
    primeSupabaseIdentity: sb.primeSupabaseIdentity, getClerkUserId: sb.getClerkUserId,
    buildObjectPath: svc.buildObjectPath, resolveSupabaseBucket: svc.resolveSupabaseBucket,
  };
}
