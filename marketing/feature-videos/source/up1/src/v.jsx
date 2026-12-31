import {React, AbsoluteFill, Easing, useCurrentFrame, ip, seg, lerp, out, inOut, back, quint, Crop, At, Sfx, Title, INK, PAPER, RED, YELLOW, CYAN, G} from './base';
const FULL = [0, 0, 1440, 900], MAIN = [114, 93, 1326, 807], DARK = '#0c1018';
const Bg = ({c = PAPER, children}) => <AbsoluteFill style={{background: c}}>{children}</AbsoluteFill>;
const T = ({x, y, s = 40, c = INK, w = 800, children, style}) => <div style={{position: 'absolute', left: x, top: y, fontFamily: G, fontWeight: w, fontSize: s, color: c, whiteSpace: 'nowrap', ...style}}>{children}</div>;
const Pill = ({x, y, children, o = 1, s = 1, bg = YELLOW}) => <div style={{position: 'absolute', left: x, top: y, background: bg, borderRadius: 60, padding: '12px 34px', fontFamily: G, fontWeight: 800, fontSize: 40, color: INK, opacity: o, transform: `scale(${s})`, whiteSpace: 'nowrap'}}>{children}</div>;

// runway-ground-skim: cards drop onto a tilted floor, then the page stands up and faces us
export const Feed = () => {
  const f = useCurrentFrame();
  const up = seg(f, 46, 100, inOut);
  const xs = [352, 632, 912, 1140];
  const cards = [0, 1, 2, 3].map((i) => [350 + i * 271.5, 129, 254, 480]);
  return (<Bg c={DARK}><Title t="A feed of ready-written prompts" how="Each card: preview, category, likes and the prompt" color="#fff" />
    <div style={{position: 'absolute', inset: 0, perspective: 1600}}>
      <div style={{position: 'absolute', left: 300, top: 260, width: 1320, height: 780, transformStyle: 'preserve-3d', transform: `rotateX(${lerp(up, 52, 0)}deg) scale(${lerp(up, 1.05, 1)})`}}>
        {cards.map((r, i) => { const t = seg(f, 8 + i * 4, 22 + i * 4, Easing.in(Easing.quad)); return <div key={i} style={{position: 'absolute', left: i * 335, top: 0, transform: `translateZ(${(1 - t) * 520}px)`, opacity: seg(f, 8 + i * 4, 12 + i * 4)}}><Crop n="v-feed" r={r} w={310} /></div>; })}
      </div>
    </div>
    {[8, 12, 16, 20].map((a) => <Sfx key={a} at={a + 14} s="pop" v={0.25} />)}<Sfx at={46} s="air-woosh-quick" />
  </Bg>);
};

// command-palette-summon: the page dims and blurs, a search panel springs in, results narrow to the typed word
export const Search = () => {
  const f = useCurrentFrame();
  const dim = seg(f, 14, 24), pop = seg(f, 20, 36, back), done = seg(f, 104, 120, inOut);
  const word = 'coffee'.slice(0, Math.max(0, Math.floor((f - 46) / 6)));
  return (<Bg><Title t="Search the feed" how="Type a word and the cards change to match" />
    <At x={260} y={240} style={{filter: `blur(${dim * (1 - done) * 8}px) brightness(${1 - dim * (1 - done) * 0.4})`}}>
      <Crop n={f < 104 ? 'v-feed' : 'v-search'} r={FULL} w={1300} />
    </At>
    <At x={560} y={480} style={{width: 800, height: 120, borderRadius: 24, background: '#151a24', boxShadow: '0 40px 90px rgba(0,0,0,.45)', opacity: seg(f, 20, 26) * (1 - done), transform: `translateY(${(1 - pop) * -90}px) scale(${lerp(pop, 0.9, 1)})`}}>
      <T x={40} y={32} s={48} c="#fff">{word || <span style={{opacity: 0.45}}>Search prompts</span>}<span style={{color: CYAN}}>|</span></T>
    </At>
    <Sfx at={20} s="pop" /><Sfx at={46} s="keyboard" v={0.3} /><Sfx at={104} s="transition-soft" />
  </Bg>);
};

