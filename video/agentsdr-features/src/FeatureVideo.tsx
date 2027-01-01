// One short video per SmartAgentSDR feature. Shot recipes from video-shotcraft:
//   title      opening/letterspace-materialize (wide tracking settling into the word)
//   page       opening/spotlight-hero-card (spotlight finds the control, side-on 2.5D push)
//   punch      camera/crash-zoom-punch (6f ease-in, small rebound, motion blur on the push only)
//   how to use the app's own help text, landing with a value stagger
//   outro      outro/logo-shrink-wordmark-lockup (ring collapses to a dot, letters slide in)
import { AbsoluteFill, Audio, Easing, Img, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { CameraMotionBlur } from '@remotion/motion-blur';
import features from './features.json';
import layout from './layout.json';

type Brand = 'remix' | 'ohb';
const THEMES = {
  remix: { bg: '#050505', panel: '#101010', accent: '#d9ff00', second: '#d9ff00' },
  ohb: { bg: '#050505', panel: '#101014', accent: '#22d3ee', second: '#a855f7' },
};
const FONT = 'Inter, "Helvetica Neue", Arial, sans-serif';
const TITLE = 90, PAGE = 120, PUNCH = 75, HOW = 180, OUTRO = 60;
export const DURATION = TITLE + PAGE + PUNCH + HOW + OUTRO;

const ramp = (f: number, a: number, b: number, from = 0, to = 1, easing = Easing.bezier(0.33, 0, 0.15, 1)) =>
  interpolate(f, [a, b], [from, to], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing });

type Theme = (typeof THEMES)[Brand];
type Box = { x: number; y: number; w: number; h: number };
type Props = { id: string; brand: Brand };

