// Camera-card scenes. Motion parameters are copied from the matching demos/camera TSX; only the subject is real footage.
import React from 'react';
import {AbsoluteFill, Easing, useCurrentFrame, Freeze, Sequence} from 'remotion';
import {CameraMotionBlur} from '@remotion/motion-blur';
import {E, lerp, seg, rand} from './Motion';
import {C, V, S, Fill, Arrow, at, ip, framed, W, H, CY, BG, INK} from './lib';

const acc = (t, base, kfs, keys, ease) => {
  const o = {}; for (const k of keys) o[k] = base[k];
  let prev = base;
  for (const kf of kfs) { const u = seg(t, kf.at[0], kf.at[1], ease); for (const k of keys) o[k] += u * (kf.to[k] - prev[k]); prev = kf.to; }
  return o;
};

// basic-3d-scene: camera = inverse of the step transform, FLY_AT / FLY / poses as in the demo.
export const ExportShapes = () => {
  const f = useCurrentFrame();
  const t = Math.min(1, f / 209);
  const POSES = [
    {x: 0, y: 0, z: 0, ry: 0, rz: 0, s: 1, w: 220, h: 124, tt: '16 : 9  LANDSCAPE'},
    {x: 520, y: -60, z: -180, ry: -40, rz: 0, s: 1, w: 92, h: 164, tt: '9 : 16  VERTICAL'},
    {x: 160, y: 300, z: -520, ry: 0, rz: 90, s: 1, w: 150, h: 150, tt: '1 : 1  SQUARE'},
    {x: 220, y: 90, z: -260, ry: 0, rz: 0, s: 3.1, w: 440, h: 200, tt: 'PICK YOUR SHAPE'},
  ];
  const FLY_AT = [0.22, 0.48, 0.76], FLY = 0.16;
  let af = 0; const cam = {...POSES[0]};
  FLY_AT.forEach((a, i) => {
    const u = seg(t, a, a + FLY, E.inOutCubic); af += u; const p = POSES[i + 1];
    for (const k of ['x', 'y', 'z', 'ry', 'rz', 's']) cam[k] = lerp(u, cam[k], p[k]);
  });
  const over = seg(t, FLY_AT[2], FLY_AT[2] + FLY);
  const shape = (i, w, h) => i === 0
    ? <V clip="move-resize" from={0.2} x={34} y={140} w={587} h={328} width={w} />
    : i === 1 ? <C s="sh-916" x={33} y={77} w={260} h={449} width={w} />
    : <C s="sh-11" x={33} y={177} w={260} h={260} width={w} />;
  return (
    <Fill bg="radial-gradient(ellipse at 50% 40%,#141828 0%,#0a0b10 70%)">
      <div style={{position: 'absolute', inset: 0, perspective: 4000, overflow: 'hidden'}}>
        <div style={{position: 'absolute', left: '50%', top: '50%', width: 0, height: 0, transformStyle: 'preserve-3d', transform: `scale(${1 / cam.s}) rotateZ(${-cam.rz}deg) rotateY(${-cam.ry}deg) translate3d(${-cam.x * 4}px,${-cam.y * 4}px,${-cam.z * 4}px)`}}>
          {POSES.map((p, i) => {
            const last = i === 3;
            const focus = Math.max(1 - Math.min(1, Math.abs(af - i)), over);
            const sc = p.s / (last ? 2.2 : 1);
            return (
              <div key={i} style={{position: 'absolute', left: -p.w * 2, top: -p.h * 2, width: p.w * 4, height: p.h * 4, transform: `translate3d(${p.x * 4}px,${p.y * 4}px,${p.z * 4}px) rotateY(${p.ry}deg) rotateZ(${p.rz}deg) scale(${sc})`, opacity: 0.28 + focus * 0.72, filter: `blur(${(1 - focus) * 14}px)`, borderRadius: 32, border: `4px solid ${last ? '#ffd23f' : CY}`, background: '#10151f', overflow: 'hidden', boxShadow: '0 72px 200px rgba(0,0,0,.55)', boxSizing: 'content-box', color: '#eef1f8', fontFamily: 'Gabarito'}}>
                {last ? (
                  <div style={{display: 'flex', gap: 56, alignItems: 'flex-end', justifyContent: 'center', height: '100%', paddingBottom: 80, boxSizing: 'border-box'}}>
                    {[['sh-916', 33, 77, 260, 449, 264, '9:16'], ['sh-11', 33, 177, 260, 260, 400, '1:1'], ['sh-45', 33, 147, 260, 318, 392, '4:5']].map(([s, x, y, w, h, ww, l]) => (
                      <div key={l} style={{textAlign: 'center', fontSize: 60, fontWeight: 800}}><C s={s} x={x} y={y} w={w} h={h} width={ww} style={{borderRadius: 20, marginBottom: 20}} />{l}</div>
                    ))}
                  </div>
                ) : shape(i, p.w * 4, p.h * 4)}
                <div style={{position: 'absolute', left: 0, right: 0, bottom: last ? 'auto' : 0, top: last ? 16 : 'auto', background: last ? 'none' : 'rgba(8,10,16,.82)', textAlign: 'center', fontSize: last ? 52 : 40, fontWeight: 800, padding: '12px 0', color: '#ffd23f'}}>{p.tt}</div>
              </div>
            );
          })}
        </div>
      </div>
      {[46, 101, 160].map((a) => <S key={a} at={a} n="transition/whoosh-fast" v={0.35} />)}
    </Fill>
  );
};

