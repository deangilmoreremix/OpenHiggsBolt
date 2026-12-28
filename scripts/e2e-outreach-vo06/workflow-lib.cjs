// Helpers for the VO-06 end-to-end workflow check (workflow.cjs). Everything external is a STAND-IN:
//  - the host page (scripts/e2e-outreach/harness.html), the signed-in user, the saved business profiles, the Video Pages hook;
//  - Supabase storage (https://sb.standin.test): uploads are KEPT IN MEMORY and served back byte for byte, so the studio edits the real recorded file;
//  - the research service (answers a fixed profile);
//  - model files (huggingface.co) and the FFmpeg core (unpkg): served from a local disk cache, fetched once with curl when missing (see netcache below).
// Nothing else leaves the machine; every other non-127.0.0.1 request is aborted and logged.
const fs = require('fs'); const path = require('path'); const os = require('os'); const { execFileSync, spawnSync } = require('child_process');

const CACHE = process.env.OV_NETCACHE || path.join(os.tmpdir(), 'ov-netcache');
const HF_LOCAL = process.env.OV_HF_LOCAL || '/tmp/claude-0/hfmodels'; // optional pre-downloaded Hugging Face files (same layout as the repo)
fs.mkdirSync(CACHE, { recursive: true });

/** Fetch a URL to the disk cache with curl (follows redirects) and return the file path. */
function cached(url) {
  const f = path.join(CACHE, Buffer.from(url).toString('base64url').slice(0, 150));
  if (!fs.existsSync(f) || fs.statSync(f).size === 0) {
    const r = spawnSync('curl', ['-sSL', '--fail', '-m', '600', '-o', f + '.part', url], { encoding: 'utf8' });
    if (r.status !== 0) { try { fs.unlinkSync(f + '.part'); } catch { /* none */ } return null; }
    fs.renameSync(f + '.part', f);
  }
  return f;
}
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.onnx': 'application/octet-stream', '.bin': 'application/octet-stream', '.txt': 'text/plain' };

/** Pull the file part (the one with a filename) out of a multipart/form-data body (supabase-js uploads a Blob this way; other fields such as cacheControl come first or last). */
function multipartFile(buf, contentType) {
  const m = /boundary=(.+)$/i.exec(contentType || ''); if (!m) return { body: buf, type: '' };
  const sep = Buffer.from('--' + m[1].replace(/^"|"$/g, '')); let pos = buf.indexOf(sep); let best = null;
  while (pos >= 0) {
    const next = buf.indexOf(sep, pos + sep.length); const hdrEnd = buf.indexOf('\r\n\r\n', pos); if (hdrEnd < 0 || (next >= 0 && hdrEnd > next)) { pos = next; continue; }
    const head = buf.subarray(pos, hdrEnd).toString('latin1'); const end = next < 0 ? buf.length : next - 2; const body = buf.subarray(hdrEnd + 4, Math.max(hdrEnd + 4, end));
    if (/filename=/i.test(head) || !best || body.length > best.body.length) best = { body, type: (/content-type:\s*([^\r\n]+)/i.exec(head) || [])[1] || '' };
    if (/filename=/i.test(head)) break;
    pos = next;
  }
  return best || { body: buf, type: '' };
}

/**
 * Install the workflow stand-ins on a context (call after L.openStudio: later routes win).
 * Returns { store, uploads, net } where store maps a storage path to { body, type }, uploads logs each upload, net logs every host that was answered or refused.
 */
