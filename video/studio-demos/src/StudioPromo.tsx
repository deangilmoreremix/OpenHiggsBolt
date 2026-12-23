// StudioPromo — one data-driven promo per studio, built from real Playwright captures.
//
// Shot grammar (one motion per shot, drawn from the video-shotcraft cards):
//   1. OPEN    spotlight-hero-card : roving spotlight locks the app card, oblique push-in,
//                                    card rises + floats, two perimeter beam laps, reseats.
//   2. ACTION  cursor-flyover      : the real recording, camera flies from one user action to
//                                    the next; dead time (typing waits, "generating…") is sped up.
//   3. RESULT  crash-zoom-punch    : result still, 6f crash-in with overshoot, then true stillness.
//   4. OUTRO   logo-shrink-lockup  : wordmark settles, accent rule draws, ≥1s hold.
// Deterministic: no Math.random / Date.now; all motion is a function of the frame.
import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
} from 'remotion';
import { CameraMotionBlur } from '@remotion/motion-blur';
import { EASE, T } from './tokens';
import type { Step, StudioMeta } from './meta';

export type PromoProps = {
  meta: StudioMeta;
  bgm?: string | null;
  /** Narration MP3 under public/ (e.g. vo/image.mp3) and its length in seconds. */
  voice?: string | null;
  voiceSec?: number;
};

/** Frame the narration starts on (the title card is already up). */
export const VOICE_FROM = 24;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const bz = (p: readonly [number, number, number, number]) => Easing.bezier(p[0], p[1], p[2], p[3]);
const ramp = (f: number, a: number, b: number, easing?: (t: number) => number) =>
  interpolate(f, [a, b], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing });

// Action/result shots sit in a framed card under a clear caption band, so captions never cover the UI.
const BAND = 112; // px reserved at the top for captions
const CARD_SCALE = (1080 - BAND - 16) / 1080; // card keeps 16:9
const CARD_PX_W = 1920 * CARD_SCALE;
const CARD_PX_H = 1080 * CARD_SCALE;
const CARD_LEFT = (1920 - CARD_PX_W) / 2;
const CARD_TOP = BAND;

const FramedCard: React.FC<{ children: React.ReactNode; opacity?: number }> = ({ children, opacity = 1 }) => (
  <div
    style={{
      position: 'absolute',
      left: CARD_LEFT,
      top: CARD_TOP,
      width: CARD_PX_W,
      height: CARD_PX_H,
      borderRadius: T.radius,
      overflow: 'hidden',
      border: '1px solid rgba(255,255,255,0.10)',
      boxShadow: `0 30px 90px rgba(0,0,0,0.55), 0 0 60px ${T.accentSoft}`,
      background: T.bgPanel,
      opacity,
    }}
  >
    {children}
  </div>
);

export const OPEN_D = 162;
export const RESULT_D = 120;
export const OUTRO_D = 96;

// ───────────────────────────── time remap (ACTION) ─────────────────────────────
type Seg = { start: number; end: number; rate: number; f0: number; f1: number };

const LEAD = 0.7; // seconds shown before an action
const TAIL = 1.0; // seconds shown after it

export function buildSegments(meta: StudioMeta, fps: number, liveRate = 1): { segs: Seg[]; total: number } {
  const end = (meta.resultAt ?? meta.videoSec) + 2.2;
  const t0 = meta.startAt ?? 0;
  const wins: [number, number][] = [[t0, t0 + 1.4]];
  for (const s of meta.steps) wins.push([Math.max(t0, s.t - LEAD), (s.tEnd ?? s.t) + TAIL]);
  if (meta.resultAt != null) wins.push([meta.resultAt - 0.3, end]);
  wins.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const w of wins) {
    const last = merged[merged.length - 1];
    if (last && w[0] <= last[1] + 0.25) last[1] = Math.max(last[1], w[1]);
    else merged.push([w[0], Math.min(w[1], end)]);
  }
  const raw: { start: number; end: number; rate: number }[] = [];
  merged.forEach((w, i) => {
    if (i > 0) {
      const gapStart = merged[i - 1][1];
      const gap = w[0] - gapStart;
      if (gap > 0.05) raw.push({ start: gapStart, end: w[0], rate: gap <= 1.2 ? 1 : clamp(gap / 0.9, 1, 12) });
    }
    raw.push({ start: w[0], end: w[1], rate: w[1] - w[0] > 2.5 ? liveRate : 1 });
  });
  const segs: Seg[] = [];
  let f = 0;
  for (const r of raw) {
    const n = Math.max(1, Math.round(((r.end - r.start) / r.rate) * fps));
    segs.push({ ...r, f0: f, f1: f + n });
    f += n;
  }
  return { segs, total: f };
}

