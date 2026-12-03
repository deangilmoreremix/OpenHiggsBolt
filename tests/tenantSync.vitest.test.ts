import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * A tiny in-memory stand-in for Supabase that enforces the same NOT NULL columns without defaults as the
 * production tables (app_users.id, workspaces.id/name/slug/tenant_id, workspace_members.id), so a payload
 * the real database would reject fails here too.
 */
const REQUIRED: Record<string, string[]> = {
  app_users: ['id', 'clerk_user_id'],
  workspaces: ['id', 'name', 'slug', 'tenant_id'],
  workspace_members: ['id', 'workspace_id', 'user_id', 'role'],
}
const UNIQUE: Record<string, string[]> = { app_users: ['id', 'clerk_user_id'], workspaces: ['id', 'slug'], workspace_members: ['id'] }
// composite unique indexes, e.g. workspace_members_unique (workspace_id, user_id)
const UNIQUE_TOGETHER: Record<string, string[][]> = { workspace_members: [['workspace_id', 'user_id']] }

let tables: Record<string, any[]>
let injectWorkspaceInsertError: { message: string; code: string } | null = null
let workspaceInsertAttempts = 0
const dbError = (message: string, code = '23502') => ({ message, code })

function makeFake() {
  return {
    from(table: string) {
      let op: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select'
      let payload: any
      let conflict = ''
      const filters: [string, unknown][] = []
      let cols = '*'
      const rows = () => tables[table].filter((r) => filters.every(([k, v]) => r[k] === v))
      const run = (): { data: any; error: any } => {
        if (op === 'upsert') {
          const hit = tables[table].find((r) => r[conflict] === payload[conflict])
          if (hit) { Object.assign(hit, payload); return { data: [hit], error: null } }
          op = 'insert'
        }
        if (op === 'insert') {
          if (table === 'workspaces') {
            workspaceInsertAttempts += 1
            if (injectWorkspaceInsertError) { const e = injectWorkspaceInsertError; injectWorkspaceInsertError = null; return { data: null, error: e } }
          }
          const row = { ...payload }
          for (const c of REQUIRED[table] || []) if (row[c] == null) return { data: null, error: dbError(`null value in column "${c}" of relation "${table}" violates not-null constraint`) }
          for (const c of UNIQUE[table] || []) if (tables[table].some((r) => r[c] === row[c])) return { data: null, error: dbError(`duplicate key value violates unique constraint on ${c}`, '23505') }
          for (const cols of UNIQUE_TOGETHER[table] || []) if (tables[table].some((r) => cols.every((c) => r[c] === row[c]))) return { data: null, error: dbError(`duplicate key value violates unique constraint on (${cols.join(',')})`, '23505') }
          tables[table].push(row)
          return { data: [row], error: null }
        }
        if (op === 'update') { const hit = rows(); hit.forEach((r) => Object.assign(r, payload)); return { data: hit, error: null } }
        if (op === 'delete') { const keep = tables[table].filter((r) => !filters.every(([k, v]) => r[k] === v)); tables[table] = keep; return { data: null, error: null } }
        let data = rows()
        if (table === 'workspace_members' && cols.includes('workspace:workspaces')) data = data.map((m) => ({ ...m, workspace: tables.workspaces.find((w) => w.id === m.workspace_id) ?? null }))
        return { data, error: null }
      }
      const q: any = {
        select: (c = '*') => { cols = c; return q },
        insert: (p: any) => { op = 'insert'; payload = p; return q },
        upsert: (p: any, o: { onConflict: string }) => { op = 'upsert'; payload = p; conflict = o.onConflict; return q },
        update: (p: any) => { op = 'update'; payload = p; return q },
        delete: () => { op = 'delete'; return q },
        eq: (k: string, v: unknown) => { filters.push([k, v]); return q },
        limit: () => q,
        maybeSingle: () => { const r = run(); return Promise.resolve({ data: r.error ? null : r.data[0] ?? null, error: r.error }) },
        single: () => { const r = run(); return Promise.resolve({ data: r.error ? null : r.data[0] ?? null, error: r.error ?? (r.data?.[0] ? null : dbError('no rows', 'PGRST116')) }) },
        then: (res: (v: any) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(run()).then(res, rej),
      }
      return q
    },
  }
}

let clerkUser: any = { id: 'user_abc', emailAddresses: [{ emailAddress: 'a@example.com' }], firstName: 'Ann', lastName: 'Lee', imageUrl: null as string | null }
vi.mock('@clerk/nextjs/server', () => ({ currentUser: async () => clerkUser }))
const ANN = { id: 'user_abc', emailAddresses: [{ emailAddress: 'a@example.com' }], firstName: 'Ann', lastName: 'Lee', imageUrl: null as string | null }
const ANN2 = { id: 'user_def', emailAddresses: [{ emailAddress: 'b@example.com' }], firstName: 'Ann', lastName: 'Fox', imageUrl: null as string | null }
vi.mock('@/src/lib/supabaseServer', () => ({ getSupabaseAdmin: () => makeFake() }))
vi.mock('../src/lib/supabaseServer', () => ({ getSupabaseAdmin: () => makeFake() }))

import { ensureUserAndWorkspace, getCurrentWorkspace, syncUserFromClerk } from '../src/lib/tenantSync'

beforeEach(() => { tables = { app_users: [], workspaces: [], workspace_members: [] }; clerkUser = ANN; injectWorkspaceInsertError = null; workspaceInsertAttempts = 0 })

describe('syncUserFromClerk', () => {
  it('creates the user with id = Clerk user id (the convention the other routes use)', async () => {
    const u = await syncUserFromClerk('user_abc', 'a@example.com', 'Ann', 'Lee', null)
    expect(u.id).toBe('user_abc')
    expect(tables.app_users).toHaveLength(1)
  })

  it('updates in place and never rewrites an existing row id', async () => {
    tables.app_users.push({ id: 'b1a2c3d4-0000-4000-8000-000000000000', clerk_user_id: 'user_abc', email: 'old@example.com', muapi_key: 'enc' })
    const u = await syncUserFromClerk('user_abc', 'new@example.com', 'Ann', null, null)
    expect(tables.app_users).toHaveLength(1)
    expect(tables.app_users[0].id).toBe('b1a2c3d4-0000-4000-8000-000000000000')
    expect(tables.app_users[0].email).toBe('new@example.com')
    expect(tables.app_users[0].muapi_key).toBe('enc') // unrelated columns are untouched
    expect(u.id).toBe('b1a2c3d4-0000-4000-8000-000000000000')
  })
})

describe('ensureUserAndWorkspace', () => {
  it('creates the user, a workspace with every required column, and an owner membership', async () => {
    const { user, workspace } = await ensureUserAndWorkspace()
    expect(user.id).toBe('user_abc')
    expect(workspace).toMatchObject({ name: "Ann's workspace", slug: 'ann-s-workspace', owner_id: 'user_abc', plan: 'free' })
    expect(workspace.id).toBeTruthy()
    expect(tables.workspaces[0].tenant_id).toBeTruthy()
    expect(tables.workspace_members).toHaveLength(1)
    expect(tables.workspace_members[0]).toMatchObject({ workspace_id: workspace.id, user_id: 'user_abc', role: 'owner' })
    expect(tables.workspace_members[0].id).toBeTruthy()
  })

  it('is idempotent: a second call returns the same workspace and creates nothing', async () => {
    const first = await ensureUserAndWorkspace()
    const second = await ensureUserAndWorkspace()
    expect(second.workspace.id).toBe(first.workspace.id)
    expect(tables.workspaces).toHaveLength(1)
    expect(tables.workspace_members).toHaveLength(1)
  })

  it('picks the next free slug when the name is taken', async () => {
    tables.workspaces.push({ id: 'ws_other', name: 'x', slug: 'ann-s-workspace', owner_id: 'someone_else', tenant_id: 't' })
    const { workspace } = await ensureUserAndWorkspace()
    expect(workspace.slug).toBe('ann-s-workspace-1')
  })

  it('repairs a workspace whose membership failed on the next call, without creating a second one', async () => {
    const real = REQUIRED.workspace_members
    REQUIRED.workspace_members = [...real, 'never_set']
    try {
      await expect(ensureUserAndWorkspace()).rejects.toBeTruthy()
    } finally {
      REQUIRED.workspace_members = real
    }
    expect(tables.workspaces).toHaveLength(1) // not deleted: a parallel request may already be using it
    const { workspace } = await ensureUserAndWorkspace()
    expect(workspace.id).toBe(tables.workspaces[0].id)
    expect(tables.workspaces).toHaveLength(1)
    expect(tables.workspace_members).toHaveLength(1)
  })

  it('overlapping first sign-ins of the same user create exactly one workspace and one membership', async () => {
    const [a, b, c] = await Promise.all([ensureUserAndWorkspace(), ensureUserAndWorkspace(), ensureUserAndWorkspace()])
    expect(tables.workspaces).toHaveLength(1)
    expect(tables.workspace_members).toHaveLength(1)
    expect(new Set([a.workspace.id, b.workspace.id, c.workspace.id]).size).toBe(1)
  })

  it('two different users with the same first name each get their own workspace and slug', async () => {
    clerkUser = ANN
    const p1 = ensureUserAndWorkspace()
    clerkUser = ANN2
    const p2 = ensureUserAndWorkspace()
    const [a, b] = await Promise.all([p1, p2])
    expect(a.workspace.id).not.toBe(b.workspace.id)
    expect(new Set([a.workspace.slug, b.workspace.slug]).size).toBe(2)
    expect(tables.workspaces).toHaveLength(2)
    expect(tables.workspace_members).toHaveLength(2)
    expect(tables.workspace_members.find((m) => m.user_id === 'user_abc')!.workspace_id).toBe(a.workspace.id)
    expect(tables.workspace_members.find((m) => m.user_id === 'user_def')!.workspace_id).toBe(b.workspace.id)
  })

  it('adopts a workspace this user owns that has no membership yet (parallel request or earlier crash)', async () => {
    tables.workspaces.push({ id: 'ws_mine', name: "Ann's workspace", slug: 'ann-s-workspace', owner_id: 'user_abc', tenant_id: 't', plan: 'free' })
    const { workspace } = await ensureUserAndWorkspace()
    expect(workspace.id).toBe('ws_mine')
    expect(tables.workspaces).toHaveLength(1)
    expect(tables.workspace_members).toHaveLength(1)
    expect(tables.workspace_members[0]).toMatchObject({ workspace_id: 'ws_mine', user_id: 'user_abc', role: 'owner' })
  })

  it('surfaces a unique violation that is not about the slug instead of retrying it away', async () => {
    injectWorkspaceInsertError = { code: '23505', message: 'duplicate key value violates unique constraint "workspaces_pkey"' }
    await expect(ensureUserAndWorkspace()).rejects.toMatchObject({ code: '23505' })
    expect(workspaceInsertAttempts).toBe(1)
    expect(tables.workspaces).toHaveLength(0)
  })

  it('retries a slug conflict that happens at insert time and then succeeds', async () => {
    injectWorkspaceInsertError = { code: '23505', message: 'duplicate key value violates unique constraint "workspaces_slug_unique"' }
    const { workspace } = await ensureUserAndWorkspace()
    expect(workspaceInsertAttempts).toBe(2)
    expect(tables.workspaces).toHaveLength(1)
    expect(workspace.slug).toBe('ann-s-workspace')
  })

  it('getCurrentWorkspace finds the workspace afterwards', async () => {
    const { workspace } = await ensureUserAndWorkspace()
    expect((await getCurrentWorkspace())?.id).toBe(workspace.id)
  })
})
