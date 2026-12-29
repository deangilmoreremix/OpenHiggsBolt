import http from 'node:http'; import https from 'node:https'; import fs from 'node:fs'; import path from 'node:path';
const BUILD = '/tmp/claude-0/ovbuild-vo06b'; const PUB = '/tmp/claude-0/ohb-vo06-b/public'; const EXTRA = '/tmp/claude-0/ohb-vo06-scratch/files';
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.mp4': 'video/mp4', '.webm': 'video/webm', '.wav': 'audio/wav', '.json': 'application/json', '.png': 'image/png', '.onnx': 'application/octet-stream' };
const STORE = new Map();
const handler = (req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (req.headers.host?.startsWith('sb.test') && !u.startsWith('/sb/')) { req.url = '/sb' + req.url; return handler(req, res); }
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }); res.end(); return; }
  if (u.startsWith('/sb/storage/v1/object/public/')) { const e = STORE.get(u.replace('/public/', '/')); if (!e) { res.writeHead(404); res.end('nf'); return; } const h = { 'content-type': e.type, 'accept-ranges': 'bytes', 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' }; const rg = req.headers.range; if (rg) { const [a, b] = rg.replace('bytes=', '').split('-'); const st = +a; const en = b ? Math.min(+b, e.buf.length - 1) : e.buf.length - 1; res.writeHead(206, { ...h, 'content-range': `bytes ${st}-${en}/${e.buf.length}`, 'content-length': en - st + 1 }); res.end(e.buf.subarray(st, en + 1)); return; } res.writeHead(200, { ...h, 'content-length': e.buf.length }); res.end(e.buf); return; }
  if (req.method === 'POST' && u.startsWith('/sb/storage/v1/object/')) { const ch = []; req.on('data', (d) => ch.push(d)); req.on('end', () => { let buf = Buffer.concat(ch); let type = req.headers['content-type'] || 'application/octet-stream'; const mm = /boundary=(.+)$/.exec(type); if (mm) { const bd = Buffer.from('--' + mm[1]); let pos = buf.indexOf(bd); let best = null; while (pos >= 0) { const hdrEnd = buf.indexOf('\r\n\r\n', pos); if (hdrEnd < 0) break; const hdr = buf.subarray(pos, hdrEnd).toString(); const next = buf.indexOf(Buffer.from('\r\n--' + mm[1]), hdrEnd + 4); if (next < 0) break; const part = buf.subarray(hdrEnd + 4, next); if (/filename=/i.test(hdr) || !best) { const ct = /Content-Type: ([^\r\n]+)/i.exec(hdr); if (/filename=/i.test(hdr) || (best == null)) best = { part, type: ct ? ct[1] : 'application/octet-stream', file: /filename=/i.test(hdr) }; } pos = buf.indexOf(bd, next + 2); if (best?.file) break; } if (best) { buf = best.part; type = best.type; } } STORE.set(u, { buf, type }); fs.mkdirSync('/tmp/claude-0/ohb-vo06-scratch/uploads', { recursive: true }); fs.writeFileSync('/tmp/claude-0/ohb-vo06-scratch/uploads/' + u.split('/').pop(), STORE.get(u).buf); res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(JSON.stringify({ Key: u })); }); return; }
  let f = null;
  if (u.startsWith('/video-outreach-app/')) f = path.join(BUILD, u.slice('/video-outreach-app/'.length) || 'index.html');
  else if (u.startsWith('/media/')) f = path.join(PUB, u);
  else if (u.startsWith('/files/')) f = path.join(EXTRA, u.slice(7));
  if (f && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f || !fs.existsSync(f)) { res.writeHead(404); res.end('nf'); return; }
  const stat = fs.statSync(f); const range = req.headers.range; const type = T[path.extname(f)] || 'application/octet-stream';
  const h = { 'content-type': type, 'accept-ranges': 'bytes', 'cross-origin-resource-policy': 'cross-origin', 'access-control-allow-origin': '*' };
  if (range) { const [a, b] = range.replace('bytes=', '').split('-'); const s = +a; const e = b ? +b : stat.size - 1; res.writeHead(206, { ...h, 'content-range': `bytes ${s}-${e}/${stat.size}`, 'content-length': e - s + 1 }); fs.createReadStream(f, { start: s, end: e }).pipe(res); }
  else { res.writeHead(200, { ...h, 'content-length': stat.size }); fs.createReadStream(f).pipe(res); }
};
http.createServer(handler).listen(3236, () => console.log('up'));
https.createServer({ key: fs.readFileSync('/tmp/claude-0/ohb-vo06-scratch/key.pem'), cert: fs.readFileSync('/tmp/claude-0/ohb-vo06-scratch/cert.pem') }, handler).listen(443, () => console.log('tls up'));
