import {registerRoot, Composition} from 'remotion';
import React from 'react';
import {AbsoluteFill, Easing, Img, staticFile, useCurrentFrame, ip, out, inOut, back, Shot, Sample, At, Sfx, Title, INK, PAPER, RED, YELLOW, CYAN, G} from './base';

const Page = ({bg = PAPER, children, style}) => <AbsoluteFill style={{background: bg, ...style}}>{children}</AbsoluteFill>;
// The screenshot, centred under the title, with a slow push so a hold never looks frozen.
const Stage = ({n, iw, r, w, y = 222, from = 0}) => {
  const f = useCurrentFrame();
  return <At x={(1920 - w) / 2} y={y} style={{transform: `scale(${1 + 0.02 * ip(f, [from, from + 110], [0, 1])})`, transformOrigin: '50% 30%'}}><Shot n={n} iw={iw} r={r} w={w} /></At>;
};
const W = {iw: 2880, r: [0, 0, 2880, 1600], w: 1490};
const S = {iw: 1280, r: [0, 0, 1280, 730], w: 1460};

// color-block-step-wipe (B): a corner block eats the screen in three hard steps, the next editor tab is under it
const Edit = () => {
  const f = useCurrentFrame();
  const P = [['ed-silence', 'Trim, cut and remove silences'], ['ed-Captions', 'Make captions'], ['ed-nametitle', 'Add a name and title']];
  const cuts = [78, 156];
  const i = cuts.filter((c) => f >= c).length;
  const c = cuts.find((c) => f >= c - 18 && f < c + 12);
  const k = c === undefined ? 0 : f < c - 12 ? 0.7 : f < c - 6 ? 1.3 : f < c + 6 ? 2.2 : 0;
  return (<Page>
    <Title t="Polish your video" how={P[i][1]} />
    <At x={505} y={222}><Shot n={P[i][0]} iw={2880} r={[1030, 290, 1550, 1400]} w={910} /></At>
    {k > 0 && <AbsoluteFill style={{background: CYAN, zIndex: 150, clipPath: `polygon(0 0, ${k * 100}% 0, 0 ${k * 100}%)`}} />}
    <Sample />
    {cuts.flatMap((c) => [c - 18, c - 12, c - 6]).map((a) => <Sfx key={a} at={a} s="switch-tap" v={0.3} />)}
  </Page>);
};

// shot-transitions (C, focus relay): the feed blurs away while the open filter panel comes into focus
const Phone = () => {
  const f = useCurrentFrame();
  const t = ip(f, [88, 116], [0, 1], inOut), a = ip(f, [4, 30], [0, 1], out);
  const phone = (n, op, blur, s) => <div style={{position: 'absolute', left: 1130, top: 60, opacity: op, filter: `blur(${blur}px)`, transform: `scale(${s})`}}><Shot n={n} iw={1170} r={[0, 250, 1170, 2282]} w={492} rad={44} style={{border: '12px solid #222733'}} /></div>;
  const big = (top, txt, size, wt, col) => <div style={{position: 'absolute', left: 110, top, width: 900, fontFamily: G, fontWeight: wt, fontSize: size, lineHeight: 1.1, color: col, opacity: a, transform: `translateY(${(1 - a) * 24}px)`}}>{txt}</div>;
  return (<Page bg={INK}>
    {big(300, 'GO-Viral on your phone', 100, 800, '#fff')}
    {big(580, f < 100 ? 'The prompt feed in one column' : 'Filters: search, sort and categories', 46, 500, CYAN)}
    {phone('gv-feed', 1 - t, t * 18, 1 + t * 0.06)}
    {phone('gv-sheet', t, (1 - t) * 18, 0.94 + t * 0.06)}
    <Sfx at={88} s="ui-select-click" />
  </Page>);
};

