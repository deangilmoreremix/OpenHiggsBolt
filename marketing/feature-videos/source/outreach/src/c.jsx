import {React, AbsoluteFill, useCurrentFrame, ip, seg, lerp, out, inOut, back, quint, Crop, At, Sfx, Title, INK, PAPER, RED, YELLOW, CYAN, G} from './base';
const L = {fontFamily: G, fontWeight: 800, color: INK};
const Note = ({children, color = '#666'}) => <At x={90} y={1030} style={{fontFamily: G, fontSize: 24, color}}>{children}</At>;
const fade = (f, a, d = 14) => seg(f, a, a + d, out);

// typography/typewriter-moves (error-retype): type a plain line, pause, delete, type the real one
export const AiIntro = () => {
  const f = useCurrentFrame();
  const A = 'Hi there!', B = 'Hi Marcus!';
  const n = f < 56 ? Math.floor(ip(f, [14, 41], [0, A.length])) : f < 72 ? A.length - Math.floor(ip(f, [56, 70], [0, 6])) : A.length - 6 + Math.floor(ip(f, [76, 92], [0, 7]));
  const txt = (f < 72 ? A : B).slice(0, Math.max(0, n));
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="An AI greeting with their name" how="The free local voice runs on your own computer: no credits" />
    <At x={90} y={260} style={{width: 1740, height: 120, background: INK, borderRadius: 24, ...L, color: '#fff', fontSize: 64, lineHeight: '120px', paddingLeft: 44}}>{txt}<span style={{color: CYAN, opacity: f % 12 < 6 ? 1 : 0}}>▌</span></At>
    <At x={90} y={420} style={{opacity: fade(f, 90)}}><Crop n="g-voice" r={[50, 160, 440, 290]} w={880} /></At>
    <At x={1010} y={420} style={{opacity: fade(f, 108)}}><Crop n="g-voice-made" r={[510, 160, 875, 540]} w={820} /></At>
    <Sfx at={14} s="keyboard" v={0.3} /><Sfx at={76} s="keyboard" v={0.3} /><Sfx at={108} s="ui-success-soft" />
  </AbsoluteFill>);
};

// ui-entrance/skeleton-reveal: sketch placeholder, grey skeleton, then the real page
export const PersonalPage = () => {
  const f = useCurrentFrame(), W = 920, H = W * 890 / 1120;
  const bar = (x, y, w, h) => <div style={{position: 'absolute', left: x * 0.9, top: y * 0.9, width: w * 0.9, height: h * 0.9, borderRadius: 10, background: '#d7d3ca'}} />;
  const push = lerp(seg(f, 100, 190, inOut), 1, 1.04);
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="Every prospect gets their own page" how="Their name, their company, your video and your booking button" />
    <At x={500} y={240} style={{width: W, height: H, transform: `scale(${push})`}}>
      {f < 30 && <div style={{width: W, height: H, border: `6px dashed ${INK}`, borderRadius: 30, boxSizing: 'border-box', transform: `rotate(${(Math.floor(f / 4) % 2) * 0.6 - 0.3}deg)`}} />}
      {f >= 30 && f < 100 && <div style={{position: 'relative', width: W, height: H, background: '#fff', borderRadius: 24}}>
        {[[50, 50, 260, 34, 32], [50, 110, 640, 56, 38], [50, 190, 520, 30, 44], [50, 250, 900, 400, 50], [50, 690, 240, 60, 56]].map(([x, y, w, h, s], i) => <div key={i} style={{opacity: fade(f, s, 8)}}>{bar(x, y, w, h)}</div>)}
      </div>}
      {f >= 100 && <div style={{position: 'absolute', top: 0, left: 0, clipPath: `inset(0 0 ${100 - seg(f, 100, 134, inOut) * 100}% 0)`}}><Crop n={f < 150 ? 'g-watch' : 'g-watch-playing'} r={[160, 0, 1120, 890]} w={W} /></div>}
    </At>
    <Note>Fictional prospect. The voice on the page is labelled as AI-generated.</Note>
    <Sfx at={30} s="transition-soft" /><Sfx at={100} s="transition-snap" />
  </AbsoluteFill>);
};

