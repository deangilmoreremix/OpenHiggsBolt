import {React, AbsoluteFill, Easing, interpolate, useCurrentFrame, INK, PAPER, RED, YELLOW, ip, E, lerp, seg, rand, Pic, Sfx, Copy, CL} from './base';
const G = 'Gabarito';

// 13 platform-hinge-rise: platform 0-15, context 12-32, two panels hinge 14-30 (+-18deg), damped wobble 30-46, conclusion 52-74
export const Schedule = ({title, how}) => {
  const f = useCurrentFrame();
  const ease = (a, b, x = 0, y = 1) => ip(f, [a, b], [x, y], Easing.bezier(0.16, 1, 0.3, 1));
  const hinge = ip(f, [14, 30], [0, 1], Easing.bezier(0.4, 0, 0.2, 1));
  const wob = (s, a) => { if (f <= s || f >= s + 16) return 0; const p = (f - s) / 16; return a * Math.sin(p * Math.PI * 3) * (1 - p) ** 2; };
  const platform = ease(0, 15, 0.012, 1), context = ease(12, 32), concl = ease(52, 74);
  const Panel = ({left, x, w, h, head, n, rise}) => (<div style={{position: 'absolute', left: x, top: 470 - h, width: w, height: h, borderRadius: '14px 14px 0 0', background: left ? '#14161c' : '#23262f', boxShadow: '0 16px 40px rgba(0,0,0,.2)', transformOrigin: left ? '100% 100%' : '0% 100%', transform: `translateY(${lerp(hinge, rise, 0)}px) rotate(${lerp(hinge, left ? -18 : 18, 0) + wob(left ? 30 : 31, left ? 1.5 : -1.2)}deg)`, padding: 22, boxSizing: 'border-box'}}>
    <div style={{font: `800 32px ${G}`, color: YELLOW, marginBottom: 18}}>{head}</div>
    <div style={{borderRadius: 10, overflow: 'hidden', border: '2px solid #38bdb0'}}><Pic n={n} style={{width: w - 48}} /></div>
  </div>);
  return (<AbsoluteFill style={{background: PAPER}}>
    <div style={{position: 'absolute', left: 500, top: 120, width: 280, height: 280, borderRadius: '50%', background: '#eadfc4', opacity: context, transform: `translateY(${lerp(context, 40, 0)}px) scale(${lerp(context, 0.88, 1)})`}} />
    <div style={{position: 'absolute', inset: 0, clipPath: 'inset(0 0 250px 0)'}}>
      <Panel left x={82} w={556} h={212} head="Who can see it" n="sp_who" rise={270} />
      <Panel x={642} w={520} h={240} head="When it goes live" n="sp_live" rise={300} />
    </div>
    <div style={{position: 'absolute', left: 50, top: 470, width: 1180, height: 30, clipPath: 'polygon(3% 0,97% 0,100% 100%,0 100%)', background: INK, transform: `scaleX(${platform})`}} />
    <div style={{position: 'absolute', left: 190, top: 540, width: 900, height: 190, clipPath: 'polygon(8% 0,92% 0,100% 100%,0 100%)', background: '#e6dcc0', opacity: ip(concl, [0, 0.18, 1], [0, 0.45, 1]), transform: `translateY(${lerp(concl, 180, 0)}px)`, font: `800 46px ${G}`, color: INK, textAlign: 'center', paddingTop: 52, boxSizing: 'border-box'}}>Live only when you say</div>
    <Copy title={title} how={how} align="center" x={60} y={36} howY={108} />
    <Sfx at={14} s="whoosh-fast" /><Sfx at={30} s="hit-weak" v={0.4} /><Sfx at={52} s="transition-soft" />
  </AbsoluteFill>);
};

