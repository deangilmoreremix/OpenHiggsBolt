// VO-09 harness entry: bundled by perf.cjs (Vite), loaded in headless Chromium. It calls the SHIPPED scan (mouthScan.js, the shared Face Landmarker)
// and verdict (mouthCheck.js) on a video URL and measures it from inside the page. Nothing here is test-only logic except the timing wrappers.
import { scanMouthWindow, greetingEnvelope } from '../../../apps/video-outreach/src/lib/recorder/mouthScan.js';
import { acquireFaceLandmarker } from '../../../apps/video-outreach/src/lib/recorder/eyeLandmarker.js';
import { analyzeMouth, speechEnvelope, mouthActivity } from '../../../apps/video-outreach/src/lib/outreach/mouthCheck.js';

const stats = (xs) => { const s = [...xs].sort((a, b) => a - b); const at = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))]; return { n: s.length, mean: xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length), median: at(0.5), p95: at(0.95), max: s[s.length - 1] }; };

window.vo09 = {
  /** Scan the first `seconds` of `url` with the real code. Reports wall time, the longest main-thread block (two independent probes) and the mouth readings. */
  async measure(url, seconds, { cancelAfterFrames = 0 } = {}) {
    const longtasks = []; let po = null;
    try { po = new PerformanceObserver((l) => l.getEntries().forEach((e) => longtasks.push({ at: e.startTime, dur: e.duration }))); po.observe({ entryTypes: ['longtask'] }); } catch { /* not supported */ }
    // rAF gap probe: a frame callback every ~16.7 ms when the page is responsive; a block shows as one big gap.
    const gaps = []; const gapAt = []; let last = performance.now(); let running = true;
    const tick = (t) => { gaps.push(t - last); gapAt.push(t); last = t; if (running) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    const detectMs = [];
    let acquireStart = 0; let acquireEnd = 0;
    const acquire = async () => { acquireStart = performance.now(); const h = await acquireFaceLandmarker(); acquireEnd = performance.now(); return { release: () => h.release(), detect: (el, ts) => { const a = performance.now(); const r = h.detect(el, ts); detectMs.push(performance.now() - a); return r; } }; };
    const ac = new AbortController(); let done = 0;
    const t0 = performance.now(); let out = null; let aborted = false; let err = null;
    try { out = await scanMouthWindow(url, { seconds, acquire, signal: ac.signal, onProgress: (p) => { done = p.done; if (cancelAfterFrames && p.done >= cancelAfterFrames) ac.abort(); } }); } catch (e) { if (e?.name === 'AbortError') aborted = true; else err = String(e?.message || e); }
    const wallMs = performance.now() - t0;
    await new Promise((r) => setTimeout(r, 150)); running = false; po?.disconnect();
    const g = gaps.slice(2); // drop the first two (start-up)
    return {
      seconds, frames: out?.frames?.length ?? done, failed: out?.failed ?? null, aborted, err, wallMs: Math.round(wallMs),
      acquireMs: Math.round(acquireEnd - acquireStart),
      longestLongtaskMs: longtasks.length ? Math.round(Math.max(...longtasks.map((l) => l.dur))) : 0, longtasks: longtasks.length,
      // long tasks that ended after the model was ready = the per-frame loop (the model load is a one-off at the start of each scan)
      longestLongtaskAfterModelMs: Math.round(Math.max(0, ...longtasks.filter((l) => l.at >= acquireEnd - 5).map((l) => l.dur))), longtasksAfterModel: longtasks.filter((l) => l.at >= acquireEnd - 5).length, longtaskSupported: !!po,
      rafMaxGapMs: Math.round(Math.max(...g)), rafMaxGapAfterModelMs: Math.round(Math.max(0, ...gaps.filter((_, i) => gapAt[i] >= acquireEnd).slice(1))), rafMedianGapMs: Math.round(stats(g).median * 10) / 10,
      detect: detectMs.length ? Object.fromEntries(Object.entries(stats(detectMs)).map(([k, v]) => [k, Math.round(v * 10) / 10])) : null,
      mouth: (out?.frames || []).map((f) => (f.mouth ? { ...f.mouth, act: mouthActivity(f.mouth) } : null)),
    };
  },
  /** The shipped verdict for scanned frames against a SYNTHETIC greeting envelope: 'follow' (4 Hz bursts in phase), 'offbeat' (4 Hz, a quarter cycle late), 'steady' (constant tone). */
  verdictFor(scan, kind) {
    const SR = 8000; const secs = scan.seconds; const n = Math.round(secs * SR);
    const shape = { follow: (i) => (Math.floor((i / SR) * 8) % 2 === 0 ? 0.3 : 0.01), offbeat: (i) => (Math.floor((i / SR) * 8 + 1) % 2 === 0 ? 0.3 : 0.01), steady: () => 0.2 }[kind];
    const { env, hopSec } = speechEnvelope(Float32Array.from({ length: n }, (_, i) => shape(i) * Math.sin(i * 0.3)), SR);
    const frames = scan.mouth.map((m, i) => ({ t: (i + 0.5) / 10, mouth: m }));
    const r = analyzeMouth({ frames, env, hopSec });
    return { kind, verdict: r.verdict, reason: r.reason, coverage: r.coverage, talking: r.talking, agreement: r.agreement, metrics: r.metrics };
  },
  greetingEnvelope,
};
