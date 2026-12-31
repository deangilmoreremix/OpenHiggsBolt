import { describe, expect, it, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/access/apiRequireEntitlement', () => ({
  requireApiEntitlement: async () => ({ allowed: true }),
  entitlementForbiddenResponse: () => new Response('{}', { status: 403 }),
}));
vi.mock('../app/api/v1/lib/auth', () => ({ getMuApiKeyFromRequest: async () => 'muapi-key' }));

import { GET, POST, DELETE, PATCH } from '../app/api/v1/[...slug]/route';

/**
 * Next 15 hands route handlers `params` as a Promise and logs "params should be awaited" when `.slug` is read straight off it.
 * This stand-in counts every synchronous read of `.slug`; awaiting it (the thenable) is the only legal way in.
 */
function nextParams(slug: string[]) {
  const spy = { syncReads: 0 };
  const params = {
    then(resolve: (v: { slug: string[] }) => void) { resolve({ slug }) },
    get slug() { spy.syncReads += 1; return slug },
  };
  return { ctx: { params: params as unknown as Promise<{ slug: string[] }> }, spy };
}

const ok = () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } });
const req = (method: string, p: string, body?: unknown) => new NextRequest(`http://x/api/v1/${p}`, { method, body: body ? JSON.stringify(body) : undefined, headers: { 'content-type': 'application/json' } });

beforeEach(() => { vi.stubGlobal('fetch', vi.fn(async () => ok())); });

describe('/api/v1/[...slug]: params is awaited (Next 15), never read synchronously', () => {
  it('GET', async () => {
    const { ctx, spy } = nextParams(['models', 'list']);
    expect((await GET(req('GET', 'models/list'), ctx)).status).toBe(200);
    expect(spy.syncReads).toBe(0);
    expect((fetch as any).mock.calls[0][0]).toBe('https://api.muapi.ai/api/v1/models/list');
  });
  it('POST', async () => {
    const { ctx, spy } = nextParams(['text-to-video']);
    expect((await POST(req('POST', 'text-to-video', { prompt: 'x' }), ctx)).status).toBe(200);
    expect(spy.syncReads).toBe(0);
    expect((fetch as any).mock.calls[0][0]).toBe('https://api.muapi.ai/api/v1/text-to-video');
  });
  it('DELETE and PATCH (account management)', async () => {
    for (const [fn, method] of [[DELETE, 'DELETE'], [PATCH, 'PATCH']] as const) {
      const { ctx, spy } = nextParams(['social', 'ext', 'accounts', '42']);
      expect((await fn(req(method, 'social/ext/accounts/42', { account_name: 'B' }), ctx)).status).toBe(200);
      expect(spy.syncReads).toBe(0);
    }
  });
});
