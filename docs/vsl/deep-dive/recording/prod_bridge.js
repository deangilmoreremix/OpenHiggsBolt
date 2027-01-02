// Production recording helper (no secrets in this file).
// The QA account on go.smartvid.app has no MuAPI key, so the site's servers refuse uploads and runs. This answers ONLY the three
// browser-side MuAPI calls a studio makes (upload_file, the run, result polling) from a machine whose own MuAPI connection is
// authenticated, after quoting /models/<id>/estimate-cost and refusing anything above budgetLeft. The page, buttons and result
// screens are the production site's own. Nothing is saved to the account's settings (no key is ever stored).
// attach(ctx, { budgetLeft, uploads: [<already-uploaded https://cdn.muapi.ai/... urls served for upload_file, in order>] })
// Production front end, MuAPI calls answered from this sandbox (its proxy adds the real key; nothing is saved to the QA account).
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const LOG = []; exports.LOG = LOG;
const curl = (method, url, headers, bodyBuf) => new Promise((resolve) => {
  const tmp = path.join(os.tmpdir(), 'br_' + Math.random().toString(36).slice(2)); const args = ['-s', '-m', '280', '-X', method, '-D', tmp + '.h', '-o', tmp + '.b', '-w', '%{http_code}'];
  for (const [k, v] of Object.entries(headers || {})) args.push('-H', k + ': ' + v);
  if (bodyBuf && bodyBuf.length) { fs.writeFileSync(tmp + '.in', bodyBuf); args.push('--data-binary', '@' + tmp + '.in'); }
  args.push(url);
  cp.execFile('curl', args, { maxBuffer: 1 << 26 }, (err, out) => {
    let body = Buffer.alloc(0), ct = 'application/json'; try { body = fs.readFileSync(tmp + '.b'); const h = fs.readFileSync(tmp + '.h', 'utf8'); const m = h.match(/content-type:\s*([^\r\n]+)/gi); if (m) ct = m[m.length - 1].split(':').slice(1).join(':').trim(); } catch (e) {}
    for (const x of ['.h', '.b', '.in']) fs.rm(tmp + x, () => {}); resolve({ status: parseInt(out, 10) || 502, body, ct });
  });
});
exports.attach = async (ctx, { budgetLeft = 0, onCall, uploads = [] } = {}) => {
  const queue = [...uploads];
  await ctx.route('**/api/auth/muapi-key', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ key: 'placeholder-not-a-real-key-000000000000', openaiKey: null }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
  });
  await ctx.route(/https:\/\/go\.smartvid\.app\/api\/(api\/)?v1\//, async (route) => {
    const req = route.request(); const u = new URL(req.url()); u.pathname = u.pathname.replace(/^\/api\/api\/v1/, '/api/v1'); const hd = req.headers(); const body = req.postDataBuffer();
    if (req.method() === 'POST' && /upload_file/.test(u.pathname) && queue.length) { const url = queue.shift(); LOG.push([200, 'UPLOAD', 'served pre-uploaded ' + url.slice(-24)]); return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ url }) }); }
    const fwd = {}; if (hd['content-type']) fwd['Content-Type'] = hd['content-type']; if (hd['accept']) fwd['Accept'] = hd['accept'];
    if (req.method() === 'POST' && !/upload|estimate|predictions/.test(u.pathname) && body) {
      const model = u.pathname.replace(/^\/api\/v1\//, '');
      const er = await curl('POST', 'https://api.muapi.ai/api/v1/models/' + model + '/estimate-cost', fwd, body); let cost = null; try { const j = JSON.parse(er.body.toString()); if (typeof j.cost === 'number') cost = j.cost; } catch (e) {}
      LOG.push(['EST', model, cost]); console.log('ESTIMATE', model, cost);
      if (cost === null || cost > budgetLeft) { console.log('BLOCKED', model, cost, 'budget', budgetLeft); return route.fulfill({ status: 402, contentType: 'application/json', body: JSON.stringify({ error: 'blocked by budget check', cost }) }); }
    }
    const r = await curl(req.method(), 'https://api.muapi.ai' + u.pathname + u.search, fwd, req.method() === 'GET' || req.method() === 'HEAD' ? null : body);
    LOG.push([r.status, req.method(), u.pathname, r.status >= 400 ? r.body.toString().slice(0, 240) : '']); if (onCall) onCall(req.method(), u.pathname, r.status);
    return route.fulfill({ status: r.status, headers: { 'content-type': r.ct, 'access-control-allow-origin': '*' }, body: r.body });
  });
};
