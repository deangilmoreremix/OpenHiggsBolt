// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { createHandler, publicHost, classifyRequest } from '../../lib/mcpGateway.js';

const ok = (address, family = 4) => async () => [{ address, family }];
const who = { id: 'k1', userId: 'u1', keys: { muapi: 'm', openai: null } };

describe('upload URL guard resolves the host', () => {
  it('accepts a name that resolves to a public address', async () => {
    expect(await publicHost('https://cdn.example.com/a.png', ok('93.184.216.34'))).toBe(true);
  });
  it.each(['10.0.0.5', '127.0.0.1', '169.254.169.254', '100.64.0.1', '192.168.1.1', '172.20.0.1', '0.0.0.0'])('rejects a public-looking name that resolves to %s', async (ip) => {
    expect(await publicHost('https://cdn.example.com/a.png', ok(ip))).toBe(false);
  });
  it('rejects private IPv6 and IPv4-mapped answers', async () => {
    expect(await publicHost('https://cdn.example.com/a.png', ok('::1', 6))).toBe(false);
    expect(await publicHost('https://cdn.example.com/a.png', ok('::ffff:10.0.0.1', 6))).toBe(false);
    expect(await publicHost('https://cdn.example.com/a.png', ok('fd00::1', 6))).toBe(false);
  });
  it('rejects when any answer is private, when the lookup fails, and for non-https or literal private hosts', async () => {
    expect(await publicHost('https://cdn.example.com/a.png', async () => [{ address: '93.184.216.34', family: 4 }, { address: '10.0.0.1', family: 4 }])).toBe(false);
    expect(await publicHost('https://cdn.example.com/a.png', async () => { throw new Error('nx'); })).toBe(false);
    const boom = async () => { throw new Error('should not look up'); };
    expect(await publicHost('http://cdn.example.com/a.png', boom)).toBe(false);
    expect(await publicHost('https://u:p@cdn.example.com/a.png', boom)).toBe(false);
    expect(await publicHost('https://localhost/a.png', boom)).toBe(false);
    expect(await publicHost('https://[::ffff:10.0.0.1]/a.png', boom)).toBe(false);
  });
});

describe('production and governor', () => {
  it('ignores the local-development BYOK token in production, and honors it elsewhere', async () => {
    const event = { httpMethod: 'POST', path: '/api/mcp-gateway/studio/builders', headers: { authorization: 'Bearer ' + 'x'.repeat(30) }, body: '{}' };
    const studios = { builders: async () => ({ statusCode: 200, body: '{}' }) };
    const prod = createHandler({ studios, env: { CONTEXT: 'production', MCP_ALLOW_BYOK: '1' } });
    expect((await prod(event)).statusCode).toBe(401);
    const nodeProd = createHandler({ studios, env: { NODE_ENV: 'production', MCP_ALLOW_BYOK: '1' } });
    expect((await nodeProd(event)).statusCode).toBe(401);
    const dev = createHandler({ studios, env: { MCP_ALLOW_BYOK: '1' } });
    expect((await dev(event)).statusCode).toBe(200);
  });
  it('a governor that throws gives a branded 503 without the error text', async () => {
    const h = createHandler({ studios: { pages: async () => ({ statusCode: 200, body: '{}' }) }, env: {}, governor: { check: async () => { throw new Error('db down'); }, record: async () => {} } });
    const res = await h({ httpMethod: 'POST', path: '/api/mcp-gateway/studio/pages', headers: {}, body: JSON.stringify({ action: 'delete', id: 'p1', confirm: true }), mcpWho: who });
    expect(res.statusCode).toBe(503);
    expect(res.body).not.toMatch(/db down/);
  });
  it('polling has its own allowance, other routes the main one', async () => {
    const hits = [];
    const mk = (name) => ({ check: async () => { hits.push(name); return { ok: true }; } });
    const h = createHandler({ env: {}, limiter: mk('main'), pollLimiter: mk('poll') });
    await h({ httpMethod: 'GET', path: '/api/mcp-gateway/result/abc', headers: {}, mcpWho: who }).catch(() => {});
    await h({ httpMethod: 'GET', path: '/api/mcp-gateway/balance', headers: {}, mcpWho: who }).catch(() => {});
    expect(hits).toEqual(['poll', 'main']);
  });
  it('an unlisted Video Pages action needs confirm', () => {
    expect(classifyRequest('/studio/pages', 'POST', { action: 'brand_new_action' }).risk).toBe('destructive');
    expect(classifyRequest('/studio/pages', 'POST', { action: 'list' }).risk).toBe('read');
  });
});
