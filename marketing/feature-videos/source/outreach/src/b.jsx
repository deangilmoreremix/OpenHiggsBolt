import {React, AbsoluteFill, Easing, useCurrentFrame, ip, seg, lerp, out, inOut, back, quint, Crop, At, Sfx, Title, Img, staticFile, INK, PAPER, RED, YELLOW, CYAN, G} from './base';
const label = {fontFamily: G, fontWeight: 800, color: INK};

// card-flip-reveal: each card turns 180 degrees with a small overshoot and an edge highlight, 10f apart
export const Thumbs = () => {
  const f = useCurrentFrame();
  const FRONT = [['Look', 'thumb-design', [493, 225, 455, 650]], ['Colours', 'thumb-styles', [487, 290, 465, 560]], ['Layouts', 'thumb-layouts', [487, 290, 465, 560]]];
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="Design your thumbnail" how="Caption, look, colours and layouts in the thumbnail designer" />
    {FRONT.map(([l, n, r], i) => {
      const s = 62 + i * 14;
      const a = f < s + 18 ? ip(f, [s, s + 18], [0, 192], Easing.bezier(0.55, 0, 0.3, 1)) : ip(f, [s + 18, s + 26], [192, 180], quint);
      const inn = seg(f, 8 + i * 6, 24 + i * 6, out);
      const face = {position: 'absolute', inset: 0, backfaceVisibility: 'hidden', borderRadius: 24, overflow: 'hidden', background: '#0e1014'};
      return (<At key={i} x={105 + i * 590} y={270 + (1 - inn) * 60} style={{width: 530, height: 750, opacity: inn, perspective: 1600}}>
        <div style={{position: 'absolute', inset: 0, transformStyle: 'preserve-3d', transform: `rotateY(${a}deg)`}}>
          <div style={face}><Crop n={n} r={r} w={530} rad={0} shadow={false} /></div>
          <div style={{...face, transform: 'rotateY(180deg)', background: '#fff', border: `4px solid ${INK}`, boxSizing: 'border-box'}}>
            <Img src={staticFile(`still${i}.jpg`)} style={{width: 480, margin: '150px 0 0 21px', borderRadius: 12}} />
            <div style={{...label, fontSize: 58, textAlign: 'center', marginTop: 60}}>{l}</div>
          </div>
        </div>
      </At>);
    })}
    <At x={90} y={1030} style={{fontFamily: G, fontSize: 24, color: '#666'}}>Card backs: email still images made for four fictional contacts.</At>
    {[0, 1, 2].map((i) => <Sfx key={i} at={80 + i * 14} s="switch-tap" />)}
  </AbsoluteFill>);
};

// canvas-materialize-moves (panel-to-canvas): tick rows, press the button, rows arc out and become cards
export const Import = () => {
  const f = useCurrentFrame();
  const PEOPLE = [['Priya Raman', 'Juniper Lane Bakery'], ['Marcus Bell', 'Harbor Point Dental'], ['Hana Kimura', 'Willow Row Florist']];
  const press = ip(f, [72, 75, 81], [1, 0.9, 1]);
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="Bring in your list from a CSV" how="Upload, match your columns, press Import" />
    <At x={90} y={270}><Crop n="csv-match" r={[82, 90, 870, 480]} w={1150} /></At>
    <At x={1340} y={890} style={{...label, fontSize: 44, background: CYAN, borderRadius: 40, padding: '14px 46px', transform: `scale(${press})`}}>Import</At>
    {PEOPLE.map(([n, c], i) => {
      const t = seg(f, 82 + i * 7, 112 + i * 7, inOut);
      return (<At key={n} x={lerp(t, 170, 1340)} y={lerp(t, 520 + i * 55, 300 + i * 180) - Math.sin(t * Math.PI) * 160} style={{width: lerp(t, 700, 480), height: lerp(t, 50, 150), opacity: seg(f, 80 + i * 7, 86 + i * 7), background: '#fff', borderRadius: 18, border: `3px solid ${INK}`, boxSizing: 'border-box', boxShadow: `0 ${lerp(t, 4, 14)}px 30px rgba(0,0,0,.2)`, transform: `rotate(${Math.sin(t * Math.PI) * -5}deg)`, overflow: 'hidden', padding: `${lerp(t, 2, 24)}px 30px`, zIndex: 20}}>
        <div style={{...label, fontSize: lerp(t, 30, 44), lineHeight: 1.2, whiteSpace: 'nowrap'}}>{n}</div>
        <div style={{fontFamily: G, fontSize: 32, color: '#444', opacity: seg(t, 0.6, 1)}}>{c}</div>
      </At>);
    })}
    <Sfx at={72} s="ui-select-click" /><Sfx at={82} s="paper-slide" /><Sfx at={96} s="paper-slide" /><Sfx at={126} s="ui-success-soft" />
  </AbsoluteFill>);
};

