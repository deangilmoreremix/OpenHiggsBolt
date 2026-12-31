import {registerRoot, Composition} from 'remotion';
import React from 'react';
import {AbsoluteFill, Easing, useCurrentFrame, ip, seg, out, inOut, quint, Crop, At, Sfx, Title, INK, PAPER, RED, YELLOW, G} from './base';

// spotlight-hero-card: dark room, warm spotlight wanders, locks on the preview, card lifts and settles
const SdrPreview = () => {
  const f = useCurrentFrame();
  const x = ip(f, [0, 20, 24, 44], [350, 1500, 1500, 960], inOut), y = ip(f, [0, 20, 24, 44], [800, 350, 350, 620], inOut);
  const lift = ip(f, [50, 78], [0, 1], out) - ip(f, [112, 140], [0, 1], inOut);
  const dark = 1 - ip(f, [62, 96], [0, 1], inOut);
  return (<AbsoluteFill style={{background: PAPER}}>
    <At x={210} y={228} style={{transform: `perspective(2000px) rotateX(${lift * 5}deg) translateY(${-lift * 4}px) scale(${1 + lift * 0.01})`, zIndex: 1}}><Crop n="sdr2" r={[0, 53, 1440, 820]} w={1500} /></At>
    <AbsoluteFill style={{zIndex: 2, opacity: dark, background: `radial-gradient(circle 560px at ${x}px ${y}px, rgba(14,12,10,0) 0%, rgba(14,12,10,.45) 55%, rgba(14,12,10,.9) 100%)`}} />
    <Title t="SmartAgentSDR: a locked preview" how="Look around the app with sample data before you buy" color={f < 62 ? '#fff' : INK} />
    <Sfx at={44} s="ui-select-click" />
  </AbsoluteFill>);
};

// vertical-word-roll-blur-cycle: the page name rolls, the matching tooltip is shown beside it
const SdrTips = () => {
  const f = useCurrentFrame();
  const W = ['Action required', 'Funnel', 'Email'], IMG = ['tip-Action', 'tip-Funnel', 'tip-Email'], TOP = [190, 230, 390];
  const step = (a) => { const u = seg(f, a, a + 16); return 0.7 * Easing.out(Easing.poly(5))(u) + 0.3 * Easing.out(Easing.back(1.7))(u); };
  const p = step(60) + step(120);
  const i = Math.max(0, Math.min(2, Math.round(p)));
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="Every page explains itself" how="Point at a page in the sidebar to read what it does" />
    <At x={90} y={262}><Crop n={IMG[i]} r={[0, TOP[i], 300, 370]} w={600} /></At>
    <div style={{position: 'absolute', left: 800, top: 400, width: 1080, height: 450, overflow: 'hidden'}}>
      {W.map((n, k) => { const d = Math.abs(k - p); return <div key={n} style={{position: 'absolute', top: 150 + (k - p) * 150, height: 150, lineHeight: '150px', fontFamily: G, fontWeight: 800, fontSize: 112, color: d < 0.3 ? RED : '#8a8a8f', filter: `blur(${d < 1 ? d * 5 : 6}px)`, opacity: d > 1.5 ? 0 : 1}}>{n}</div>; })}
    </div>
    <Sfx at={60} s="ui-select-click" /><Sfx at={120} s="ui-select-click" />
  </AbsoluteFill>);
};

// page-turn-transitions (barn-door split): the help home splits open to the guide underneath
const SdrHelp = () => {
  const f = useCurrentFrame();
  const t = ip(f, [70, 100], [0, 1], Easing.in(Easing.cubic));
  const page = (n) => <AbsoluteFill style={{background: PAPER}}><At x={210} y={212}><Crop n={n} r={[0, 0, 1440, 820]} w={1500} /></At></AbsoluteFill>;
  return (<AbsoluteFill style={{background: PAPER}}>
    <AbsoluteFill style={{transform: `scale(${1.08 - 0.08 * ip(f, [72, 104], [0, 1], out)})`}}>{page('hs-import')}</AbsoluteFill>
    {[0, 1].map((s) => <div key={s} style={{position: 'absolute', left: s * 960, top: 0, width: 960, height: 1080, overflow: 'hidden', transform: `translateX(${(s ? 1 : -1) * t * 980}px)`, boxShadow: '0 0 40px rgba(0,0,0,.25)'}}>
      <div style={{position: 'absolute', left: -s * 960, top: 0, width: 1920, height: 1080}}>{page('hs-action')}</div>
    </div>)}
    <div style={{position: 'absolute', left: 0, top: 0, width: 1920, height: 205, background: PAPER}} />
    <Title t="A help site with guides" how="For example: how to import leads from a CSV or Excel file" />
    <Sfx at={70} s="swoosh-quick" />
  </AbsoluteFill>);
};

