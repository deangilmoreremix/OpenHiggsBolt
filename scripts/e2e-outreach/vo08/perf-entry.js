// VO-08 harness entry: bundled by perf.cjs (Vite) and loaded in headless Chromium. It exposes the REAL recorder modules
// (effects.js pipeline, eyeCorrect.js, eyeCorrectRender.js, gaze.js, the shared Face Landmarker) on window.vo08 so the Node
// driver can measure them. Nothing here is test-only logic: it only calls the shipped code.
import { applyCameraEffects, effectsSettings } from '../../../apps/video-outreach/src/lib/recorder/effects.js';
import { acquireFaceLandmarker } from '../../../apps/video-outreach/src/lib/recorder/eyeLandmarker.js';
import { createCorrector, planCorrection, EYE_CORRECT_DEFAULTS } from '../../../apps/video-outreach/src/lib/recorder/eyeCorrect.js';
import { createEyeRenderer, buildEyeMask, warpPatch } from '../../../apps/video-outreach/src/lib/recorder/eyeCorrectRender.js';
import { gazeVector, gazeOf } from '../../../apps/video-outreach/src/lib/recorder/gaze.js';

const stats = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const at = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { n: s.length, mean: xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length), median: at(0.5), p95: at(0.95), max: s[s.length - 1] };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function camera(width, height) {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width, height, frameRate: 30 }, audio: false });
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.srcObject = stream;
  await video.play();
  if (!video.videoWidth) await new Promise((r) => video.addEventListener('loadedmetadata', r, { once: true }));
  return { stream, video };
}

