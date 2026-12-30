import {React, AbsoluteFill, Easing, spring, interpolate, useCurrentFrame, INK, PAPER, RED, YELLOW, ip, E, lerp, seg, rand, Pic, Sfx, Copy} from './base';
const G = 'Gabarito';

// 7 product-card-progressive-assemble: recipe frames /60 over a 150f clock, rise 6px / pop outBack .4, demotion at f26, marker swipes, 1->1.06 push
export const Lead = ({title, how}) => {
  const f = useCurrentFrame();
  const t = Math.min(1, f / 150), F = (n) => n / 60;
  const fs = (f0, mode) => { const k = seg(t, F(f0), F(f0) + 0.1, E.outCubic); return {opacity: Math.min(1, k * 2), transform: mode === 'pop' ? `scale(${lerp(E.outBack(k), 0.4, 1)})` : `translateY(${lerp(k, 16, 0)}px)`}; };
  const cut = t >= F(26), nk = seg(t, F(26), F(26) + 0.12);
  const lines = [['A ', 'second question', ' appears'], ['based on ', 'what the visitor', ' enters.']];
  return (<AbsoluteFill style={{background: '#0d0e13'}}>
    <div style={{position: 'absolute', left: 90, top: 178, width: 1100, height: 505, transform: `scale(${lerp(seg(t, 0, 0.75, E.outQuad), 1, 1.04)})`, background: '#f6f5f2', borderRadius: 24, display: 'flex', padding: 30, gap: 46, boxSizing: 'border-box', fontFamily: G, boxShadow: '0 40px 110px rgba(0,0,0,.6)'}}>
      <div style={{width: 436, height: 445, borderRadius: 16, overflow: 'hidden', position: 'relative', margin: '0 47px', background: '#f7f5ff', ...fs(0)}}>{[0, 30, 66, 100].map((at, i) => <Pic key={i} n={`lf${[0, 1, 3, 4][i]}`} style={{position: 'absolute', width: 436, opacity: ip(f, [at, at + 5], [i ? 0 : 1, 1])}} />)}</div>
      <div style={{flex: 1, display: 'flex', flexDirection: 'column', color: INK}}>
        <div style={{fontWeight: 800, fontSize: 38, lineHeight: 1.1, ...fs(4)}}>Get Your Personalized Video Strategy</div>
        <div style={{display: 'flex', gap: 10, margin: '18px 0'}}>{['Your Name', 'Work Email', 'Company'].map((p, i) => <div key={p} style={{fontSize: 20, fontWeight: 800, background: '#e9e7e1', padding: '7px 16px', borderRadius: 99, ...fs(8 + i * 2, 'pop')}}>{p}</div>)}</div>
        <div style={{display: 'flex', alignItems: 'baseline', gap: 18, height: 56, ...fs(16)}}>
          <span style={{fontSize: cut ? 27 : 42, fontWeight: 800, color: cut ? '#9a9da6' : INK, textDecoration: cut ? 'line-through' : 'none'}}>Step 1 of 2</span>
          <span style={{display: 'inline-block', fontSize: 42, fontWeight: 800, color: RED, opacity: Math.min(1, nk * 3), transform: `scale(${lerp(E.spring(nk, 0.35), 1.15, 1)})`}}>Step 2 of 2</span>
        </div>
        <div style={{fontSize: 27, lineHeight: 1.7, marginTop: 16}}>{lines.map(([a, m, b], li) => <div key={li} style={{whiteSpace: 'pre', ...fs(30 + li * 2)}}>{a}<span style={{position: 'relative', display: 'inline-block', fontWeight: 800}}><span style={{position: 'absolute', left: -4, right: -4, top: 6, bottom: 3, background: 'rgba(255,210,63,.85)', transformOrigin: 'left', transform: `scaleX(${seg(t, F(34 + li * 2), F(34 + li * 2) + 0.085, E.outCubic)})`}} /><span style={{position: 'relative'}}>{m}</span></span>{b}</div>)}</div>
        <div style={{display: 'flex', gap: 14, marginTop: 'auto'}}>{[['Back', '#fff', '#5b45e6'], ['Get My Personalized Demo', '#5b45e6', '#fff']].map(([l, bg, c], i) => <div key={l} style={{fontSize: 22, fontWeight: 800, background: bg, color: c, border: '2px solid #5b45e6', borderRadius: 12, padding: '13px 24px', ...fs(40 + i * 2, 'pop')}}>{l}</div>)}</div>
      </div>
    </div>
    <Copy title={title} how={how} color="#fff" x={90} y={32} howY={104} accent={RED} />
    <Sfx at={10} s="ui-select-click" /><Sfx at={F(26) * 150} s="pop" v={0.6} /><Sfx at={84} s="paper-slide" v={0.3} />
  </AbsoluteFill>);
};

