import React from 'react';
import { AbsoluteFill, Audio, Easing, Freeze, Sequence, OffthreadVideo, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { T } from '../tokens';

export type TrackEvent = { k: 'move' | 'click' | 'hover'; t: number; x: number; y: number; w: number; h: number };
export type Callout = { t: number; text: string };
export type SegmentProps = {
  src: string; srcStart: number; srcDur: number; speed: number; durationSec: number;
  audio?: string; audioDelay?: number;
  events: TrackEvent[]; callouts?: Callout[];
  title: string; sub?: string; index?: number; total?: number;
  sfx?: boolean;
};

const SRC_W = 1440, SRC_H = 810, OUT_W = 1920, OUT_H = 1080, BASE = OUT_W / SRC_W;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = Easing.bezier(0.35, 0, 0.2, 1);

type Focus = { s: number; cx: number; cy: number; z: number; k: string; box: TrackEvent };

// Output-time focus points from the recorded clicks/hovers inside the clip window.
const buildFocus = (p: SegmentProps): Focus[] => p.events
  .filter((e) => e.k !== 'move' && e.t >= p.srcStart && e.t <= p.srcStart + p.srcDur)
  .map((e) => ({ s: (e.t - p.srcStart) / p.speed, cx: e.x + e.w / 2, cy: e.y + e.h / 2, z: clamp(700 / Math.max(e.w, e.h * 1.6), 1.45, 2.2), k: e.k, box: e }));

const camera = (focus: Focus[], s: number, total: number) => {
  // Slow push-in baseline so nothing is ever static.
  const drift = 1 + 0.05 * (s / Math.max(total, 1));
  let z = drift, cx = SRC_W / 2, cy = SRC_H / 2;
  if (focus.length) {
    const LEAD = 0.55, TAIL = 1.1;
    let best = 0, bcx = cx, bcy = cy, bz = 1, wsum = 0;
    for (const f of focus) {
      const w = s < f.s ? ease(clamp(1 - (f.s - s) / LEAD, 0, 1)) : ease(clamp(1 - (s - f.s) / TAIL, 0, 1));
      if (w <= 0) continue;
      wsum += w; bcx += (f.cx - bcx) * (w / wsum); bcy += (f.cy - bcy) * (w / wsum); bz += (f.z - bz) * (w / wsum); best = Math.max(best, w);
    }
    if (best > 0) { z = drift + (bz - drift) * best; cx = SRC_W / 2 + (bcx - SRC_W / 2) * best; cy = SRC_H / 2 + (bcy - SRC_H / 2) * best; }
  }
  const S = BASE * z;
  const tx = clamp(OUT_W / 2 - cx * S, OUT_W - SRC_W * S, 0);
  const ty = clamp(OUT_H / 2 - cy * S, OUT_H - SRC_H * S, 0);
  return { S, tx, ty };
};

export const segmentFrames = (p: SegmentProps, fps: number) => Math.round(p.durationSec * fps);

export const Segment: React.FC<SegmentProps> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = frame / fps;
  const total = p.durationSec;
  const focus = React.useMemo(() => buildFocus(p), [p]);
  const cam = camera(focus, s, total);

  // Subtle impact shake on clicks.
  let sx = 0, sy = 0;
  for (const f of focus) if (f.k === 'click') { const d = s - f.s; if (d >= 0 && d < 0.22) { const a = (1 - d / 0.22) * 3.2; sx += Math.sin(d * 90) * a; sy += Math.cos(d * 70) * a; } }

  // Intro punch + wipe.
  const intro = interpolate(frame, [0, 10], [1.1, 1], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const wipe = interpolate(frame, [0, 14], [-110, 120], { extrapolateRight: 'clamp', easing: ease });
  const fadeOut = interpolate(frame, [segmentFrames(p, fps) - 5, segmentFrames(p, fps)], [1, 0.0], { extrapolateLeft: 'clamp' });

  const videoLayer = (
    <div style={{ position: 'absolute', left: 0, top: 0, width: SRC_W, height: SRC_H, transformOrigin: '0 0', transform: `translate(${cam.tx + sx}px, ${cam.ty + sy}px) scale(${cam.S})` }}>
      {(() => {
        const holdAt = Math.max(1, Math.floor((p.srcDur / p.speed) * fps) - 2);
        const vid = <OffthreadVideo src={staticFile(p.src)} startFrom={Math.round(p.srcStart * fps)} playbackRate={p.speed} muted style={{ width: SRC_W, height: SRC_H }} />;
        return frame >= holdAt ? <Freeze frame={holdAt}>{vid}</Freeze> : vid;
      })()}
      {focus.map((f, i) => {
        const d = s - f.s; const win = f.k === 'click' ? [-0.25, 1.1] : [-0.15, 0.9];
        if (d < win[0] || d > win[1]) return null;
        const a = interpolate(d, [win[0], 0, win[1] - 0.35, win[1]], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
        const b = f.box; const pad = 10; const big = b.w * b.h > SRC_W * SRC_H * 0.35;
        const ring = (
          <div key={'r' + i} style={{ position: 'absolute', left: b.x - pad, top: b.y - pad, width: b.w + pad * 2, height: b.h + pad * 2, borderRadius: 14, border: `${3 / cam.S * 1.2}px solid ${T.accent}`, opacity: a, boxShadow: `0 0 ${24 / cam.S * 1.2}px ${T.accent}, inset 0 0 ${18 / cam.S}px ${T.accentSoft}, 0 0 0 4000px rgba(4,6,9,${big ? 0 : 0.3 * a})` }} />
        );
        const rp = d >= 0 && d < 0.7 && f.k === 'click' ? (
          <div key={'p' + i} style={{ position: 'absolute', left: f.cx - 90, top: f.cy - 90, width: 180, height: 180, borderRadius: '50%', border: `${4 / cam.S * 1.2}px solid ${T.violet}`, opacity: 1 - d / 0.7, transform: `scale(${0.1 + d * 1.5})`, boxShadow: `0 0 20px ${T.violet}` }} />
        ) : null;
        return <React.Fragment key={i}>{ring}{rp}</React.Fragment>;
      })}
    </div>
  );

  const lt = interpolate(s, [0.25, 0.7, 4.2, 4.7], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const clicks = focus.filter((f) => f.k === 'click').map((f) => f.s).filter((t, i, a) => i === 0 || t - a[i - 1] > 0.45);

  return (
    <AbsoluteFill style={{ background: T.bg, fontFamily: T.font, opacity: fadeOut }}>
      <AbsoluteFill style={{ transform: `scale(${intro})` }}>{videoLayer}</AbsoluteFill>
      {/* vignette */}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 62%, rgba(0,0,0,0.38) 100%)', pointerEvents: 'none' }} />
      {/* wipe bar */}
      <div style={{ position: 'absolute', top: 0, bottom: 0, left: `${wipe}%`, width: '18%', transform: 'skewX(-14deg)', background: `linear-gradient(90deg, rgba(34,211,238,0), ${T.accent}, rgba(168,85,247,0.9), rgba(168,85,247,0))`, opacity: 0.85, mixBlendMode: 'screen' }} />
      {/* counter pill */}
      {p.index ? (
        <div style={{ position: 'absolute', top: 74, right: 48, padding: '10px 18px', borderRadius: 999, background: 'rgba(7,9,12,0.78)', border: `1.5px solid ${T.accent}`, color: T.ink, fontWeight: 800, fontSize: 24, letterSpacing: 2, opacity: interpolate(s, [0.2, 0.6], [0, 1], { extrapolateRight: 'clamp' }), boxShadow: `0 0 22px ${T.accentSoft}` }}>
          <span style={{ color: T.accent }}>STUDIO {String(p.index).padStart(2, '0')}</span> <span style={{ opacity: 0.6 }}>/ {p.total}</span>
        </div>
      ) : null}
      {/* lower third */}
      <div style={{ position: 'absolute', left: 48, top: 126, display: 'flex', alignItems: 'stretch', gap: 16, opacity: lt, transform: `translateX(${(1 - lt) * -60}px)` }}>
        <div style={{ width: 8, borderRadius: 4, background: `linear-gradient(${T.accent}, ${T.violet})` }} />
        <div style={{ padding: '10px 22px 12px 4px' }}>
          <div style={{ fontSize: 50, fontWeight: 900, color: T.ink, letterSpacing: -1, textShadow: '0 4px 24px rgba(0,0,0,0.9)' }}>{p.title}</div>
          {p.sub ? <div style={{ fontSize: 26, fontWeight: 600, color: T.accent, marginTop: 2, textShadow: '0 3px 16px rgba(0,0,0,0.9)' }}>{p.sub}</div> : null}
        </div>
      </div>
      {/* callouts */}
      {(p.callouts || []).map((c, i) => {
        const d = s - c.t; if (d < 0 || d > 2.4) return null;
        const pop = interpolate(d, [0, 0.18, 0.3], [0.4, 1.12, 1], { extrapolateRight: 'clamp' });
        const o = interpolate(d, [0, 0.12, 2.0, 2.4], [0, 1, 1, 0], { extrapolateRight: 'clamp' });
        return (
          <div key={i} style={{ position: 'absolute', left: '50%', top: 120, transform: `translateX(-50%) scale(${pop})`, opacity: o, padding: '14px 30px', borderRadius: 16, background: `linear-gradient(135deg, ${T.accent}, ${T.violet})`, color: '#05080b', fontWeight: 900, fontSize: 40, letterSpacing: -0.5, boxShadow: '0 12px 50px rgba(34,211,238,0.35)' }}>{c.text}</div>
        );
      })}
      {/* progress */}
      <div style={{ position: 'absolute', left: 0, bottom: 0, height: 6, width: `${(s / total) * 100}%`, background: `linear-gradient(90deg, ${T.accent}, ${T.violet})` }} />
      {/* audio */}
      {p.audio ? <Sequence from={Math.round((p.audioDelay ?? 0.5) * fps)}><Audio src={staticFile(p.audio)} /></Sequence> : null}
      {p.sfx !== false ? <Sequence from={0} durationInFrames={40}><Audio src={staticFile('sfx/whoosh-big.mp3')} volume={0.45} /></Sequence> : null}
      {p.sfx !== false ? clicks.map((t, i) => <Sequence key={i} from={Math.round(t * fps)} durationInFrames={20}><Audio src={staticFile('sfx/switch-tap.mp3')} volume={0.3} /></Sequence>) : null}
    </AbsoluteFill>
  );
};
