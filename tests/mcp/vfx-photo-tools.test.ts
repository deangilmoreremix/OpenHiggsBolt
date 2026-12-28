// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { classifyRequest } from '../../lib/mcpGateway.js';
import { studios, builders } from '../../lib/mcpStudios';
import { customTools } from '../../mcp/tools.js';
import { ALL_EFFECTS } from '../../src/apps/vfx-studio/effectCatalog';
import { PHOTO_STUDIO_CATEGORIES, PHOTO_STUDIO_STYLES, stylesForCategory } from '../../src/lib/photoStudioStyles';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn(async () => ({ userId: 'u1' })), currentUser: vi.fn() }));
vi.mock('@/access/resolveAccess', () => ({ resolveSmartVideoAccessForUser: vi.fn(async () => ({ entitlements: ['smartvideo_go'], hasAccess: true, allowed: true })) }));
vi.mock('@/access/apiRequireEntitlement', () => ({ requireApiEntitlement: vi.fn(async () => ({ allowed: true })), entitlementForbiddenResponse: vi.fn() }));

const parse = (r: { statusCode: number; body: string }) => ({ status: r.statusCode, json: JSON.parse(r.body) });

describe('free option lists', () => {
  it('lists every VFX effect the studio offers, by category', async () => {
    const r = parse(await builders({ action: 'vfx_effects' }));
    const names = r.json.categories.flatMap((c: { effects: string[] }) => c.effects);
    expect(r.status).toBe(200);
    expect(names.sort()).toEqual(ALL_EFFECTS.map((e) => e.name).sort());
    expect(r.json.count).toBe(ALL_EFFECTS.length);
    expect(r.json.categories.map((c: { id: string }) => c.id)).toEqual(['ai-effects', 'motion-controls', 'vfx']);
  });
  it('lists the Photo Studio styles the page shows', async () => {
    const r = parse(await builders({ action: 'photo_styles' }));
    expect(r.json.categories.map((c: { category: string }) => c.category)).toEqual([...PHOTO_STUDIO_CATEGORIES]);
    for (const c of r.json.categories) expect(c.styles).toEqual(PHOTO_STUDIO_STYLES[c.category as keyof typeof PHOTO_STUDIO_STYLES]);
    expect(PHOTO_STUDIO_CATEGORIES.flatMap((c) => stylesForCategory(c))).toHaveLength(30);
    expect(stylesForCategory('Something else')).toEqual(PHOTO_STUDIO_STYLES['Health & Wellness']);
  });
});

describe('vfx studio', () => {
  it('is registered, and classified by method (generate and cancel write, status read)', () => {
    expect(typeof studios.vfx).toBe('function');
    expect(classifyRequest('/studio/vfx', 'POST', { route: 'status', method: 'GET' }).risk).toBe('read');
    expect(classifyRequest('/studio/vfx', 'POST', { route: 'generate', method: 'POST' }).risk).toBe('write');
  });
  it('rejects an unknown route and a wrong method without reaching the app', async () => {
    expect(parse(await studios.vfx({ route: 'admin', method: 'POST' }, { userId: 'u1', keys: { muapi: 'k' } })).status).toBe(404);
    expect(parse(await studios.vfx({ route: 'generate', method: 'GET' }, { userId: 'u1', keys: { muapi: 'k' } })).status).toBe(405);
  });
  it('rejects an effect the studio does not offer before any upstream call', async () => {
    const spy = vi.fn(); vi.stubGlobal('fetch', spy);
    const r = parse(await studios.vfx({ route: 'generate', method: 'POST', body: { image_url: 'https://x.example/a.png', effect: 'Not A Real Effect' } }, { userId: 'u1', keys: { muapi: 'k' } }));
    vi.unstubAllGlobals();
    expect(r.status).toBe(400); expect(spy).not.toHaveBeenCalled();
  });
});

describe('tools', () => {
  it('exposes the new tools with schemas', () => {
    const names = customTools.map((t: { name: string }) => t.name);
    for (const n of ['vfx_effects_list', 'vfx_generate', 'vfx_status', 'vfx_cancel', 'photo_studio_styles']) expect(names).toContain(n);
  });
});