function installNet(ctx, { coreDir = process.env.OV_FFMPEG_CORE || '/tmp/claude-0/-home-user-remix-new-editor/911e57da-78f2-5483-bae8-d3c20b2ee752/scratchpad/core' } = {}) {
  const out = { store: new Map(), uploads: [], net: [] };
  const big = require('http').createServer((q, r) => { // STAND-IN CDN for large model files, 127.0.0.1 only
    const u = new URL(q.url, 'http://x'); const f = Buffer.from(u.pathname.slice(1), 'base64url').toString(); const st = fs.statSync(f);
    const h = { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin', 'accept-ranges': 'bytes', 'content-type': u.searchParams.get('t') || 'application/octet-stream' };
    const m = /bytes=(\d*)-(\d*)/.exec(q.headers.range || '');
    if (m) { const a = Number(m[1] || 0); const z = m[2] ? Number(m[2]) : st.size - 1; r.writeHead(206, { ...h, 'content-range': `bytes ${a}-${z}/${st.size}`, 'content-length': z - a + 1 }); return fs.createReadStream(f, { start: a, end: z }).pipe(r); }
    r.writeHead(200, { ...h, 'content-length': st.size }); fs.createReadStream(f).pipe(r);
  });
  out.bigPort = Number(process.env.OV_BIGPORT || 3299); big.listen(out.bigPort, '127.0.0.1'); out.close = () => big.close();
  const cors = { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' };
  const serve = (route, file, type) => {
    // A file over 40 MB cannot pass through the DevTools pipe (it closes at 100 MB): redirect to a tiny local file server instead.
    if (fs.statSync(file).size > 40e6) return route.fulfill({ status: 302, headers: { ...cors, location: `http://127.0.0.1:${out.bigPort}/${Buffer.from(file).toString('base64url')}?t=${encodeURIComponent(type)}` }, body: '' });
    const body = fs.readFileSync(file); const range = /bytes=(\d*)-(\d*)/.exec(route.request().headers().range || '');
    const h = { ...cors, 'accept-ranges': 'bytes', 'content-type': type };
    if (range) { const a = Number(range[1] || 0); const z = Math.min(body.length - 1, range[2] ? Number(range[2]) : body.length - 1); return route.fulfill({ status: 206, headers: { ...h, 'content-range': `bytes ${a}-${z}/${body.length}` }, body: body.subarray(a, z + 1) }); }
    return route.fulfill({ status: 200, headers: h, body });
  };
  // ---- Supabase storage stand-in: keeps what was uploaded, serves it back (Range supported so <video> can seek).
  ctx.route(/^https:\/\/sb\.standin\.test\/storage\/v1\/object\//, async (route) => {
    const req = route.request(); const url = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    const pub = /\/storage\/v1\/object\/public\/(.+)$/.exec(url.pathname);
    if (pub && (req.method() === 'GET' || req.method() === 'HEAD')) {
      const hit = out.store.get(decodeURIComponent(pub[1]));
      if (!hit) return route.fulfill({ status: 404, headers: cors, body: '' });
      const range = /bytes=(\d*)-(\d*)/.exec(req.headers().range || ''); const h = { ...cors, 'accept-ranges': 'bytes', 'content-type': hit.type };
      if (range) { const a = Number(range[1] || 0); const z = Math.min(hit.body.length - 1, range[2] ? Number(range[2]) : hit.body.length - 1); return route.fulfill({ status: 206, headers: { ...h, 'content-range': `bytes ${a}-${z}/${hit.body.length}` }, body: hit.body.subarray(a, z + 1) }); }
      return route.fulfill({ status: 200, headers: h, body: hit.body });
    }
    if (req.method() === 'POST' || req.method() === 'PUT') {
      const key = decodeURIComponent(url.pathname.replace(/^\/storage\/v1\/object\//, ''));
      const raw = req.postDataBuffer() || Buffer.alloc(0); const ct = req.headers()['content-type'] || '';
      const part = /multipart/i.test(ct) ? multipartFile(raw, ct) : { body: raw, type: ct }; const body = part.body; const type = part.type;
      out.store.set(key, { body: Buffer.from(body), type: type || 'application/octet-stream' });
      out.uploads.push({ key, bytes: body.length, type });
      return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ Key: key, Id: 'standin' }) });
    }
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: '[]' });
  });
  // ---- FFmpeg core 0.12.6 from unpkg: served from disk (the same files the product requests).
  ctx.route(/^https:\/\/unpkg\.com\/@ffmpeg\/core@0\.12\.6\/dist\/esm\//, (route) => {
    const f = route.request().url().split('/').pop().split('?')[0]; out.net.push('unpkg ' + f);
    const file = path.join(coreDir, f);
    if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': f.endsWith('.wasm') ? 'application/wasm' : 'text/javascript' }, body: fs.readFileSync(file) });
  });
  // ---- Model files and runtime assets: Hugging Face repo files and jsdelivr (onnxruntime / phonemizer assets). Local copy first, else one curl into the cache.
  ctx.route(/^https:\/\/(huggingface\.co|cdn\.jsdelivr\.net|cdn-lfs[^/]*\.huggingface\.co)\//, async (route) => {
    const url = route.request().url(); const u = new URL(url); out.net.push(u.host + u.pathname);
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    let file = null;
    const hf = /^\/(.+?)\/resolve\/[^/]+\/(.+)$/.exec(u.pathname);
    if (u.host === 'huggingface.co' && hf) { const local = path.join(HF_LOCAL, hf[1], hf[2]); if (fs.existsSync(local)) file = local; }
    if (!file) file = cached(url);
    if (!file) return route.fulfill({ status: 404, headers: cors, body: '' });
    return serve(route, file, TYPES[path.extname(u.pathname)] || 'application/octet-stream');
  });
  return out;
}

