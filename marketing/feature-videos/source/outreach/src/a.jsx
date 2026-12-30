import {React, AbsoluteFill, Easing, useCurrentFrame, ip, seg, lerp, out, inOut, back, quint, Crop, At, Sfx, Title, Img, staticFile, INK, PAPER, RED, YELLOW, CYAN, G} from './base';

// picker-carousel-feature-cycle: fixed focus pill, list moves through it, snaps with outQuint and rests
export const Types = () => {
  const f = useCurrentFrame();
  const ITEMS = ['Same audio', 'AI greeting', 'Multiple variables'];
  const R = 150;
  const pos = seg(f, 56, 72, quint) + seg(f, 120, 136, quint);
  const hi = [[900 - 0, 0]];
  const cards = [[808, 340, 118, 232], [588, 340, 118, 232], [368, 340, 118, 232]];
  const idx = Math.round(pos);
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="Three kinds of campaign" how="Name it, pick how the greeting works, press Get started" />
    <At x={90} y={600 - 75} style={{width: 720, height: 150, borderRadius: 75, background: '#fff', border: '2px solid #e2ddd2', boxShadow: '0 8px 24px rgba(0,0,0,.08)'}} />
    <div style={{position: 'absolute', left: 90, top: 260, width: 720, height: 750, overflow: 'hidden'}}>
      {ITEMS.map((n, i) => { const d = Math.abs(i - pos); return <div key={n} style={{position: 'absolute', top: 340 + (i - pos) * R - 75, height: 150, width: 720, lineHeight: '150px', textAlign: 'center', fontFamily: G, fontWeight: 800, fontSize: 64 - Math.min(2, d) * 8, color: d < 0.5 ? INK : '#8a8a8f', opacity: d <= 1 ? 1 - d * 0.45 : 0.25}}>{n}</div>; })}
    </div>
    <At x={880} y={290}>
      <Crop n="modes" r={[384, 320, 672, 352]} w={950} />
      {[0, 1, 2].map((i) => { const xs = [628, 410, 192]; void xs; return null; })}
    </At>
    {[[818, 385], [599, 385], [381, 385]].map(([cx], i) => { const k = 950 / 672; const o = Math.max(0, 1 - Math.abs(i - pos) * 2); return <At key={i} x={880 + (([830, 612, 394][i]) - 384) * k} y={290 + (385 - 320) * k} style={{width: 198 * k, height: 188 * k, border: `6px solid ${YELLOW}`, borderRadius: 24, opacity: o}} />; })}
    <Sfx at={56} s="ui-select-click" /><Sfx at={120} s="ui-select-click" />
  </AbsoluteFill>);
};

// bottom-push-stack-wipe: each chapter, background and all, is pushed up from the bottom edge
export const Recorder = () => {
  const f = useCurrentFrame();
  const starts = [0, 70, 140];
  const ch = [
    ['#12403a', 'Camera, screen, or both', 'Pick a tab, then press the red button', 'rec-camera', [0, 90, 1440, 690]],
    ['#173a6b', 'Or just your voice', 'The Audio tab shows your level before you start', 'rec-audio', [0, 90, 1440, 690]],
    ['#7a2233', 'Review your take', 'Trim it, retake it, or use it', 'take-review', [220, 180, 1000, 600]],
  ];
  const E = Easing.bezier(0.12, 0.9, 0.2, 1);
  const p = (i) => (i === 0 ? 1 : ip(f, [starts[i], starts[i] + 30], [0, 1], E));
  return (<AbsoluteFill style={{background: ch[0][0]}}>
    {ch.map(([bg, t, how, n, r], i) => (<AbsoluteFill key={i} style={{background: bg, transform: `translateY(${(1 - p(i)) * 1080 - (i < 2 ? p(i + 1) * 1080 : 0)}px)`, boxShadow: '0 -20px 40px rgba(0,0,0,.3)'}}>
      <div style={{position: 'absolute', left: 90, top: 46, fontFamily: G, fontWeight: 800, fontSize: 76, color: '#fff'}}>{t}</div>
      <div style={{position: 'absolute', left: 90, top: 142, fontFamily: G, fontWeight: 500, fontSize: 38, color: '#fff'}}>{how}</div>
      <At x={i === 2 ? 260 : 230} y={220}><Crop n={n} r={r} w={i === 2 ? 1360 : 1460} /></At>
    </AbsoluteFill>))}
    <Sfx at={70} s="swoosh-quick" /><Sfx at={140} s="swoosh-quick" />
  </AbsoluteFill>);
};