// transition-hidden-cut (A): a blurred card sweeps across the lens and the page changes behind it
const Reach = () => {
  const f = useCurrentFrame();
  const P = [['s152', 'Email sequences'], ['s172', 'LinkedIn campaigns'], ['s184', 'WhatsApp campaigns']];
  const cuts = [80, 160];
  const i = cuts.filter((c) => f >= c).length;
  const c = cuts.find((c) => Math.abs(f - c) <= 8);
  const x = c === undefined ? 0 : ip(f, [c - 7, c + 7], [-2600, 2300], Easing.bezier(0.3, 0, 0.7, 1));
  return (<Page>
    <Title t="Reach out" how={P[i][1]} />
    <Stage n={P[i][0]} {...S} />
    {c !== undefined && <div style={{position: 'absolute', left: x, top: -120, width: 2300, height: 1320, background: '#171a24', borderRadius: 60, zIndex: 150, filter: 'blur(10px)', transform: 'skewX(-6deg)'}} />}
    <Sample />
    {cuts.map((c) => <Sfx key={c} at={c - 7} s="whoosh-fast" />)}
  </Page>);
};

// brand-frame-snap: a thick colour frame grows first, the screen lands inside, the frame flips with each page
const Reply = () => {
  const f = useCurrentFrame();
  const P = [['s165', 'One inbox for email replies', CYAN], ['s68', 'A funnel board for your leads', YELLOW], ['s30', 'Analytics: replies and meetings', '#ff5a3c']];
  const flips = [86, 164];
  const i = flips.filter((c) => f >= c).length;
  const last = i ? flips[i - 1] : -99;
  const g = ip(f, [0, 18], [0, 1], out), land = ip(f, [14, 40], [0, 1], back);
  const bounce = f - last < 14 && i ? 10 * Math.exp(-(f - last) / 4) * Math.cos(f - last) : 0;
  return (<Page>
    <Title t="Reply and close" how={P[i][1]} />
    <At x={260} y={232} style={{transform: `translateY(${(1 - land) * 700}px)`}}><Shot n={P[i][0]} iw={1280} r={[0, 0, 1280, 730]} w={1400} /></At>
    <AbsoluteFill style={{border: `${(44 + bounce) * g}px solid ${P[i][2]}`, boxSizing: 'border-box', zIndex: 120, pointerEvents: 'none'}} />
    <div style={{position: 'absolute', right: 70, bottom: 56, zIndex: 130, fontFamily: G, fontSize: 28, fontWeight: 500, background: INK, color: '#fff', borderRadius: 30, padding: '8px 20px'}}>Sample data</div>
    {flips.map((c) => <Sfx key={c} at={c} s="transition-snap" />)}
  </Page>);
};

// lead-word-zoom-assemble: the first word fills the frame, pulls back into place and the rest slides in
const WarmUp = () => {
  const f = useCurrentFrame();
  const z = ip(f, [16, 30], [0, 1], Easing.bezier(0.6, 0, 0.18, 1));
  const push = 1 + 0.06 * ip(f, [0, 16], [0, 1]);
  const up = ip(f, [40, 58], [0, 1], inOut);
  return (<Page>
    <div style={{position: 'absolute', left: 90, top: 480 - up * 424, width: 1740, height: 120, fontFamily: G, fontWeight: 800, color: INK, fontSize: 92, display: 'flex', justifyContent: 'center', gap: 28}}>
      <span style={{display: 'inline-block', whiteSpace: 'nowrap', transform: `translateX(${(1 - z) * 300}px) scale(${(2.3 - 1.3 * z) * (z < 1 ? push : 1)})`}}>Warm</span>
      {['up', 'your', 'mailboxes'].map((w, i) => { const p = ip(f, [22 + i * 4, 34 + i * 4], [0, 1], out); return <span key={w} style={{display: 'inline-block', opacity: ip(f, [22 + i * 4, 24 + i * 4], [0, 1]), transform: `translateX(${(1 - p) * 46}px)`}}>{w}</span>; })}
    </div>
    <div style={{position: 'absolute', left: 90, width: 1740, top: 166, textAlign: 'center', fontFamily: G, fontSize: 36, fontWeight: 500, color: INK, opacity: up}}>Warm-up count and health score for each mailbox</div>
    <At x={215} y={236} style={{opacity: up, transform: `translateY(${(1 - up) * 500}px)`}}><Shot n="w-accounts" iw={2880} r={[0, 0, 2880, 1600].map((v, i) => v + ([520, 420, 2340, 1256][i] - v) * ip(f, [120, 155], [0, 1], inOut))} w={1490} /></At>
    <Sample />
    <Sfx at={16} s="swoosh-quick" /><Sfx at={130} s="paper-slide" />
  </Page>);
};