// ui-entrance/radial-wave: a dot field lights outward from the centre, then the three share tabs land
export const ShareDialog = () => {
  const f = useCurrentFrame(), t = ip(f, [4, 64], [0, 1]);
  const dots = [];
  for (let r = 0; r < 9; r++) for (let c = 0; c < 17; c++) {
    const d = Math.hypot(c - 8, r - 4) / Math.hypot(8, 4), p = seg(t, d * 0.35, d * 0.35 + 0.18, out), q = seg(f, 64 + (1 - d) * 24, 74 + (1 - d) * 24);
    dots.push(<div key={r + '-' + c} style={{position: 'absolute', left: (c + 0.5) * 1920 / 17 - 9, top: 240 + (r + 0.5) * 840 / 9 - 9, width: 18, height: 18, borderRadius: 9, background: q > 0 && q < 1 ? CYAN : '#cfc9bc', opacity: p, transform: `scale(${p * (1 + Math.sin(p * Math.PI) * 0.5 + Math.sin(q * Math.PI) * 0.6)})`}} />);
  }
  const card = (i, n, r, w) => { const a = seg(f, 46 + i * 16, 66 + i * 16, back); return <At key={n} x={[70, 670, 1270][i]} y={300} style={{opacity: Math.min(1, a * 2), transform: `scale(${lerp(a, 0.7, 1)})`}}><Crop n={n} r={r} w={w} /></At>; };
  return (<AbsoluteFill style={{background: PAPER}}>
    {dots}
    <Title t="Share it as a link, QR, GIF or embed" how="One Share button for each prospect" />
    {card(0, 'g-share', [433, 250, 575, 436], 580)}{card(1, 'g-share-GIF', [432, 196, 576, 545], 580)}{card(2, 'g-share-Embed', [432, 262, 576, 412], 580)}
    <Sfx at={4} s="air-woosh-quick" />{[46, 62, 78].map((s) => <Sfx key={s} at={s} s="pop" />)}
  </AbsoluteFill>);
};

// ui-entrance/integration-hub-map: one flip into the hub, icons pop together, lines connect together
export const EmailHandoff = () => {
  const f = useCurrentFrame();
  const flip = ip(f, [20, 50], [180, 0], quint), NAMES = ['Copy email', 'Gmail', 'Outlook', 'Email app', 'LinkedIn'];
  const pop = seg(f, 56, 68, back), line = seg(f, 68, 84, inOut);
  return (<AbsoluteFill style={{background: INK}}>
    <Title t="Hand it to your own email" how="Copy the finished email, or open it ready to send" color="#fff" />
    <At x={90} y={300} style={{perspective: 1800}}><div style={{transform: `rotateY(${flip}deg)`, opacity: flip > 90 ? 0 : 1}}><Crop n="g-email" r={[726, 214, 640, 358]} w={880} /></div></At>
    <svg style={{position: 'absolute', inset: 0}} width="1920" height="1080">{NAMES.map((n, i) => <g key={n}>
      <path d={`M 970 550 C 1150 550, 1200 ${330 + i * 140}, 1380 ${330 + i * 140}`} fill="none" stroke={[CYAN, YELLOW, RED, '#8b7cff', '#3ddc84'][i]} strokeWidth="8" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - line} />
      {line === 1 && <path d={`M 970 550 C 1150 550, 1200 ${330 + i * 140}, 1380 ${330 + i * 140}`} fill="none" stroke="#fff" strokeWidth="8" pathLength="1" strokeDasharray="0.06 0.94" strokeDashoffset={-((f - 84) / 40)} />}
    </g>)}</svg>
    {NAMES.map((n, i) => <At key={n} x={1380} y={280 + i * 140} style={{width: 420, height: 100, borderRadius: 24, background: '#fff', ...L, fontSize: 42, lineHeight: '100px', textAlign: 'center', transform: `scale(${pop})`}}>{n}</At>)}
    <At x={90} y={850} style={{opacity: fade(f, 90)}}><Crop n="g-email" r={[75, 560, 640, 100]} w={880} /></At>
    <Note color="#aaa">Nothing is sent by the app. You press send in your own email.</Note>
    <Sfx at={20} s="whoosh-fast" /><Sfx at={56} s="pop" /><Sfx at={70} s="ui-success-soft" />
  </AbsoluteFill>);
};