// cube-navigation: the camera alternates between a face close-up and an isometric view of the cube
export const Effects = () => {
  const f = useCurrentFrame();
  const S = 1000, H = S / 2, FH = S * 0.6;
  const faces = [['rec-camera', 'No effect', `translateZ(${H}px)`, [21, 186, 1040, 587]], ['fx-Blur', 'Blur', `rotateY(90deg) translateZ(${H}px)`, [21, 186, 1040, 587]], ['fx-Office', 'Office', `rotateY(180deg) translateZ(${H}px)`, [21, 186, 1040, 587]], ['fx-Studio', 'Studio', `rotateY(-90deg) translateZ(${H}px)`, [21, 186, 1040, 587]]];
  const keys = [0, 28, 48, 66, 86, 104, 124, 142, 162];
  const ry = ip(f, keys, [0, 0, -45, -90, -90, -180, -180, -270, -270], inOut);
  const rx = ip(f, keys, [0, 0, -16, 0, 0, -16, 0, 0, 0].map((v, i) => (i === 6 ? 0 : v)), inOut);
  const z = ip(f, keys, [0, 0, -520, 0, 0, -520, 0, 0, 0], inOut) + (f > 124 && f < 162 ? -520 * Math.sin(seg(f, 124, 142) * Math.PI) : 0);
  const rad = (d) => d * Math.PI / 180;
  return (<AbsoluteFill style={{background: '#101218'}}>
    <Title t="Change what is behind you" how="Effects in the recorder: blur, office or studio backgrounds" color="#fff" />
    <div style={{position: 'absolute', left: 960 - H, top: 640 - FH / 2, width: S, height: FH, perspective: 3000}}>
      <div style={{position: 'absolute', inset: 0, transformStyle: 'preserve-3d', transform: `translateZ(${-H + z}px) rotateX(${rx}deg) rotateY(${ry}deg)`}}>
        {faces.map(([n, l, tr, r], i) => { const lit = Math.max(0.15, Math.cos(rad(i * 90 + ry))); return (<div key={n} style={{position: 'absolute', width: S, height: FH, transform: tr, backfaceVisibility: 'hidden', filter: `brightness(${0.55 + lit * 0.45})`, background: '#000'}}>
          <Crop n={n} r={[r[0], 250, 1040, 520]} w={S} rad={0} shadow={false} style={{marginTop: 30}} />
          <div style={{position: 'absolute', left: 24, bottom: 20, background: YELLOW, borderRadius: 40, padding: '8px 30px', fontFamily: G, fontWeight: 800, fontSize: 46, color: INK}}>{l}</div>
        </div>); })}
      </div>
    </div>
    <Sfx at={28} s="air-woosh-quick" /><Sfx at={86} s="air-woosh-quick" /><Sfx at={124} s="air-woosh-quick" />
  </AbsoluteFill>);
};

// document-typewriter-reveal: the script writes itself behind a single caret, then the settings rail wipes in
export const Prompter = () => {
  const f = useCurrentFrame();
  const LINES = ['Hi there, I recorded this short', 'walkthrough for you. In two minutes', 'I will show the three changes I would', 'make to your booking page, and', 'how to try them this week.'];
  const rail = seg(f, 66, 80, inOut);
  const zoom = lerp(seg(f, 0, 64, inOut), 1.08, 1);
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="A teleprompter in the recorder" how="Paste your script and it scrolls while you record" />
    <div style={{position: 'absolute', left: 90, top: 270, width: 1040, height: 730, background: '#fff', borderRadius: 18, boxShadow: '0 20px 60px rgba(10,13,22,.16)', transform: `scale(${zoom})`, transformOrigin: '0 0'}}>
      {LINES.map((l, i) => { const cue = 10 + i * 10; const t = seg(f, cue, cue + 9); return (<div key={i} style={{position: 'absolute', left: 60, top: 80 + i * 110, height: 70}}>
        <span style={{display: 'inline-block', fontFamily: G, fontWeight: 800, fontSize: 52, color: INK, whiteSpace: 'nowrap', clipPath: `inset(0 ${(1 - t) * 100}% 0 0)`}}>{l}</span>
        {f >= cue && f < cue + 10 ? <span style={{position: 'absolute', left: `${t * 100}%`, top: 4, width: 4, height: 58, background: RED}} /> : null}
      </div>); })}
    </div>
    <At x={1170} y={270} style={{clipPath: `inset(0 0 ${(1 - rail) * 100}% 0)`}}><Crop n="rec-prompter" r={[1090, 178, 330, 382]} w={660} /></At>
    <Sfx at={10} s="keyboard" v={0.3} /><Sfx at={66} s="paper-slide" />
  </AbsoluteFill>);
};

