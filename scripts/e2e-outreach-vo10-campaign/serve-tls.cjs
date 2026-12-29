// Static server for the Video Outreach browser checks. STAND-IN HARNESS: serves the studio build:
// the directory in $OV_BUILD, at /video-outreach-app/ and a host page at /harness.html that embeds it in an iframe the way
// src/apps/video-outreach/VideoOutreachStudio.tsx does, with in-page stand-ins for the host hooks. No network leaves the machine.
//   OV_BUILD=<dir> TLS_KEY=<key.pem> TLS_CRT=<cert.pem> PORT=3232 node scripts/e2e-outreach-vo10-campaign/serve-tls.cjs   (a self-signed pair is enough; the browser runs with --ignore-certificate-errors)
const http = require('https'); const fs = require('fs'); const path = require('path');
const BUILD = process.env.OV_BUILD; if (!BUILD) throw new Error('set OV_BUILD to the studio build directory');
const PORT = Number(process.env.PORT || 3222);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.png': 'image/png', '.webm': 'video/webm', '.mp4': 'video/mp4', '.svg': 'image/svg+xml' };
http.createServer({ key: fs.readFileSync(process.env.TLS_KEY), cert: fs.readFileSync(process.env.TLS_CRT) }, (req, res) => {
  const u = new URL(req.url, 'http://x'); let p; try { p = decodeURIComponent(u.pathname); } catch { res.writeHead(400); return res.end('bad path'); }
  let file;
  // Every directory-backed route keeps the DECODED path inside its own directory (a `..%2f` request is refused, not served).
  const inside = (dir, rel) => { const root = path.resolve(dir); const f = path.resolve(root, rel); return f === root || f.startsWith(root + path.sep) ? f : null; };
  const ROUTES = [['/mediapipe/', path.join(__dirname, '../../public/mediapipe')], ['/thumbnail-fonts/', path.join(__dirname, '../../public/thumbnail-fonts')],
    ['/standin/', process.env.OV_ASSETS || path.join(__dirname, '../e2e-outreach/assets')], ['/video-outreach-app/', BUILD]];
  if (p === '/harness.html') file = path.join(__dirname, '../e2e-outreach/harness.html');
  else if (p === '/favicon.ico') { res.writeHead(204); return res.end(); }
  else {
    const route = ROUTES.find(([prefix]) => p.startsWith(prefix));
    if (route) { file = inside(route[1], p.slice(route[0].length)); if (!file) { res.writeHead(403); return res.end('outside the serving directory'); } }
    else { res.writeHead(404); return res.end('not found'); }
  }
  fs.readFile(file, (e, buf) => {
    if (e) { res.writeHead(404); return res.end('not found'); }
    // TEST STAND-IN, not a production header set: it only mirrors what netlify.toml sends for /video-outreach-app/* (the same CORS / CORP headers),
    // so the sandboxed export runner (origin null) can load its modules here. The server listens on 127.0.0.1 only.
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'credentialless', 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' }); // netlify.toml sends Access-Control-Allow-Origin: * for /video-outreach-app/* (the sandboxed export runner has origin null and loads its modules cross-origin)
    res.end(buf);
  });
}).listen(PORT, '127.0.0.1', () => console.log('serving', BUILD, 'on', PORT));