// bezier-source-converge-merge: two sources draw on, slide along their curves into one point and are absorbed
export const Dupes = () => {
  const f = useCurrentFrame();
  const YS = [380, 800], XC = 920, YC = 590;
  const draw = seg(f, 10, 32, out), conv = seg(f, 66, 108, inOut), erase = seg(f, 110, 128, inOut);
  const bez = (y, t) => { const P = [[520, y], [700, y], [740, YC], [XC, YC]]; const u = 1 - t; return [0, 1].map((k) => u * u * u * P[0][k] + 3 * u * u * t * P[1][k] + 3 * u * t * t * P[2][k] + t * t * t * P[3][k]); };
  const names = [['Elena Sorokina', 'Copper Kettle Cafe'], ['Devon Carter', 'Ridgeback Fitness']];
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="Catch the same business twice" how="Merge into one, skip the extra ones, or keep both" />
    <svg width={1920} height={1080} style={{position: 'absolute'}}>
      {YS.map((y) => <path key={y} d={`M 90,${y} L 520,${y} C 700,${y} 740,${YC} ${XC},${YC}`} pathLength={1} fill="none" stroke="#9a94a8" strokeWidth={5} strokeDasharray={`${Math.max(0, draw - erase)} 2`} strokeDashoffset={-erase} />)}
    </svg>
    {YS.map((y, i) => { const [x, yy] = bez(y, conv); const s = conv < 0.75 ? lerp(conv / 0.75, 1, 0.55) : lerp((conv - 0.75) / 0.25, 0.55, 0); const [n, c] = names[i];
      return (<At key={y} x={lerp(seg(conv, 0, 0.2), 90, x - 215)} y={yy - 70} style={{width: 430, height: 140, borderRadius: 24, background: '#fff', border: `3px solid ${INK}`, boxSizing: 'border-box', padding: '22px 30px', transform: `scale(${s * seg(f, 4 + i * 5, 18 + i * 5, back)})`}}>
        <div style={{...label, fontSize: 42}}>{n}</div><div style={{fontFamily: G, fontSize: 30, color: '#444'}}>{c}</div>
      </At>); })}
    <At x={XC - 60} y={YC - 60} style={{width: 120, height: 120, borderRadius: 60, background: RED, color: '#fff', ...{fontFamily: G, fontWeight: 800}, fontSize: 70, lineHeight: '116px', textAlign: 'center', transform: `scale(${seg(f, 100, 112, back)})`}}>1</At>
    <At x={1090} y={300} style={{opacity: seg(f, 16, 30)}}><Crop n="dupes" r={[1032, 318, 332, 212]} w={664} /></At>
    <At x={1090} y={760} style={{opacity: seg(f, 30, 44), width: 740, fontFamily: G, fontSize: 32, color: INK}}>A notice appears when two contacts in a campaign share a business.</At>
    <Sfx at={10} s="air-woosh-quick" v={0.3} /><Sfx at={66} s="swoosh-quick" /><Sfx at={100} s="pop" />
  </AbsoluteFill>);
};