// crash-zoom-punch (CrashZoomReal): hold 40f, 6f ease-in push to 2.6x, 5f rebound to 2.45, still; blur only 38-48.
const CZ = () => {
  const f = useCurrentFrame();
  const zoom = ip(f, [40, 46, 51], [1, 2.6, 2.45], Easing.bezier(0.55, 0, 0.7, 1));
  const cx = ip(f, [40, 46], [960, 480], Easing.in(Easing.quad));
  const cy = ip(f, [40, 46], [526, 740], Easing.in(Easing.quad));
  return (
    <Fill>
      <div style={{position: 'absolute', width: 1920, height: 1052, transformOrigin: '0 0', transform: `translate(${960 - cx * zoom}px, ${445 - cy * zoom}px) scale(${zoom})`}}>
        <Freeze frame={Math.min(f, 5)}><V clip="lower-third" from={5.45} width={1920} /></Freeze>
      </div>
    </Fill>
  );
};
export const LowerThird = () => {
  const f = useCurrentFrame();
  return (
    <Fill>
      {f >= 38 && f <= 48 ? <CameraMotionBlur shutterAngle={200} samples={8}><CZ /></CameraMotionBlur> : <CZ />}
      <S at={40} n="camera/zoom-swipe-fast" v={0.5} />
      <S at={46} n="impact/impact-zoom-quick" v={0.45} />
    </Fill>
  );
};