// hashtag-to-pill-materialize: a word is typed, hard-cuts into a pill, the pill flies to the filter rail, hard cut to the result
export const Filters = () => {
  const f = useCurrentFrame();
  const Seg = ({a, word, to}) => { const l = f - a; if (l < 0 || l >= 44) return null; const mv = seg(l, 30, 44, inOut);
    return l < 18 ? <T x={960} y={520} s={120} style={{transform: 'translateX(-50%)'}}>{word.slice(0, Math.floor(l / 1.3))}<span style={{color: RED}}>|</span></T>
      : <div style={{position: 'absolute', left: lerp(mv, 960, to[0]), top: lerp(mv, 590, to[1]), transform: `translate(-50%,-50%) scale(${lerp(mv, 1, 0.34)})`, background: INK, color: '#fff', borderRadius: 120, padding: '30px 90px', fontFamily: G, fontWeight: 800, fontSize: 110, whiteSpace: 'nowrap'}}>{word}</div>; };
  const done = f >= 96;
  return (<Bg><Title t="Filter by category and model" how="Pick both and the feed narrows" />
    <At x={260} y={240} style={{opacity: f < 8 || done ? 1 : 0.14}}><Crop n={done ? 'v-filter' : 'v-feed'} r={FULL} w={1300} /></At>
    <Seg a={8} word="Product Ads" to={[410, 640]} /><Seg a={52} word="Seedance" to={[410, 890]} />
    <Sfx at={8} s="keyboard" v={0.3} /><Sfx at={26} s="transition-snap" /><Sfx at={70} s="transition-snap" /><Sfx at={96} s="ui-success-soft" />
  </Bg>);
};

// panel-grid-moves (flip-grid-reflow): the panels move together on one beat from a row into a new arrangement
export const Views = () => {
  const f = useCurrentFrame();
  const m = seg(f, 66, 82, inOut);
  const P = [['v-filter', 'Cards', [90, 330, 560], [90, 240, 720]], ['v-list', 'Compact list', [680, 330, 560], [1110, 240, 720]], ['v-oldest', 'Oldest first', [1270, 330, 560], [600, 690, 720]]];
  return (<Bg><Title t="Cards or a list, newest or oldest" how="Switch the view and the order from the side panel" />
    {P.map(([n, l, a, b], i) => { const t = seg(f, 8 + i * 8, 20 + i * 8, out); const w = lerp(m, a[2], b[2]); return (<At key={n} x={lerp(m, a[0], b[0])} y={lerp(m, a[1], b[1]) + (1 - t) * 60} style={{opacity: t}}>
      <Crop n={n} r={n === 'v-filter' ? MAIN : [114, 200, 1326, 700]} w={w} /><Pill x={20} y={w * 0.53 - 80} s={0.8}>{l}</Pill></At>); })}
    <Sfx at={8} s="pop" /><Sfx at={16} s="pop" /><Sfx at={24} s="pop" /><Sfx at={66} s="swoosh-quick" />
  </Bg>);
};

// word-relay-filmstrip: a column of page stills steps once each time the big word changes
export const Endless = () => {
  const f = useCurrentFrame();
  const step = seg(f, 56, 68, quint) + seg(f, 112, 124, quint);
  const W = ['Scroll', 'and more', 'load'];
  const P = [['v-feed', MAIN], ['v-scrolled', MAIN], ['v-videoprompts', MAIN]];
  const i = f < 56 ? 0 : f < 112 ? 1 : 2;
  return (<Bg c="#111"><Title t="The feed keeps going" how="The next cards load by themselves as you scroll" color="#fff" />
    <div style={{position: 'absolute', left: 90, top: 250, width: 1000, height: 800, overflow: 'hidden'}}>
      {[['v-feed'], ['v-scrolled'], ['v-scrolled2']].map(([n], k) => <div key={n} style={{position: 'absolute', top: 100 + (k - step) * 640}}><Crop n={n} r={MAIN} w={980} /></div>)}
    </div>
    <T x={1180} y={560} s={130} c="#fff">{W[i]}</T>
    <Sfx at={56} s="switch-tap" /><Sfx at={112} s="switch-tap" />
  </Bg>);
};