// 8 neon-frame-forerun: frame traces both ways from left mid (2-28), panel lights 24->78, parts fall with same-shape shadows (34-98), bg neon dies
const PW = 864, PH = 756, Q = 1.08;
const at_ = (n, x, y, w, land, H) => [n, (x - 320) * Q, (y - 205) * Q, w * Q, land, H];
const PARTS = [at_('v_head', 440, 218, 560, .24, 84), at_('v_player', 416, 288, 608, .30, 90), at_('v_text', 540, 640, 360, .38, 80), at_('v_fields', 598, 670, 244, .52, 76), at_('v_consent', 436, 770, 566, .66, 66), at_('v_btns', 562, 852, 302, .78, 64)];
const Float = ({h, x, y, w, n}) => (<div style={{position: 'absolute', left: x, top: y, width: w}}>
  {h > 1 ? <Pic n={n} style={{position: 'absolute', width: w, transform: `translate(${h * 0.26}px, ${h * 0.48}px) scale(${1 + h * 0.0012})`, filter: `blur(${2.5 + h * 0.09}px) brightness(.32) saturate(.4)`, opacity: Math.min(0.4, 0.16 + h * 0.005)}} /> : null}
  <Pic n={n} style={{position: 'relative', width: w, transform: `translate(${-h * 0.36}px, ${-h * 0.82}px)`, borderRadius: 6}} />
</div>);
export const Reply = ({title, how}) => {
  const f = useCurrentFrame();
  const bez = (a) => Easing.bezier(...a);
  const trace = ip(f, [2, 28], [0, 1], bez([0.3, 0.1, 0.3, 1])), lit = ip(f, [24, 46, 78], [0, 0.3, 1], bez([0.35, 0, 0.3, 1]));
  const drop = ip(f, [34, 98], [0, 1]), settle = ip(f, [0, 70], [0, 1], Easing.out(Easing.cubic));
  const rim = ip(f, [28, 60, 108, 132], [0.9, 1, 0.75, 0.5]), bg = ip(f, [8, 44, 96, 128], [0.15, 1, 0.85, 0.06]);
  const flat = ip(f, [104, 130], [0, 1], Easing.inOut(Easing.cubic));
  const fall = bez([0.5, 0.05, 0.6, 1]);
  const lift = (land, H) => (1 - fall(Math.min(1, Math.max(0, (drop - (land - 0.3)) / 0.3)))) * H * 1.7;
  const D = `M 0 ${PH / 2} L 0 0 L ${PW} 0 L ${PW} ${PH} L 0 ${PH} Z`, head = trace * 500;
  const clipIn = ip(f, [112, 126], [0, 1]) * ip(f, [222, 236], [1, 0]);
  const rec = Math.floor(Math.max(0, f - 112) / 5) % 14;
  return (<AbsoluteFill style={{background: '#060509', overflow: 'hidden'}}>
    {Array.from({length: 14}, (_, i) => <div key={i} style={{position: 'absolute', left: rand(i) * 1300 - 80, top: rand(i + 20) * 700 - 40, width: 110 + rand(i + 40) * 300, height: 50 + rand(i + 60) * 140, border: `2px solid ${['#d4351c', '#ffd23f', '#6a7df0', '#e0679a'][i % 4]}`, boxShadow: '0 0 14px currentColor', opacity: bg * (0.2 + 0.3 * (0.5 + 0.5 * Math.sin((f + rand(i + 3) * 90) / 14))), transform: 'skewX(-10deg)'}} />)}
    <div style={{position: 'absolute', inset: 0, perspective: 1100, perspectiveOrigin: '42% 40%'}}>
      <div style={{position: 'absolute', left: 208, top: -146, width: PW, height: PH, transform: `translate(0px, ${lerp(flat, 0, 50)}px) scale(${(0.6 + 0.07 * settle) * lerp(flat, 1, 1.09)}) rotateY(${(-26 + 15 * settle) * (1 - flat)}deg) rotateX(${(7 - 3 * settle) * (1 - flat)}deg) rotateZ(${(-9 + 4.5 * settle) * (1 - flat)}deg)`}}>
        <div style={{position: 'absolute', inset: 0, opacity: trace > 0.55 ? 1 : 0, filter: `brightness(${Math.max(0.05, lit)})`, background: '#f9f8fe', borderRadius: 6}}>
          {PARTS.map(([n, x, y, w, land, H]) => <Float key={n} n={n} x={x} y={y} w={w} h={lift(land, H)} />)}
          <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(150deg, rgba(30,20,60,.5), rgba(0,0,0,.78))', opacity: 1 - lit}} />
          {clipIn > 0 ? <div style={{position: 'absolute', inset: 0, opacity: clipIn, overflow: 'hidden', background: '#f9f8fe'}}><Pic n={`vr_rec${String(rec).padStart(2, '0')}`} style={{position: 'absolute', left: 0, top: 30, width: PW}} /></div> : null}
        </div>
        <div style={{position: 'absolute', inset: -8, borderRadius: 12, opacity: rim * Math.min(1, trace * 1.6), boxShadow: '-12px -6px 30px 4px rgba(212,53,28,.5), 14px 16px 40px 8px rgba(255,210,63,.35)'}} />
        <svg width={PW + 80} height={PH + 80} viewBox={`-40 -40 ${PW + 80} ${PH + 80}`} style={{position: 'absolute', left: -40, top: -40}}>
          {[1, -1].map((d) => <path key={d} d={D} pathLength={1000} fill="none" stroke={d === 1 ? YELLOW : RED} strokeWidth={6} strokeDasharray={`${head} 1000`} strokeDashoffset={d === 1 ? 0 : -(1000 - head)} opacity={Math.max(0.3, ip(f, [50, 90], [1, 0]))} />)}
        </svg>
      </div>
    </div>
    <div style={{position: 'absolute', left: 0, top: 566, width: 1280, height: 154, background: 'linear-gradient(180deg, rgba(6,5,9,0), #060509 26px)', zIndex: 40}} />
    <Copy title={title} how={how} color="#fff" align="center" x={60} y={586} size={50} howY={652} accent={YELLOW} at={30} howAt={60} />
    <Sfx at={2} s="zoom-swipe-fast" /><Sfx at={34} s="riser-cine" v={0.2} /><Sfx at={98} s="bass-hit-short" v={0.35} />
  </AbsoluteFill>);
};