export const mapT = (segs: Seg[], t: number): number => {
  for (const s of segs) {
    if (t >= s.start && t <= s.end) return s.f0 + ((t - s.start) / (s.end - s.start)) * (s.f1 - s.f0);
  }
  if (t < segs[0].start) return 0;
  return segs[segs.length - 1].f1;
};

// Keep the action shot to ~40s: if the real flow is longer, play the live stretches a bit faster.
const MAX_ACTION = 40 * 30;
export function plan(meta: StudioMeta, fps: number) {
  for (const r of [1, 1.35, 1.7, 2.1]) {
    const p = buildSegments(meta, fps, r);
    if (p.total <= MAX_ACTION) return p;
  }
  return buildSegments(meta, fps, 2.6);
}

export const promoDuration = (meta: StudioMeta, fps: number) =>
  OPEN_D + plan(meta, fps).total + RESULT_D + OUTRO_D;

// ─────────────────────────────── 1. OPEN ───────────────────────────────
const CARD_W = 1920;
const CARD_H = 1080;
const CARD_R = 28;

const Open: React.FC<{ meta: StudioMeta }> = ({ meta }) => {
  const f = useCurrentFrame();
  const spotEase = bz(EASE.move);
  const sx = interpolate(f, [4, 8, 16, 22, 28, 48], [24, 24, 72, 40, 50, 50], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: spotEase });
  const sy = interpolate(f, [4, 8, 16, 22, 28, 48], [30, 30, 48, 62, 54, 50], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: spotEase });
  const spotOn = ramp(f, 2, 10);
  const pool = interpolate(f, [22, 32, 48], [1500, 1000, 860], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: spotEase });
  const pulse = interpolate(f, [32, 36, 41], [0, 0.06, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const vignette = interpolate(f, [22, 32, 48], [0.16, 0.3, 0.4], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const fadeOutSpot = 1 - ramp(f, 104, 128);

  // camera: wide & straight → oblique push (16f) → hold → ease back to straight (reseat)
  const push = ramp(f, 30, 46, bz(EASE.move));
  const back = ramp(f, 108, 128, bz(EASE.settle));
  const k = push * (1 - back);
  const zoom = 0.62 + (0.68 - 0.62) * push + (0.72 - 0.68) * back;
  const rotY = 14 * k;
  const rotX = 3 * k;
  const camY = 40 * back; // card ends slightly low so the title row sits above it

  // card: rise (overshoot) → hover bob → reseat
  const rise = ramp(f, 46, 56, bz(EASE.pop));
  const reseat = ramp(f, 108, 126, bz(EASE.settle));
  const lift = rise * (1 - reseat);
  const z = 110 * lift + Math.sin(((f - 56) / 40) * Math.PI * 2) * 4 * lift;
  const shadow = `0 ${10 * lift}px ${20 + 20 * lift}px rgba(0,0,0,${0.35 + 0.2 * lift}), 0 ${50 * lift}px ${110 * lift}px rgba(34,211,238,${0.18 * lift})`;

  // beam: two laps, fast+bright then slow+weak (lap1 60→74, lap2 80→100)
  const b1 = ramp(f, 60, 74, Easing.linear);
  const b2 = ramp(f, 80, 100, bz([0.4, 0, 0.4, 1]));
  const beam1 = f >= 59 && f <= 75;
  const beam2 = f >= 79 && f <= 101;
  const trail = interpolate(f, [100, 112], [0.4, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const titleIn = ramp(f, 100, 118, bz(EASE.move));
  const macroIn = ramp(f, 0, 8);

  return (
    <AbsoluteFill style={{ background: T.bg, opacity: macroIn }}>
      <AbsoluteFill style={{ perspective: 1400, perspectiveOrigin: '50% 50%' }}>
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: CARD_W,
            height: CARD_H,
            transformStyle: 'preserve-3d',
            transform: `translateY(${camY}px) scale(${zoom}) rotateX(${rotX}deg) rotateY(${rotY}deg)`,
            transformOrigin: '50% 50%',
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              transform: `translateZ(${z}px)`,
              transformStyle: 'preserve-3d',
            }}
          >
            <div style={{ position: 'absolute', inset: 0, borderRadius: CARD_R, overflow: 'hidden', boxShadow: shadow, border: '1px solid rgba(255,255,255,0.08)' }}>
              <Img src={staticFile(meta.open)} style={{ width: '100%', height: '100%', display: 'block' }} />
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(160deg, rgba(255,255,255,0.12), transparent 40%)', opacity: lift }} />
            </div>
            {(beam1 || beam2) && lift > 0.4 ? (
              <svg
                width={CARD_W + 8}
                height={CARD_H + 8}
                viewBox={`0 0 ${CARD_W + 8} ${CARD_H + 8}`}
                style={{
                  position: 'absolute',
                  left: -4,
                  top: -4,
                  overflow: 'visible',
                  opacity: beam1 ? 1 : 0.6,
                  filter: `drop-shadow(0 0 10px ${T.accent}) drop-shadow(0 0 28px ${T.accentSoft})`,
                }}
              >
                <rect x={4} y={4} width={CARD_W} height={CARD_H} rx={CARD_R} fill="none" stroke={T.accent} strokeWidth={beam1 ? 8 : 5} strokeLinecap="round" pathLength={1} strokeDasharray="0.14 1" strokeDashoffset={-(beam1 ? b1 : b2)} />
                <rect x={4} y={4} width={CARD_W} height={CARD_H} rx={CARD_R} fill="none" stroke="#e8fdff" strokeWidth={beam1 ? 3.5 : 2.5} strokeLinecap="round" pathLength={1} strokeDasharray="0.14 1" strokeDashoffset={-(beam1 ? b1 : b2)} />
              </svg>
            ) : null}
            {trail > 0.01 ? <div style={{ position: 'absolute', inset: -4, borderRadius: CARD_R + 4, border: `2px solid ${T.accent}`, opacity: trail }} /> : null}
          </div>
        </div>
      </AbsoluteFill>

      {/* roving → locking spotlight, dims the surround */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(${pool * (1 + pulse)}px ${pool * 0.78 * (1 + pulse)}px at ${sx}% ${sy}%, rgba(34,211,238,0.14), rgba(34,211,238,0.03) 45%, rgba(0,0,0,${vignette * spotOn}) 100%)`,
          opacity: spotOn * fadeOutSpot,
          pointerEvents: 'none',
        }}
      />

      {/* title row above the settled card */}
      <div
        style={{
          position: 'absolute',
          left: 276,
          right: 276,
          top: 40,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          fontFamily: T.font,
          opacity: titleIn,
          transform: `translateY(${(1 - titleIn) * 14}px)`,
        }}
      >
        <span style={{ fontSize: 68, fontWeight: 720, letterSpacing: '-0.02em', color: T.ink }}>{meta.name}</span>
        <span style={{ fontSize: 34, fontWeight: 500, color: T.inkDim }}>{meta.tagline}</span>
      </div>
    </AbsoluteFill>
  );
};

// ─────────────────────────────── 2. ACTION ───────────────────────────────
type CamKey = { f: number; cx: number; cy: number; zoom: number };

const ZOOM_MIN = 1.3;
const ZOOM_MAX = 1.8; // source is 1080p, so cap zoom to keep UI text crisp

const keyFor = (s: Step): { cx: number; cy: number; zoom: number } | null => {
  if (!s.bbox) return null;
  const { x, y, w, h } = s.bbox;
  const zoom = clamp(1050 / Math.max(w, h * 1.9), ZOOM_MIN, ZOOM_MAX);
  const cx = clamp(x + w / 2, 960 / zoom, 1920 - 960 / zoom);
  const cy = clamp(y + h / 2, 540 / zoom, 1080 - 540 / zoom);
  return { cx, cy, zoom };
};

export function buildCamera(meta: StudioMeta, segs: Seg[], total: number): CamKey[] {
  const keys: CamKey[] = [{ f: 0, cx: 960, cy: 540, zoom: 1 }];
  let lastHold = 0;
  for (const s of meta.steps) {
    const k = keyFor(s);
    if (!k) continue;
    const at = mapT(segs, s.t);
    const endF = mapT(segs, s.tEnd ?? s.t) + 20;
    const arrive = Math.max(lastHold + 10, at - 16);
    if (arrive >= endF) continue;
    keys.push({ f: arrive, ...k });
    keys.push({ f: endF, ...k });
    lastHold = endF;
  }
  const fin = meta.resultAt != null ? mapT(segs, meta.resultAt) : total;
  keys.push({ f: Math.max(lastHold + 12, fin - 8), cx: 960, cy: 540, zoom: 1 });
  keys.push({ f: total, cx: 960, cy: 540, zoom: 1 });
  return keys;
}

const camAt = (keys: CamKey[], f: number) => {
  let a = keys[0];
  let b = keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i++) {
    if (f >= keys[i].f && f <= keys[i + 1].f) {
      a = keys[i];
      b = keys[i + 1];
      break;
    }
  }
  const t = a.f === b.f ? 1 : interpolate(f, [a.f, b.f], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: bz(EASE.move) });
  return { cx: a.cx + (b.cx - a.cx) * t, cy: a.cy + (b.cy - a.cy) * t, zoom: a.zoom + (b.zoom - a.zoom) * t };
};

const DEFAULT_CAPTION: Record<string, string> = {
  type: 'Describe what you want',
  click: 'One click to generate',
  upload: 'Drop in your media',
};

const Caption: React.FC<{ text: string; from: number; to: number }> = ({ text, from, to }) => {
  const f = useCurrentFrame();
  const a = ramp(f, from, from + 8) * (1 - ramp(f, to - 8, to));
  if (a <= 0) return null;
  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: BAND,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        opacity: a,
        transform: `translateY(${(1 - a) * -10}px)`,
        pointerEvents: 'none',
      }}
    >
      <div style={{ fontFamily: T.font, fontSize: 58, fontWeight: 680, letterSpacing: '-0.01em', color: T.ink }}>
        <span style={{ color: T.accent, marginRight: 18 }}>●</span>
        {text}
      </div>
    </div>
  );
};

const Action: React.FC<{ meta: StudioMeta; segs: Seg[]; total: number; fps: number }> = ({ meta, segs, total, fps }) => {
  const f = useCurrentFrame();
  const keys = React.useMemo(() => buildCamera(meta, segs, total), [meta, segs, total]);
  const c = camAt(keys, f);
  const ci = ramp(f, 0, 10);
  const stepMode = meta.captionMode !== 'intro';
  return (
    <AbsoluteFill style={{ background: T.bg, opacity: ci }}>
      <FramedCard>
        <div
          style={{
            position: 'absolute',
            width: 1920,
            height: 1080,
            transformOrigin: '0 0',
            transform: `scale(${CARD_SCALE}) translate(${960 - c.cx * c.zoom}px, ${540 - c.cy * c.zoom}px) scale(${c.zoom})`,
          }}
        >
          {segs.map((s, i) => (
            <Sequence key={i} from={s.f0} durationInFrames={s.f1 - s.f0}>
              <OffthreadVideo
                src={staticFile(meta.video)}
                muted
                startFrom={Math.round(s.start * fps)}
                playbackRate={s.rate}
                style={{ position: 'absolute', width: 1920, height: 1080 }}
              />
            </Sequence>
          ))}
        </div>
      </FramedCard>
      {stepMode
        ? meta.steps.map((s, i) => {
            const text = s.caption ?? DEFAULT_CAPTION[s.kind];
            if (!text) return null;
            const from = mapT(segs, s.t) - 8;
            const to = Math.max(from + 40, mapT(segs, s.tEnd ?? s.t) + 28);
            return <Caption key={i} text={text} from={from} to={to} />;
          })
        : meta.intro
          ? <Caption text={meta.intro} from={6} to={Math.min(total - 10, 150)} />
          : null}
      {segs.some((s) => s.rate > 2) ? <SpeedChip segs={segs} /> : null}
    </AbsoluteFill>
  );
};

const SpeedChip: React.FC<{ segs: Seg[] }> = ({ segs }) => {
  const f = useCurrentFrame();
  const seg = segs.find((s) => f >= s.f0 && f < s.f1 && s.rate > 2);
  if (!seg) return null;
  const a = ramp(f, seg.f0, seg.f0 + 6) * (1 - ramp(f, seg.f1 - 6, seg.f1));
  return (
    <div
      style={{
        position: 'absolute',
        right: 56,
        top: 34,
        fontFamily: T.font,
        fontSize: 34,
        fontWeight: 650,
        color: T.accent,
        padding: '8px 20px',
        borderRadius: 999,
        background: 'rgba(7,9,12,0.78)',
        border: `1px solid ${T.accentSoft}`,
        opacity: a,
      }}
    >
      {Math.round(seg.rate)}× speed
    </div>
  );
};

// ─────────────────────────────── 3. RESULT ───────────────────────────────
const ResultScene: React.FC<{ meta: StudioMeta }> = ({ meta }) => {
  const f = useCurrentFrame();
  const box = meta.resultBox;
  // Crash-zoom onto the result only when we know where it is; otherwise a slow push so we never fly into empty space.
  const zt = box ? clamp(1150 / Math.max(box.w, box.h * 1.7), 1.25, 2.1) : 1.05;
  const tx = box ? clamp(box.x + box.w / 2, 960 / zt, 1920 - 960 / zt) : 960;
  const ty = box ? clamp(box.y + box.h / 2, 540 / zt, 1080 - 540 / zt) : 540;
  const zoom = box
    ? interpolate(f, [36, 42, 48], [1, zt, zt * 0.94], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: bz(EASE.crash) })
    : interpolate(f, [0, RESULT_D], [1, zt], { extrapolateRight: 'clamp', easing: Easing.out(Easing.quad) });
  const cx = box ? interpolate(f, [36, 42], [960, tx], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.quad) }) : 960;
  const cy = box ? interpolate(f, [36, 42], [540, ty], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.quad) }) : 540;
  const scene = (
    <AbsoluteFill style={{ background: T.bg, overflow: 'hidden' }}>
      <FramedCard>
        <div style={{ position: 'absolute', width: 1920, height: 1080, transformOrigin: '0 0', transform: `scale(${CARD_SCALE}) translate(${960 - cx * zoom}px, ${540 - cy * zoom}px) scale(${zoom})` }}>
          <Img src={staticFile(meta.result)} style={{ width: 1920, height: 1080 }} />
        </div>
      </FramedCard>
    </AbsoluteFill>
  );
  const cap = ramp(f, 40, 52, bz(EASE.move));
  return (
    <AbsoluteFill>
      {box && f >= 34 && f <= 46 ? <CameraMotionBlur shutterAngle={200} samples={20}>{scene}</CameraMotionBlur> : scene}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: BAND, display: 'flex', justifyContent: 'center', alignItems: 'center', opacity: cap, transform: `translateY(${(1 - cap) * -10}px)` }}>
        <div style={{ fontFamily: T.font, fontSize: 58, fontWeight: 680, color: T.ink }}>
          <span style={{ color: T.accent, marginRight: 18 }}>●</span>
          {meta.resultCaption ?? 'Your result, ready in seconds'}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ─────────────────────────────── 4. OUTRO ───────────────────────────────
const Outro: React.FC<{ meta: StudioMeta }> = ({ meta }) => {
  const f = useCurrentFrame();
  const a = ramp(f, 0, 16, bz(EASE.move));
  const settle = interpolate(f, [0, 22], [1.1, 1], { extrapolateRight: 'clamp', easing: bz(EASE.settle) });
  const rule = ramp(f, 14, 40, bz(EASE.move));
  const sub = ramp(f, 26, 44, bz(EASE.move));
  return (
    <AbsoluteFill style={{ background: T.bg, alignItems: 'center', justifyContent: 'center', fontFamily: T.font }}>
      <div style={{ opacity: a, transform: `scale(${settle})`, textAlign: 'center' }}>
        <div style={{ fontSize: 132, fontWeight: 760, letterSpacing: '-0.03em', color: T.ink }}>SmartVideo GO</div>
        <div style={{ margin: '26px auto 0', height: 6, width: 520 * rule, borderRadius: 3, background: `linear-gradient(90deg, ${T.accent}, ${T.violet})` }} />
        <div style={{ marginTop: 30, fontSize: 52, fontWeight: 560, color: T.inkDim, opacity: sub, transform: `translateY(${(1 - sub) * 12}px)` }}>{meta.name}</div>
      </div>
    </AbsoluteFill>
  );
};

// ─────────────────────────────── root ───────────────────────────────
// `duck` lowers a sound effect while the narration is speaking (global frame in, 0..1 gain out).
const sfxBase = (file: string, from: number, volume = 0.6, duck?: (g: number) => number) => (
  <Sequence from={Math.max(0, from)} durationInFrames={90} key={`${file}-${from}`}>
    <Audio src={staticFile(`sfx/${file}`)} volume={duck ? (f) => volume * duck(Math.max(0, from) + f) : volume} />
  </Sequence>
);

export const StudioPromo: React.FC<PromoProps> = ({ meta, bgm, voice, voiceSec = 0 }) => {
  const fps = T.fps;
  const vEnd = VOICE_FROM + Math.round(voiceSec * fps);
  const duck = (g: number) => (voice && g >= VOICE_FROM - 4 && g <= vEnd + 4 ? 0.35 : 1);
  const sfx = (file: string, from: number, volume = 0.6) => sfxBase(file, from, volume, duck);
  const { segs, total } = React.useMemo(() => plan(meta, fps), [meta, fps]);
  const a0 = OPEN_D;
  const r0 = a0 + total;
  const o0 = r0 + RESULT_D;
  const keys = React.useMemo(() => buildCamera(meta, segs, total), [meta, segs, total]);
  const flyArrivals = keys.filter((k, i) => i > 0 && i % 2 === 1 && k.zoom > 1.01).map((k) => a0 + k.f);

  return (
    <AbsoluteFill style={{ background: T.bg }}>
      <style>{`@font-face{font-family:'AppSans';src:url(${staticFile('fonts/personalization-sans-latin.woff2')}) format('woff2');font-weight:100 900;}`}</style>
      <Sequence from={0} durationInFrames={OPEN_D}>
        <Open meta={meta} />
      </Sequence>
      <Sequence from={a0} durationInFrames={total}>
        <Action meta={meta} segs={segs} total={total} fps={fps} />
      </Sequence>
      <Sequence from={r0} durationInFrames={RESULT_D}>
        <ResultScene meta={meta} />
      </Sequence>
      <Sequence from={o0} durationInFrames={OUTRO_D}>
        <Outro meta={meta} />
      </Sequence>

      {/* sound: whoosh on the push-in, sparkle on the beam, snap on reseat; taps on real clicks;
          camera whooshes on flights; impact on the crash-zoom; snap on the lockup */}
      {sfx('whoosh-big.mp3', 30, 0.55)}
      {sfx('sparkle.mp3', 60, 0.4)}
      {sfx('transition-snap.mp3', 126, 0.45)}
      {meta.steps.filter((s) => s.kind === 'click').map((s) => sfx('switch-tap.mp3', a0 + mapT(segs, s.t), 0.7))}
      {flyArrivals.map((f) => sfx('air-woosh-quick.mp3', f - 4, 0.28))}
      {sfx('impact-zoom-quick.mp3', r0 + 36, 0.7)}
      {sfx('sparkle.mp3', r0 + 54, 0.35)}
      {sfx('transition-snap.mp3', o0 + 2, 0.5)}
      {voice ? (
        <Sequence from={VOICE_FROM} durationInFrames={Math.ceil(voiceSec * fps) + 6}>
          <Audio src={staticFile(voice)} volume={1} />
        </Sequence>
      ) : null}
      {bgm ? (
        <Audio src={staticFile(bgm)} volume={(f) => 0.22 * interpolate(f, [0, 20, promoDuration(meta, fps) - 30, promoDuration(meta, fps)], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} />
      ) : null}
    </AbsoluteFill>
  );
};
