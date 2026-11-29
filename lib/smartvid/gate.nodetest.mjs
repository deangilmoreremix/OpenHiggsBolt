import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { isAllowed, isPublicAsset, handleSmartvid, userKey } from './gate.mjs';

describe('allowlist', () => {
  it('lets any signed-in user in only with SMARTVID_PER_USER=1 (private libraries), never signed-out', () => {
    assert.equal(isAllowed({ id: 'u1' }, { NODE_ENV: 'production' }), false);
    assert.equal(isAllowed({ id: 'u1' }, { SMARTVID_PER_USER: '1' }), true);
    assert.equal(isAllowed(undefined, { SMARTVID_PER_USER: '1' }), false);
  });
  it('matches id or email case-insensitively', () => {
    const env = { NODE_ENV: 'production', SMARTVID_ALLOWED_USERS: 'user_1, Admin@X.com' };
    assert.equal(isAllowed({ id: 'USER_1' }, env), true);
    assert.equal(isAllowed({ id: 'z', emails: ['admin@x.com'] }, env), true);
    assert.equal(isAllowed({ id: 'o', emails: ['o@x.com'] }, env), false);
  });
});

describe('public assets', () => {
  it('only exposes built static files', () => {
    assert.equal(isPublicAsset('GET', '/vidbee/assets/index-abc.js'), true);
    assert.equal(isPublicAsset('GET', '/vidbee/app-icon.png'), true);
    assert.equal(isPublicAsset('GET', '/vidbee/web-shim.js'), true);
    assert.equal(isPublicAsset('GET', '/vidbee/media'), false);
    assert.equal(isPublicAsset('GET', '/vidbee/ipc/events'), false);
    assert.equal(isPublicAsset('POST', '/vidbee/assets/x.js'), false);
    assert.equal(isPublicAsset('GET', '/vidbee/rpc/downloads/list'), false);
    assert.equal(isPublicAsset('GET', '/vidbee/assets/../files'), false);
    assert.equal(isPublicAsset('GET', '/vidbee/files'), false);
  });
});

describe('proxy', () => {
  let srv, target; const seen = [];
  before(async () => {
    srv = http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { seen.push({ url: q.url, cookie: q.headers.cookie, auth: q.headers.authorization, gate: q.headers['x-smartvid-gate'], user: q.headers['x-smartvid-user'], body: b }); r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ ok: true })); }); }).listen(0);
    await new Promise((r) => srv.once('listening', r)); target = `http://127.0.0.1:${srv.address().port}`;
  });
  after(() => srv.close());
  const req = (path, init = {}) => new Request(`http://app.test${path}`, init);

  it('answers 401 to anonymous visitors and serves any signed-in user when no allowlist is set', async () => {
    delete process.env.SMARTVID_ALLOWED_USERS; process.env.SMARTVID_PER_USER = '1'; process.env.SMARTVID_GATE_TOKEN = 'tok';
    try {
      assert.equal((await handleSmartvid(req('/vidbee/rpc/x', { method: 'POST', body: '{}' }), { target })).status, 401);
      assert.equal((await handleSmartvid(req('/vidbee/rpc/x', { method: 'POST', body: '{}', headers: { 'x-smartvid-user': 'f'.repeat(32) } }), { user: { id: 'anyone' }, target })).status, 200);
      const sent = seen.at(-1);
      assert.match(sent.user, /^[0-9a-f]{32}$/);
      assert.equal(sent.user, userKey('anyone'));
      assert.notEqual(sent.user, 'f'.repeat(32));
    } finally { delete process.env.SMARTVID_PER_USER; delete process.env.SMARTVID_GATE_TOKEN; }
  });

  it('rejects anonymous and non-allowlisted users, without touching upstream', async () => {
    const n = seen.length;
    process.env.NODE_ENV = 'production'; process.env.SMARTVID_ALLOWED_USERS = 'boss';
    assert.equal((await handleSmartvid(req('/vidbee/rpc/x', { method: 'POST', body: '{}' }), { target })).status, 401);
    assert.equal((await handleSmartvid(req('/vidbee/files?path=/etc/passwd'), { user: { id: 'someone' }, target })).status, 403);
    assert.equal(seen.length, n);
  });
  it('forwards allowed requests, bodies and query, but strips credentials', async () => {
    process.env.SMARTVID_ALLOWED_USERS = 'boss';
    const res = await handleSmartvid(req('/vidbee/rpc/downloads/list?a=1', { method: 'POST', body: '{"x":1}', headers: { cookie: '__session=secret', authorization: 'Bearer t', 'content-type': 'application/json' } }), { user: { id: 'boss' }, target });
    assert.equal(res.status, 200);
    const s = seen.at(-1);
    assert.equal(s.url, '/vidbee/rpc/downloads/list?a=1'); assert.equal(s.body, '{"x":1}'); assert.equal(s.cookie, undefined); assert.equal(s.auth, undefined);
  });
  it('serves the root without upstream\'s trailing-slash redirect (Next.js strips slashes)', async () => {
    process.env.SMARTVID_ALLOWED_USERS = 'boss';
    await handleSmartvid(req('/vidbee'), { user: { id: 'boss' }, target });
    assert.equal(seen.at(-1).url, '/vidbee/');
  });
  it('sends the shared secret upstream and drops one supplied by the visitor', async () => {
    process.env.SMARTVID_ALLOWED_USERS = 'boss'; process.env.SMARTVID_GATE_TOKEN = 'gate-secret-xyz';
    try {
      await handleSmartvid(req('/vidbee/rpc/x', { method: 'POST', body: '{}', headers: { 'x-smartvid-gate': 'attacker' } }), { user: { id: 'boss' }, target });
      assert.equal(seen.at(-1).gate, 'gate-secret-xyz');
    } finally { delete process.env.SMARTVID_GATE_TOKEN; }
    await handleSmartvid(req('/vidbee/rpc/x', { method: 'POST', body: '{}', headers: { 'x-smartvid-gate': 'attacker' } }), { user: { id: 'boss' }, target });
    assert.equal(seen.at(-1).gate, undefined);
  });
  it('refuses to guess the upstream address in production', async () => {
    const before = process.env.NODE_ENV; process.env.NODE_ENV = 'production'; delete process.env.SMARTVID_WEB_URL;
    try { assert.equal((await handleSmartvid(req('/vidbee/assets/a.js'), {})).status, 503); } finally { process.env.NODE_ENV = before; }
  });
  it('gives up on an upstream that never answers (502) instead of hanging', async () => {
    const silent = http.createServer(() => {}).listen(0);
    await new Promise((r) => silent.once('listening', r));
    process.env.SMARTVID_UPSTREAM_TIMEOUT_MS = '200';
    try {
      const started = Date.now();
      const res = await handleSmartvid(req('/smartvid/assets/a.js'.replace('/smartvid','/vidbee')), { target: `http://127.0.0.1:${silent.address().port}` });
      assert.equal(res.status, 502);
      assert.ok(Date.now() - started < 5000);
    } finally { delete process.env.SMARTVID_UPSTREAM_TIMEOUT_MS; silent.closeAllConnections?.(); silent.close(); }
  });
  it('serves public assets without login and reports a down service as 502', async () => {
    assert.equal((await handleSmartvid(req('/vidbee/assets/a.js'), { target })).status, 200);
    assert.equal((await handleSmartvid(req('/vidbee/assets/a.js'), { target: 'http://127.0.0.1:1' })).status, 502);
  });
});
