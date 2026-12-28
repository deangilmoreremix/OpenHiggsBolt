// Static server for the VO-09 repairs export check: /media/* from $VO09F/media, /video-outreach-app/* from the studio build ($DIST), /harness.html.
const http = require('http'), fs = require('fs'), path = require('path');
const W = process.env.VO09F, DIST = process.env.DIST || path.join(__dirname, '../../public/video-outreach-app'), PORT = Number(process.env.PORT || 3398);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mp4': 'video/mp4', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]); let f;
  if (u.startsWith('/media/')) f = path.join(W, 'media', u.slice(7));
  else if (u === '/harness.html') f = path.join(__dirname, 'harness.html');
  else if (u.startsWith('/video-outreach-app/')) f = path.join(DIST, u.slice(20));
  else { res.writeHead(404); return res.end(); }
  fs.stat(f, (e, st) => {
    if (e || !st.isFile()) { res.writeHead(404); return res.end(); }
    const h = { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*', 'Accept-Ranges': 'bytes', 'Cross-Origin-Resource-Policy': 'cross-origin' };
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (m) { const a = m[1] ? +m[1] : 0, b = m[2] ? +m[2] : st.size - 1; res.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Content-Length': b - a + 1 }); fs.createReadStream(f, { start: a, end: b }).pipe(res); }
    else { res.writeHead(200, { ...h, 'Content-Length': st.size }); fs.createReadStream(f).pipe(res); }
  });
}).listen(PORT, '127.0.0.1');