// gauge-readout-moves (needle-sweep-selftest): needle sweeps the full arc, then settles on the real value
export const Checks = () => {
  const f = useCurrentFrame();
  const Gauge = ({x, label, s}) => {
    const d = f < s + 12 ? ip(f, [s, s + 12], [0, 270], out) : f < s + 25 ? ip(f, [s + 12, s + 25], [270, 262], inOut) : ip(f, [s + 25, s + 32], [262, 270], out);
    const pop = ip(f, [s + 32, s + 36, s + 40], [0.3, 1.18, 1]);
    const R = 150, C = 190;
    const arc = (deg) => { const a = (135 + deg) * Math.PI / 180; return [C + R * Math.cos(a), C + R * Math.sin(a)]; };
    const [x0, y0] = arc(0), [x1, y1] = arc(270);
    return (<div style={{position: 'absolute', left: x, top: 250, width: 380, textAlign: 'center', fontFamily: G}}>
      <svg width={380} height={330}>
        <path d={`M ${x0} ${y0} A ${R} ${R} 0 1 1 ${x1} ${y1}`} fill="none" stroke="#e4ded0" strokeWidth={22} strokeLinecap="round" />
        <path d={`M ${x0} ${y0} A ${R} ${R} 0 1 1 ${x1} ${y1}`} fill="none" stroke="#1f9d61" strokeWidth={22} strokeLinecap="round" strokeDasharray={`${R * d * Math.PI / 180} 2000`} />
        <g transform={`rotate(${135 + d} ${C} ${C})`}><rect x={C} y={C - 5} width={R - 28} height={10} rx={5} fill={RED} /></g>
        <circle cx={C} cy={C} r={18} fill={INK} />
      </svg>
      <div style={{fontWeight: 800, fontSize: 64, color: INK, opacity: f >= s + 32 ? 1 : 0, transform: `scale(${pop})`, marginTop: -20}}>{label[0]}</div>
      <div style={{fontWeight: 500, fontSize: 34, color: INK}}>{label[1]}</div>
    </div>);
  };
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="Check your recording first" how="Browser check scores the sound and estimates eye contact" />
    <Gauge x={90} s={10} label={['100 / 100', 'Sound check']} />
    <Gauge x={500} s={26} label={['100%', 'Eye contact (estimated)']} />
    <At x={960} y={270} style={{opacity: seg(f, 66, 78), transform: `translateY(${(1 - seg(f, 66, 80, out)) * 40}px)`}}><Crop n="checks-result" r={[545, 140, 730, 600]} w={880} /></At>
    <At x={90} y={800} style={{fontFamily: G, fontWeight: 500, fontSize: 30, color: '#555', width: 790}}>Scores shown are from the sample video. Guides only.</At>
    <Sfx at={10} s="swoosh-quick" /><Sfx at={26} s="swoosh-quick" /><Sfx at={42} s="pop" /><Sfx at={58} s="pop" />
  </AbsoluteFill>);
};

