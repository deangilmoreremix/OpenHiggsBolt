import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getSupabaseAdmin } from '../../../../src/lib/supabaseServer';
import { apiError } from '@/lib/apiError';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Sets or removes the thumbnail on one result in the signed-in account's Library. The browser sends a small JPEG
// (it resizes first); it is stored next to the account's other files. Every query is scoped to the Clerk user id.
const TABLE = 'smartvideo_generations';
const BUCKET = 'uploads';
const MAX_IMAGE_BYTES = 1_500_000;
const PREFIX = 'data:image/jpeg;base64,';

export async function POST(request: Request) {
  let userId: string | null = null;
  try { userId = (await auth()).userId || null; } catch { /* signed out */ }
  if (!userId) return apiError('unauthenticated', 'Sign in to add a thumbnail', 401);

  let body: any;
  try { body = await request.json(); } catch { return apiError('bad_request', 'Invalid JSON', 400); }
  const url = typeof body?.url === 'string' && body.url.startsWith('https://') ? body.url : null;
  const image = body?.image;
  if (!url || (image !== null && typeof image !== 'string')) return apiError('bad_request', 'A url and an image are required', 400);

  let bytes: Buffer | null = null;
  if (image !== null) {
    if (!image.startsWith(PREFIX) || image.length > PREFIX.length + Math.ceil(MAX_IMAGE_BYTES / 3) * 4) {
      return apiError('bad_request', 'The thumbnail must be a JPEG under 1.5 MB', 400);
    }
    bytes = Buffer.from(image.slice(PREFIX.length), 'base64');
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
      return apiError('bad_request', 'The thumbnail must be a JPEG under 1.5 MB', 400);
    }
  }

  try {
    const admin = getSupabaseAdmin();
    const owned = await admin.from(TABLE).select('id').eq('clerk_user_id', userId).eq('url', url).maybeSingle();
    if (owned.error) return apiError('db_error', 'Could not save the thumbnail', 500);
    if (!owned.data) return apiError('not_found', 'This video is not in your library', 404);

    let thumbnailUrl: string | null = null;
    if (bytes) {
      const path = `go/${userId}/thumb-${randomUUID()}.jpg`;
      const { error } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
      if (error) return apiError('storage_error', 'Could not save the thumbnail', 500);
      thumbnailUrl = admin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    }
    // A failed reply does not prove the write failed: it can still land later. So the new picture is always kept,
    // because an unused file is harmless and a row pointing at a deleted one shows a broken thumbnail.
    const { error } = await admin.from(TABLE).update({ thumbnail_url: thumbnailUrl }).eq('clerk_user_id', userId).eq('url', url);
    if (error) return apiError('db_error', 'Could not save the thumbnail', 500);
    return NextResponse.json({ thumbnail_url: thumbnailUrl });
  } catch {
    return apiError('unavailable', 'Your library is not available right now', 503);
  }
}