// 9 list-stack-press: cards rise 600px on staggered cues (22f, bezier .45,.05,.25,1.12), stack press 6px, odometer counter, one glaze
const CUES = [6, 18, 30, 40, 50, 60, 70];
export const Leads = ({title, how}) => {
  const f = useCurrentFrame();
  const K = 1076 / 960;
  const cards = [['l_stats', 87 * 1076 / 1230], ['l_head', 20 * K], ...[0, 1, 2, 3, 4].map((r) => [`l_r${r}`, 29 * K])];
  const ys = [];
  cards.reduce((y, [, h]) => { ys.push(y); return y + h + 16 + 9; }, 210);
  let pos = 0; [2, 3, 4, 5, 6].forEach((i) => { pos += ip(f, [CUES[i] + 22, CUES[i] + 30], [0, 1], Easing.bezier(0.25, 0.8, 0.25, 1)); });
  const press = (i) => Math.max(0, ...CUES.slice(i + 1).map((c) => ip(f, [c, c + 4, c + 8], [0, 6, 0])), 0);
  const ant = ip(f, [0, 6], [0, 1], Easing.out(Easing.quad));
  const csv = ip(f, [110, 126], [0, 1], Easing.out(Easing.cubic));
  return (<AbsoluteFill style={{background: PAPER, fontFamily: G}}>
    <div style={{position: 'absolute', inset: 0, transform: `scale(${ip(f, [0, 90], [1.06, 1], Easing.out(Easing.cubic))})`}}>
      {cards.map(([n, h], i) => {
        const p = ip(f, [CUES[i], CUES[i] + 22], [0, 1], Easing.bezier(0.45, 0.05, 0.25, 1.12));
        if (p <= 0) return null;
        return (<div key={n} style={{position: 'absolute', left: 88, top: ys[i], width: 1104, height: h + 16, background: '#0b0c10', borderRadius: 12, overflow: 'hidden', transform: `translateY(${600 * (1 - p) + (p >= 0.999 ? press(i) : 0)}px) rotate(${(i % 2 ? -2 : 2) * (1 - p)}deg) scale(${1.06 - 0.06 * p})`, boxShadow: p >= 0.999 ? '0 2px 8px rgba(60,45,30,.2)' : '0 32px 64px rgba(60,45,30,.3)', display: 'flex', justifyContent: 'center', alignItems: 'center'}}>
          <Pic n={n} style={{width: 1076, height: h}} />
          <div style={{position: 'absolute', left: 0, bottom: 0, height: 5, width: `${ip(f, [CUES[i] + 22, CUES[i] + 29], [0, 40])}%`, background: RED, opacity: ip(f, [CUES[i] + 29, CUES[i] + 34], [1, 0])}} />
        </div>);
      })}
      <div style={{position: 'absolute', top: 200, height: 420, left: ip(f, [94, 108], [-500, 1500], Easing.bezier(0.45, 0, 0.35, 1)), width: 300, transform: 'rotate(14deg)', background: 'linear-gradient(90deg, transparent, rgba(255,240,214,.45), transparent)'}} />
    </div>
    <div style={{position: 'absolute', right: 90, top: 30, textAlign: 'right', opacity: 0.3 + 0.7 * ant, transform: `scale(${0.96 + 0.04 * ant})`}}>
      <div style={{fontSize: 24, fontWeight: 800, letterSpacing: 4}}>LEADS</div>
      <div style={{display: 'inline-block', height: 110, overflow: 'hidden'}}><div style={{transform: `translateY(${-pos * 110}px)`}}>{[0, 1, 2, 3, 4, 5].map((d) => <div key={d} style={{height: 110, lineHeight: '110px', fontSize: 100, fontWeight: 800, color: RED}}>{d}</div>)}</div></div>
    </div>
    <div style={{position: 'absolute', left: 500, top: 646, width: 280, opacity: csv, transform: `translateY(${(1 - csv) * 40}px)`, border: `4px solid ${YELLOW}`, borderRadius: 10, overflow: 'hidden'}}><Pic n="l_csv" style={{width: 272}} /></div>
    <div style={{position: 'absolute', right: 40, top: 690, font: `500 18px ${G}`, color: '#6b6658'}}>Example leads</div>
    <Copy title={title} how={how} x={88} y={40} w={860} />
    {CUES.map((c) => <Sfx key={c} at={c + 20} s="paper-staple" v={0.22} />)}<Sfx at={98} s="click-camera" /><Sfx at={114} s="ui-success-soft" />
  </AbsoluteFill>);
};