// list-reveal: rows find their place one by one while the whole list keeps drifting up
export const Review = () => {
  const f = useCurrentFrame();
  const drift = lerp(seg(f, 0, 180), 24, -24);
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="Review and approve first" how="Check what each prospect will get before you generate" />
    <At x={90} y={258} style={{transform: `translateY(${drift}px)`}}>
      <Crop n="review" r={[55, 256, 1310, 44]} w={1740} rad={12} />
      {[0, 1, 2, 3, 4, 5].map((i) => { const p = seg(f, 18 + i * 10, 40 + i * 10, back); return (
        <div key={i} style={{marginTop: 14, opacity: Math.min(1, Math.max(0, p) * 2.2), transform: `translateY(${(1 - p) * 20}px) scale(${0.85 + 0.15 * p})`}}>
          <Crop n="review" r={[55, 301 + i * 66.6, 1310, 60]} w={1740} rad={12} />
        </div>); })}
    </At>
    {[0, 1, 2, 3, 4, 5].map((i) => <Sfx key={i} at={20 + i * 10} s="pop" v={0.3} />)}
  </AbsoluteFill>);
};

// hatch-depth: hatched placeholder bars grow, then turn into solid finished bars in place
export const Generate = () => {
  const f = useCurrentFrame();
  const P = [['Sofia Marin', 'Bluebird Print Studio'], ['Kwame Asante', 'Stonegate Landscaping'], ['Ines Duarte', 'Marigold Pet Spa'], ['Rohan Iyer', 'Lantern Street Optics']];
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="Record once, make one for each" how="Press Generate campaign and keep the tab open" />
    {P.map(([n, c], i) => { const g = seg(f, 12 + i * 8, 40 + i * 8, out), m = seg(f, 66 + i * 9, 84 + i * 9); const y = 260 + i * 130;
      return (<React.Fragment key={n}>
        <At x={90} y={y + 6}><div style={{...label, fontSize: 38}}>{n}</div><div style={{fontFamily: G, fontSize: 28, color: '#555'}}>{c}</div></At>
        <At x={520} y={y} style={{width: 620 * g, height: 92, borderRadius: 14, border: '3px solid #1f9d61', boxSizing: 'border-box', background: 'repeating-linear-gradient(45deg,#1f9d61 0 6px,transparent 6px 18px)', opacity: 1 - m}} />
        <At x={520} y={y} style={{width: 620 * g, height: 92, borderRadius: 14, background: '#1f9d61', opacity: m}} />
        <At x={1180} y={y + 20} style={{...label, fontSize: 40, color: '#1f9d61', opacity: m}}>Ready</At>
        <At x={1340} y={y - 8} style={{opacity: m, transform: `scale(${lerp(seg(f, 66 + i * 9, 80 + i * 9, back), 0.6, 1)})`}}><Img src={staticFile(`gif${i}.gif`)} style={{width: 192, borderRadius: 10}} /></At>
      </React.Fragment>); })}
    <At x={90} y={800} style={{opacity: seg(f, 112, 126), transform: `translateY(${(1 - seg(f, 112, 128, out)) * 30}px)`}}><Crop n="generated" r={[284, 776, 468, 32]} w={936} /></At>
    {P.map((_, i) => <Sfx key={i} at={70 + i * 9} s="pop" v={0.35} />)}<Sfx at={112} s="ui-success-soft" />
  </AbsoluteFill>);
};

// orbit-ring-title-open: cards circle an ellipse without tilting; depth is scale and z-order only
export const Orbit = () => {
  const f = useCurrentFrame();
  const RX = 700, RY = 375, ring = lerp(seg(f, 0, 21, out), 0.62, 1);
  const mark = seg(f, 40, 54, out);
  return (<AbsoluteFill style={{background: PAPER}}>
    {Array.from({length: 8}, (_, i) => { const th = -Math.PI / 2 + i * Math.PI / 4 + (f / 30) * 0.3; const depth = Math.sin(th); const sc = 1 + 0.09 * depth;
      return (<At key={i} x={960 + Math.cos(th) * RX * ring - 190} y={540 + depth * RY * ring - 107} style={{zIndex: 10 + Math.round(depth * 5), transform: `scale(${sc})`, opacity: seg(f, 2 + i * 2, 13 + i * 2), width: 380, height: 214, borderRadius: 14, overflow: 'hidden', boxShadow: '0 16px 36px rgba(0,0,0,.25)'}}>
        <Img src={staticFile(i % 2 ? `still${i >> 1}.jpg` : `gif${i >> 1}.gif`)} style={{width: 380, height: 214, objectFit: 'cover'}} />
      </At>); })}
    <At x={460} y={430} style={{width: 1000, textAlign: 'center', zIndex: 50, ...label, fontSize: 68, lineHeight: 1.15, opacity: seg(f, 10, 34), filter: `blur(${(1 - seg(f, 10, 34)) * 8}px)`}}>
      A thumbnail for<br /><span style={{background: `linear-gradient(90deg, ${YELLOW} ${mark * 100}%, transparent ${mark * 100}%)`, padding: '0 14px'}}>every prospect</span>
    </At>
    <At x={560} y={620} style={{width: 800, textAlign: 'center', zIndex: 50, fontFamily: G, fontSize: 34, color: INK, opacity: seg(f, 56, 70)}}>Animated GIF and Outlook still image, downloaded together as a zip</At>
    <Sfx at={0} s="transition-soft" /><Sfx at={40} s="swoosh-quick" />
  </AbsoluteFill>);
};