const Title: React.FC<{ name: string; what: string; t: Theme }> = ({ name, what, t }) => {
  const f = useCurrentFrame();
  const p = ramp(f, 4, 40);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(900px 500px at 50% 42%, ${t.second}22, ${t.bg})`, alignItems: 'center', justifyContent: 'center', padding: 140, textAlign: 'center' }}>
      <div style={{ color: t.accent, fontSize: 28, fontWeight: 600, letterSpacing: '0.5em', opacity: p, marginBottom: 34 }}>SMARTAGENTSDR</div>
      <div style={{ color: '#fff', fontSize: name.length > 20 ? 96 : 130, fontWeight: 700, lineHeight: 1.1, opacity: p, letterSpacing: `${ramp(f, 4, 50, 0.45, -0.01)}em`, filter: `blur(${(1 - p) * 10}px)` }}>{name}</div>
      <div style={{ width: ramp(f, 30, 55, 0, 220), height: 5, background: t.accent, borderRadius: 3, margin: '38px 0' }} />
      <div style={{ color: '#d4d4d8', fontSize: 40, lineHeight: 1.45, maxWidth: 1350, opacity: ramp(f, 30, 50), transform: `translateY(${ramp(f, 30, 50, 18, 0)}px)` }}>{what}</div>
    </AbsoluteFill>
  );
};

// A screenshot (1920x1080 CSS px, captured at 2x) under a pan/zoom camera with optional tilt.
const Shot: React.FC<{ src: string; cx: number; cy: number; zoom: number; rotY?: number; rotX?: number; children?: React.ReactNode }> = ({ src, cx, cy, zoom, rotY = 0, rotX = 0, children }) => (
  <AbsoluteFill style={{ perspective: 1600 }}>
    <div style={{ position: 'absolute', width: 1920, height: 1080, transformOrigin: `${cx}px ${cy}px`, transform: `translate(${960 - cx}px, ${540 - cy}px) scale(${zoom}) rotateY(${rotY}deg) rotateX(${rotX}deg)` }}>
      <Img src={staticFile(src)} style={{ position: 'absolute', width: 1920, height: 1080 }} />
      {children}
    </div>
  </AbsoluteFill>
);

const ring = (b: Box, color: string, o: number): React.CSSProperties => ({ position: 'absolute', left: b.x - 10, top: b.y - 10, width: b.w + 20, height: b.h + 20, borderRadius: 14, border: `3px solid ${color}`, boxShadow: `0 0 34px ${color}88`, opacity: o });
const centre = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
// Keep the frame filled when zoomed in.
const clampTo = (v: number, size: number, zoom: number) => Math.min(size - size / 2 / zoom, Math.max(size / 2 / zoom, v));

const Page: React.FC<{ src: string; focus: Box; t: Theme }> = ({ src, focus, t }) => {
  const f = useCurrentFrame();
  const c = centre(focus);
  const push = ramp(f, 40, 105);
  const zoom = interpolate(push, [0, 1], [0.86, 1.25]);
  const cx = interpolate(push, [0, 1], [960, clampTo(c.x, 1920, 1.25)]);
  const cy = interpolate(push, [0, 1], [540, clampTo(c.y, 1080, 1.25)]);
  // spotlight wanders over two stops, then locks on the control
  const sx = interpolate(f, [0, 18, 34, 52], [520, 1350, 800, c.x], { extrapolateRight: 'clamp', easing: Easing.inOut(Easing.quad) });
  const sy = interpolate(f, [0, 18, 34, 52], [300, 420, 760, c.y], { extrapolateRight: 'clamp', easing: Easing.inOut(Easing.quad) });
  const r = ramp(f, 30, 58, 620, Math.max(360, focus.w));
  return (
    <AbsoluteFill style={{ background: t.bg, opacity: ramp(f, 0, 10) }}>
      <Shot src={src} cx={cx} cy={cy} zoom={zoom} rotY={interpolate(push, [0, 1], [0, focus.x > 960 ? -11 : 11])} rotX={push * 3}>
        <AbsoluteFill style={{ background: `radial-gradient(circle ${r}px at ${sx}px ${sy}px, transparent 0%, transparent 55%, rgba(0,0,0,${ramp(f, 0, 50, 0.16, 0.48)}) 100%)` }} />
        <div style={ring(focus, t.accent, ramp(f, 56, 70))} />
      </Shot>
    </AbsoluteFill>
  );
};

const PunchScene: React.FC<{ src: string; focus: Box; t: Theme }> = ({ src, focus, t }) => {
  const f = useCurrentFrame();
  const c = centre(focus);
  const peak = Math.max(1.7, Math.min(2.4, 760 / focus.w));
  const zoom = interpolate(f, [14, 20, 25], [1, peak, peak * 0.95], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.55, 0, 0.7, 1) });
  const cx = ramp(f, 14, 20, 960, clampTo(c.x, 1920, peak * 0.95), Easing.in(Easing.quad));
  const cy = ramp(f, 14, 20, 540, clampTo(c.y, 1080, peak * 0.95), Easing.in(Easing.quad));
  return (
    <AbsoluteFill style={{ background: t.bg }}>
      <Shot src={src} cx={cx} cy={cy} zoom={zoom}><div style={ring(focus, t.accent, 1)} /></Shot>
    </AbsoluteFill>
  );
};
const Punch: React.FC<{ src: string; focus: Box; t: Theme }> = (props) => {
  const f = useCurrentFrame();
  return f >= 12 && f <= 22 ? <CameraMotionBlur shutterAngle={200} samples={12}><PunchScene {...props} /></CameraMotionBlur> : <PunchScene {...props} />;
};

const How: React.FC<{ src: string; name: string; use: string; needs: string; t: Theme }> = ({ src, name, use, needs, t }) => {
  const f = useCurrentFrame();
  const row = (at: number): React.CSSProperties => ({ opacity: ramp(f, at, at + 14), transform: `translateY(${ramp(f, at, at + 14, 22, 0)}px)` });
  const label: React.CSSProperties = { color: t.accent, fontSize: 24, fontWeight: 700, letterSpacing: '0.28em', marginBottom: 14 };
  return (
    <AbsoluteFill style={{ background: t.bg }}>
      <AbsoluteFill style={{ opacity: 0.3, filter: `blur(${ramp(f, 0, 18, 0, 9)}px)` }}><Shot src={src} cx={960} cy={540} zoom={ramp(f, 0, 180, 1.04, 1.1, Easing.linear)} /></AbsoluteFill>
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: 1240, background: `${t.panel}f2`, border: `2px solid ${t.accent}55`, borderRadius: 28, padding: '70px 84px', boxShadow: '0 40px 120px rgba(0,0,0,.65)', transform: `scale(${ramp(f, 0, 16, 0.92, 1, Easing.bezier(0.2, 1.25, 0.3, 1))})`, opacity: ramp(f, 0, 10) }}>
          <div style={{ color: '#fff', fontSize: 62, fontWeight: 700, marginBottom: 44, ...row(6) }}>{name}</div>
          <div style={row(18)}><div style={label}>HOW TO USE</div><div style={{ color: '#fafafa', fontSize: 42, lineHeight: 1.45 }}>{use}</div></div>
          {needs ? <div style={{ marginTop: 44, ...row(44) }}><div style={label}>YOU NEED</div><div style={{ color: '#d4d4d8', fontSize: 36, lineHeight: 1.45 }}>{needs}</div></div> : null}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Outro: React.FC<{ t: Theme }> = ({ t }) => {
  const f = useCurrentFrame() / OUTRO;
  const scale = ramp(f, 0.02, 0.28, 5.4, 1, Easing.inOut(Easing.cubic)) + (f > 0.26 && f < 0.37 ? Math.sin(((f - 0.26) / 0.11) * Math.PI) * 0.06 : 0);
  return (
    <AbsoluteFill style={{ background: t.bg, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' }}>
      <div style={{ width: 78, height: 78, marginRight: 30, borderRadius: '50%', border: `16px solid ${t.accent}`, background: `rgba(255,255,255,${ramp(f, 0.1, 0.28)})`, boxShadow: `0 0 ${ramp(f, 0.1, 0.4, 80, 18)}px ${t.second}`, transform: `scale(${scale})` }} />
      <div style={{ display: 'flex', color: '#fff', fontSize: 92, fontWeight: 700 }}>
        {'SmartAgentSDR'.split('').map((ch, i) => (
          <span key={i} style={{ opacity: ramp(f, 0.36 + i * 0.022, 0.46 + i * 0.022), transform: `translateX(${ramp(f, 0.36 + i * 0.022, 0.46 + i * 0.022, 8, 0)}px)` }}>{ch}</span>
        ))}
      </div>
    </AbsoluteFill>
  );
};

const Sfx: React.FC<{ at: number; name: string; volume?: number }> = ({ at, name, volume = 0.5 }) => (
  <Sequence from={at} durationInFrames={45}><Audio src={staticFile(`sfx/${name}.mp3`)} volume={volume} /></Sequence>
);

export const FeatureVideo: React.FC<Props> = ({ id, brand }) => {
  const feature = features.find((x) => x.id === id)!;
  const t = THEMES[brand];
  const src = `shots/${brand}/${id}.png`;
  const info = (layout as unknown as Record<string, Record<Brand, { focus: Box | null }>>)[id][brand];
  const focus = info.focus ?? { x: 900, y: 120, w: 300, h: 60 };
  return (
    <AbsoluteFill style={{ background: t.bg, fontFamily: FONT }}>
      <Sequence durationInFrames={TITLE}><Title name={feature.name} what={feature.what} t={t} /></Sequence>
      <Sequence from={TITLE} durationInFrames={PAGE}><Page src={src} focus={focus} t={t} /></Sequence>
      <Sequence from={TITLE + PAGE} durationInFrames={PUNCH}><Punch src={src} focus={focus} t={t} /></Sequence>
      <Sequence from={TITLE + PAGE + PUNCH} durationInFrames={HOW}><How src={src} name={feature.name} use={feature.use} needs={feature.needs} t={t} /></Sequence>
      <Sequence from={DURATION - OUTRO}><Outro t={t} /></Sequence>
      <Sfx at={TITLE - 6} name="whoosh-big" />
      <Sfx at={TITLE + 56} name="sparkle" volume={0.35} />
      <Sfx at={TITLE + PAGE + 14} name="swoosh-quick" />
      <Sfx at={TITLE + PAGE + PUNCH} name="pop" />
      <Sfx at={DURATION - OUTRO + 16} name="transition-snap" />
    </AbsoluteFill>
  );
};