// transition/card-flock-tumble: three file cards tumble in edge-on, settle in steps, keep turning slowly
export const Exports = () => {
  const f = useCurrentFrame();
  const FILES = [['Links .csv', ['Name, Email, Company, Link', 'One personal link', 'per prospect']], ['Mail-merge .csv', ['Email, names, company', 'Subject, body, HTML', 'Link and thumbnail']], ['Share pack .zip', ['links.csv', 'emails.txt', 'A QR code each (PNG, SVG)']]];
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="Take the whole campaign with you" how="Links, mail-merge and a share pack with a QR code for everyone" />
    <At x={90} y={270}><Crop n="g-generated" r={[70, 426, 1160, 40]} w={1740} /></At>
    {FILES.map(([h, rows], i) => { const a = seg(f, 20 + i * 8, 64 + i * 8, out);
      return (<At key={h} x={120 + i * 580} y={430 + i * 50} style={{perspective: 1500}}>
        <div style={{width: 520, height: 440, borderRadius: 26, background: '#fff', border: `4px solid ${INK}`, boxSizing: 'border-box', padding: 40, boxShadow: '0 30px 60px rgba(10,13,22,.2)', opacity: a > 0 ? 1 : 0, transform: `translate(${(1 - a) * (600 - i * 300)}px, ${(1 - a) * 500}px) rotateY(${(1 - a) * 88 + Math.max(0, f - 80) * 0.06 * (i - 1)}deg) rotateZ(${(1 - a) * -30}deg)`}}>
          <div style={{...L, fontSize: 50, marginBottom: 30}}>{h}</div>
          {rows.map((r) => <div key={r} style={{fontFamily: G, fontSize: 34, color: '#333', padding: '18px 0', borderTop: '2px solid #e5e0d4'}}>{r}</div>)}
        </div></At>); })}
    {[20, 28, 36].map((s) => <Sfx key={s} at={s} s="paper-slide" />)}<Sfx at={90} s="ui-success-soft" />
  </AbsoluteFill>);
};

// data/timeline-travel: the view travels along an axis, a card springs up at each tick, then pushes in on the last
export const SentStatus = () => {
  const f = useCurrentFrame();
  const x = f < 70 ? ip(f, [12, 70], [0, 1760], inOut) : 1760;
  const TICKS = [['Generated', 'Video and link are ready', '#3bb8ff', 0], ['Sent', 'You handed it off', YELLOW, 880], ['Watched', 'They played it', '#3ddc84', 1760]];
  const zoom = lerp(seg(f, 72, 82, out), 1, 1.08), show = fade(f, 108, 16);
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="See where each prospect is" how="Generated, Sent and Watched, on every row" />
    <div style={{opacity: 1 - show, position: 'absolute', inset: 0, transform: `scale(${zoom})`, transformOrigin: '960px 640px'}}>
      <At x={0} y={760} style={{width: 1920, height: 8, background: INK}} />
      {TICKS.map(([h, s, c, p]) => { const px = 960 + p - x, a = seg(px, 1500, 1100, back);
        return (<At key={h} x={px - 330} y={340}><div style={{width: 660, height: 360, borderRadius: 30, background: '#fff', border: `5px solid ${INK}`, borderTop: `40px solid ${c}`, boxSizing: 'border-box', textAlign: 'center', paddingTop: 60, transform: `scaleY(${p === 0 ? 1 : a})`, transformOrigin: 'bottom'}}><div style={{...L, fontSize: 96}}>{h}</div><div style={{fontFamily: G, fontSize: 40, color: '#444'}}>{s}</div></div><div style={{width: 8, height: 90, background: INK, margin: '0 auto'}} /></At>); })}
    </div>
    <At x={90} y={300} style={{opacity: show, transform: `translateY(${(1 - show) * 40}px)`}}><Crop n="g-copyemail" r={[75, 190, 1295, 415]} w={1740} /></At>
    <Sfx at={12} s="whoosh-fast" /><Sfx at={40} s="pop" /><Sfx at={70} s="pop" /><Sfx at={108} s="transition-soft" />
  </AbsoluteFill>);
};