// 10 draw-svg-trace: outline grows 8-48 with pen head, closing flash 48-56, content fades in, border hand-off 54-64, underline 68-86
export const Publish = ({title, how}) => {
  const f = useCurrentFrame();
  const CW = 1120, CH = 300, X = 80, Y = 270;
  const p = ip(f, [8, 48], [0, 1], Easing.inOut(Easing.cubic));
  const flash = f < 50 ? ip(f, [48, 50], [0, 1]) : ip(f, [50, 56], [1, 0], Easing.out(Easing.quad));
  const content = ip(f, [48, 56], [0, 1], Easing.out(Easing.quad)), trace = ip(f, [54, 64], [1, 0]);
  const up = ip(f, [68, 86], [0, 1], Easing.out(Easing.cubic));
  const rect = {x: 3, y: 3, width: CW - 6, height: CH - 6, rx: 22, fill: 'none', pathLength: 1, strokeLinecap: 'round'};
  return (<AbsoluteFill style={{background: PAPER}}>
    <div style={{position: 'absolute', left: X, top: Y, width: CW, height: CH, borderRadius: 22, background: '#0b0c10', opacity: content, overflow: 'hidden'}}>
      <div style={{position: 'absolute', left: 33, top: 30, width: 1053}}><Pic n="p_pub_r" style={{width: 1053}} /></div>
      <div style={{position: 'absolute', left: 33, top: 150, width: 640, opacity: ip(f, [56, 68], [0, 1])}}><Pic n="p_name" style={{width: 640}} /></div>
      <div style={{position: 'absolute', left: 33, top: 232, width: 862, opacity: ip(f, [64, 76], [0, 1])}}><Pic n="p_ok" style={{width: 862}} /></div>
    </div>
    {f < 48 ? <div style={{position: 'absolute', left: X, top: Y + 110, width: CW, opacity: 1 - ip(f, [40, 47], [0, 1])}}><Pic n="p_draft" style={{width: CW, borderRadius: 10}} /></div> : null}
    <div style={{position: 'absolute', left: X, top: Y, width: CW, height: CH, borderRadius: 22, border: `3px solid ${INK}`, boxSizing: 'border-box', opacity: 1 - trace, boxShadow: `12px 12px 0 ${YELLOW}`}} />
    {trace > 0 ? <svg width={CW} height={CH} style={{position: 'absolute', left: X, top: Y, opacity: trace, overflow: 'visible'}}>
      <rect {...rect} stroke={flash > 0.5 ? '#000' : INK} strokeWidth={6 + flash * 6} strokeDasharray="1" strokeDashoffset={1 - p} />
      {p > 0.02 && p < 0.985 ? <rect {...rect} stroke={RED} strokeWidth={13} strokeDasharray="0.045 0.955" strokeDashoffset={0.045 - p} /> : null}
    </svg> : null}
    <svg width={900} height={20} style={{position: 'absolute', left: X + 33, top: Y + 268, overflow: 'visible'}}>{up > 0 ? <line x1={0} y1={6} x2={860} y2={6} stroke={YELLOW} strokeWidth={6} pathLength={1} strokeDasharray="1" strokeDashoffset={1 - up} strokeLinecap="round" /> : null}</svg>
    <Copy title={title} how={how} align="center" x={60} y={70} size={66} howY={164} howSize={30} />
    <Sfx at={8} s="swoosh-quick" v={0.3} /><Sfx at={48} s="switch-click-quick" v={0.7} /><Sfx at={68} s="sparkle" v={0.3} />
  </AbsoluteFill>);
};