// pill-slot-cycle: the sentence stem never moves; the pill in the slot rolls up one field at a time
export const Wording = () => {
  const f = useCurrentFrame();
  const P = ['first name', 'company', 'job title', 'last name'];
  const BEAT = 30, start = 14;
  const i = Math.max(0, Math.min(P.length - 1, Math.floor((f - start) / BEAT)));
  const b = f - start - i * BEAT;
  const inT = seg(b, 0, 8, out), outT = seg(b, 0, 7, Easing.in(Easing.cubic));
  const pill = {position: 'absolute', left: 0, top: 0, background: INK, color: '#fff', borderRadius: 60, padding: '0 44px', whiteSpace: 'nowrap', lineHeight: '104px'};
  const sw = seg(f, 84, 98, inOut);
  return (<AbsoluteFill style={{background: PAPER}}>
    <At x={90} y={70} style={{fontFamily: G, fontWeight: 800, fontSize: 76, color: INK}}>Each page fills in the</At>
    <At x={822} y={60} style={{fontFamily: G, fontWeight: 800, fontSize: 70, width: 600, height: 110}}>
      {i > 0 ? <div style={{...pill, transform: `translateY(${-130 * outT}px)`, opacity: 1 - outT}}>{P[i - 1]}</div> : null}
      <div style={{...pill, transform: `translateY(${(1 - inT) * 110}px)`, opacity: inT, filter: `blur(${(1 - inT) * 10}px)`}}>{P[i]}</div>
    </At>
    <At x={90} y={180} style={{fontFamily: G, fontWeight: 500, fontSize: 38, color: INK}}>Type a header with {'{{fields}}'} and the preview fills it in</At>
    <At x={90} y={330}>
      <Crop n="page-step" r={[60, 390, 860, 190]} w={1080} />
      <div style={{position: 'absolute', inset: 0, opacity: sw}}><Crop n="page-after" r={[60, 390, 860, 190]} w={1080} /></div>
    </At>
    <At x={1280} y={270}>
      <Crop n="page-step" r={[950, 90, 436, 396]} w={545} />
      <div style={{position: 'absolute', inset: 0, opacity: sw}}><Crop n="page-after" r={[950, 90, 436, 396]} w={545} /></div>
    </At>
    {P.map((_, k) => <Sfx key={k} at={start + k * BEAT} s="switch-tap" />)}
  </AbsoluteFill>);
};

// deck-deal-flyin: a tilted pile of design cards is dealt into the grid with accelerating cues
export const Designs = () => {
  const f = useCurrentFrame();
  const X = [106, 355, 604, 852, 1101], Y = [389, 650];
  const cards = Y.flatMap((y) => X.map((x) => [x, y, 233, 225]));
  const W = 330, H = W * 225 / 233;
  const open = seg(f, 0, 34, inOut);
  return (<AbsoluteFill style={{background: '#15171e'}}>
    <Title t="Landing page designs" how="Choose one in the gallery, then edit it in the page editor" color="#fff" />
    {cards.map((r, k) => {
      const cue = 34 + 6 * k - 0.2 * k * (k - 1);
      const d = seg(f, cue, cue + 10, Easing.bezier(0.3, 0, 0.2, 1)), s = seg(f, cue + 10, cue + 14, back);
      const gx = 90 + (k % 5) * 352, gy = 300 + Math.floor(k / 5) * 350;
      const px = 795 + ((k * 7) % 9 - 4) * 4, py = 470 - k * 6 + lerp(open, -30, 0);
      return (<At key={k} x={lerp(d, px, gx)} y={lerp(d, py, gy) - Math.sin(d * Math.PI) * 90} style={{zIndex: d > 0 && d < 1 ? 40 : 30 - k, transform: `perspective(1100px) rotateX(${(1 - d) * lerp(open, 46, 38)}deg) rotateZ(${(1 - d) * (lerp(open, 9, -7) + ((k * 5) % 7 - 3))}deg) scale(${1 + 0.06 * Math.sin(d * Math.PI) - 0.004 * s * (1 - s)})`}}>
        <Crop n="landing-choose" r={r} w={W} rad={14} />
      </At>);
    })}
    {cards.map((_, k) => k % 2 ? null : <Sfx key={k} at={34 + 6 * k - 0.2 * k * (k - 1)} s="paper-slide" v={0.3} />)}
    <Sfx at={20} s="whoosh-fast" />
  </AbsoluteFill>);
};