// brace-expand: two braces pop in and slide apart, revealing the prompt between them
export const Copy = () => {
  const f = useCurrentFrame();
  const open = seg(f, 12, 36, back), hw = lerp(open, 30, 690), after = seg(f, 66, 84, inOut);
  return (<Bg><Title t="Open the full prompt and copy it" how="One button, then paste it where you like" />
    <At x={960 - hw} y={250} style={{width: hw * 2, height: 790, overflow: 'hidden'}}>
      <div style={{position: 'absolute', left: hw - 650, top: 10}}><Crop n="v-copied" r={[145, 105, 1150, 620]} w={1300} /></div>
    </At>
    <T x={960 - hw - 90} y={520} s={180} c={RED}>{'{'}</T><T x={960 + hw + 20} y={520} s={180} c={RED}>{'}'}</T>
    <Pill x={1330} y={945} o={after} s={lerp(seg(f, 66, 80, back), 0.5, 1)}>Prompt copied</Pill>
    <Sfx at={12} s="swoosh-quick" /><Sfx at={66} s="ui-success-soft" />
  </Bg>);
};

// dashboard-glow-highlight-pill: the player rises in perspective, a gold light travels and becomes an outline round the tools
export const Player = () => {
  const f = useCurrentFrame();
  const rise = seg(f, 4, 28, out), go = seg(f, 40, 70, inOut), draw = seg(f, 70, 96, inOut);
  const k = 1400 / 1150; const box = [(232 - 145) * k + 260, (112 - 105) * k + 240, 700 * k, 48 * k];
  return (<Bg c={DARK}><Title t="Watch it in the built-in player" how="Buttons for zoom, captions and picture controls" color="#fff" />
    <div style={{position: 'absolute', inset: 0, perspective: 2000}}><div style={{position: 'absolute', left: 260, top: 240, transform: `translateY(${(1 - rise) * 500}px) rotateX(${(1 - rise) * 30}deg) rotateY(${Math.sin(f / 60) * 3}deg)`}}>
      <Crop n={f < 110 ? 'v-detail' : 'v-play'} r={[145, 105, 1150, 660]} w={1400} />
    </div></div>
    {f >= 40 && f < 74 ? <At x={lerp(go, 1800, box[0])} y={lerp(go, 300, box[1])} style={{width: 120, height: 60, borderRadius: 60, background: YELLOW, filter: 'blur(26px)'}} /> : null}
    <svg width={1920} height={1080} style={{position: 'absolute'}}><rect x={box[0]} y={box[1]} width={box[2]} height={box[3]} rx={20} fill="none" stroke={YELLOW} strokeWidth={7} pathLength={1} strokeDasharray={`${f >= 110 ? 0 : draw} 1`} style={{filter: `drop-shadow(0 0 14px ${YELLOW})`, opacity: f >= 70 && f < 110 ? 1 : 0}} /></svg>
    <Sfx at={4} s="air-woosh-quick" /><Sfx at={40} s="swoosh-quick" /><Sfx at={96} s="ui-select-click" />
  </Bg>);
};

// neon-triple-marquee: three outlined rows run in opposite directions, lit in turn, behind the screen
export const VideoPrompts = () => {
  const f = useCurrentFrame();
  const lit = Math.floor(f / 24) % 3, s = seg(f, 8, 30, back);
  return (<Bg c="#07080c">
    {['PLAY THE CLIP', 'READ THE PROMPT', 'MAKE IT YOURS'].map((w, i) => <T key={w} x={(i % 2 ? -900 + f * 4 : -f * 4)} y={260 + i * 270} s={210} c="transparent" style={{WebkitTextStroke: `3px ${lit === i ? CYAN : '#233244'}`, textShadow: lit === i ? `0 0 30px ${CYAN}` : 'none'}}>{`${w} · ${w} · ${w}`}</T>)}
    <Title t="A tab just for video prompts" how="Play a clip and read the prompt that goes with it" color="#fff" />
    <At x={360} y={260} style={{transform: `scale(${s})`}}><Crop n={f < 90 ? 'v-videoprompts' : 'v-play'} r={f < 90 ? MAIN : [145, 105, 1150, 700]} w={1200} /></At>
    <Sfx at={8} s="pop" /><Sfx at={90} s="transition-soft" />
  </Bg>);
};