// data/chart-live-moves (unit-dot-swarm-regroup): the same dots scatter, gather into bars with real axis labels
export const Engagement = () => {
  const f = useCurrentFrame();
  const BARS = [['Reached 50%', 1], ['Reached 75%', 1], ['Watched to the end', 1]];
  const dots = Array.from({length: 120}, (_, i) => { const b = i % 3, k = Math.floor(i / 3), t = seg(f, 14 + (i % 20), 52 + (i % 20), inOut);
    const sx = 100 + (i * 397) % 1720, sy = 250 + (i * 211) % 420;
    return <div key={i} style={{position: 'absolute', left: lerp(t, sx, 620 + (k % 20) * 56), top: lerp(t, sy, 300 + b * 100 + Math.floor(k / 20) * 30), width: 24, height: 24, borderRadius: 12, background: [CYAN, '#3bb8ff', '#3ddc84'][b]}} />; });
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="Watch tracking and engagement" how="Opened, played, finished and button clicks, from real visits" />
    <div style={{opacity: 1 - fade(f, 96), position: 'absolute', inset: 0}}>{dots}
      {BARS.map(([l, v], i) => <At key={l} x={90} y={305 + i * 100} style={{...L, fontSize: 40, width: 480, textAlign: 'right', opacity: fade(f, 40)}}>{l} · {v}</At>)}</div>
    <At x={90} y={250} style={{opacity: fade(f, 100)}}><Crop n="g-engagement" r={[73, 188, 1288, 240]} w={1740} /></At>
    <At x={90} y={620} style={{opacity: fade(f, 114)}}><Crop n="g-engagement" r={[73, 440, 1288, 165]} w={1740} /></At>
    <Note>One test viewing by a fictional prospect.</Note>
    <Sfx at={14} s="air-woosh-quick" /><Sfx at={96} s="transition-snap" />
  </AbsoluteFill>);
};

// data/scroll-brake-moves (brake-reticle-lock): a long list scrolls fast, brakes on one row, corners lock on
export const FollowUp = () => {
  const f = useCurrentFrame();
  const P = ['Elena Sorokina', 'Hana Kimura', 'Priya Raman', 'Tom Okafor', 'Ana Duarte', 'Sam Whitaker', 'Lina Haddad', 'Owen Price'];
  const rows = [...P, ...P, ...P, 'Marcus Bell', ...P.slice(0, 4)];
  const y = ip(f, [8, 62], [0, 24 * 120], (t) => 1 - Math.pow(2, -9 * t));
  const lock = seg(f, 58, 66, out), show = fade(f, 104, 16);
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="Know who to follow up first" how="Ranked by what each person actually did" />
    <div style={{opacity: 1 - show, position: 'absolute', inset: 0}}>
      <div style={{position: 'absolute', left: 260, top: 240, width: 1400, height: 780, overflow: 'hidden'}}>
        {rows.map((n, i) => { const hit = i === 24, top = 330 + i * 120 - y;
          return <div key={i} style={{position: 'absolute', top, left: 40, width: 1320, height: 100, borderRadius: 20, background: '#fff', border: hit && f > 58 ? `5px solid ${RED}` : '2px solid #e5e0d4', boxSizing: 'border-box', ...L, fontSize: 44, lineHeight: '90px', paddingLeft: 40, opacity: hit ? 1 : f > 62 ? 0.38 : 1, transform: `scale(${hit ? 1 + lock * 0.03 : 1})`}}>{n}{hit && <span style={{float: 'right', marginRight: 40, color: RED, opacity: lock}}>Watched to the end</span>}</div>; })}
      </div>
      {[[0, 0], [1, 0], [0, 1], [1, 1]].map(([cx, cy]) => <At key={`${cx}${cy}`} x={260 + cx * 1330 + (cx ? 1 : -1) * (1 - lock) * 300} y={555 + cy * 80 + (cy ? 1 : -1) * (1 - lock) * 300} style={{width: 70, height: 70, opacity: lock, borderColor: INK, borderStyle: 'solid', borderWidth: `${cy ? 0 : 10}px ${cx ? 10 : 0}px ${cy ? 10 : 0}px ${cx ? 0 : 10}px`}} />)}
    </div>
    <At x={90} y={300} style={{opacity: show, transform: `translateY(${(1 - show) * 40}px)`}}><Crop n="g-followup" r={[75, 92, 1295, 225]} w={1740} /></At>
    <Note>Names are fictional.</Note>
    <Sfx at={8} s="whoosh-fast" /><Sfx at={60} s="transition-snap" /><Sfx at={104} s="transition-soft" />
  </AbsoluteFill>);
};