/** Fake microphone: a 6 s loop of a voice-like buzz in bursts over white noise (same synthetic signal as scripts/e2e-outreach/recorder-denoise.cjs). */
function makeNoisyWav(file, rate = 48000, seconds = 6) {
  const n = rate * seconds; const pcm = Buffer.alloc(n * 2); let seed = 1; let ph = 0;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  const sig = new Float32Array(n); const noise = new Float32Array(n); let sg = 0; let sc = 0; let ns = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate; const on = t % 0.5 < 0.3 ? 1 : 0;
    const env = on * Math.min(1, (t % 0.5) / 0.03) * (0.7 + 0.3 * Math.sin(2 * Math.PI * 3 * t));
    const f0 = 140 * (1 + 0.03 * Math.sin(2 * Math.PI * 5 * t)); ph += (2 * Math.PI * f0) / rate;
    let v = 0; for (let h = 1; h <= 20; h++) { const fh = h * f0; v += ((1 / (1 + ((fh - 700) / 300) ** 2)) + 0.6 / (1 + ((fh - 1800) / 400) ** 2) + 0.2 / (1 + ((fh - 3000) / 500) ** 2)) * Math.sin(h * ph) / Math.sqrt(h); }
    sig[i] = env * v; if (on) { sg += sig[i] ** 2; sc++; }
    noise[i] = (rnd() + rnd() + rnd() + rnd() - 2) * 1.7; ns += noise[i] ** 2;
  }
  const a = 0.1 / Math.sqrt(sg / sc); const b = 0.03 / Math.sqrt(ns / n);
  for (let i = 0; i < n; i++) pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round((sig[i] * a + noise[i] * b) * 32768))), i * 2);
  const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, pcm]));
}