// circle-match-iris: the button pulses, an iris opens from its centre and the studio appears inside
export const Create = () => {
  const f = useCurrentFrame();
  const pulse = f < 64 ? 1 + 0.25 * Math.max(0, Math.sin(seg(f, 34, 64) * Math.PI * 3)) : 1;
  const iris = seg(f, 66, 104, inOut);
  const cx = 960, cy = 590;
  return (<Bg>{iris < 0.4 ? <Title t="Create This Style" how="Choose a studio and the prompt comes with you" /> : null}
    <At x={260} y={240}><Crop n={f < 34 ? 'v-feed' : 'v-picker'} r={FULL} w={1300} /></At>
    <At x={cx - 40} y={cy - 40} style={{width: 80, height: 80, borderRadius: 40, border: `6px solid ${YELLOW}`, transform: `scale(${pulse})`, opacity: f >= 34 && f < 66 ? 1 : 0}} />
    <AbsoluteFill style={{background: DARK, clipPath: `circle(${iris * 1500}px at ${cx}px ${cy}px)`}}>
      <Title t="Opened in Image Studio" how="The prompt is filled in. Nothing has been generated yet" color="#fff" />
      <At x={360} y={250}><Crop n="v-studio" r={[90, 400, 1080, 500]} w={1500} style={{marginLeft: -150}} /></At>
    </AbsoluteFill>
    <Sfx at={34} s="ui-select-click" /><Sfx at={66} s="whoosh-fast" />
  </Bg>);
};

// element-body-moves (contact-shadow-lift): each step lifts off the page over a growing shadow
export const Personalize = () => {
  const f = useCurrentFrame();
  const two = f >= 90;
  const lift = seg(f, 20, 38, out) * (1 - seg(f, 74, 88, inOut)) + seg(f, 108, 126, out);
  return (<Bg><Title t="Personalize a demo for a business" how="Add the business, then details and brand colours" />
    <At x={460} y={1010} style={{width: 1000, height: 40 + lift * 20, borderRadius: '50%', background: 'rgba(10,13,22,.35)', filter: `blur(${14 + lift * 26}px)`}} />
    <At x={360} y={250 - lift * 26} style={{transform: `scale(${1 + lift * 0.02})`}}><Crop n={two ? 'v-pers-3' : 'v-pers-fill'} r={[10, 40, 1420, 850]} w={1200} style={{marginLeft: 0}} /></At>
    <Pill x={1590} y={420} o={seg(f, 30, 40)}>{two ? 'Details' : 'Business'}</Pill>
    <Sfx at={20} s="paper-slide" /><Sfx at={90} s="transition-soft" />
  </Bg>);
};

// outline-word-fill style count with wipe-transitions (blinds-slice): the slats flip to each new filtered view
export const AppSearch = () => {
  const f = useCurrentFrame();
  const R = [114, 40, 1326, 830];
  const Blinds = ({n, a}) => <>{Array.from({length: 12}, (_, i) => { const t = seg(f, a + i * 1.5, a + 14 + i * 1.5, inOut); return <div key={i} style={{position: 'absolute', left: 0, top: 0, clipPath: `polygon(${i / 12 * 100}% 0, ${(i + t) / 12 * 100 + 0.1}% 0, ${(i + t) / 12 * 100 + 0.1}% 100%, ${i / 12 * 100}% 100%)`}}><Crop n={n} r={R} w={1300} shadow={false} rad={0} /></div>; })}</>;
  return (<Bg><Title t="Find an app fast" how="Search by word, or press a category" />
    <At x={310} y={235}><Crop n="a-searchbar" r={R} w={1300} rad={0} /><Blinds n="a-search" a={40} /><Blinds n="a-category" a={106} /></At>
    <Sfx at={40} s="paper-page-turn" /><Sfx at={106} s="paper-page-turn" />
  </Bg>);
};

// quad-split-parallel-scenes: hard cut to four panels, each moving on its own offset beat
export const LiveDemo = () => {
  const f = useCurrentFrame();
  const q = f >= 40;
  const P = [['a-card', [120, 100, 1260, 700], 0], ['a-demo5', [0, 0, 1440, 800], 4], ['a-demo2', [0, 0, 1440, 800], 8], ['a-demo3', [0, 0, 1440, 800], 12]];
  return (<Bg c={DARK}><Title t="Try an app before you pick it" how="Try Live Demo opens the hosted app in a new tab" color="#fff" />
    {!q ? <At x={330} y={260}><Crop n="a-card" r={[114, 100, 1260, 750]} w={1260} /></At>
      : P.map(([n, r, d], i) => { const s = seg(f, 40 + d, 52 + d, back); return <At key={n} x={180 + (i % 2) * 800} y={225 + Math.floor(i / 2) * 420} style={{transform: `scale(${lerp(s, 0.85, 1) + seg(f, 70 + d, 170) * 0.02})`, opacity: seg(f, 40 + d, 44 + d)}}><Crop n={n} r={r} w={740} /></At>; })}
    {[40, 44, 48, 52].map((a) => <Sfx key={a} at={a} s="pop" v={0.3} />)}
  </Bg>);
};

