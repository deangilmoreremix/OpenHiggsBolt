import { randomUUID } from 'crypto';
import { currentUser } from '@clerk/nextjs/server';
import { getSupabaseAdmin } from './supabaseServer';

export interface SyncedUser {
  id: string;
  clerk_user_id: string;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  image_url: string | null;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  plan: string;
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 40) || 'workspace';
}

// Postgres unique_violation.
const UNIQUE_VIOLATION = '23505';

// A unique violation on the workspace slug (as opposed to any other unique constraint): the only conflict that is
// resolved by looking at the slug again. Anything else must surface, not be retried away.
const isSlugConflict = (e: { code?: string; message?: string; details?: string }) =>
  e.code === UNIQUE_VIOLATION && /slug/i.test(`${e.message ?? ''} ${e.details ?? ''}`);

export async function syncUserFromClerk(
  clerkUserId: string,
  email: string | null,
  firstName: string | null,
  lastName: string | null,
  imageUrl: string | null
): Promise<SyncedUser> {
  const supabase = getSupabaseAdmin();
  const fields = {
    email,
    first_name: firstName,
    last_name: lastName,
    image_url: imageUrl,
    updated_at: new Date().toISOString(),
  };

  const find = async (): Promise<SyncedUser | null> => {
    const { data, error } = await supabase.from('app_users').select().eq('clerk_user_id', clerkUserId).maybeSingle();
    if (error) throw error;
    return (data as SyncedUser | null) ?? null;
  };

  // app_users.id is a text primary key with no default. New rows use the Clerk user id (the same convention as
  // the key routes), and an existing row keeps whatever id it has: other tables point at it, so it is never rewritten.
  if (await find()) {
    const { data, error } = await supabase.from('app_users').update(fields).eq('clerk_user_id', clerkUserId).select().single();
    if (error) throw error;
    return data as SyncedUser;
  }

  const { data, error } = await supabase
    .from('app_users')
    .insert({ id: clerkUserId, clerk_user_id: clerkUserId, ...fields })
    .select()
    .single();
  if (error) {
    // A parallel request (the webhook and whoami race on first sign-in) created the row first: use it.
    if (error.code === UNIQUE_VIOLATION) {
      const existing = await find();
      if (existing) return existing;
    }
    throw error;
  }
  return data as SyncedUser;
}

export async function ensureUserAndWorkspace(): Promise<{
  user: SyncedUser;
  workspace: Workspace;
}> {
  const clerkUser = await currentUser();
  if (!clerkUser) {
    throw new Error('Not authenticated');
  }

  const email = clerkUser.emailAddresses?.[0]?.emailAddress ?? null;
  const firstName = clerkUser.firstName ?? null;
  const lastName = clerkUser.lastName ?? null;
  const imageUrl = clerkUser.imageUrl ?? null;

  const user = await syncUserFromClerk(
    clerkUser.id,
    email,
    firstName,
    lastName,
    imageUrl
  );

  const supabase = getSupabaseAdmin();
  const { data: membership } = await supabase
    .from('workspace_members')
    .select('workspace:workspaces(*)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();

  if (membership?.workspace) {
    const ws = membership.workspace;
    return {
      user,
      workspace: (Array.isArray(ws) ? ws[0] : ws) as unknown as Workspace,
    };
  }

  const baseName = firstName ? `${firstName}'s workspace` : 'My workspace';
  const baseSlug = slugify(baseName);
  let slugRaces = 0;

  // Make sure the owner is a member of `workspaceId`. A parallel request may have added them already.
  const ensureOwnerMembership = async (workspaceId: string) => {
    const { error } = await supabase.from('workspace_members').insert({
      id: `wm_${randomUUID()}`,
      workspace_id: workspaceId,
      user_id: user.id,
      role: 'owner',
    });
    if (error && error.code !== UNIQUE_VIOLATION) throw error;
  };

  // Slugs are unique across all users, and two requests can be provisioning at once, so the slug is the
  // arbiter: whoever inserts it first owns it. If the slug is already ours (a parallel request for this same
  // user, or a workspace left without a membership by an earlier crash) we adopt that workspace instead of
  // creating a second one; if it belongs to someone else we move on to the next suffix.
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const slug = attempt === 0 ? baseSlug : `${baseSlug}-${attempt}`;

    const { data: existing, error: lookupError } = await supabase
      .from('workspaces')
      .select()
      .eq('slug', slug)
      .maybeSingle();
    if (lookupError) throw lookupError;

    if (existing) {
      if (existing.owner_id !== user.id) continue;
      await ensureOwnerMembership(existing.id);
      return { user, workspace: existing as Workspace };
    }

    // workspaces.id, workspaces.tenant_id and workspace_members.id are required and have no database default, so
    // they are supplied here. A workspace is its own tenant, so it gets a fresh tenant id.
    const { data: workspace, error: wsError } = await supabase
      .from('workspaces')
      .insert({ id: `ws_${randomUUID()}`, tenant_id: randomUUID(), name: baseName, slug, owner_id: user.id, plan: 'free' })
      .select()
      .single();

    if (wsError) {
      // Someone took this slug between our lookup and the insert: look at the same slug again (now it exists).
      if (isSlugConflict(wsError)) {
        attempt -= 1;
        slugRaces += 1;
        if (slugRaces > 12) throw wsError;
        continue;
      }
      throw wsError;
    }

    // If this fails the workspace is left without a member. It is deliberately NOT deleted: a parallel request may
    // already have adopted it, and the next provisioning call finds it by slug and adds the membership itself.
    await ensureOwnerMembership(workspace.id);
    return { user, workspace: workspace as Workspace };
  }

  throw new Error('Could not find a free workspace slug');
}

export async function getCurrentWorkspace(): Promise<Workspace | null> {
  const clerkUser = await currentUser();
  if (!clerkUser) return null;

  const supabase = getSupabaseAdmin();
  const { data: user } = await supabase
    .from('app_users')
    .select('id')
    .eq('clerk_user_id', clerkUser.id)
    .maybeSingle();

  if (!user) return null;

  const { data: membership } = await supabase
    .from('workspace_members')
    .select('workspace:workspaces(*)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();

  if (!membership?.workspace) return null;
  const ws = membership.workspace;
  return (Array.isArray(ws) ? ws[0] : ws) as unknown as Workspace;
}
