export function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const ang = -2 * Math.PI / len; const wr = Math.cos(ang), wi = Math.sin(ang); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const a = i + k, b = i + k + len / 2; const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } } } }
export const rms = (x, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
export const db = (r) => 20 * Math.log10(Math.max(r, 1e-9));
/** lag (samples) such that y[i + lag] ~ x[i], searching +-maxLag, on a decimated copy then refined */
export function bestLag(x, y, maxLag, step = 4) {
  const dx = []; const dy = []; for (let i = 0; i < x.length; i += step) { dx.push(x[i]); } for (let i = 0; i < y.length; i += step) dy.push(y[i]);
  let best = -1e30; let bl = 0; const M = Math.floor(maxLag / step);
  for (let l = -M; l <= M; l++) { let s = 0; const n = Math.min(dx.length, dy.length) - Math.abs(l); for (let i = Math.max(0, -l); i < n && i + l < dy.length; i++) s += dx[i] * dy[i + l]; if (s > best) { best = s; bl = l; } }
  bl *= step; let b2 = -1e30; let rl = bl;
  for (let l = bl - step; l <= bl + step; l++) { let s = 0; const n = Math.min(x.length, y.length); for (let i = Math.max(0, -l); i < n && i + l < y.length; i += 2) s += x[i] * y[i + l]; if (s > b2) { b2 = s; rl = l; } }
  return rl;
}
/** mean log-spectral distance (dB) between a and b over the given [start,end) sample spans */
export function lsd(a, b, spans, N = 1024) {
  const win = new Float64Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  let tot = 0; let cnt = 0;
  for (const [s, e] of spans) for (let p = s; p + N <= e; p += N / 2) {
    const ra = new Float64Array(N), ia = new Float64Array(N), rb = new Float64Array(N), ib = new Float64Array(N);
    for (let i = 0; i < N; i++) { ra[i] = a[p + i] * win[i]; rb[i] = b[p + i] * win[i]; }
    fft(ra, ia); fft(rb, ib);
    let d = 0; let k = 0; for (let f = 2; f < N / 2; f++) { const fa = 10 * Math.log10(ra[f] ** 2 + ia[f] ** 2 + 1e-12); const fb = 10 * Math.log10(rb[f] ** 2 + ib[f] ** 2 + 1e-12); d += (fa - fb) ** 2; k++; }
    tot += Math.sqrt(d / k); cnt++;
  }
  return cnt ? tot / cnt : NaN;
}
export function readWav(buf) { const n = (buf.length - 44) >> 1; const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = buf.readInt16LE(44 + i * 2) / 32768; return o; }
export const fromB64 = (s) => { const b = Buffer.from(s, 'base64'); const o = new Float32Array(b.length >> 1); for (let i = 0; i < o.length; i++) o[i] = b.readInt16LE(i * 2) / 32768; return o; };

export function siSdr(est, ref, spans) { let ee = 0, rr = 0, er = 0; for (const [a, b] of spans) for (let i = a; i < b; i++) { ee += est[i] * est[i]; rr += ref[i] * ref[i]; er += est[i] * ref[i]; } const alpha = er / rr; let tgt = 0, noise = 0; for (const [a, b] of spans) for (let i = a; i < b; i++) { const t = alpha * ref[i]; tgt += t * t; noise += (est[i] - t) ** 2; } return 10 * Math.log10(tgt / Math.max(noise, 1e-12)); }