// effects/light-play-moves (sheen): a dark hero card, one 45 degree light band, then the findings
export const Research = () => {
  const f = useCurrentFrame(), sheen = ip(f, [16, 62], [-700, 2300], inOut), show = fade(f, 70, 16);
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="It reads their website for you" how="Pages and pictures found on each prospect's own site" />
    <At x={90} y={250} style={{width: 1740, height: 300, borderRadius: 30, background: INK, overflow: 'hidden'}}>
      <div style={{position: 'absolute', left: sheen, top: -300, width: 260, height: 900, transform: 'rotate(45deg)', background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent)'}} />
      <div style={{...L, color: '#fff', fontSize: 92, textAlign: 'center', marginTop: 60}}>books.toscrape.com</div>
      <div style={{fontFamily: G, color: CYAN, fontSize: 42, textAlign: 'center', marginTop: 10, opacity: fade(f, 40)}}>2 pages read</div>
    </At>
    <At x={360} y={580} style={{opacity: show, transform: `translateY(${(1 - show) * 40}px)`}}><Crop n="g-pictures" r={[92, 90, 1254, 370]} w={1200} /></At>
    <Note>A public practice website, used as a test.</Note>
    <Sfx at={16} s="air-woosh-quick" /><Sfx at={70} s="pop" /><Sfx at={92} s="pop" />
  </AbsoluteFill>);
};

// ui-entrance/carousel-3d: the ingredients of a page turn on a ring, then the finished drafts
export const DraftPages = () => {
  const f = useCurrentFrame(), show = fade(f, 96, 18);
  const ITEMS = ['Business name', 'Their products', 'Your video', 'Thumbnail', 'Approved facts', 'Booking button', 'Draft page', 'Your review'];
  return (<AbsoluteFill style={{background: PAPER}}>
    <Title t="A draft page from approved facts" how="Only what you approve goes on it. You review before publishing" />
    <div style={{position: 'absolute', left: 960, top: 620, opacity: 1 - show, perspective: 1800}}>
      <div style={{transformStyle: 'preserve-3d', transform: `rotateX(-10deg) rotateY(${f * 2.2}deg)`}}>
        {ITEMS.map((t, i) => <div key={t} style={{position: 'absolute', left: -170, top: -110, width: 340, height: 220, transformStyle: 'preserve-3d', transform: `rotateY(${i * 45}deg) translateZ(560px)`}}>
          {[0, 180].map((r) => <div key={r} style={{position: 'absolute', inset: 0, backfaceVisibility: 'hidden', transform: `rotateY(${r}deg)`, borderRadius: 24, background: i % 2 ? '#fff' : YELLOW, border: `4px solid ${INK}`, boxSizing: 'border-box', ...L, fontSize: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center'}}>{t}</div>)}
        </div>)}
      </div>
    </div>
    <At x={90} y={300} style={{opacity: show}}><Crop n="g-drafts" r={[74, 190, 1290, 100]} w={1740} /></At>
    <At x={90} y={470} style={{opacity: fade(f, 108), transform: `translateY(${(1 - fade(f, 108)) * 40}px)`}}><Crop n="g-drafts" r={[74, 575, 1290, 85]} w={1740} /></At>
    <Sfx at={4} s="air-woosh-quick" /><Sfx at={96} s="transition-soft" />
  </AbsoluteFill>);
};