// paper-title-card: words are pressed on to paper one by one, a short rule closes, then the screens
const Card = ({words, accent}) => {
  const f = useCurrentFrame();
  return (<AbsoluteFill style={{background: 'radial-gradient(circle at 50% 45%, #fffaf0, #f3ecdd)', alignItems: 'center', justifyContent: 'center', opacity: 1 - ip(f, [52, 60], [0, 1])}}>
    <div style={{fontFamily: 'Georgia, serif', fontSize: 116, color: INK, display: 'flex', gap: 30}}>{words.map((w, i) => { const p = ip(f, [4 + i * 4, 13 + i * 4], [0, 1], Easing.bezier(0.2, 0.75, 0.3, 1)); return <span key={w} style={{display: 'inline-block', opacity: p, transform: `scale(${1.28 - 0.28 * p})`, filter: `blur(${(1 - p) * 7}px)`, ...(i === accent ? {fontStyle: 'italic', color: '#9a6a1f'} : {})}}>{w}</span>; })}</div>
    <div style={{width: 220, height: 6, marginTop: 34, background: '#9a6a1f', transform: `scaleX(${ip(f, [16, 34], [0, 1], out)})`}} />
  </AbsoluteFill>);
};
const Campaigns = () => {
  const f = useCurrentFrame();
  const t = ip(f, [140, 162], [0, 1], inOut);
  return (<Page>
    <Title t="Campaigns" how={f < 151 ? 'Running, paused and draft campaigns' : 'Reusable email templates'} />
    <div style={{opacity: 1 - t}}><Stage n="w-campaigns" iw={2880} r={[0, 0, 2880, 1600]} w={1490} from={55} /></div>
    <div style={{opacity: t}}><Stage n="w-templates" iw={2880} r={[0, 0, 2880, 1600]} w={1490} from={150} /></div>
    <Sample />
    {f < 60 && <AbsoluteFill style={{zIndex: 300}}><Card words={['Every', 'campaign,', 'listed']} accent={1} /></AbsoluteFill>}
    <Sfx at={4} s="paper-page-turn" /><Sfx at={140} s="paper-slide" />
  </Page>);
};

// rhythm-interrupt-moves (B): jump cuts punch in on the inbox with no tween
const Replies = () => {
  const f = useCurrentFrame();
  const k = f < 40 ? 0 : f < 80 ? 1 : f < 130 ? 2 : f < 190 ? 3 : 4;
  const V = [['w-inbox', [0, 0, 2880, 1600], 'Replies in one inbox'], ['w-inbox', [500, 100, 1900, 1056], 'Replies in one inbox'], ['w-thread', [1000, 0, 1880, 1044], 'Open a message and reply'], ['w-tasks', [0, 0, 2880, 1600], 'Tasks for follow-ups'], ['w-autom', [0, 0, 2880, 1600], 'Automations']][k];
  const at = [0, 40, 80, 130, 190][k];
  return (<Page>
    <Title t="Replies and follow-ups" how={V[2]} />
    <At x={215} y={222} style={{filter: k && f - at < 2 ? 'brightness(.9)' : 'none'}}><Shot n={V[0]} iw={2880} r={V[1]} w={1490} /></At>
    <Sample />
    {[40, 80, 130, 190].map((a) => <Sfx key={a} at={a} s="ui-select-click" />)}
  </Page>);
};