// cursor-flyover: CAM table, windows, ripple and 1/s cursor compensation as in the demo; world = four real screens.
const CAM = [
  {tx: 50, ty: 50, s: 0.8, cx: 50, cy: 52}, {tx: 37, ty: 32, s: 1.72, cx: 41, cy: 40}, {tx: 77, ty: 32, s: 1.72, cx: 80, cy: 34},
  {tx: 77, ty: 72, s: 1.72, cx: 74, cy: 74}, {tx: 37, ty: 72, s: 1.72, cx: 34, cy: 76},
];
const WIN = [[0.20, 0.32], [0.40, 0.52], [0.60, 0.72], [0.79, 0.91]];
export const DesignsGallery = () => {
  const f = useCurrentFrame();
  const t = Math.min(1, f / 225);
  const v = acc(t, CAM[0], WIN.map((w, i) => ({at: w, to: CAM[i + 1]})), ['tx', 'ty', 's', 'cx', 'cy'], E.inOutCubic);
  const fade = seg(t, 0, 0.14, E.outCubic);
  let click = 0, hold = 0;
  WIN.forEach((w, i) => {
    const c = seg(t, w[1], w[1] + 0.055, E.outCubic);
    if (c > 0 && c < 1) { click = c; hold = 1; } else if (c >= 1 && t < (WIN[i + 1] ? WIN[i + 1][0] : 1.01)) { click = 1; hold = 1; }
  });
  // world is 1920x890; quadrants keep the demo's centres
  const Q = ({x, y, w, h, children}) => (
    <div style={{position: 'absolute', left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, borderRadius: 14, background: '#10141e', boxShadow: 'inset 0 0 0 2px #262c3b', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column'}}>{children}</div>
  );
  const L = ({children}) => <div style={{fontFamily: 'Gabarito', color: CY, fontSize: 22, fontWeight: 800, marginBottom: 8}}>{children}</div>;
  return (
    <Fill bg="#080910">
      <div style={{position: 'absolute', inset: 0, transformOrigin: '0 0', transform: `translate(${50 - v.tx * v.s}%,${50 - v.ty * v.s}%) scale(${v.s})`, opacity: fade, filter: `blur(${(1 - fade) * 5}px)`}}>
        <Q x={17} y={8} w={41} h={44}><L>Recommended designs</L>
          {[[33, 223], [222.5, 412]].map(([x]) => <C key={x} s="designs-gallery-0" x={x === 33 ? 31 : 287} y={306} w={x === 33 ? 256 : 256} h={68} width={740} style={{marginBottom: 10}} />)}
          <C s="designs-gallery-0" x={542} y={306} w={256} h={68} width={740} />
        </Q>
        <Q x={60} y={8} w={38} h={44}><V clip="designs-gallery" from={3} x={33} y={140} w={587} h={328} width={700} /></Q>
        <Q x={60} y={54} w={38} h={42}><L>Bounce Card on your video</L><V clip="designs-gallery" from={5.2} x={110} y={250} w={420} h={185} width={690} /></Q>
        <Q x={17} y={54} w={41} h={42}><L>Browse by category</L>
          <C s="designs-gallery-0" x={31} y={378} w={420} h={76} width={750} style={{marginBottom: 6}} />
          <C s="designs-gallery-0" x={31} y={464} w={420} h={62} width={750} />
        </Q>
        <div style={{position: 'absolute', left: `${v.cx}%`, top: `${v.cy}%`, width: 52, height: 52, borderRadius: '50%', border: '4px solid #8fa7ff', opacity: hold ? (1 - click) * 0.85 : 0, transform: `translate(-50%,-50%) scale(${(0.3 + click * 1.6) / v.s})`}} />
        <Arrow x={`${v.cx}%`} y={`${v.cy}%`} style={{transformOrigin: '0 0', transform: `scale(${1 / v.s})`}} />
      </div>
      {WIN.map((w) => <S key={w[1]} at={Math.round(w[1] * 225)} n="camera/click-camera" v={0.35} />)}
    </Fill>
  );
};

// depth-layer-moves / dolly-zoom (DollyZoomReal): subject pinned, world swells 1 -> 2.25 with blur 0 -> 3.5 over f15-110.
export const EndCard = () => {
  const f = useCurrentFrame();
  const t = ip(f, [15, 110], [0, 1], Easing.bezier(0.4, 0, 0.3, 1));
  const pos = [[30, 20], [1540, 40], [40, 600], [1520, 620], [770, -90], [800, 730], [-60, 310], [1620, 330]];
  const bits = [['end-card-0', 34, 140], ['end-card-1', 34, 140], ['export-shapes-3', 33, 142], ['move-resize-0', 34, 140], ['upload-video-3', 33, 140], ['lower-third-2', 34, 140], ['film-look-2', 34, 140], ['designs-gallery-1', 33, 140]];
  return (
    <Fill>
      <div style={{position: 'absolute', inset: 0, transform: `scale(${1 + t * 1.25})`, transformOrigin: '960px 445px', filter: `blur(${t * 3.5}px) saturate(0.9)`}}>
        <C s="end-card-1" width={1920} style={{position: 'absolute', top: -100, opacity: 0.55}} />
        {bits.map(([s, x, y], k) => <C key={k} s={s} x={x} y={y} w={587} h={328} width={360} style={{position: 'absolute', left: pos[k][0], top: pos[k][1], borderRadius: 12, opacity: 0.9, boxShadow: '0 6px 20px rgba(0,0,0,.5)'}} />)}
      </div>
      <div style={{position: 'absolute', left: 960 - 440, top: 445 - 246, borderRadius: 18, overflow: 'hidden', boxShadow: `0 ${12 + t * 16}px ${40 + t * 28}px rgba(0,0,0,${0.55 + t * 0.2}), 0 0 0 4px #fff`}}>
        <C s="end-card-3" x={34} y={140} w={587} h={329} width={880} />
      </div>
      <div style={at(0, 790, {width: W, textAlign: 'center', fontFamily: 'Gabarito', fontWeight: 800, fontSize: 36, color: '#fff', textShadow: '0 3px 14px #000', opacity: ip(f, [110, 124], [0, 1])})}>Your name and call to action, on the last card</div>
      <S at={15} n="riser/riser-cine" v={0.35} d={100} />
      <S at={110} n="light/sparkle" v={0.4} />
    </Fill>
  );
};

// overhead-camera-moves / tabletop drop: pan 0-55 translateX only, drop 55-85 rotateX 62->0 + scale + x together.
export const AiDemos = () => {
  const f = useCurrentFrame();
  const CW = 996, CH = 560, PITCH = 1136;
  const panX = ip(f, [0, 55], [700, -650], Easing.inOut(Easing.cubic));
  const drop = ip(f, [55, 85], [0, 1], Easing.out(Easing.cubic));
  const rotX = ip(f, [55, 85, 89, 93], [62, -1.8, 0.6, 0], Easing.out(Easing.cubic));
  const scale = ip(f, [55, 85, 92], [1, 1.62, 1.59], Easing.out(Easing.cubic));
  const tx = f <= 55 ? panX : ip(drop, [0, 1], [panX, 0]);
  const Card = ({x, children}) => (
    <div style={{position: 'absolute', left: x - CW / 2, top: -CH / 2, width: CW, height: CH, borderRadius: 14, overflow: 'hidden', border: '2px solid #2a3344', background: '#0c0f16', boxShadow: '0 24px 48px rgba(0,0,0,.45)', backfaceVisibility: 'hidden', transform: 'translateZ(4px)', display: 'flex', alignItems: 'center'}}>{children}</div>
  );
  return (
    <Fill bg="#141925">
      <div style={{position: 'absolute', inset: 0, perspective: 1600, perspectiveOrigin: '50% 42%'}}>
        <div style={{position: 'absolute', left: '50%', top: '50%', width: 0, height: 0, transformStyle: 'preserve-3d', transform: `translateX(${tx}px) rotateX(${rotX}deg) scale(${scale})`}}>
          <div style={{position: 'absolute', left: -2800, top: -760, width: 5600, height: 1520, background: '#171d2b', backgroundImage: 'repeating-linear-gradient(90deg,#2a3346 0,#2a3346 2px,transparent 2px,transparent 160px),repeating-linear-gradient(0deg,#2a3346 0,#2a3346 2px,transparent 2px,transparent 160px)'}} />
          <Card x={-PITCH}><C s="ai-demos-0" width={CW} /></Card>
          <Card x={0}>
            <Sequence from={0} layout="none"><Vid /></Sequence>
          </Card>
          <Card x={PITCH}><C s="ai-demos-3" width={CW} /></Card>
        </div>
      </div>
      <div style={at(40, 30, {fontFamily: 'Gabarito', fontWeight: 800, fontSize: 40, color: INK, background: '#ffd23f', borderRadius: 40, padding: '8px 28px', opacity: ip(f, [96, 108], [0, 1])})}>582 AI demos to brand</div>
      <S at={0} n="transition/swoosh-slow" v={0.4} />
      <S at={55} n="transition/air-woosh-quick" v={0.5} />
      <S at={85} n="impact/hit-weak" v={0.45} />
      <S at={150} n="ui/ui-select-click" v={0.5} />
    </Fill>
  );
};
const Vid = () => {
  const f = useCurrentFrame();
  const k = ip(f, [110, 150], [0, 1], Easing.inOut(Easing.cubic));
  return (
    <div style={{width: 996, height: 546, overflow: 'hidden'}}>
      <div style={{transformOrigin: '22% 82%', transform: `scale(${1 + 0.15 * k})`}}>
        {f < 86 ? <C s="ai-demos-1" width={996} /> : <Sequence from={86} layout="none"><V clip="ai-demos" from={2.6} width={996} /></Sequence>}
      </div>
    </div>
  );
};

// space-camera-moves / drone dive landing: hold 20, dive 25f ease-in cubic (82%), cushion 20f poly(5); one p drives all.
const Dive = () => {
  const f = useCurrentFrame();
  const HERO = {cx: 470, cy: 652};
  const pD = ip(f, [20, 45], [0, 0.82], Easing.in(Easing.cubic));
  const pL = ip(f, [45, 65], [0, 0.18], Easing.out(Easing.poly(5)));
  const p = f < 45 ? pD : 0.82 + pL;
  const rotX = ip(p, [0, 1], [72, 0]), scale = ip(p, [0, 1], [0.42, 1.55]);
  const tx = ip(p, [0, 1], [0, 960 - HERO.cx]), ty = ip(p, [0, 1], [-60, 445 - HERO.cy]);
  const sw = 1300 * (0.6 + scale * 0.4);
  return (
    <Fill bg="#1a2030">
      <div style={{position: 'absolute', left: 960 - sw / 2, top: 560, width: sw, height: 320, borderRadius: '50%', background: 'radial-gradient(ellipse at center, rgba(0,0,0,.7) 0%, rgba(0,0,0,0) 68%)', opacity: ip(p, [0, 0.8], [0.8, 0]), filter: 'blur(18px)'}} />
      <AbsoluteFill style={{perspective: 1400}}>
        <div style={{position: 'absolute', width: 1920, height: 1052, transformOrigin: `${HERO.cx}px ${HERO.cy}px`, transform: `translate(${tx}px, ${ty}px) rotateX(${rotX}deg) scale(${scale})`, borderRadius: 6, overflow: 'hidden', boxShadow: `0 ${6 + (1 - p) * 30}px ${20 + (1 - p) * 60}px rgba(0,0,0,${0.3 + (1 - p) * 0.3})`}}>
          <C s="upload-video-2" width={1920} />
        </div>
      </AbsoluteFill>
    </Fill>
  );
};
export const UploadVideo = () => {
  const f = useCurrentFrame();
  const k = ip(f, [118, 134], [0, 1], Easing.inOut(Easing.cubic));
  return (
    <Fill bg="#1a2030">
      {f >= 20 && f < 68 ? <CameraMotionBlur shutterAngle={220} samples={7}><Dive /></CameraMotionBlur> : <Dive />}
      <div style={{position: 'absolute', inset: 0, background: BG, opacity: k}} />
      <div style={{position: 'absolute', left: 250, top: 30, opacity: k, transform: `scale(${0.9 + 0.1 * k})`, borderRadius: 18, overflow: 'hidden', border: `3px solid ${CY}`}}>
        <C s="upload-video-3" x={33} y={140} w={587} h={330} width={1420} />
      </div>
      <S at={20} n="riser/riser-cine" v={0.3} d={45} />
      <S at={45} n="transition/whoosh-big" v={0.45} />
      <S at={64} n="impact/hit-weak" v={0.5} />
      <S at={118} n="light/sparkle" v={0.35} />
    </Fill>
  );
};

// tension-camera-moves / bullet-time freeze orbit: content clock stops f45-105, camera rotateY 0->55->0, scale 1->1.12.
export const GifExport = () => {
  const f = useCurrentFrame();
  const eff = f < 45 ? f : f < 105 ? 45 : 45 + (f - 105);
  const rotY = f < 72 ? ip(f, [45, 72], [0, 55], Easing.inOut(Easing.cubic)) : f < 82 ? 55 : ip(f, [82, 105], [55, 0], Easing.inOut(Easing.cubic));
  const o = rotY / 55;
  const tx = -170 * Math.sin(o * Math.PI * 0.5) - 60 * o;
  const badge = ip(f, [45, 52, 98, 105], [0, 1, 1, 0]);
  const lab = ip(f, [118, 128], [0, 1]);
  return (
    <Fill bg="#10141f">
      <div style={{position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', perspective: 1600}}>
        <div style={{transform: `translateX(${tx}px) translateY(${-24 * o}px) rotateY(${rotY}deg) scale(${1 + 0.12 * o})`, borderRadius: 18, overflow: 'hidden', border: '3px solid #3a465e', boxShadow: '0 30px 80px rgba(0,0,0,.6)'}}>
          <Freeze frame={Math.floor(eff)}><V clip="move-resize" from={0} x={34} y={140} w={587} h={328} width={1240} /></Freeze>
        </div>
      </div>
      <div style={at(1620, 60, {opacity: badge, background: '#fff', color: INK, fontFamily: 'Gabarito', fontWeight: 800, fontSize: 34, letterSpacing: 4, padding: '12px 26px', borderRadius: 10})}>FREEZE</div>
      <div style={at(0, 36, {width: W, display: 'flex', justifyContent: 'center', opacity: lab})}><C s="gif-export-2" x={30} y={292} w={310} h={28} width={1150} style={{borderRadius: 12}} /></div>
      <div style={at(1500, 760, {opacity: lab, background: '#ffd23f', color: INK, fontFamily: 'Gabarito', fontWeight: 800, fontSize: 64, padding: '4px 36px', borderRadius: 16, transform: 'rotate(-4deg)'})}>.GIF</div>
      <S at={45} n="film/tape-rewind-fast" v={0.3} d={30} />
      <S at={45} n="impact/bass-hit-short" v={0.45} />
      <S at={105} n="transition/whoosh-fast" v={0.4} />
      <S at={118} n="ui/pop" v={0.5} />
    </Fill>
  );
};

// terminal-3d: three windows, inverse camera, flights .30-.44 / .64-.78 with 210px pull, typewriter at .05/.47/.81.
export const RenderVideo = () => {
  const f = useCurrentFrame();
  const t = Math.min(1, f / 239);
  const K = 4;
  const DATA = [
    {pose: {x: -300, y: -6, z: -110, ry: 24}, title: '1 · approve', cmd: '> Approve this preview', out: ['APPROVED ✓', 'Size 720p · 1280 × 720', '30 fps'], shot: ['render-video-1', 14, 440, 340, 90]},
    {pose: {x: 96, y: 10, z: 90, ry: -16}, title: '2 · render', cmd: '> Render branded video', out: ['RENDERING... 10%', 'Overlays burned in your browser', 'No AI credits used'], shot: ['render-video-3', 105, 392, 240, 52]},
    {pose: {x: 402, y: -16, z: -60, ry: -32}, title: '3 · download', cmd: '> Download the file', out: ['Logo, text and call to action', 'WebM or MP4', 'Ready to share'], shot: ['end-card-3', 34, 140, 587, 250]},
  ];
  const STEP = [[0, 0.02], [0.30, 0.44], [0.64, 0.78]], TYPE = [0.05, 0.47, 0.81];
  const v = acc(t, DATA[0].pose, [{at: STEP[1], to: DATA[1].pose}, {at: STEP[2], to: DATA[2].pose}], ['x', 'y', 'z', 'ry'], E.inOutCubic);
  let pull = 0; for (let i = 1; i < 3; i++) pull += Math.sin(seg(t, STEP[i][0], STEP[i][1]) * Math.PI) * 210;
  return (
    <Fill bg="#07080e">
      <div style={{position: 'absolute', width: 1920, height: H, background: 'radial-gradient(120% 90% at 50% 0%,#141826,#07080e 70%)', perspective: 900 * K, overflow: 'hidden'}}>
        <div style={{position: 'absolute', inset: 0, transformStyle: 'preserve-3d', transform: `translateZ(${(190 - pull) * K}px) rotateY(${-v.ry}deg) translate3d(${-v.x * K}px,${-v.y * K}px,${-v.z * K}px)`}}>
          {DATA.map((d, i) => {
            const p = d.pose, focus = 1 - Math.min(1, Math.abs(v.x - p.x) / 420);
            const ty = seg(t, TYPE[i], TYPE[i] + 0.09), n = Math.floor(ty * d.cmd.length + 0.0001);
            const caret = ty >= 1 ? (Math.floor(t * 26) % 2 ? 0.15 : 0.9) : (Math.floor(t * 40) % 2 ? 0.35 : 1);
            const [s, x, y, w, h] = d.shot;
            const show = seg(t, TYPE[i] + 0.11, TYPE[i] + 0.17, E.outCubic);
            return (
              <div key={i} style={{position: 'absolute', left: '50%', top: '50%', width: 300 * K, height: 176 * K, margin: `${-88 * K}px 0 0 ${-150 * K}px`, borderRadius: 9 * K, background: '#0e1017', overflow: 'hidden', boxShadow: `0 ${24 * K}px ${60 * K}px rgba(0,0,0,.7),inset 0 0 0 ${K}px #2a3040`, transform: `translate3d(${p.x * K}px,${p.y * K}px,${p.z * K}px) rotateY(${p.ry}deg)`, opacity: 0.34 + focus * 0.66, filter: `blur(${(1 - focus) * 2.2 * K}px) brightness(${0.7 + focus * 0.3})`, fontFamily: 'monospace'}}>
                <div style={{position: 'absolute', left: 0, top: 0, width: '100%', height: 22 * K, background: 'linear-gradient(180deg,#242a38,#1b202b)', textAlign: 'center', font: `600 ${9 * K}px/${22 * K}px monospace`, color: '#8d97b2'}}>{d.title}</div>
                {['#ff6058', '#ffbd2e', '#28ca42'].map((c, k) => <div key={c} style={{position: 'absolute', left: (9 + k * 13) * K, top: 8 * K, width: 7 * K, height: 7 * K, borderRadius: '50%', background: c}} />)}
                <div style={{position: 'absolute', left: 12 * K, top: 31 * K, font: `700 ${13 * K}px/1 monospace`, color: '#9dffcf', whiteSpace: 'pre'}}>{d.cmd.slice(0, n)}<span style={{opacity: caret}}>▌</span></div>
                {d.out.map((o, k) => { const u = seg(t, TYPE[i] + 0.10 + k * 0.022, TYPE[i] + 0.145 + k * 0.022, E.outCubic); return <div key={k} style={{position: 'absolute', left: 12 * K, top: (54 + k * 17) * K, font: `500 ${11 * K}px/1 monospace`, color: k === 0 ? '#e4ecff' : '#98a4c2', opacity: u, transform: `translateX(${lerp(u, -7, 0) * K}px)`, whiteSpace: 'pre'}}>{o}</div>; })}
                <div style={{position: 'absolute', left: 0, right: 0, bottom: 9 * K, display: 'flex', justifyContent: 'center', opacity: show}}>
                  <C s={s} x={x} y={y} w={w} h={h} width={Math.min(276, 66 * w / h) * K} style={{borderRadius: 4 * K}} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {[12, 113, 194].map((a) => <S key={a} at={a} n="text/keyboard" v={0.35} d={20} />)}
      {[72, 154].map((a) => <S key={a} at={a} n="transition/whoosh-fast" v={0.35} />)}
      <S at={225} n="ui/ui-success-soft" v={0.5} />
    </Fill>
  );
};

// graze-face-tour: three tilted surfaces relayed (50f each, 7f crossfade), items hover with a same-shape shadow and land.
const easeIO = Easing.bezier(0.45, 0, 0.25, 1), easeFall = Easing.bezier(0.5, 0.05, 0.6, 1);
const Float = ({h, children}) => (
  <div style={{position: 'relative'}}>
    {h > 1.5 && <div style={{position: 'absolute', inset: 0, transform: `translate(${h * 0.22}px, ${h * 0.42}px) scale(${1 + h * 0.0011})`, filter: `blur(${3.5 + h * 0.085}px) brightness(0.32) saturate(0.4)`, opacity: Math.min(0.38, 0.16 + h * 0.004)}}>{children}</div>}
    <div style={{transform: `translate(${-h * 0.34}px, ${-h * 0.78}px)`, filter: h > 1.5 ? 'brightness(1.25)' : 'none'}}>{children}</div>
  </div>
);
const liftOf = (t, land, H0 = 120) => (1 - easeFall(Math.min(1, Math.max(0, (t - (land - 0.34)) / 0.34)))) * H0;
const tile = (s, x, y, w, h) => ({s, x, y, w, h});
const xs = [33, 145.5, 258, 370, 482.5, 595, 707.5, 820];
const WALLS = [
  [...xs.map((x) => tile('animation-library-0', x, 103, 108, 196)), ...xs.map((x) => tile('animation-library-0', x, 311, 108, 186))],
  [...xs.map((x) => tile('animation-library-1', x, 102, 108, 192)), ...xs.slice(0, 2).map((x) => tile('animation-library-1', x, 297, 108, 128))],
  [...xs.map((x) => tile('lower-third-1', x, 137, 108, 134)), ...xs.map((x) => tile('lower-third-1', x, 281, 108, 200))],
];
const CAMS = [
  {rx: 12, ry: 30, rz: -6, scale: 0.95, x: [380, 120], y: [200, -240], edge: 'left', cap: 'HEADLINES'},
  {rx: 20, ry: -20, rz: 6, scale: 0.95, x: [360, -420], y: [180, -80], edge: 'top', cap: 'SOCIAL POP-UPS'},
  {rx: 14, ry: 28, rz: -5, scale: 1.05, x: [330, 60], y: [190, -200], edge: 'left', cap: 'LOWER THIRDS'},
];
const Tour = () => {
  const f = useCurrentFrame();
  return (
    <Fill bg="#060608">
      {CAMS.map((c, i) => {
        const L = 62, start = i * L, local = f - start;
        if (local < -7 || (local > L + 7 && i < 2)) return null;
        const t = Math.min(1, Math.max(0, local / L));
        const op = ip(local, [-7, 0, L - 7, L], [i === 0 ? 1 : 0, 1, 1, i === 2 ? 1 : 0]);
        const x = ip(t, [0, 1], c.x, easeIO), y = ip(t, [0, 1], c.y, easeIO);
        return (
          <AbsoluteFill key={i} style={{opacity: op, perspective: 1050, perspectiveOrigin: '50% 46%'}}>
            <div style={{position: 'absolute', left: '50%', top: '50%', width: 0, height: 0, transformStyle: 'preserve-3d', transform: `scale(${c.scale}) rotateX(${c.rx}deg) rotateY(${c.ry}deg) rotateZ(${c.rz}deg)`}}>
              <div style={{position: 'absolute', transform: `translate3d(${x}px, ${y}px, 0)`}}>
                <div style={{position: 'relative', transform: 'translate(-50%, -50%)', width: 2900, background: '#111622', borderRadius: 40, padding: 70, boxSizing: 'border-box'}}>
                  <div style={{position: 'absolute', left: -10, top: -10, width: c.edge === 'left' ? 8 : '100%', height: c.edge === 'left' ? '100%' : 8, background: 'linear-gradient(180deg,#ffd23f,#29d3f2)', boxShadow: '0 0 60px 20px rgba(41,211,242,.6)'}} />
                  <div style={{fontFamily: 'Gabarito', fontWeight: 800, fontSize: 110, color: '#fff', marginBottom: 40}}>{c.cap}</div>
                  <div style={{display: 'flex', flexWrap: 'wrap', gap: 24}}>
                    {WALLS[i].map((w, k) => (
                      <Float key={k} h={liftOf(t, 0.22 + ((k % 8) / 8) * 0.55 + (k >= 8 ? 0.12 : 0), 140)}>
                        <C {...w} width={320} style={{borderRadius: 14}} />
                      </Float>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </AbsoluteFill>
        );
      })}
    </Fill>
  );
};
export const AnimationLibrary = () => {
  const f = useCurrentFrame();
  const seg3 = Math.min(2, Math.floor(f / 62));
  const fx = [44, 40, 46][seg3], fy = [46, 40, 50][seg3];
  const mask = `radial-gradient(ellipse 58% 52% at ${fx}% ${fy}%, transparent 40%, rgba(0,0,0,.85) 76%, black 94%)`;
  const end = ip(f, [186, 198], [0, 1]);
  return (
    <Fill bg="#060608">
      <Tour />
      <AbsoluteFill style={{filter: 'blur(14px) brightness(.92)', WebkitMaskImage: mask, maskImage: mask}}><Tour /></AbsoluteFill>
      <AbsoluteFill style={{background: 'radial-gradient(ellipse 90% 80% at 50% 45%, transparent 45%, rgba(2,2,6,.55) 80%, rgba(1,1,4,.9) 100%)'}} />
      <AbsoluteFill style={{opacity: end, background: BG, alignItems: 'center', justifyContent: 'center'}}>
        <Sequence from={186} layout="none"><V clip="animation-library" from={6.6} x={33} y={140} w={587} h={328} width={1420} style={{borderRadius: 18}} /></Sequence>
      </AbsoluteFill>
      {[0, 62, 124].map((a) => <S key={a} at={a} n="transition/swoosh-slow" v={0.35} />)}
      <S at={190} n="light/sparkle" v={0.35} />
    </Fill>
  );
};

// steep-tilt-glide: fixed camera (persp 1100, origin 30% 58%, rotateY -60, rotateZ -2); only the page slides.
const Panel = ({shade}) => (
  <div style={{width: 6200, height: 2400, background: '#0d1119', borderRadius: 64, position: 'relative', overflow: 'hidden', boxShadow: '0 0 220px rgba(41,211,242,.35)'}}>
    <C s="advanced-editing-1" width={2900} style={{position: 'absolute', left: 80, top: 120}} />
    <C s="advanced-editing-2" width={3000} style={{position: 'absolute', left: 3100, top: 260, borderRadius: 30, border: '6px solid #29d3f2'}} />
    <div style={{position: 'absolute', left: 3160, top: 60, fontFamily: 'Gabarito', fontWeight: 800, fontSize: 130, color: '#ffd23f'}}>The full editor</div>
    <div style={{position: 'absolute', inset: 0, background: '#050409', opacity: shade}} />
    <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(5,4,9,.9), rgba(5,4,9,0) 42%)', opacity: Math.min(1, shade * 1.6)}} />
  </div>
);
export const AdvancedEditing = () => {
  const f = useCurrentFrame();
  const glide = Easing.bezier(0.3, 0.12, 0.72, 0.9);
  const lxAt = (fr) => ip(ip(fr, [0, 120], [0, 1], glide), [0, 1], [60, -4100]);
  const shade = ip(f, [0, 18, 44], [0.7, 0.4, 0]);
  const speed = Math.abs(lxAt(f - 1) - lxAt(f + 1)) / 2;
  const Layer = ({lx, op}) => (
    <AbsoluteFill style={{opacity: op, perspective: 1100, perspectiveOrigin: '30% 58%'}}>
      <div style={{position: 'absolute', left: '40%', top: '12%', transform: 'rotateY(-60deg) rotateZ(-2deg)', transformOrigin: 'left top'}}>
        <div style={{transform: `scale(0.62) translateX(${lx}px)`, transformOrigin: 'left top'}}><Panel shade={shade} /></div>
      </div>
    </AbsoluteFill>
  );
  const end = ip(f, [118, 130], [0, 1]);
  const g1 = Math.min(0.42, speed * 0.03), g2 = Math.min(0.22, speed * 0.016);
  return (
    <Fill bg="#060409">
      <AbsoluteFill style={{background: 'radial-gradient(ellipse 40% 50% at 20% 66%, rgba(41,150,190,.3), transparent 70%)'}} />
      {g2 > 0.02 && <Layer lx={lxAt(f - 5)} op={g2} />}
      {g1 > 0.02 && <Layer lx={lxAt(f - 2.5)} op={g1} />}
      <Layer lx={lxAt(f)} op={1} />
      <AbsoluteFill style={{opacity: end, background: BG, alignItems: 'center', justifyContent: 'center'}}>
        <Sequence from={118} layout="none"><V clip="advanced-editing" from={4.2} width={1600} style={{...framed}} /></Sequence>
      </AbsoluteFill>
      <S at={2} n="transition/swoosh-slow" v={0.4} />
      <S at={40} n="transition/wind-swoosh-short" v={0.35} />
      <S at={120} n="ui/switch-click-quick" v={0.5} />
    </Fill>
  );
};