// 11 cloner-depth-echo: 7 clones, dx 64 / dy -34 / z -120 per index, rotateY 16, spread from f18 stagger 1.6f, hold, merge 10f ease-in, 1.08 pop
export const Links = ({title, how}) => {
  const f = useCurrentFrame();
  const HOLD = 75;
  const merge = ip(f, [HOLD, HOLD + 10], [0, 1], Easing.in(Easing.cubic));
  const pop = spring({frame: f - HOLD - 10, fps: 30, config: {damping: 11, stiffness: 200, mass: 0.7}, durationInFrames: 18});
  const hero = f >= HOLD + 10 ? 1 + 0.08 * Math.sin(pop * Math.PI) : 1;
  const up = ip(f, [100, 118], [0, 1], Easing.inOut(Easing.cubic));
  const Card = ({n = 0}) => <div style={{width: 560, height: 343, borderRadius: 16, overflow: 'hidden', background: '#fff', border: `3px solid ${INK}`, boxSizing: 'border-box'}}><Pic n={`pl${n}`} style={{width: 554, height: 337, objectFit: 'cover'}} /></div>;
  return (<AbsoluteFill style={{background: PAPER, overflow: 'hidden'}}>
    <div style={{position: 'absolute', inset: 0, perspective: 1600, perspectiveOrigin: '58% 46%', transform: `translateY(${-70 * up}px) scale(${1 - 0.12 * up})`}}>
      <div style={{position: 'absolute', left: 260, top: 300, transformStyle: 'preserve-3d', transform: `rotateY(16deg) translateX(${80 * up}px)`}}>
        {[7, 6, 5, 4, 3, 2, 1].map((idx) => {
          const s = spring({frame: f - 18 - (idx - 1) * 1.6, fps: 30, config: {damping: 14, stiffness: 160, mass: 0.8}, durationInFrames: 16});
          const p = s * (1 - merge), op = (1 - (idx / 7) * 0.8) * s * (1 - merge);
          return op <= 0.005 ? null : <div key={idx} style={{position: 'absolute', transform: `translate3d(${64 * idx * p}px, ${-34 * idx * p}px, ${-120 * idx * p}px)`, opacity: op}}><Card n={idx % 4} /></div>;
        })}
        <div style={{position: 'absolute', transform: `scale(${hero})`, boxShadow: '0 14px 44px rgba(31,28,23,.28)', borderRadius: 16}}><Card n={f < 126 ? 0 : f < 148 ? 1 : f < 172 ? 2 : 3} /></div>
      </div>
    </div>
    <div style={{position: 'absolute', left: 410, top: 494, width: 460, opacity: up, transform: `translateY(${(1 - up) * 60}px)`, borderRadius: 12, overflow: 'hidden', background: '#0b0c10', padding: '10px 0'}}>
      <Pic n="pl_rows" style={{width: 460}} />
    </div>
    <Copy title={title} how={how} x={60} y={30} />
    {[0, 1, 2, 3, 4, 5, 6].map((i) => <Sfx key={i} at={18 + i * 1.6} s="pop" v={0.15} />)}<Sfx at={HOLD} s="ui-zoom-in" /><Sfx at={HOLD + 10} s="hit-weak" v={0.7} />
  </AbsoluteFill>);
};

