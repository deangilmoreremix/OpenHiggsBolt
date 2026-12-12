import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '../../../src/lib/supabaseServer';
import { apiError } from '@/lib/apiError';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// "Videos and images you already made", kept per signed-in account in public.smartvideo_generations
// (supabase/migrations/20261201120000_smartvideo_generations.sql). The SPA never talks to Supabase directly, so the
// browser calls this route; every query is scoped to the verified Clerk user id here (the service client bypasses
// RLS, so the explicit clerk_user_id filter is what keeps each account to its own rows).

const TABLE = 'smartvideo_generations';
const TYPES = new Set(['image', 'video', 'audio']);
const MAX_BATCH = 100;
const MAX_LIST = 300;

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
  const rows = entries.map((e) => toRow(e, userId)).filter(Boolean);
  if (!rows.length) return NextResponse.json({ saved: 0 });
  try {
    const { error } = await getSupabaseAdmin()
      .from(TABLE)
      .upsert(rows as any[], { onConflict: 'clerk_user_id,url', ignoreDuplicates: true });
    if (error) return apiError('db_error', 'Could not save to your library', 500);
    return NextResponse.json({ saved: rows.length });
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