// text-as-mask: the page shows through huge letters, which swell until the page takes the frame
const Deliv = () => {
  const f = useCurrentFrame();
  const s = 1 + 25 * ip(f, [50, 82], [0, 1], Easing.in(Easing.cubic)), full = ip(f, [68, 82], [0, 1]);
  const t = ip(f, [170, 190], [0, 1], inOut);
  return (<Page bg={f < 68 ? INK : PAPER}>
    {f >= 68 && <AbsoluteFill style={{opacity: full}}>
      <Title t="Deliverability" how={f < 180 ? 'Score, bounce rate, complaint rate, suppressed' : 'Placement tests'} />
      <div style={{opacity: 1 - t}}><Stage n="w-deliv" iw={2880} r={[0, 0, 2880, 1600]} w={1490} from={82} /></div>
      <div style={{opacity: t}}><Stage n="w-placement" iw={2880} r={[0, 0, 2880, 1600]} w={1490} from={180} /></div>
      <Sample />
    </AbsoluteFill>}
    {f < 82 && <svg width="1920" height="1080" style={{position: 'absolute', opacity: 1 - full}}>
      <defs><clipPath id="t"><text x="960" y="640" textAnchor="middle" fontFamily={G} fontWeight="800" fontSize="300" transform={`translate(960 540) scale(${s}) translate(-960 -540)`}>Deliverability</text></clipPath></defs>
      <g clipPath="url(#t)"><rect width="1920" height="1080" fill={INK} /><image href={staticFile('w-deliv.png')} x={-200 - f * 2.75} y={-250} width="2600" height="1625" /></g>
    </svg>}
    <Sfx at={50} s="air-woosh-quick" /><Sfx at={170} s="ui-select-click" />
  </Page>);
};

// outline-word-fill: a hollow word snaps down, a dashed ring closes in, the word lights solid, then the screens
const WhiteLabel = () => {
  const f = useCurrentFrame();
  const s = 3.2 - 2.2 * ip(f, [0, 10], [0, 1], out), lit = f >= 56;
  const ring = 2.8 - 1.8 * ip(f, [6, 51], [0, 1], out), lines = ip(f, [36, 52], [0, 1], out);
  const k = f < 140 ? 0 : f < 190 ? 1 : 2;
  const V = [['l30', [200, 170, 1040, 440], 1500, 'Enter a business name and website'], ['l15', [200, 200, 1080, 420], 1500, 'See what was found'], ['l23', [280, 20, 720, 580], 990, 'A version made for a business']][k];
  if (f < 75) return (<Page bg={INK}>
    <svg width="1920" height="1080" style={{position: 'absolute'}}>
      <circle cx="960" cy="540" r="440" fill="none" stroke="#565b63" strokeWidth="2" strokeDasharray="12 16" transform={`translate(960 540) scale(${ring}) rotate(${f * 0.6}) translate(-960 -540)`} />
      {[[0, 480 * lines], [1920 - 480 * lines, 480 * lines]].map(([x, w], i) => <line key={i} x1={x} x2={x + w} y1="540" y2="540" stroke="#565b63" strokeWidth="2" strokeDasharray="10 14" />)}
    </svg>
    <div style={{position: 'absolute', left: 0, width: 1920, top: 480, textAlign: 'center', fontFamily: G, fontWeight: lit ? 800 : 500, fontSize: 104, transform: `scale(${s})`, color: lit ? '#fff' : 'transparent', WebkitTextStroke: lit ? '0' : '2px #8a909a', textShadow: lit ? `0 0 ${32 * (1 - ip(f, [56, 63], [0, 1]))}px rgba(255,255,255,.6)` : 'none'}}>Personalization</div>
    <Sfx at={56} s="ui-success-soft" />
  </Page>);
  return (<Page>
    <Title t="Personalization in White Label" how={V[3]} />
    <Stage n={V[0]} iw={1280} r={V[1]} w={V[2] === 990 ? 990 : 1460} y={k === 2 ? 215 : 240} from={k === 0 ? 75 : k === 1 ? 140 : 190} />
    <Sample />
    <Sfx at={140} s="paper-slide" /><Sfx at={190} s="paper-slide" />
  </Page>);
};

const LIST = [['outreach-edit', Edit, 234], ['goviral-views-control', Phone, 190], ['sdr-reach-out', Reach, 240], ['sdr-reply-close', Reply, 245], ['warmup-warm-up', WarmUp, 220], ['warmup-campaigns', Campaigns, 230], ['warmup-replies', Replies, 250], ['warmup-deliverability', Deliv, 270], ['whitelabel-included', WhiteLabel, 250]];
registerRoot(() => <>{LIST.map(([id, C, d]) => <Composition key={id} id={id} component={C} durationInFrames={d} fps={30} width={1920} height={1080} />)}</>);