// 12 paper-craft-moves / masking-tape-slap: float in 12-38, wobble, tapes at 58 and 82 (6f approach, overshoot, 1f squash), pinned
const Tape = ({f, land, cx, cy, rot, fx, fy}) => {
  if (f < land - 6) return null;
  const t = ip(f, [land - 6, land], [0, 1], Easing.out(Easing.cubic));
  const r = ip(f, [land - 6, land, land + 4], [rot - 16, rot + 7, rot], Easing.out(Easing.quad));
  return <div style={{position: 'absolute', left: cx - 100, top: cy - 24, width: 200, height: 48, transform: `translate(${fx * (1 - t)}px, ${fy * (1 - t)}px) rotate(${r}deg) scale(${lerp(t, 1.45, 1)}) scaleY(${f === land ? 0.72 : f === land + 1 ? 0.9 : 1})`, opacity: ip(f, [land - 6, land - 4], [0, 0.82]), background: 'linear-gradient(90deg,#ffd23f,#ffe07a 30%,#f7c933 60%,#ffd95c)', clipPath: 'polygon(0% 8%,2.5% 0%,97% 3%,100% 12%,98.2% 30%,100% 52%,98% 74%,100% 90%,96.5% 100%,3% 97%,0% 88%,1.8% 64%,0% 42%,2% 22%)'}} />;
};
export const Qr = ({title, how}) => {
  const f = useCurrentFrame();
  const amp = (x) => ip(x, [38, 46], [0, 1]) * ip(x, [58, 62], [1, 0.45]);
  const rr = (x) => amp(x) * 1.5 * Math.sin((x - 38) * 0.16), bb = (x) => amp(x) * 5 * Math.sin((x - 38) * 0.11);
  const fz = (fn) => (f <= 82 ? fn(f) : ip(f, [82, 84], [fn(82), 0]));
  const CW = 800, CH = 330, CX = 240, CY = 170;
  const code = ip(f, [96, 112], [0, 1], Easing.out(Easing.cubic));
  return (<AbsoluteFill style={{background: '#efe8d8', fontFamily: G}}>
    <div style={{position: 'absolute', left: CX, top: CY, width: CW, height: CH, background: '#fff', borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-evenly', opacity: ip(f, [12, 22], [0, 1]), transform: `translateY(${ip(f, [12, 38], [-120, 0], Easing.out(Easing.cubic)) + fz(bb) + ip(f, [82, 84], [0, 2])}px) rotate(${fz(rr)}deg)`, boxShadow: `0 ${ip(f, [82, 84], [16, 3])}px ${ip(f, [82, 84], [34, 8])}px rgba(0,0,0,${ip(f, [82, 84], [0.28, 0.14])})`}}>
      <Pic n="q_qr" style={{width: 240}} /><Pic n="q_social" style={{width: 440, border: '1px solid #ddd'}} />
    </div>
    <Tape f={f} land={58} cx={CX + 30} cy={CY + 30} rot={-45} fx={-170} fy={-130} />
    <Tape f={f} land={82} cx={CX + CW - 30} cy={CY + CH - 30} rot={-45} fx={170} fy={130} />
    <div style={{position: 'absolute', left: 140, top: 528, width: 1000, opacity: code, transform: `translateY(${(1 - code) * 50}px)`, borderRadius: 10, overflow: 'hidden', border: `3px solid ${INK}`, background: '#171719', padding: 6}}><div style={{font: '500 17px/1.55 monospace', color: '#e8e8ee', padding: '8px 14px', whiteSpace: 'pre-wrap', wordBreak: 'break-all'}}>{'<div style="max-width:960px;width:100%">\n<iframe src="https://go.smartvid.app/p/green-oak-roofing?embed=1"\n  title="Green Oak Roofing: a video for you" loading="lazy" allowfullscreen\n  style="border:0;width:100%;aspect-ratio:16 / 9;height:auto"></iframe></div>'}</div></div>
    <Copy title={title} how={how} align="center" x={60} y={24} howY={96} />
    <Sfx at={58} s="paper-staple" v={0.8} /><Sfx at={82} s="paper-staple" v={0.9} /><Sfx at={96} s="paper-slide" />
  </AbsoluteFill>);
};