// 14 value-stagger-gradient on the 12 real stat tiles: delay i*.02, travel [46,14] and blur [8,2] gradients, then centre-out pulse (150f clock)
export const Analytics = ({title, how}) => {
  const f = useCurrentFrame();
  const t = Math.min(1, f / 150), N = 12;
  return (<AbsoluteFill style={{background: '#0a0b10'}}>
    {Array.from({length: N}, (_, i) => {
      const k = i / (N - 1), d = i * 0.02, e = seg(t, 0.06 + d, 0.28 + d, E.outCubic);
      const col = i % 4, row = Math.floor(i / 4), dist = Math.hypot(col - 1.5, row - 1) / Math.hypot(1.5, 1);
      const w = seg(t, 0.56 + dist * 0.13, 0.74 + dist * 0.13), pulse = Math.sin(w * Math.PI), amp = lerp(1 - dist, 0.02, 0.14);
      const hue = lerp(k, 6, 48);
      return (<div key={i} style={{position: 'absolute', left: 58 + col * 294, top: 214 + row * 130, width: 282, height: 83, borderRadius: 10, overflow: 'hidden', borderTop: `6px solid hsl(${hue},90%,58%)`, boxShadow: `0 0 ${18 + pulse * 40}px hsla(${hue},85%,58%,${0.25 + pulse * 0.5})`, opacity: e, filter: `blur(${(1 - e) * lerp(k, 8, 2)}px) brightness(${1.1 + pulse * 0.55})`, transform: `translateY(${(1 - e) * lerp(k, 46, 14) * 2.67}px) scale(${1 + pulse * amp}, ${e * (1 + pulse * amp)})`, transformOrigin: '50% 100%', zIndex: Math.round(10 - dist * 8)}}><Pic n={`an${i}`} style={{width: 282}} /></div>);
    })}
    <Copy title={title} how={how} align="center" x={60} y={50} color="#fff" size={58} howY={134} accent={YELLOW} />
    <div style={{position: 'absolute', left: 0, width: 1280, top: 640, textAlign: 'center', font: `500 20px ${G}`, color: '#8f97b3', opacity: ip(f, [60, 74], [0, 1])}}>Example numbers from a test page</div>
    <Sfx at={9} s="zoom-air-fast" v={0.3} /><Sfx at={84} s="ui-success-soft" />
  </AbsoluteFill>);
};

// 15 avatar-bracket-carousel: corner frame stays, queue springs .24/.46/.68 (bounce .25), scale/opacity/blur by distance, 7% breath
export const Ab = ({title, how}) => {
  const f = useCurrentFrame();
  const t = Math.min(1, f / 190);
  const items = [['ab_orig', 'FIRST VERSION: THE PAGE AS IT IS', 240], ['ab1', 'VERSION B: A NEW HEADLINE', 420], ['ab0', 'FIRST VERSION: 50 PERCENT OF VISITS', 420], ['ab2', 'WHAT COUNTS AS A WIN', 400]];
  let pos = 0, breath = 0;
  [0.24, 0.46, 0.68].forEach((s) => { pos += seg(t, s, s + 0.14, (k) => E.spring(k, 0.25)); breath += Math.sin(seg(t, s, s + 0.1) * Math.PI); });
  const BW = 500, BH = 210, STEP = 175;
  return (<AbsoluteFill style={{background: '#0b0c12', fontFamily: G}}>
    <div style={{position: 'absolute', left: 150, top: 390, font: `800 52px ${G}`, color: '#eef1f8'}}>Visitors see</div>
    <div style={{position: 'absolute', left: 1010, top: 390, font: `800 52px ${G}`, color: '#eef1f8'}}>and you compare</div>
    <div style={{position: 'absolute', left: 500, top: 420, width: 0, height: 0}}>
      {items.map(([n, , w], k) => {
        const d = Math.abs(k - pos);
        return <div key={k} style={{position: 'absolute', left: 0, top: -90, width: 500, height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `translate(-30px, ${(k - pos) * STEP}px) scale(${Math.max(0.5, 1 - d * 0.38)})`, opacity: Math.max(0, 1 - d * 0.62) * seg(t, 0.02 + k * 0.03, 0.12 + k * 0.03), filter: `blur(${Math.min(3, d * 2.4)}px)`}}>
          <div style={{borderRadius: 12, overflow: 'hidden', boxShadow: '0 6px 18px rgba(0,0,0,.4)', border: '1px solid #3b4252'}}><Pic n={n} style={{maxWidth: 440, maxHeight: 150, width: n === 'ab_orig' ? 'auto' : 440, height: n === 'ab_orig' ? 147 : 'auto'}} /></div>
        </div>;
      })}
    </div>
    <svg width={BW} height={BH} style={{position: 'absolute', left: 470, top: 420 - BH / 2, transform: `translateX(0px) scale(${1 + Math.min(1, breath) * 0.07})`, overflow: 'visible'}}>
      {[`M4,56 L4,4 L56,4`, `M${BW - 56},4 L${BW - 4},4 L${BW - 4},56`, `M${BW - 4},${BH - 56} L${BW - 4},${BH - 4} L${BW - 56},${BH - 4}`, `M56,${BH - 4} L4,${BH - 4} L4,${BH - 56}`].map((d) => <path key={d} d={d} fill="none" stroke={YELLOW} strokeWidth={8} strokeLinecap="round" />)}
    </svg>
    {items.map(([, label], k) => <div key={label} style={{position: 'absolute', left: 370, width: 700, textAlign: 'center', top: 640, font: `800 24px ${G}`, letterSpacing: 1, color: '#aab2ce', opacity: Math.max(0, 1 - Math.abs(k - pos) * 2.2)}}>{label}</div>)}
    <Copy title={title} how={how} align="center" x={60} y={40} color="#fff" size={58} howY={124} accent={RED} />
    {[0.24, 0.46, 0.68].map((s) => <Sfx key={s} at={s * 190} s="switch-click-quick" v={0.6} />)}
  </AbsoluteFill>);
};

