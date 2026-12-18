import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '../../../src/lib/supabaseServer';
import { randomUUID } from 'node:crypto';
import { apiError } from '@/lib/apiError';
import { fetchWithValidatedRedirects } from '@/server/downloadImage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

// "Videos and images you already made", kept per signed-in account in public.smartvideo_generations
// (supabase/migrations/20261201120000_smartvideo_generations.sql). The SPA never talks to Supabase directly, so the
// browser calls this route; every query is scoped to the verified Clerk user id here (the service client bypasses
// RLS, so the explicit clerk_user_id filter is what keeps each account to its own rows).

const TABLE = 'smartvideo_generations';
const TYPES = new Set(['image', 'video', 'audio']);
const MAX_BATCH = 100;
const MAX_LIST = 300;

// Provider links (MuAPI) are temporary, so each result is also copied into storage we own: the public `uploads` bucket,
// under go/<clerk user id>/<uuid>.<ext>. The bucket allows 100 MB per file and these types. A copy that fails (too big,
// slow, unsupported type, blocked address) keeps the provider link, so saving to the Library never fails because of it.
const BUCKET = 'uploads';
const MAX_COPY_BYTES = 100 * 1024 * 1024;
const COPY_TIMEOUT_MS = 25_000;
const COPY_BUDGET_MS = 45_000;
const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
  'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/flac': 'flac', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a',
};

/** Copies a provider result into our storage. Returns the permanent public URL, or null to keep the provider link. */
async function copyToStorage(admin: ReturnType<typeof getSupabaseAdmin>, userId: string, sourceUrl: string): Promise<string | null> {
  try {
    const { response } = await fetchWithValidatedRedirects(sourceUrl, MAX_COPY_BYTES, COPY_TIMEOUT_MS);
    const mime = String(response.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const ext = EXT_BY_MIME[mime];
    if (!ext) return null;
    const body = Buffer.from(response.data);
    if (!body.length || body.length > MAX_COPY_BYTES) return null;
    const path = `go/${userId}/${randomUUID()}.${ext}`;
    const { error } = await admin.storage.from(BUCKET).upload(path, body, { contentType: mime, upsert: false });
    if (error) return null;
    return admin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl || null;
  } catch {
    return null;
  }
}

const cut = (v: unknown, n: number) => String(v ?? '').replaceAll('\u0000', '').slice(0, n);

function httpsUrl(u: unknown): string | null {
  if (typeof u !== 'string' || !/^https:\/\//i.test(u)) return null;
  const url = `https://${u.slice(8)}`;
  return url.length <= 2048 ? url : null;
}

function toRow(entry: any, userId: string) {
  const url = httpsUrl(entry?.url);
  if (!url) return null;
  let parameters: Record<string, unknown> =
    entry.parameters && typeof entry.parameters === 'object' && !Array.isArray(entry.parameters) ? entry.parameters : {};
  if (entry.id != null) parameters = { ...parameters, local_id: cut(entry.id, 200) };
  try {
    if (new TextEncoder().encode(JSON.stringify(parameters).replaceAll('\\u0000', '')).length > 48000) parameters = {};
    else parameters = JSON.parse(JSON.stringify(parameters).replaceAll('\\u0000', ''));
  } catch {
    parameters = {};
  }
  const when = entry.timestamp && !Number.isNaN(Date.parse(entry.timestamp)) ? new Date(entry.timestamp) : new Date();
  return {
    clerk_user_id: userId,
    studio: cut(entry.studio || 'image', 40),
    type: TYPES.has(entry.type) ? entry.type : 'image',
    url,
    thumbnail_url: httpsUrl(entry.thumbnail_url),
    prompt: cut(entry.prompt, 4000),
    model: cut(entry.model, 200),
    parameters,
    created_at: when.toISOString(),
  };
}

async function currentUser(): Promise<string | null> {
  try {
    const { userId } = await auth();
    return userId || null;
  } catch {
    return null;
  }
}

export async function GET() {
  const userId = await currentUser();
  if (!userId) return apiError('unauthenticated', 'Sign in to see your library', 401);
  try {
    const { data, error } = await getSupabaseAdmin()
      .from(TABLE)
      .select('id, studio, type, url, thumbnail_url, prompt, model, parameters, created_at')
      .eq('clerk_user_id', userId)
      .order('created_at', { ascending: false })
      .limit(MAX_LIST);
    if (error) return apiError('db_error', 'Could not load your library', 500);
    return NextResponse.json({ items: data ?? [] });
  } catch {
    return apiError('unavailable', 'Your library is not available right now', 503);
  }
}

export async function POST(request: Request) {
  const userId = await currentUser();
  if (!userId) return apiError('unauthenticated', 'Sign in to save to your library', 401);
  let body: any;
  try {
    body = await request.json();
  } catch {
    return apiError('bad_request', 'Invalid JSON', 400);
  }
  const entries: any[] = Array.isArray(body?.items) ? body.items.slice(0, MAX_BATCH) : body?.item ? [body.item] : [];
  const rows = entries.map((e) => toRow(e, userId)).filter(Boolean) as NonNullable<ReturnType<typeof toRow>>[];
  if (!rows.length) return NextResponse.json({ saved: 0 });
  try {
    const admin = getSupabaseAdmin();
    // Results already saved (by provider link or by the copy of it) are not copied again.
    const urls = rows.map((r) => r.url);
    const { data: known } = await admin.from(TABLE).select('url, parameters').eq('clerk_user_id', userId)
      .or(`url.in.(${urls.map((u) => `"${u}"`).join(',')}),parameters->>source_url.in.(${urls.map((u) => `"${u}"`).join(',')})`);
    const seen = new Set((known ?? []).flatMap((k: any) => [k.url, k.parameters?.source_url]).filter(Boolean));
    const fresh = rows.filter((r) => !seen.has(r.url));
    const started = Date.now();
    let copied = 0;
    for (const row of fresh) {
      if (Date.now() - started > COPY_BUDGET_MS) break;
      const durable = await copyToStorage(admin, userId, row.url);
      if (durable) {
        row.parameters = { ...row.parameters, source_url: row.url, stored: true };
        row.url = durable;
        copied += 1;
      }
    }
    if (!fresh.length) return NextResponse.json({ saved: 0 });
    const { error } = await admin
      .from(TABLE)
      .upsert(fresh as any[], { onConflict: 'clerk_user_id,url', ignoreDuplicates: true });
    if (error) return apiError('db_error', 'Could not save to your library', 500);
    return NextResponse.json({ saved: fresh.length, stored: copied });
  } catch {
    return apiError('unavailable', 'Your library is not available right now', 503);
  }
}

export async function DELETE(request: Request) {
  const userId = await currentUser();
  if (!userId) return apiError('unauthenticated', 'Sign in to edit your library', 401);
  const url = httpsUrl(new URL(request.url).searchParams.get('url'));
  if (!url) return apiError('bad_request', 'A url is required', 400);
  try {
    const { error } = await getSupabaseAdmin().from(TABLE).delete().eq('clerk_user_id', userId).eq('url', url);
    if (error) return apiError('db_error', 'Could not remove it', 500);
    return NextResponse.json({ deleted: true });
  } catch {
    return apiError('unavailable', 'Your library is not available right now', 503);
  }
}