// paper-plane-messenger: a click in window A launches a paper plane, the camera follows, window B takes over
export const Reuse = () => {
  const f = useCurrentFrame();
  const A = [520, 560], B = [3200, 600];
  const t = seg(f, 46, 112, Easing.bezier(0.45, 0.05, 0.25, 1));
  const P = [[760, 700], [1200, -80], [2400, 900], [2760, 600]];
  const bz = (t) => [0, 1].map((k) => (1 - t) ** 3 * P[0][k] + 3 * (1 - t) ** 2 * t * P[1][k] + 3 * (1 - t) * t * t * P[2][k] + t ** 3 * P[3][k]);
  const p = bz(t), q = bz(Math.min(1, t + 0.012)), ang = Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI;
  const zo = seg(f, 28, 56, inOut), take = seg(f, 114, 140, inOut);
  const follow = seg(f, 40, 60);
  const cx = lerp(take, lerp(follow, A[0], p[0]), B[0]), cy = lerp(take, lerp(follow, A[1], p[1]), B[1]);
  const z = lerp(take, lerp(zo, 1.4, 0.65), 1.0);
  const pulse = ip(f, [24, 27, 36], [0, 1, 0]);
  return (<AbsoluteFill style={{background: PAPER}}>
    <div style={{position: 'absolute', transformOrigin: '0 0', transform: `translate(${960 - cx * z}px, ${660 - lerp(take, 0, 0) - cy * z}px) scale(${z})`}}>
      <At x={A[0] - 430} y={A[1] - 280}><Crop n="campaigns-list" r={[52, 560, 1340, 220]} w={1100} /></At>
      <At x={620} y={680} style={{...label, fontSize: 36, background: CYAN, borderRadius: 40, padding: '14px 36px', transform: `scale(${1 + 0.2 * pulse})`, whiteSpace: 'nowrap'}}>New prospects, same video</At>
      <At x={B[0] - 700} y={B[1] - 350}><Crop n="same-video" r={[60, 100, 1325, 660]} w={1400} /></At>
      <svg width={220} height={140} viewBox="0 0 220 140" style={{position: 'absolute', left: p[0] - 110, top: p[1] - 70, overflow: 'visible', transform: `rotate(${ang}deg) scale(${1.6 * seg(f, 40, 50, back)})`, opacity: 1 - seg(take, 0, 0.35)}}>
        <path d="M210 70 L10 10 L70 70 Z" fill="#fff" stroke={INK} strokeWidth={4} /><path d="M210 70 L70 70 L10 130 Z" fill="#d9d9de" stroke={INK} strokeWidth={4} /><path d="M210 70 L70 70 L50 105 Z" fill="#a9a9b2" />
      </svg>
    </div>
    <AbsoluteFill style={{height: 240, background: PAPER}} />
    <Title t="Use the same video again" how="Start a new campaign for new prospects without re-recording" />
    <Sfx at={24} s="ui-select-click" /><Sfx at={46} s="whoosh-fast" /><Sfx at={114} s="transition-snap" />
  </AbsoluteFill>);
};