/** ffprobe summary of a media file. */
function probe(file) {
  const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], { encoding: 'utf8' }));
  const v = j.streams.find((s) => s.codec_type === 'video'); const a = j.streams.find((s) => s.codec_type === 'audio');
  const fps = v ? (() => { const [n, d] = String(v.avg_frame_rate || v.r_frame_rate || '0/1').split('/').map(Number); return d ? n / d : 0; })() : 0;
  const dec = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'null', '-'], { encoding: 'utf8' });
  return {
    size: Number(j.format.size), container: j.format.format_name, duration: Number(j.format.duration), bitrate: Number(j.format.bit_rate),
    v: v && { codec: v.codec_name, w: v.width, h: v.height, fps: Math.round(fps * 100) / 100, start: Number(v.start_time), dur: Number(v.duration) || null, pix: v.pix_fmt },
    a: a && { codec: a.codec_name, rate: Number(a.sample_rate), ch: a.channels, start: Number(a.start_time), dur: Number(a.duration) || null },
    decodeOk: dec.status === 0 && !dec.stderr.trim(), decodeStatus: dec.status, decodeErr: dec.stderr.trim().split('\n')[0].slice(0, 160),
  };
}
/** Noise floor (10th percentile of 50 ms RMS windows, dBFS) and voice level (90th percentile) of an audio stream in a file. */
function loudness(file, from = 0.8, to = null) {
  const args = ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '48000', '-f', 's16le', '-'];
  const r = spawnSync('ffmpeg', args, { encoding: 'buffer', maxBuffer: 256 * 1024 * 1024 });
  const b = r.stdout; if (!b || b.length < 4800) return null;
  const x = new Int16Array(b.buffer, b.byteOffset, Math.floor(b.length / 2)); const w = 2400; const rms = [];
  for (let i = Math.round(from * 48000); i + w <= (to ? Math.min(x.length, Math.round(to * 48000)) : x.length); i += w) { let s = 0; for (let k = 0; k < w; k++) s += (x[i + k] / 32768) ** 2; rms.push(Math.sqrt(s / w)); }
  rms.sort((p, q) => p - q); const db = (v) => 20 * Math.log10(Math.max(v, 1e-7));
  return { floorDb: db(rms[Math.floor(rms.length * 0.1)]), voiceDb: db(rms[Math.floor(rms.length * 0.9)]), windows: rms.length };
}
/** One decoded frame as raw rgb24 at w x h (t seconds into the file). */
function frameRGB(file, t, w, h) { return execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', `scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 }); }
/** Share (0..1) of the pixels inside a rectangle given in % of the frame that satisfy pred(r,g,b). */
function rectShare(rgb, w, h, r, pred) {
  const x0 = Math.floor(w * r.left / 100); const x1 = Math.ceil(w * (r.left + r.width) / 100); const y0 = Math.floor(h * r.top / 100); const y1 = Math.ceil(h * (r.top + r.height) / 100); let n = 0; let hit = 0;
  for (let y = y0; y < Math.min(h, y1); y++) for (let x = x0; x < Math.min(w, x1); x++) { const i = (y * w + x) * 3; n++; if (pred(rgb[i], rgb[i + 1], rgb[i + 2])) hit++; }
  return n ? hit / n : 0;
}
/** Bounding box in % of the frame of the pixels satisfying pred, or null. */
function bboxPct(rgb, w, h, pred) {
  let x0 = w; let y0 = h; let x1 = -1; let y1 = -1; let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3; if (pred(rgb[i], rgb[i + 1], rgb[i + 2])) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  return n >= 20 ? { left: 100 * x0 / w, top: 100 * y0 / h, right: 100 * (x1 + 1) / w, bottom: 100 * (y1 + 1) / h, n } : null;
}
/** Mono float PCM of a file at `rate` Hz. */
function pcm(file, rate = 4000, ss = 0, t = null) {
  const args = ['-v', 'error']; if (ss) args.push('-ss', String(ss)); if (t) args.push('-t', String(t));
  const b = execFileSync('ffmpeg', [...args, '-i', file, '-vn', '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
}
/** Where does clip `y` best sit inside `x`? Normalised cross-correlation over every lag: { at: seconds, corr }. */
function findClip(x, y, rate) {
  const N = y.length; let ey = 0; for (let i = 0; i < N; i++) ey += y[i] * y[i]; let best = { at: -1, corr: -1 };
  let ex = 0; for (let i = 0; i < N && i < x.length; i++) ex += x[i] * x[i];
  for (let lag = 0; lag + N <= x.length; lag++) {
    if (lag > 0) { ex += x[lag + N - 1] ** 2 - x[lag - 1] ** 2; }
    let c = 0; for (let i = 0; i < N; i += 2) c += x[lag + i] * y[i]; // every 2nd sample: enough for a 4 kHz speech clip, halves the time
    const corr = Math.min(1, (2 * c) / (Math.sqrt(Math.max(ex, 1e-9) * ey) || 1)); // sub-sampled sum: a close match can overshoot 1 slightly, so it is clamped
    if (corr > best.corr) best = { at: lag / rate, corr };
  }
  return best;
}
module.exports = { frameRGB, rectShare, bboxPct, pcm, findClip, installNet, makeNoisyWav, probe, loudness, cached, CACHE };