// marker-underline-title: the title settles, then a marker stroke is drawn under one word
const WarmGuides = () => {
  const f = useCurrentFrame();
  const d = ip(f, [34, 45], [0, 1], out), sw = ip(f, [80, 100], [0, 1], inOut), a = ip(f, [2, 18], [0, 1], out);
  return (<AbsoluteFill style={{background: PAPER}}>
    <div style={{position: 'absolute', left: 90, top: 46, fontFamily: G, fontWeight: 800, fontSize: 92, color: INK, opacity: a, display: 'flex', gap: 24}}>
      <span>SmartWarmupAI help</span>
      <span style={{position: 'relative'}}>guides
        <svg width="300" height="40" viewBox="0 0 300 40" style={{position: 'absolute', left: -6, top: 92, clipPath: `inset(0 ${(1 - d) * 100}% 0 0)`}}><path d="M6 26 C 60 12, 170 8, 292 10 C 200 18, 90 24, 10 34 Z" fill={RED} /></svg>
      </span>
    </div>
    <At x={210} y={212} style={{opacity: 1 - sw}}><Crop n="wh1" r={[0, 0, 1440, 820]} w={1500} /></At>
    <At x={210} y={212} style={{opacity: sw, transform: `translateY(${(1 - sw) * 60}px)`}}><Crop n="wh3" r={[0, 0, 1440, 820]} w={1500} /></At>
    <Sfx at={34} s="swoosh-quick" /><Sfx at={80} s="ui-select-click" />
  </AbsoluteFill>);
};

// blur-slide: words rise out of blur one after another, the search results follow the same curve
const WarmSearch = () => {
  const f = useCurrentFrame();
  const q = (a, n = 22) => ip(f, [a, a + n], [0, 1], quint);
  const st = (p, dy, b) => ({opacity: p, transform: `translateY(${(1 - p) * dy}px)`, filter: `blur(${(1 - p) * b}px)`});
  const line = (words, a, top, size, weight, color) => <div style={{position: 'absolute', left: 90, top, width: 860, display: 'flex', flexWrap: 'wrap', gap: '0 24px', fontFamily: G, fontWeight: weight, fontSize: size, lineHeight: 1.15, color}}>{words.split(' ').map((w, i) => <span key={i} style={st(q(a + i * 4), size * 0.38, 18)}>{w}</span>)}</div>;
  return (<AbsoluteFill style={{background: PAPER}}>
    {line('Search the help', 10, 300, 130, 800, INK)}
    {line('Type a term such as SPF and pick a matching article', 34, 640, 48, 500, INK)}
    <At x={1050} y={135} style={st(q(46, 26), 64, 14)}><Crop n="wh2" r={[1040, 0, 400, 450]} w={800} /></At>
    <Sfx at={46} s="ui-select-click" />
  </AbsoluteFill>);
};

// title-demote-to-label: a big centred title shrinks into the corner label, content grows beneath
const Academy = () => {
  const f = useCurrentFrame();
  const d = ip(f, [34, 60], [0, 1], Easing.bezier(0.6, 0, 0.18, 1));
  const cards = [['ac1', 56], ['ac2', 104], ['ac4', 152]];
  return (<AbsoluteFill style={{background: PAPER}}>
    <div style={{position: 'absolute', left: 960 + (90 - 960) * d, top: 540 + (105 - 540) * d, transform: `translate(${-(1 - d) * 50}%, -50%) scale(${1 - d * 0.55})`, transformOrigin: 'left center', whiteSpace: 'nowrap', fontFamily: G, fontWeight: 800, fontSize: 150, color: INK}}>The agency business track</div>
    <div style={{position: 'absolute', left: 90, top: 158, fontFamily: G, fontWeight: 500, fontSize: 36, color: INK, opacity: ip(f, [58, 72], [0, 1])}}>In the SmartVideo GO Academy: pricing, contracts, clients, scaling, portfolio</div>
    {cards.map(([n, a], i) => { const p = ip(f, [a, a + 24], [0, 1], out); return <At key={n} x={310} y={226} style={{opacity: p, transform: `translateY(${(1 - p) * 120}px)`, zIndex: i}}><Crop n={n} r={[290, 90, 1030, 640]} w={1300} /></At>; })}
    <Sfx at={34} s="swoosh-quick" /><Sfx at={104} s="ui-select-click" /><Sfx at={152} s="ui-select-click" />
  </AbsoluteFill>);
};

const LIST = [['sdr-preview', SdrPreview, 180], ['sdr-page-tips', SdrTips, 180], ['sdr-help', SdrHelp, 180], ['warmup-help-guides', WarmGuides, 180], ['warmup-help-search', WarmSearch, 160], ['whitelabel-academy', Academy, 210]];
registerRoot(() => <>{LIST.map(([id, C, d]) => <Composition key={id} id={id} component={C} durationInFrames={d} fps={30} width={1920} height={1080} />)}</>);
