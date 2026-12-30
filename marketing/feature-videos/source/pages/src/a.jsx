import {React, AbsoluteFill, Sequence, Easing, spring, interpolate, useCurrentFrame, INK, PAPER, RED, YELLOW, ip, E, lerp, seg, rand, Pic, Sfx, Copy} from './base';
const G = 'Gabarito';
const Stage = ({children, style}) => <div style={{position: 'absolute', left: 0, top: 0, width: 480, height: 270, transform: 'scale(2.6667)', transformOrigin: '0 0', fontFamily: G, ...style}}>{children}</div>;

// 1 page-waterfall-wall: 3 columns, differential loop 12/9/14s, middle reversed, rotateX 20, 200px masks, 1->1.06 push
export const Gallery = ({title, how}) => {
  const f = useCurrentFrame();
  const BG = '#101014', loops = [12, 9, 14], dir = [-1, 1, -1];
  return (<AbsoluteFill style={{background: BG}}>
    <AbsoluteFill style={{transform: `scale(${ip(f, [0, 240], [1, 1.06])})`}}>
      <div style={{position: 'absolute', inset: 0, display: 'flex', justifyContent: 'center', gap: 22, transform: 'perspective(1000px) rotateX(20deg) scale(1.2)'}}>
        {loops.map((s, c) => {
          const p = (f % (s * 30)) / (s * 30);
          const items = [0, 1, 2, 3, 4, 5, 6].map((i) => (i * 3 + c) % 21);
          return (<div key={c} style={{width: 330}}><div style={{transform: `translateY(${dir[c] === -1 ? p * -50 : -50 + p * 50}%)`}}>
            {[...items, ...items].map((n, i) => <div key={i} style={{marginBottom: 22, borderRadius: 14, overflow: 'hidden', boxShadow: '0 12px 40px rgba(0,0,0,.45)', background: '#fff'}}><Pic n={`th${n}`} style={{width: '100%'}} /></div>)}
          </div></div>);
        })}
      </div>
    </AbsoluteFill>
    <AbsoluteFill style={{background: `linear-gradient(180deg, ${BG} 0, ${BG} 40px, rgba(16,16,20,0) 230px, rgba(16,16,20,0) 500px, ${BG} 100%)`}} />
    <Copy title={title} how={how} x={60} y={556} color="#fff" accent={RED} at={10} howAt={26} />
    <Sfx at={0} s="transition-soft" />
  </AbsoluteFill>);
};