window.vo08 = {
  EYE_CORRECT_DEFAULTS,
  /** Face Landmarker inference time on the camera frames (CPU / WebAssembly), and what it finds. */
  async inference(width, height, frames = 60) {
    const { stream, video } = await camera(width, height);
    const t0 = performance.now();
    const handle = await acquireFaceLandmarker();
    const loadMs = performance.now() - t0;
    const times = []; let found = 0; let gaze = null; let lm = null;
    for (let i = 0; i < frames; i += 1) {
      const t = performance.now();
      const r = handle.detect(video, t);
      times.push(performance.now() - t);
      if (r?.landmarks) { found += 1; lm = r.landmarks; gaze = gazeVector(r.landmarks); }
      await sleep(33);
    }
    const first = times[0];
    handle.release();
    stream.getTracks().forEach((x) => x.stop());
    return { width: video.videoWidth, height: video.videoHeight, loadMs, firstMs: first, warm: stats(times.slice(3)), found, frames, gaze, looking: lm ? gazeOf(lm) : null, landmarks: lm ? lm.length : 0 };
  },
  /** Cost of the geometry step and of the render step, measured on real landmarks, in a loop. */
  async stepCost(width, height, iterations = 600) {
    const { stream, video } = await camera(width, height);
    const handle = await acquireFaceLandmarker();
    let lm = null;
    for (let i = 0; i < 30 && !lm; i += 1) { lm = handle.detect(video, performance.now())?.landmarks || null; await sleep(40); }
    if (!lm) { handle.release(); stream.getTracks().forEach((x) => x.stop()); return { error: 'no face found in the camera frames' }; }
    const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d'); ctx.drawImage(video, 0, 0);
    const corrector = createCorrector({ strength: 1, maxShiftFrac: 0.25 });
    const renderer = createEyeRenderer();
    const w = canvas.width; const h = canvas.height;
    const stepT = []; const renderT = []; let shifted = 0;
    // Force a visible deviation (shift the irises in the landmarks) so the renderer has something to draw: the cost does not depend on the picture.
    const dev = lm.map((p) => ({ ...p }));
    for (const i of [468, 469, 470, 471, 472, 473, 474, 475, 476, 477]) dev[i].x += 0.004;
    let now = 0;
    for (let i = 0; i < iterations; i += 1) {
      now += 33;
      const t0 = performance.now();
      const st = corrector.step({ landmarks: dev, fresh: i % 3 === 0, width: w, height: h, now });
      const t1 = performance.now();
      stepT.push(t1 - t0);
      if (st.active) {
        const t2 = performance.now();
        ctx.drawImage(video, 0, 0, w, h);
        renderer.apply(ctx, st.eyes);
        renderT.push(performance.now() - t2); shifted += 1;
      }
    }
    renderer.dispose(); handle.release(); stream.getTracks().forEach((x) => x.stop());
    return { width: w, height: h, step: stats(stepT), render: renderT.length ? stats(renderT) : null, rendered: shifted, iterations };
  },
  /** The real pipeline on the camera for `seconds`: output frame rate, the eye-step cost it reports, and its status. */
  async pipeline(width, height, seconds, settings) {
    const { stream } = await camera(width, height);
    const statuses = [];
    const fx = await applyCameraEffects(stream, effectsSettings(settings), { onEyeStatus: (s) => statuses.push(s && { state: s.state, reason: s.reason, conf: Math.round((s.confidence || 0) * 100) / 100 }) });
    const out = document.createElement('video'); out.muted = true; out.playsInline = true; out.srcObject = fx.stream; await out.play();
    let frames = 0; let stop = false; const stamps = [];
    const tick = (now) => { if (stop) return; frames += 1; stamps.push(now); out.requestVideoFrameCallback(tick); };
    out.requestVideoFrameCallback(tick);
    // Main-thread responsiveness while the pipeline runs: how late a 10 ms timer fires.
    const lag = []; let last = performance.now();
    const timer = setInterval(() => { const n = performance.now(); lag.push(n - last - 10); last = n; }, 10);
    await sleep(seconds * 1000);
    stop = true; clearInterval(timer);
    const gaps = stamps.slice(1).map((s, i) => s - stamps[i]);
    const res = { settings, fps: frames / seconds, frameGap: gaps.length ? stats(gaps) : null, timerLate: stats(lag.slice(5)), eye: fx.eyeStats(), status: fx.eyeStatus(), statusesSeen: [...new Set(statuses.map((s) => JSON.stringify(s)))].slice(0, 6) };
    fx.stop(); out.srcObject = null;
    return res;
  },
  /** Grab the first frame of the camera as PNG (for the portrait fixtures). */
  async cameraFrame(width, height) {
    const { stream, video } = await camera(width, height);
    const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext('2d').drawImage(video, 0, 0);
    stream.getTracks().forEach((x) => x.stop());
    return c.toDataURL('image/png');
  },
  /**
   * Make a "looking away" version of the camera still: slide both irises sideways by `frac` of the eye width with the same
   * mask-weighted warp the correction uses (so this is a synthetic gaze change on a still, NOT a real person looking away).
   * Returns the PNG and the gaze the model measures before and after.
   */
  async lookAway(width, height, frac) {
    const { stream, video } = await camera(width, height);
    const handle = await acquireFaceLandmarker();
    const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
    const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(video, 0, 0);
    let before = null; let lm = null;
    for (let i = 0; i < 20 && !lm; i += 1) { lm = handle.detect(c, performance.now())?.landmarks || null; await sleep(30); }
    if (!lm) { handle.release(); stream.getTracks().forEach((x) => x.stop()); return { error: 'no face' }; }
    before = gazeVector(lm);
    const plan = planCorrection(lm, { width: c.width, height: c.height });
    for (const e of plan.eyes) {
      const dx = frac * e.width;
      const mask = buildEyeMask(e.polygon, e.feather, { width: c.width, height: c.height, pad: 3 + Math.ceil(Math.abs(dx)) });
      const src = ctx.getImageData(mask.x0, mask.y0, mask.w, mask.h);
      const out = ctx.createImageData(mask.w, mask.h);
      warpPatch({ src: src.data, out: out.data, w: mask.w, h: mask.h, alpha: mask.alpha, dx, dy: 0 });
      ctx.putImageData(out, mask.x0, mask.y0);
    }
    let after = null;
    for (let i = 0; i < 10; i += 1) { const r = handle.detect(c, performance.now())?.landmarks; if (r) after = gazeVector(r); await sleep(30); }
    handle.release(); stream.getTracks().forEach((x) => x.stop());
    return { png: c.toDataURL('image/png'), before, after };
  },
  /**
   * The pipeline at strength `strength` on the camera: the gaze the model measures on the raw camera frames and on the
   * pipeline's OUTPUT frames, after the correction has faded in. Same model, same frames: the difference is the edit.
   */
  async gazeBeforeAfter(width, height, strength) {
    const { stream, video } = await camera(width, height);
    const fx = await applyCameraEffects(stream, effectsSettings({ eyeCorrect: true, eyeStrength: strength, touchUp: 0.01 }), {});
    const out = document.createElement('video'); out.muted = true; out.playsInline = true; out.srcObject = fx.stream; await out.play();
    await sleep(3500);
    const handle = await acquireFaceLandmarker();
    const rawG = []; const outG = []; const outFrame = document.createElement('canvas'); outFrame.width = video.videoWidth; outFrame.height = video.videoHeight;
    // One input at a time: the landmarker tracks across frames in VIDEO mode, so alternating two different pictures would blend them.
    // The first frames of each block let its tracking settle and are not counted.
    for (let i = 0; i < 40; i += 1) { const a = handle.detect(video, performance.now())?.landmarks; if (a && i >= 15) rawG.push(gazeVector(a)); await sleep(40); }
    for (let i = 0; i < 40; i += 1) { const b = handle.detect(out, performance.now())?.landmarks; if (b && i >= 15) outG.push(gazeVector(b)); await sleep(40); }
    outFrame.getContext('2d').drawImage(out, 0, 0);
    const png = outFrame.toDataURL('image/png');
    const mean = (xs, k) => xs.reduce((a, g) => a + g[k], 0) / Math.max(1, xs.length);
    const res = { strength, raw: { n: rawG.length, gaze: mean(rawG, 'gaze'), down: mean(rawG, 'down'), turn: mean(rawG, 'turn') }, out: { n: outG.length, gaze: mean(outG, 'gaze'), down: mean(outG, 'down'), turn: mean(outG, 'turn') }, status: fx.eyeStatus(), png };
    handle.release(); fx.stop(); out.srcObject = null;
    return res;
  },
  /**
   * On a real canvas in this browser: every pixel the renderer changed lies inside an eye mask, and none outside it.
   * Uses the model's landmarks on the camera frame with the irises nudged (so there is something to draw).
   */
  async canvasIdentity(width, height) {
    const { stream, video } = await camera(width, height);
    const handle = await acquireFaceLandmarker();
    let lm = null;
    for (let i = 0; i < 30 && !lm; i += 1) { lm = handle.detect(video, performance.now())?.landmarks || null; await sleep(40); }
    if (!lm) { handle.release(); stream.getTracks().forEach((x) => x.stop()); return { error: 'no face' }; }
    const dev = lm.map((p) => ({ ...p }));
    for (const i of [468, 469, 470, 471, 472, 473, 474, 475, 476, 477]) dev[i].x += 0.006;
    const w = video.videoWidth; const h = video.videoHeight;
    const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const a = mk(); const b = mk();
    const actx = a.getContext('2d', { willReadFrequently: true }); const bctx = b.getContext('2d', { willReadFrequently: true });
    actx.drawImage(video, 0, 0); bctx.drawImage(a, 0, 0);
    const corrector = createCorrector({ strength: 1, maxShiftFrac: 0.25 });
    let st = null; for (let t = 0; t < 2500; t += 33) st = corrector.step({ landmarks: dev, fresh: t % 99 === 0, width: w, height: h, now: t });
    const renderer = createEyeRenderer();
    const drawn = renderer.apply(bctx, st.eyes);
    const A = actx.getImageData(0, 0, w, h).data; const B = bctx.getImageData(0, 0, w, h).data;
    const masks = st.eyes.map((e) => buildEyeMask(e.polygon, e.feather, { width: w, height: h, pad: 3 + Math.ceil(Math.hypot(e.dx, e.dy)) }));
    let changed = 0; let outside = 0; let atEdge = 0; let maxDelta = 0;
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      if (A[i] === B[i] && A[i + 1] === B[i + 1] && A[i + 2] === B[i + 2] && A[i + 3] === B[i + 3]) continue;
      changed += 1;
      let inMask = false; let weak = false;
      for (const m of masks) { if (x >= m.x0 && x < m.x0 + m.w && y >= m.y0 && y < m.y0 + m.h) { const al = m.alpha[(y - m.y0) * m.w + (x - m.x0)]; if (al > 0) { inMask = true; if (al < 0.05) weak = true; } } }
      if (!inMask) outside += 1; else if (weak) atEdge += 1;
      maxDelta = Math.max(maxDelta, Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2]));
    }
    renderer.dispose(); handle.release(); stream.getTracks().forEach((x) => x.stop());
    return { width: w, height: h, eyesDrawn: drawn, shifts: st.eyes.map((e) => Math.hypot(e.dx, e.dy)), pixelsChanged: changed, changedOutsideMask: outside, changedAtMaskEdge: atEdge, maxChannelDelta: maxDelta };
  },
  applyCameraEffects, effectsSettings, planCorrection, buildEyeMask, warpPatch, createCorrector, createEyeRenderer, gazeVector, gazeOf, acquireFaceLandmarker,
};