// text-column-converge: two words hold the edges while the right one hard-cuts, then they close into one phrase
export const Guide = () => {
  const f = useCurrentFrame();
  const R = ['schema', 'demo', 'source', 'guide'];
  const i = Math.min(3, Math.floor(f / 14));
  const c = seg(f, 56, 80, inOut);
  return (<Bg><Title t="A deployment guide for every app" how="Deployment Guide jumps to that app's section" />
    <T x={lerp(c, 90, 640)} y={240} s={90}>App</T><T x={lerp(c, 1830, 900)} y={240} s={90} c={RED} style={{transform: `translateX(${lerp(c, -100, 0)}%)`}}>{R[i]}</T>
    <At x={360} y={380} style={{opacity: seg(f, 66, 82)}}><Crop n="a-guide" r={[140, 0, 1160, 640]} w={1200} /></At>
    {[0, 14, 28, 42].map((a) => <Sfx key={a} at={a} s="switch-tap" />)}<Sfx at={66} s="transition-soft" />
  </Bg>);
};

// transition-travel (shared element): the camera dives into the Deploy button and arrives at Vercel
export const Vercel = () => {
  const f = useCurrentFrame();
  const t = seg(f, 56, 90, Easing.bezier(0.7, 0, 0.3, 1));
  const k = 1300 / 1440, b = [330 + 201 * k, 240 + 684 * 0 + 0];
  const bx = 330 + 141 * 1300 / 1440, by = 240 + 820 * 1300 / 1440;
  return (<Bg><Title t="Start a deploy on Vercel" how="On 13 apps, the button opens Vercel's import for that app" />
    <div style={{position: 'absolute', inset: 0, clipPath: `inset(${t > 0 ? 225 : 0}px 0 0 0)`}}><At x={330} y={240} style={{transform: `scale(${1 + t * 5})`, transformOrigin: `${bx - 330}px ${by - 240}px`}}><Crop n="a-deploy-hover" r={FULL} w={1300} /></At></div>
    <At x={330} y={240} style={{opacity: seg(f, 82, 94), transform: `scale(${lerp(seg(f, 82, 104, out), 0.7, 1)})`}}><Crop n="a-vercel" r={FULL} w={1300} /></At>
    <Sfx at={56} s="whoosh-fast" /><Sfx at={92} s="ui-success-soft" />
  </Bg>);
};

// glow-flyline-moves (flyline-arc): a lit arc carries each step from one card to the next on a dark field
export const Center = () => {
  const f = useCurrentFrame();
  const C = [['a-dc-supabase', 'One Supabase project', 90], ['a-dc-vercel', 'Your own Vercel', 1010]];
  const arc = seg(f, 56, 90, inOut);
  return (<Bg c={DARK}><Title t="The Deployment Center" how="Written steps for the database and for going live" color="#fff" />
    {C.map(([n, l, x], i) => { const s = seg(f, i ? 84 : 8, i ? 98 : 26, out); return <React.Fragment key={n}><At x={x} y={380 + (1 - s) * 40} style={{opacity: i ? Math.max(0.3, s) : s, boxShadow: f > (i ? 90 : 40) ? `0 0 50px ${CYAN}66` : 'none', borderRadius: 18}}><Crop n={n} r={[210, 0, 1020, 660]} w={820} /></At><Pill x={x + 20} y={930} o={s}>{l}</Pill></React.Fragment>; })}
    <svg width={1920} height={1080} style={{position: 'absolute'}}><path d="M 500 370 Q 960 130 1420 370" fill="none" stroke={CYAN} strokeWidth={8} strokeLinecap="round" pathLength={1} strokeDasharray={`${arc} 1`} style={{filter: `drop-shadow(0 0 12px ${CYAN})`, opacity: f >= 56 ? 1 : 0}} /></svg>
    <Sfx at={56} s="swoosh-quick" /><Sfx at={90} s="pop" />
  </Bg>);
};