// 2 doc-park-left-pill-deal: park .06-.24 translateX -55% scale .92, pills at T0 .26/.48/.70 (174f recipe clock), word-darkening captions
const mix = (q) => { const a = [201, 201, 206], b = [17, 17, 17]; return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * q)).join(',')})`; };
const PILLS = [['Accent colour', 'Type a hex and it recolours', '#d6336c'], ['Headline', 'Click the words, rewrite them', RED], ['Publish', 'Visitors see your wording', '#5b45e6']];
export const Words = ({title, how}) => {
  const f = useCurrentFrame();
  const t = Math.min(1, f / 174);
  const park = seg(t, 0.06, 0.24, E.inOutCubic);
  const T0 = [0.26, 0.48, 0.70];
  const fade = (at) => seg(t, at, at + 0.05);
  return (<AbsoluteFill style={{background: '#F1F1F3'}}>
    {/* doc: parks left and shrinks, as in the recipe (translate reduced so the page stays in frame) */}
    <div style={{position: 'absolute', left: 190, top: 250, width: 900, height: 380, transformOrigin: '0% 50%', transform: `translateX(${lerp(park, 0, -160)}px) scale(${lerp(park, 1, 0.8)})`, borderRadius: 18, overflow: 'hidden', boxShadow: '0 20px 60px rgba(0,0,0,.18)', background: '#fbfaff'}}>
      <Pic n="wa" style={{position: 'absolute', width: 900}} />
      <Pic n="wb" style={{position: 'absolute', width: 900, opacity: fade(T0[0] + 0.03)}} />
      <Pic n="wc" style={{position: 'absolute', width: 900, opacity: fade(T0[1] + 0.03)}} />
    </div>
    {PILLS.map(([n, cap, col], k) => {
      const at = T0[k], o = seg(t, at, at + 0.035, E.outQuad), b = seg(t, at, at + 0.062, E.outBack);
      const cs = at + 0.05, ce = k < 2 ? T0[k + 1] - 0.03 : 1.3;
      const inn = seg(t, cs, cs + (Math.min(ce, 0.98) - cs) * 0.7), outP = k < 2 ? seg(t, ce - 0.05, ce, E.outQuad) : 0;
      const words = cap.split(' '), st = 0.78 / words.length;
      return (<React.Fragment key={k}>
        <div style={{position: 'absolute', left: 790, top: 250 + k * 132, width: 420, height: 72, borderRadius: 36, background: '#fff', border: '2px solid #E6E6EA', boxSizing: 'border-box', boxShadow: '0 8px 24px rgba(0,0,0,.08)', display: 'flex', alignItems: 'center', gap: 18, padding: '0 28px', opacity: o, transform: `translateY(${lerp(b, 36, 0)}px) scale(${lerp(b, 0.94, 1)})`}}>
          <span style={{width: 28, height: 28, borderRadius: 14, background: col}} /><span style={{font: `800 30px ${G}`, color: '#111', whiteSpace: 'nowrap'}}>{n}</span>
        </div>
        <div style={{position: 'absolute', left: 800, top: 250 + k * 132 + 84, display: 'flex', gap: 7, whiteSpace: 'nowrap', opacity: seg(t, cs, cs + 0.02) * (1 - outP)}}>
          {words.map((w, i) => <span key={i} style={{font: `500 25px ${G}`, color: mix(Math.min(1, Math.max(0, (inn - i * st) / (st * 1.5))))}}>{w}</span>)}
        </div>
      </React.Fragment>);
    })}
    <div style={{position: 'absolute', left: 90, top: 600, width: 380, borderRadius: 12, overflow: 'hidden', opacity: seg(t, T0[0] + 0.05, T0[0] + 0.09), boxShadow: '0 12px 30px rgba(0,0,0,.3)', transform: `translateY(${lerp(seg(t, T0[0] + 0.05, T0[0] + 0.12, E.outBack), 30, 0)}px)`}}><Pic n="w_accent" style={{width: 380}} /></div>
    <Copy title={title} how={how} x={70} y={36} />
    {T0.map((a) => <Sfx key={a} at={a * 174} s="paper-slide" v={0.35} />)}
  </AbsoluteFill>);
};

// 3 row-embed: real page bands drop in (cue 12+i*9, 12f, rotateX 16->0, press bounce, accent seam), camera tilts down
const BANDS = [[0, 32], [32, 159], [191, 162], [353, 41], [394, 42], [436, 166]];
export const Sections = ({title, how}) => {
  const f = useCurrentFrame();
  const K = 1.075, PW = 548 * K, PH = 602 * K;
  const tilt = ip(f, [0, 84], [0, -(PH - 560)], Easing.inOut(Easing.cubic));
  const reveal = ip(f, [104, 118], [0, 1]);
  const src = 'sec_page';
  return (<AbsoluteFill style={{background: PAPER}}>
    <div style={{position: 'absolute', left: 560, top: 90, width: PW, height: PH, transform: `translateY(${tilt}px)`, opacity: 1 - reveal, background: '#e9e6f2', boxShadow: '0 20px 60px rgba(10,13,22,.18)'}}>
      {BANDS.map(([y, h], i) => {
        const cue = 12 + i * 9, land = cue + 12;
        const p = ip(f, [cue, cue + 12], [0, 1], Easing.bezier(0.3, 0, 0.25, 1)), air = 1 - p;
        const sc = f < land ? 1.06 - 0.065 * p : ip(f, [land, land + 4], [0.995, 1], Easing.out(Easing.quad));
        const spread = ip(f, [land, land + 5], [0, 1], Easing.out(Easing.cubic));
        const seam = f >= land && f < land + 8 ? ip(f, [land, land + 2, land + 8], [1, 1, 0]) : 0;
        return (<React.Fragment key={i}>
          {f >= cue ? <div style={{position: 'absolute', left: 0, top: y * K, width: PW, height: h * K, overflow: 'hidden', zIndex: f < land ? 3 : 1, opacity: ip(f, [cue, cue + 3], [0, 1]), transform: `perspective(900px) translateY(${-120 * air}px) rotateX(${16 * air}deg) scale(${sc})`, boxShadow: `0 ${30 * air}px ${60 * air}px rgba(30,25,18,${0.3 * air})`}}>
            <Pic n={src} style={{width: PW, marginTop: -y * K}} />
          </div> : null}
          {seam ? <div style={{position: 'absolute', left: (PW - PW * spread) / 2, width: PW * spread, top: (y + h) * K - 4, height: 5, background: RED, boxShadow: `0 0 10px ${RED}`, opacity: seam, zIndex: 4}} /> : null}
        </React.Fragment>);
      })}
    </div>
    {reveal > 0 ? <div style={{position: 'absolute', left: 620, top: 120, width: 560, height: 431, opacity: reveal, borderRadius: 14, overflow: 'hidden', border: `3px solid ${INK}`, boxShadow: `10px 10px 0 ${YELLOW}`, background: '#0d0e10'}}>
      <Pic n="out_a" style={{position: 'absolute', width: 554}} />
      <Pic n="out_b" style={{position: 'absolute', width: 554, opacity: ip(f, [190, 204], [0, 1])}} />
    </div> : null}
    <div style={{position: 'absolute', left: 620, top: 580, width: 560, textAlign: 'center', font: `800 30px ${G}`, color: INK, opacity: ip(f, [200, 214], [0, 1])}}>Drag it in, then move it where you want</div>
    <div style={{position: 'absolute', left: 0, top: 0, width: 470, height: 720, background: PAPER, zIndex: 8}} />
    <div style={{zIndex: 9, position: 'absolute'}}><Copy title={title} how={how} x={60} y={180} w={360} size={58} howY={388} howSize={30} /></div>
    <div style={{position: 'absolute', left: 440, top: 0, width: 840, height: 80, background: PAPER, zIndex: 6, opacity: reveal}} />
    {BANDS.map((_, i) => <Sfx key={i} at={24 + i * 9} s="hit-weak" v={0.18} />)}
    <Sfx at={104} s="transition-soft" />
  </AbsoluteFill>);
};

// 4 card-stack: 8 cards spring up (stagger .033, spring .3), then fan k*8deg, k*34px, z-10|k|, origin 50% 130% (126f clock)
export const Website = ({title, how}) => {
  const f = useCurrentFrame();
  const t = Math.min(1, f / 126);
  const cards = [['wr_read', 'Website read'], ['wr_name', 'Business name'], ['wr_desc', 'Description'], ['wr_pic1', 'Picture'], ['wr_pic2', 'Picture'], ['wr_t0', 'Design 1'], ['wr_t1', 'Design 2'], ['wr_t2', 'Design 3']];
  const out = ip(f, [132, 156], [0, 1], Easing.inOut(Easing.cubic));
  return (<AbsoluteFill style={{background: '#0a0b10'}}>
    <AbsoluteFill style={{opacity: 1 - out, transform: `translateY(${out * 160}px)`}}>
      <Stage style={{perspective: 900, top: 26}}>
        {cards.map(([n, label], i) => {
          const inT = seg(t, 0.02 + i * 0.033, 0.32 + i * 0.033), y = Math.max(-12, lerp(E.spring(inT, 0.3), 300, 0));
          const fan = seg(t, 0.55, 0.8, E.inOutCubic), k = i - 3.5;
          return (<div key={i} style={{position: 'absolute', left: '50%', top: '50%', width: 112, height: 152, margin: '-64px 0 0 -56px', borderRadius: 12, overflow: 'hidden', transformOrigin: '50% 130%', background: '#161922', border: '1px solid #3b4252', boxShadow: '0 12px 34px rgba(0,0,0,.5)', transform: `translate3d(${k * 34 * fan}px,${y}px,${-10 * Math.abs(k) * fan}px) rotate(${k * 8 * fan}deg)`, opacity: Math.min(1, inT * 4), zIndex: 20 - Math.round(Math.abs(k * 2)) + (i > 3 ? 1 : 0)}}>
            <div style={{font: `800 10px ${G}`, color: YELLOW, padding: '10px 8px 6px'}}>{label}</div>
            <div style={{height: 112, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 6}}><Pic n={n} style={{width: 100}} /></div>
          </div>);
        })}
      </Stage>
    </AbsoluteFill>
    {[0, 1, 2].map((i) => {
      const p = E.spring(seg(f, 146 + i * 8, 186 + i * 8), 0.3), o = ip(f, [146 + i * 8, 156 + i * 8], [0, 1]);
      return <div key={i} style={{position: 'absolute', left: 40 + i * 405, top: 250, width: 390, borderRadius: 16, overflow: 'hidden', border: i === 0 ? `4px solid ${YELLOW}` : '4px solid #2b303c', opacity: o, transform: `translateY(${(1 - p) * 320}px)`, background: '#111318'}}><Pic n={`wr_c${i}`} style={{width: 382}} /></div>;
    })}
    <div style={{position: 'absolute', left: 0, width: 1280, top: 610, textAlign: 'center', font: `800 34px ${G}`, color: '#fff', opacity: ip(f, [200, 214], [0, 1])}}>Three recommended designs, ranked from your approved details</div>
    <Copy title={title} how={how} x={60} y={32} color="#fff" align="center" accent={YELLOW} howY={104} howSize={26} />
    <Sfx at={4} s="swoosh-quick" /><Sfx at={70} s="paper-move-quick" v={0.6} /><Sfx at={146} s="transition-soft" /><Sfx at={200} s="ui-select-click" />
  </AbsoluteFill>);
};

// 5 morph-from-primitive: still 0-10, breath 1->1.12->1 (10-30), morph 30-54 inOut cubic, content 56-68
export const Youtube = ({title, how}) => {
  const f = useCurrentFrame();
  const io = Easing.inOut(Easing.cubic);
  const breath = ip(f, [10, 20, 30], [1, 1.12, 1], io), m = ip(f, [30, 54], [0, 1], io);
  const W = 800, H = 450, R = 110;
  const w = lerp(m, R * 2, W), h = lerp(m, R * 2, H), r = lerp(m, R, 22), c = ip(f, [56, 68], [0, 1], Easing.out(Easing.cubic));
  const url = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';
  const typed = url.slice(0, Math.round(ip(f, [78, 118], [0, url.length])));
  const push = ip(f, [130, 269], [1, 1.04]);
  return (<AbsoluteFill style={{background: PAPER}}>
    <div style={{position: 'absolute', left: 640 - w / 2, top: 418 - h / 2, width: w, height: h, borderRadius: r, border: `5px solid ${INK}`, transform: `scale(${breath * push})`, overflow: 'hidden', boxSizing: 'border-box', boxShadow: c > 0 ? `12px 12px 0 ${YELLOW}` : 'none', background: '#fff'}}>
      <div style={{position: 'absolute', inset: 0, opacity: c}}><Pic n="yt" style={{width: '100%', height: '100%', objectFit: 'cover'}} /></div>
      <div style={{position: 'absolute', left: '50%', top: '50%', width: 0, height: 0, borderTop: '46px solid transparent', borderBottom: '46px solid transparent', borderLeft: `74px solid ${RED}`, margin: '-46px 0 0 -26px', opacity: 1 - ip(f, [30, 40], [0, 1])}} />
    </div>
    <div style={{position: 'absolute', left: 240, top: 662, width: 800, height: 44, borderRadius: 22, background: '#fff', border: `3px solid ${INK}`, boxSizing: 'border-box', font: `500 22px ${G}`, color: INK, textAlign: 'center', lineHeight: '38px', opacity: ip(f, [70, 80], [0, 1])}}>{typed || ' '}</div>
    <Copy title={title} how={how} align="center" x={60} y={40} howY={112} howSize={28} />
    <Sfx at={30} s="ui-zoom-in" /><Sfx at={56} s="pop" /><Sfx at={118} s="ui-select-click" />
  </AbsoluteFill>);
};

// 6 floating-glossy-label-pills: 4 real panels on a ring track, beats .200/.483/.688, cursor .717-.90 (120f clock)
export const Interactive = ({title, how}) => {
  const f = useCurrentFrame();
  const t = Math.min(1, f / 168);
  const W = 252, H = 195, SP = 232, RING = 4 * SP;
  let x = -11 * (1 - seg(t, 0, 0.19, E.outQuart));
  [[0.2, 0.185, 0.28], [0.483, 0.15, 0], [0.688, 0.15, 0]].forEach(([b, d, tail]) => {
    x += SP * (tail ? 0.85 * seg(t, b, b + d, E.inOutCubic) + 0.15 * seg(t, b, b + tail, E.outCubic) : seg(t, b, b + d, E.inOutCubic));
  });
  const cp = seg(t, 0.717, 0.9, E.outQuart);
  const G4 = [['Ask a question', 'iv0'], ['Jump to a chapter', 'iv1'], ['Pick an answer', 'iv2'], ['End screen', 'iv3']];
  return (<AbsoluteFill style={{background: '#fbfbfc'}}>
    <Stage style={{top: 0, background: 'radial-gradient(55% 75% at 106% 42%, rgba(212,53,28,.28), transparent 70%), radial-gradient(42% 50% at -6% 88%, rgba(255,210,63,.55), transparent 70%)', overflow: 'hidden'}}>
      {G4.map(([txt, n], i) => {
        const wx = (((x - i * SP) % RING) + RING * 1.5) % RING - RING / 2;
        const d = Math.min(1, Math.abs(wx) / SP), close = 1 - d, sc = lerp(close, 0.62, 1);
        return (<div key={i} style={{position: 'absolute', left: '50%', top: 0, width: W, height: 270, marginLeft: -W / 2, transform: `translateX(${wx}px)`, opacity: lerp(Math.min(1, close * 2.4), 0.78, 1), filter: `blur(${d * 1.3}px)`, zIndex: close > 0.5 ? 2 : 1}}>
          <div style={{position: 'absolute', top: 75, width: W, height: H, borderRadius: 8, overflow: 'hidden', transformOrigin: '50% 0', transform: `translateY(${d * 80}px) scale(${sc})`, boxShadow: '0 0 0 1.5px rgba(10,13,22,.5), 0 14px 34px rgba(10,13,22,.22)'}}><Pic n={n} style={{width: W, height: H}} /></div>
          <div style={{position: 'absolute', left: '50%', top: 54, padding: '4px 13px', borderRadius: 999, whiteSpace: 'nowrap', font: `800 13px ${G}`, color: '#fff', background: 'linear-gradient(180deg,#f0684f 0%,#d4351c 45%,#8f2210 100%)', boxShadow: 'inset 0 2px 3px rgba(255,255,255,.65), inset 0 -4px 8px rgba(34,39,47,.4), 0 12px 28px rgba(143,34,16,.35)', transform: `translateX(-50%) translateY(${d * 76}px) scale(${sc})`}}>{txt}</div>
        </div>);
      })}
      <div style={{position: 'absolute', zIndex: 5, borderLeft: '8px solid #0d0d11', borderRight: '4px solid transparent', borderBottom: '14px solid transparent', filter: 'drop-shadow(0 0 1px #fff) drop-shadow(0 0 1px #fff)', transform: 'rotate(-16deg)', opacity: seg(t, 0.717, 0.725), left: lerp(cp, 403, 281), top: lerp(cp, 40, 68)}} />
    </Stage>
    <Copy title={title} how={how} align="center" x={60} y={16} size={48} howY={76} howSize={24} />
    {[0.2, 0.483, 0.688].map((b) => <Sfx key={b} at={b * 168} s="sweep-fast-small" />)}<Sfx at={0.9 * 168} s="switch-click-quick" />
  </AbsoluteFill>);
};