// 16 research-card-stack-scroll: one card every 12f (6f entry, 1.6f squash), drift down/right, blur+dim by depth, grid moves with it
export const History = ({title, how}) => {
  const f = useCurrentFrame();
  const order = [5, 4, 3, 2, 1, 0, 5, 4, 3, 2, 1, 0];
  const n = order.length, PER = 12, GAP = 62, XOFF = 18, START = 4;
  const clock = Math.min(f - START, (n - 1) * PER + 8);
  const focus = Math.floor(clock / PER);
  const yes = ip(f, [164, 176], [0, 1], Easing.out(Easing.cubic));
  return (<AbsoluteFill style={{background: '#FAF6EE', fontFamily: G}}>
    <div style={{position: 'absolute', inset: -80, backgroundImage: 'linear-gradient(rgba(10,13,22,.08) 2px,transparent 2px)', backgroundSize: '100% 64px', transform: `translateY(${(Math.max(0, clock) / PER * GAP) % 64}px)`}} />
    {order.map((row, i) => {
      const e = clock - i * PER;
      if (e < -6) return null;
      const p = E.outCubic(Math.max(0, Math.min(1, (e + 6) / 6))), drift = (Math.max(0, e) / PER) * GAP;
      const depth = Math.min(1, drift / (GAP * 3)), op = Math.min(1, (e + 6) / 2) * (1 - Math.max(0, (drift - GAP * 3.2) / (GAP * 1.6)));
      const s = lerp(p, 0.94, 1);
      return (<div key={i} style={{position: 'absolute', left: 190, top: 250, width: 800, height: 150, background: '#0f1117', border: '2px solid #2A2A2A', borderRadius: 20, overflow: 'hidden', zIndex: i, opacity: Math.max(0, op), boxShadow: '0 24px 60px rgba(0,0,0,.25)', transform: `translate(${(Math.max(0, e) / PER) * XOFF}px, ${lerp(p, -90, 0) + drift}px) scale(${s}, ${s * (e >= 0 && e < 1.6 ? 0.97 : 1)})`, filter: `blur(${depth * 6}px) brightness(${1 - depth * 0.25})`}}>
        <div style={{position: 'absolute', left: 0, top: 0, width: 8, height: '100%', background: i % 4 === 1 ? RED : YELLOW}} />
        <Pic n={`vh${row}a`} style={{position: 'absolute', left: 24, top: 20, width: 500}} />
        {i === focus ? <Pic n={`vh${row}b`} style={{position: 'absolute', right: 24, top: 40, width: 260}} /> : null}
      </div>);
    })}
    <div style={{position: 'absolute', zIndex: 30, left: 710, top: 327, width: 270, height: 84, opacity: yes, transform: `scale(${lerp(yes, 1.3, 1)})`, background: '#0f1117', padding: '8px 4px'}}><Pic n="vh_yes" style={{width: 262}} /></div>
    <div style={{position: 'absolute', zIndex: 31, left: 0, top: 0, width: 1280, height: 190, background: 'linear-gradient(180deg,#FAF6EE 75%, rgba(250,246,238,0))'}} />
    <div style={{position: 'absolute', zIndex: 32}}><Copy title={title} how={how} align="center" x={60} y={40} size={58} howY={122} /></div>
    {order.map((_, i) => i % 2 === 0 ? <Sfx key={i} at={START + i * PER} s="paper-move-quick" v={0.2} /> : null)}<Sfx at={164} s="ui-success-soft" />
  </AbsoluteFill>);
};
