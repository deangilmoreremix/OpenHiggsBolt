import { describe, it, expect, vi, afterEach } from 'vitest';
import { GET } from '../app/api/thumbnail/route.js';

afterEach(() => vi.unstubAllGlobals());

describe('thumbnail proxy', () => {
  it('closes the upstream download when it refuses the type', async () => {
    const cancel = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, headers: new Headers({ 'content-type': 'image/svg+xml' }), body: { cancel } }));
    const res = await GET({ url: 'https://app.test/api/thumbnail?url=' + encodeURIComponent('https://cdn.muapi.ai/a.svg') } as never);
    expect(res.status).toBe(502);
    expect(cancel).toHaveBeenCalled();
  });
});
