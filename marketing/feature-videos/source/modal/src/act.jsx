// Interaction-card scenes. Timings and easings are copied from the matching demos/interaction TSX.
import React from 'react';
import {AbsoluteFill, Easing, useCurrentFrame, spring, Sequence} from 'remotion';
import {E, lerp, seg} from './Motion';
import {C, V, S, Fill, Arrow, at, ip, framed, W, H, CY, BG, INK} from './lib';

const G = 'Gabarito';
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const mix = (p, a, b) => {
  const h = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const A = h(a), B = h(b), q = clamp01(p);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * q)).join(',')})`;
};

// type-and-filter: 3f/char, breath, staggered fade+sink, 10f slide to the first slot, two ripples, 16f push.
export const BusinessSearch = () => {
  const f = useCurrentFrame();
  const Q = 'Portland', TS = 24, FS = 98;
  const n = f < TS ? 0 : Math.min(Q.length, Math.floor((f - TS) / 3) + 1);
  const caret = f >= TS - 2 && f < 140 && (f <= TS + 24 || Math.floor((f - TS - 24) / 8) % 2 === 0);
  const push = ip(f, [134, 150], [0, 1], Easing.bezier(0.33, 0, 0.15, 1));
  // page space = recording px * 2
  const zoom = lerp(push, 0.98, 1.75), cx = lerp(push, 960, 1400), cy = lerp(push, 560, 505);
  const rows = [[208, 264], [268, 326], [330, 387], [392, 449], [453, 510]];
  const TARGET = 1;
  const slide = ip(f, [FS, FS + 10], [0, 1], Easing.bezier(0.35, 0, 0.2, 1));
  const fl = Math.sin(slide * Math.PI);
  const landY = lerp(slide, rows[TARGET][0] * 2, rows[0][0] * 2);
  const h = (i) => (rows[i][1] - rows[i][0]) * 2;
  const CL = {x: 1786, y: rows[0][0] * 2 + h(TARGET) / 2};
  return (
    <Fill bg="#0b0e15">
      <div style={{position: 'absolute', width: 1920, height: 1052, transformOrigin: '0 0', transform: `translate(${960 - cx * zoom}px, ${445 - cy * zoom}px) scale(${zoom})`}}>
        <C s="business-search-2" y={68} h={124} width={1920} style={{position: 'absolute', top: 136}} />
        {/* paper patch over the location field, then the typed text */}
        <div style={at(972, 229, {width: 870, height: 47, background: '#0c1017'})} />
        <div style={at(984, 228, {height: 48, display: 'flex', alignItems: 'center', fontFamily: 'sans-serif', fontSize: 26, color: '#eef2f8'})}>
          {Q.slice(0, n)}{caret && <span style={{width: 3, height: 32, marginLeft: 3, background: CY}} />}
        </div>
        {f >= 60 && f < 72 && <div style={at(1722, 340, {width: 134, height: 66, borderRadius: 14, border: `5px solid #fff`, opacity: 1 - (f - 60) / 12})} />}
        {rows.map((r, i) => {
          const inT = ip(f, [64 + i * 3, 74 + i * 3], [0, 1], Easing.out(Easing.cubic));
          if (i === TARGET) return null;
          const rank = i < TARGET ? i : i - 1;
          const out = ip(f, [FS + rank * 0.4, FS + rank * 0.4 + 5], [0, 1], Easing.inOut(Easing.quad));
          return <C key={i} s="business-search-2" y={r[0]} h={r[1] - r[0]} width={1920} style={{position: 'absolute', top: r[0] * 2, opacity: inT * (1 - out), transform: `translateY(${8 * out + (1 - inT) * 30}px)`}} />;
        })}
        <C s="business-search-2" y={rows[TARGET][0]} h={rows[TARGET][1] - rows[TARGET][0]} width={1920} style={{position: 'absolute', top: landY, zIndex: 2, opacity: ip(f, [67, 77], [0, 1]), transform: `scale(${1 + 0.02 * fl})`, boxShadow: `0 ${2 + 14 * fl}px ${6 + 26 * fl}px rgba(0,0,0,${0.2 + 0.3 * fl})`}} />
        {[0, 1].map((r) => {
          const st = 118 + r * 3;
          if (f < st || f > st + 10) return null;
          const t = ip(f, [st, st + 10], [0, 1], Easing.out(Easing.cubic));
          const rad = lerp(t, 28, r ? 156 : 108);
          return <div key={r} style={at(CL.x - rad, CL.y - rad, {width: rad * 2, height: rad * 2, borderRadius: '50%', border: `4px solid ${CY}`, opacity: 1 - t, zIndex: 5})} />;
        })}
        {f >= 120 && <div style={at(20, rows[0][0] * 2 - 4, {width: 1868, height: h(TARGET) + 8, borderRadius: 18, border: `6px solid ${CY}`, boxShadow: `0 0 60px rgba(41,211,242,.5)`, opacity: ip(f, [120, 123], [0.5, 1]), zIndex: 4})} />}
        <Arrow x={CL.x - 6} y={lerp(ip(f, [102, 117], [0, 1], Easing.out(Easing.cubic)), 900, CL.y)} style={{zIndex: 6, opacity: ip(f, [100, 104], [0, 1])}} />
      </div>
      <S at={TS} n="text/keyboard" v={0.45} d={24} />
      <S at={60} n="camera/click-camera" v={0.5} />
      <S at={FS} n="transition/whoosh-fast" v={0.45} />
      <S at={118} n="camera/click-camera" v={0.6} />
    </Fill>
  );
};

// chip-lift-to-user-pill: 3-step hard invert, manhattan-distance fade, left-anchored growth, typed name, dot, line, badge.
export const SaveBusiness = () => {
  const f = useCurrentFrame();
  const t = Math.min(1, f / 149);
  const a = seg(t, 0.04 + 0.2, 0.085 + 0.2), aq = a < 0.34 ? 0 : a < 0.67 ? 0.5 : 1;
  const tt = t - 0.2;
  const g = seg(tt, 0.26, 0.44, E.outCubic), w = lerp(g, 96, 232);
  const dq = seg(g, 0.85, 1, E.outBack);
  const cw = seg(tt, 0.47, 0.57, E.outQuad), bp = seg(tt, 0.56, 0.63, E.outCubic);
  const COLS = 3, CW = 96, CH = 26, GX = 12, GY = 12, TC = 0, TR = 1, GX0 = 24, GY0 = 40;
  const labels = ['Quick', 'Deep', 'Complete profile', 'SAVE THIS BUSINESS', 'CONTINUE', 'USING', 'Website', 'Logo', 'Photos'];
  const TX = GX0, TY = GY0 + TR * (CH + GY);
  return (
    <Fill bg="#F1F1F3">
      <div style={{position: 'absolute', left: 0, top: 0, width: 480, height: 222.5, transform: 'scale(4)', transformOrigin: '0 0', fontFamily: 'sans-serif'}}>
        <div style={at(24, 10, {font: '700 11px/1 sans-serif', letterSpacing: 2, color: '#8a8a92', opacity: 1 - seg(tt, 0.1, 0.2)})}>WHAT WE FOUND · QA Test Bakery</div>
        {labels.map((l, i) => {
          const c = i % COLS, r = Math.floor(i / COLS);
          if (c === TC && r === TR) return null;
          const d0 = 0.10 + (Math.abs(c - TC) + Math.abs(r - TR)) * 0.022;
          const p = seg(tt, d0, d0 + 0.075, E.outQuad);
          return <div key={l} style={at(GX0 + c * (CW + GX), GY0 + r * (CH + GY), {width: CW, height: CH, borderRadius: CH / 2, background: '#fff', border: '1px solid #E6E6EA', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '600 8.5px/1 sans-serif', color: '#111', opacity: 1 - p, transform: `scale(${lerp(p, 1, 0.9)})`})}>{l}</div>;
        })}
        <div style={at(TX, TY, {width: w, height: CH, borderRadius: CH / 2, background: mix(aq, '#ffffff', INK), border: `1px solid ${mix(aq, '#E6E6EA', INK)}`, boxSizing: 'border-box', overflow: 'hidden'})}>
          <div style={at(0, 0, {width: 96, height: CH - 2, display: 'flex', alignItems: 'center', justifyContent: 'center', font: '700 8px/1 sans-serif', color: mix(aq, '#111111', '#ffffff'), opacity: 1 - clamp01(g * 5), whiteSpace: 'nowrap'})}>SAVE THIS BUSINESS</div>
          <div style={at(13, 0, {height: CH - 2, display: 'flex', alignItems: 'center', whiteSpace: 'nowrap'})}>
            {'QA Test Bakery'.split('').map((ch, i) => { const p = seg(g, 0.18 + i * 0.045, 0.23 + i * 0.045, E.outQuad); return <span key={i} style={{font: '600 12px/1 sans-serif', color: '#fff', opacity: p, whiteSpace: 'pre', display: 'inline-block', transform: `translateY(${lerp(p, 2, 0)}px)`}}>{ch}</span>; })}
          </div>
          <div style={at(w - 17, (CH - 9) / 2, {width: 7, height: 7, borderRadius: '50%', background: '#35D07F', boxShadow: '0 0 8px rgba(53,208,127,.6)', opacity: clamp01(dq * 2), transform: `scale(${dq})`})} />
        </div>
        <div style={at(TX + 232, TY + CH / 2, {height: 1, width: cw * 60, background: '#111'})} />
        <div style={at(TX + 290, TY + CH / 2 - 13, {width: 26, height: 26, borderRadius: 13, background: '#fff', border: '1px solid #E6E6EA', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: bp, transform: `scale(${lerp(bp, 0.8, 1)})`, fontSize: 14})}>★</div>
        <div style={at(TX + 322, TY + CH / 2 - 7, {font: '700 11px/1.25 sans-serif', color: '#111', opacity: seg(tt, 0.6, 0.66)})}>Saved profile</div>
        <div style={at(40, 142, {opacity: seg(tt, 0.64, 0.74), transform: `translateY(${(1 - seg(tt, 0.64, 0.74, E.outCubic)) * 14}px)`})}>
          <C s="save-business-2" x={20} y={284} w={920} h={90} width={400} style={{borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,.25)'}} />
        </div>
        <Arrow x={lerp(seg(t, 0.06, 0.22, E.outCubic), 300, 90)} y={lerp(seg(t, 0.06, 0.22, E.outCubic), 210, TY + 15)} s={0.34} style={{opacity: 1 - seg(t, 0.32, 0.38)}} />
      </div>
      <S at={36} n="ui/switch-tap" v={0.6} />
      <S at={68} n="transition/warp-slide" v={0.3} />
      <S at={100} n="ui/pop" v={0.5} />
    </Fill>
  );
};

// ai-stream-response: summary at f18-30, rows at cues 42.. with status 3f behind, one panel pulse at f110-120.
export const SuggestWording = () => {
  const f = useCurrentFrame();
  const ease = Easing.bezier(0.2, 0.75, 0.25, 1);
  const panelIn = ip(f, [0, 16], [0, 1], ease), summary = ip(f, [18, 30], [0, 1], ease);
  const camera = ip(f, [0, 100], [1.04, 1], ease);
  const pulse = ip(f, [110, 115, 120], [0.25, 0.9, 0.25]), complete = ip(f, [110, 120], [0, 1], ease);
  // [x, y, w] of each real suggestion chip in the recording
  const ROWS = [[33, 414, 96, 'Headline'], [133, 414, 115, 'Headline'], [253, 414, 140, 'Headline'], [33, 456, 126, 'Call to action'], [163, 456, 63, 'Call to action'], [230, 456, 60, 'Call to action']];
  const CUES = [42, 53, 63, 72, 80, 87];
  return (
    <Fill bg="#07090a" style={{fontFamily: 'sans-serif'}}>
      <AbsoluteFill style={{transform: `scale(${camera})`}}>
        <C s="suggest-wording-2" width={1920} style={{filter: 'brightness(.5) blur(2px)', opacity: 0.7}} />
      </AbsoluteFill>
      <div style={at(290, 24, {width: 1340, height: 842, borderRadius: 29, overflow: 'hidden', background: 'linear-gradient(145deg,rgba(25,29,32,.985),rgba(12,15,17,.99))', border: `2px solid rgba(41,211,242,${pulse})`, boxShadow: '0 46px 100px rgba(0,0,0,.6)', opacity: panelIn, transform: `translateY(${12 * (1 - panelIn)}px) scale(${0.985 + 0.015 * panelIn})`})}>
        <div style={{padding: '30px 40px 0'}}>
          <C s="suggest-wording-2" x={30} y={372} w={200} h={30} width={500} style={{borderRadius: 10}} />
          <div style={{marginTop: 22, opacity: summary, transform: `translateY(${10 * (1 - summary)}px)`, clipPath: `inset(0 ${100 * (1 - summary)}% 0 0)`, color: '#f3f4f5', fontSize: 40, fontFamily: G, fontWeight: 800}}>Headlines and calls to action from your details</div>
          <div style={{position: 'relative', height: 6 * 92, marginTop: 24}}>
            {ROWS.map(([x, y, w, meta], i) => {
              const body = ip(f, [CUES[i], CUES[i] + 12], [0, 1], ease), st = ip(f, [CUES[i] + 3, CUES[i] + 11], [0, 1], ease);
              return (
                <div key={i} style={at(0, i * 92, {right: 0, height: 80, borderRadius: 13, border: '1px solid rgba(255,255,255,.09)', background: 'rgba(255,255,255,.03)', display: 'flex', alignItems: 'center', padding: '0 24px', gap: 22, opacity: body, transform: `translateY(${18 * (1 - body)}px)`, filter: `blur(${6 * (1 - body)}px)`})}>
                  <div style={{width: 36, height: 36, borderRadius: 20, background: st > 0.6 ? '#b8f36a' : 'transparent', border: '3px solid #b8f36a', color: '#15200d', fontSize: 24, fontWeight: 800, textAlign: 'center', lineHeight: '36px'}}>{st > 0.6 ? '✓' : ''}</div>
                  <C s="suggest-wording-2" x={x} y={y} w={w} h={24} width={w * 2.6} />
                  <div style={{marginLeft: 'auto', fontSize: 26, color: '#a9c77f'}}>{meta}</div>
                </div>
              );
            })}
          </div>
          <div style={{opacity: complete, transform: `translateY(${5 * (1 - complete)}px)`, marginTop: 16, color: '#dce7d0', fontSize: 29}}>✓ Built from your details only — no offers or prices are added.</div>
        </div>
      </div>
      <S at={18} n="transition/transition-soft" v={0.45} />
      {[42, 53, 63].map((a, i) => <S key={a} at={a} n="ui/pop" v={0.32 - i * 0.05} />)}
      <S at={72} n="transition/whoosh-fast" v={0.25} />
      <S at={110} n="camera/click-camera" v={0.35} />
    </Fill>
  );
};

// theme-switch-moves / theme sweep: 15 degree edge sweeps f14-52 (out poly3), white line, 0.995 -> 1 settle.
export const BrandColors = () => {
  const f = useCurrentFrame();
  const SL = H * Math.tan((15 * Math.PI) / 180);
  const p = ip(f, [30, 68], [-20, W + SL + 40], Easing.out(Easing.poly(3)));
  const settle = ip(f, [68, 69, 80], [1, 0.995, 1], Easing.out(Easing.cubic));
  const line = ip(f, [30, 34, 64, 70], [0, 1, 1, 0]);
  const view = (s) => <Fill bg="#0b0e15"><div style={{marginLeft: 0, marginTop: 0}}><C s={s} x={14} y={186} w={620} h={288} width={1920} /></div></Fill>;
  return (
    <Fill>
      {view('brand-colors-2')}
      <div style={{position: 'absolute', inset: 0, clipPath: `polygon(0 0, ${p}px 0, ${p - SL}px ${H}px, 0 ${H}px)`, transform: `scale(${settle})`}}>{view('brand-colors-3')}</div>
      {f >= 30 && f < 70 && <div style={at(p - SL / 2 - 4, H / 2 - 620, {width: 8, height: 1240, background: '#fff', boxShadow: '0 0 30px 8px rgba(255,255,255,.75)', transform: 'rotate(15deg)', opacity: line})} />}
      <div style={at(1420, 12, {display: 'flex', gap: 24, alignItems: 'center', background: 'rgba(8,11,17,.92)', padding: '14px 24px', borderRadius: 20, fontFamily: G, fontWeight: 800, fontSize: 40, color: '#fff', opacity: ip(f, [8, 18], [0, 1])})}>
        <div style={{width: 56, height: 56, borderRadius: 12, background: f < 49 ? '#29d3f2' : '#ff6a00', border: '3px solid #fff'}} />
        {f < 49 ? '#29D3F2' : '#FF6A00'}
      </div>
      <S at={30} n="transition/air-woosh-deep" v={0.55} />
      <S at={70} n="ui/ui-success-soft" v={0.35} />
    </Fill>
  );
};

// picker-carousel-feature-cycle: fixed focus pill, rows pass through, outQuint snap + rest, pill breath.
export const Layouts = () => {
  const f = useCurrentFrame();
  const ITEMS = ['Business Introduction', 'Product Showcase', 'Service Promotion', 'Special Offer', 'Branded Ending'];
  const STEPS = 4, HOLD = 5 / 14, T = 210;
  const g = seg(f / T, 0.05, 0.95) * STEPS;
  const step = Math.min(STEPS - 1, Math.floor(g)), local = Math.min(1, g - step);
  const pos = step + E.outQuint(Math.min(1, local / (1 - HOLD)));
  const land = Math.max(0, (local - (1 - HOLD)) / HOLD);
  const breath = land > 0 ? Math.sin(Math.min(1, land / 0.6) * Math.PI) * 0.06 : 0;
  const RH = 112, P = '#F3F3F1';
  const shots = [['lay-bi', 33, 190, 410, 232], ['lay-ps', 33, 192, 410, 232], ['move-resize-0', 34, 140, 587, 328], ['lay-so', 33, 193, 410, 232], ['end-card-3', 34, 140, 587, 328]];
  return (
    <Fill bg={P}>
      <div style={at(60, 165, {width: 700, height: RH * 5, overflow: 'hidden'})}>
        <div style={at(0, RH * 2, {right: 0, height: RH, borderRadius: 999, background: '#fff', border: '3px solid #E3E3E6', boxShadow: '0 8px 24px rgba(0,0,0,.08)', transform: `scaleY(${1 + breath})`})} />
        <div style={at(0, 0, {right: 0, transform: `translateY(${RH * 2 - pos * RH}px)`})}>
          {ITEMS.map((t, i) => {
            const d = Math.abs(i - pos), k = Math.min(2, d);
            return <div key={t} style={{height: RH, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: G, fontWeight: 800, fontSize: lerp(Math.min(1, d / 2), 54, 44), color: d < 0.5 ? '#111113' : d < 1.5 ? '#8A8A8F' : '#B9B9BE', opacity: k <= 1 ? lerp(k, 1, 0.55) : lerp(k - 1, 0.55, 0.18)}}>{t}</div>;
          })}
        </div>
        <div style={{position: 'absolute', inset: 0, background: `linear-gradient(180deg,${P} 0%,rgba(243,243,241,0) 26%,rgba(243,243,241,0) 74%,${P} 100%)`}} />
      </div>
      <div style={at(820, 160, {width: 1040, height: 582, borderRadius: 20, overflow: 'hidden', boxShadow: '0 24px 60px rgba(0,0,0,.3)', background: INK})}>
        {shots.map(([s, x, y, w, h], i) => <C key={s} s={s} x={x} y={y} w={w} h={h} width={1040} style={{position: 'absolute', opacity: clamp01(1 - Math.abs(pos - i) * 1.6 + 0.3)}} />)}
      </div>
      <div style={at(820, 80, {fontFamily: G, fontWeight: 800, fontSize: 38, color: '#d4351c'})}>Five ready layouts</div>
      {[0, 1, 2, 3].map((i) => <S key={i} at={Math.round((0.05 + (i + 0.35) * 0.225) * T)} n="ui/switch-tap" v={0.55} />)}
    </Fill>
  );
};

// chip-grid-single-select-blackout: staggered in, 1f grey press, blackout in 5f, others 18% locked, lift + shrink, result.
export const Captions = () => {
  const f = useCurrentFrame();
  const t = Math.min(1, f / 209);
  const FS = 0.34, TI = 4;
  const chips = [['Word highlight', 492, 199], ['Classic subtitles', 603, 199], ['Boxed words', 715, 199], ['Minimal', 492, 301], ['Hormozi', 603, 301]];
  const lift = seg(t, FS + 0.20, FS + 0.32, E.inOutCubic);
  return (
    <Fill bg="#F1F1F3">
      <div style={at(0, 70, {width: W, textAlign: 'center', fontFamily: G, fontSize: 36, letterSpacing: 6, color: '#8a8a92', opacity: seg(t, 0.02, 0.1) * (1 - lift)})}>32 CAPTION STYLES</div>
      {chips.map(([name, x, y], i) => {
        const col = i < 3 ? i : i - 3, rowN = i < 3 ? 0 : 1, cw = 340, chh = 340;
        const left = rowN === 0 ? 960 - (3 * cw + 2 * 40) / 2 + col * (cw + 40) : 960 - (2 * cw + 40) / 2 + col * (cw + 40);
        const top = 140 + rowN * 370;
        const d = 0.05 + i * 0.028, inP = seg(t, d, d + 0.04, E.outQuad);
        const sel = i === TI;
        const flash = sel ? seg(t, FS, FS + 0.006) * (1 - seg(t, FS + 0.006, FS + 0.014)) : 0;
        const bk = sel ? seg(t, FS + 0.008, FS + 0.04) : 0;
        const pr = seg(t, FS + 0.008, FS + 0.075);
        let op = inP, tr = 'none';
        if (sel) tr = `translate(${(960 - (left + cw / 2) - 560) * lift}px, ${(445 - (top + chh / 2)) * lift}px) scale(${(1 + Math.sin(pr * Math.PI) * 0.04) * lerp(lift, 1, 1.05)})`;
        else op = inP * lerp(seg(t, FS + 0.008, FS + 0.075, E.outQuad), 1, 0.18) * (1 - seg(t, FS + 0.20, FS + 0.25));
        return (
          <div key={name} style={at(left, top, {width: cw, height: chh, borderRadius: 30, background: mix(bk, '#ffffff', INK), border: `2px solid ${mix(bk, '#E6E6EA', INK)}`, boxSizing: 'border-box', opacity: op, transform: tr, overflow: 'hidden', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20, zIndex: sel ? 2 : 1})}>
            <C s="captions-2" x={x + 7} y={y + 5} w={90} h={52} width={300} style={{borderRadius: 14}} />
            <div style={{fontFamily: G, fontWeight: 800, fontSize: 34, color: mix(bk, '#111111', '#ffffff')}}>{name}</div>
            <div style={{position: 'absolute', inset: 0, background: 'rgba(120,120,120,.5)', opacity: flash}} />
          </div>
        );
      })}
      <div style={at(640, 90, {opacity: seg(t, FS + 0.30, FS + 0.38), transform: `translateX(${(1 - seg(t, FS + 0.30, FS + 0.40, E.outCubic)) * 60}px)`})}>
        <V clip="captions" from={6} x={15} y={53} w={447} h={250} width={1200} style={{borderRadius: 22, boxShadow: '0 20px 50px rgba(0,0,0,.3)'}} />
        <div style={{marginTop: 26, textAlign: 'center', fontFamily: G, fontWeight: 800, fontSize: 42, color: '#111', opacity: seg(t, FS + 0.40, FS + 0.48)}}>Import SRT  →  style  →  download SRT · VTT · TXT · ASS</div>
      </div>
      <S at={Math.round(FS * 209)} n="ui/switch-click-quick" v={0.7} />
      <S at={Math.round((FS + 0.22) * 209)} n="transition/swoosh-quick" v={0.4} />
    </Fill>
  );
};

// voice-waveform-live: value-noise envelope (talk, pause, talk), 64 bars scrolling right-to-left, submit collapse at f126.
const mul = (a) => { let t = (a += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const noise = (x) => { const i = Math.floor(x), fr = x - i, a = mul(i * 7919 + 13), b = mul((i + 1) * 7919 + 13); return a + (b - a) * fr * fr * (3 - 2 * fr); };
const env = (t) => Math.max(ip(t, [15, 20, 50, 57], [0, 1, 1, 0]), ip(t, [80, 85, 117, 124], [0, 1, 1, 0])) * (0.55 + 0.45 * noise(t / 4.5 + 200));
export const FreeVoice = () => {
  const f = useCurrentFrame();
  const SUB = 126;
  const press = ip(f, [SUB, SUB + 3, SUB + 9], [1, 0.82, 1], Easing.out(Easing.ease));
  const col = ip(f, [SUB, SUB + 12], [1, 0.06], Easing.in(Easing.ease));
  const cs = ip(f, [SUB, SUB + 20], [1, 0.96], Easing.out(Easing.ease));
  const inOp = ip(f, [0, 12], [0, 1], Easing.out(Easing.ease)), inS = ip(f, [0, 14], [1.04, 1], Easing.out(Easing.cubic));
  const glow = f >= SUB ? 0 : env(f);
  const done = ip(f, [146, 160], [0, 1], Easing.out(Easing.cubic));
  return (
    <Fill bg="#08080a">
      <div style={at(360, 40, {opacity: inOp})}><C s="free-voice-2" x={36} y={272} w={270} h={48} width={1200} style={{borderRadius: 12, border: '2px solid #2a3344'}} /></div>
      <div style={at(300, 235, {width: 1320, height: 300, borderRadius: 150, opacity: inOp, transform: `scale(${inS * cs})`, background: 'linear-gradient(180deg,rgba(255,255,255,.5),rgba(255,255,255,.08) 40%,rgba(0,0,0,.3))', padding: 2.5, boxSizing: 'border-box'})}>
        <div style={{width: '100%', height: '100%', borderRadius: 148, background: 'rgba(24,25,29,.92)', display: 'flex', alignItems: 'center', gap: 36, padding: '0 44px', boxSizing: 'border-box'}}>
          <div style={{width: 96, height: 96, borderRadius: 48, flex: 'none', background: `rgba(255,255,255,${0.08 + glow * 0.14})`, border: '2.5px solid rgba(255,255,255,.28)', boxShadow: `0 0 ${28 * glow}px rgba(235,235,245,${glow * 0.5})`, display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box'}}>
            <div style={{width: 26, height: 44, borderRadius: 13, background: '#fff'}} />
          </div>
          <div style={{flex: 1, height: 244, display: 'flex', alignItems: 'center', gap: 6, overflow: 'hidden'}}>
            {Array.from({length: 64}).map((_, i) => {
              const s = f - (63 - i) * 1.6;
              const h = Math.max(5, (s < 0 ? 0 : env(s)) * Math.pow(Math.sin((i / 63) * Math.PI), 0.8) * (0.35 + 0.65 * noise(s * 1.7 + i * 0.13)) * 235 * col);
              return <div key={i} style={{flex: 1, height: h, borderRadius: 4, background: `rgba(240,240,248,${0.4 + (h / 235) * 0.6})`}} />;
            })}
          </div>
          <div style={{width: 96, height: 96, borderRadius: 48, flex: 'none', background: '#fff', transform: `scale(${press})`, boxShadow: f >= SUB ? '0 0 60px rgba(255,255,255,.55)' : 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#111', fontSize: 56, fontWeight: 800}}>↑</div>
        </div>
      </div>
      <div style={at(530, 610, {opacity: done, transform: `translateY(${(1 - done) * 30}px)`})}><C s="free-voice-3" x={14} y={473} w={270} h={30} width={860} style={{borderRadius: 14}} /></div>
      <div style={at(0, 735, {width: W, textAlign: 'center', color: '#b8f36a', fontFamily: G, fontSize: 40, opacity: ip(f, [164, 176], [0, 1])})}>Free · runs in your browser</div>
      <S at={SUB} n="ui/pop" v={0.6} />
      <S at={SUB + 2} n="transition/transition-snap" v={0.3} />
      <S at={150} n="ui/ui-success-soft" v={0.4} />
    </Fill>
  );
};

// glass-pill-dictation-typing: pop in 1.25 -> 1, caret first, even typing while the inner light goes out.
const Pill = ({t, text, width, accent}) => {
  const s = lerp(seg(t, 0, 0.22, E.outCubic), 1.25, 1);
  const n = Math.floor(seg(t, 0.06, 0.73) * text.length + 1e-6);
  const caret = seg(t, 0.025, 0.045) * (1 - seg(t, 0.75, 0.8));
  const g = 1 - seg(t, 0.08, 0.76, E.inOutQuad);
  return (
    <div style={{position: 'relative', height: 156, width, borderRadius: 78, boxSizing: 'border-box', display: 'flex', alignItems: 'center', padding: '0 30px 0 56px', overflow: 'hidden', background: '#0d0d13', opacity: seg(t, 0, 0.025), transform: `scale(${s})`, boxShadow: `inset 0 0 0 3px rgba(255,255,255,${0.16 + 0.1 * g}), inset 0 48px 74px rgba(255,255,255,${0.03 + 0.04 * g}), 0 0 ${88 * g}px rgba(${accent},${0.5 * g})`}}>
      <div style={{position: 'absolute', inset: 0, opacity: g, background: `linear-gradient(90deg,rgba(${accent},0) 0%,rgba(${accent},.35) 42%,rgba(${accent},.95) 100%)`}} />
      <div style={{position: 'relative', font: '400 68px sans-serif', color: '#f4f4f5', whiteSpace: 'pre'}}>{text.slice(0, n)}</div>
      <div style={{position: 'relative', width: 6, height: 76, borderRadius: 3, background: '#eaeaec', marginLeft: 6, opacity: caret}} />
      <div style={{position: 'relative', marginLeft: 'auto', width: 96, height: 96, borderRadius: 28, border: '4px solid rgba(255,255,255,.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, flex: 'none'}}>
        {[13, 7, 10, 6, 9].map((h, i) => <div key={i} style={{width: 5, borderRadius: 5, background: '#ececee', height: (h + 1.6 * Math.sin(t * 18 + i * 1.7)) * 3.6}} />)}
      </div>
    </div>
  );
};
export const TranslateText = () => {
  const f = useCurrentFrame();
  const t1 = Math.min(1, f / 120), t2 = clamp01((f - 130) / 80);
  return (
    <Fill bg="#000">
      <div style={at(200, 90, {width: 1520})}><Pill t={t1} text="Fresh bread baked every morning." width={1520} accent="41,180,220" /></div>
      <div style={at(560, 320, {opacity: ip(f, [92, 102], [0, 1])})}>
        <C s="translate-text-2" x={15} y={290} w={250} h={28} width={800} style={{borderRadius: 14, transform: `scale(${ip(f, [118, 121, 127], [1, 0.95, 1])})`}} />
      </div>
      {f >= 130 && <div style={at(200, 520, {width: 1520})}><Pill t={t2} text="Pan fresco horneado todas las mañanas." width={1520} accent="255,180,40" /></div>}
      <div style={at(0, 720, {width: W, textAlign: 'center', color: '#8ee6a8', fontFamily: G, fontSize: 40, opacity: ip(f, [195, 208], [0, 1])})}>English → Spanish · free, in your browser</div>
      <S at={7} n="text/keyboard" v={0.3} d={80} />
      <S at={118} n="ui/switch-click-quick" v={0.6} />
      <S at={135} n="text/keyboard" v={0.25} d={55} />
      <S at={192} n="ui/ui-success-soft" v={0.4} />
    </Fill>
  );
};

// collab-cursor-moves / dialogue duet: two named cursors, bezier entrance, approach, half-arc swap, badge light
// hand-off, then the green one blows up into the transition.
const eo = (t) => 1 - Math.pow(1 - t, 3), eio = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), ei = (t) => t * t * t;
const bez = (t, a, b, c, d) => [0, 1].map((k) => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t * t * c[k] + t ** 3 * d[k]);
const Cur = ({x, y, scale, color, name, lit, op = 1}) => (
  <div style={{position: 'absolute', left: x, top: y, transform: `scale(${scale})`, transformOrigin: '0 0', zIndex: 5}}>
    <Arrow x={0} y={0} fill={color} />
    <div style={{position: 'absolute', left: 34, top: 56, whiteSpace: 'nowrap', background: color, color: '#fff', borderRadius: 8, padding: '5px 13px', fontFamily: G, fontWeight: 800, fontSize: 18, opacity: op * (0.28 + 0.72 * lit), boxShadow: lit > 0.6 ? `0 0 ${22 * lit}px ${color}` : 'none'}}>{name}</div>
  </div>
);
export const MoveResize = () => {
  const f = useCurrentFrame() - 0;
  const CX = 960, CYY = 440, R = 270;
  let [dx, dy] = bez(eo(clamp01(f / 24)), [-140, 260], [300, 300], [520, 620], [CX - R, CYY]);
  if (f > 26) [dx, dy] = bez(eio(clamp01((f - 26) / 30)), [CX - R, CYY], [CX - R + 120, CYY - 150], [CX - 90, CYY - 120], [CX - 120, CYY - 24]);
  if (f > 60) {
    const t = eio(clamp01((f - 60) / 38)), a = Math.PI + t * Math.PI;
    let x = CX + Math.cos(a) * (R - 40) * (1 - t * 0.15), y = CYY + Math.sin(a) * (R - 110) * 1.6;
    if (t < 0.08) { const m = t / 0.08; x = (CX - 120) * (1 - m) + x * m; y = (CYY - 24) * (1 - m) + y * m; }
    dx = x; dy = y;
  }
  // the headline travels with the blue cursor once it has arrived, and stays where the drag ends
  const held = Math.min(f, 100);
  let hx = CX - 500, hy = CYY - 20;
  if (f > 56) { const m = eio(clamp01((held - 56) / 10)); hx = lerp(m, hx, dx - 210); hy = lerp(m, hy, dy - 40); }
  if (f > 98) { const m = eio(clamp01((f - 98) / 16)); hx = lerp(m, hx, 700); hy = lerp(m, hy, 90); }
  const scaleBox = lerp(eio(clamp01((f - 106) / 26)), 1, 1.4);
  if (f > 98) { const m = eio(clamp01((f - 98) / 10)); dx = lerp(m, dx, hx + 150); dy = lerp(m, dy, hy + 40); }
  if (f > 134) { const m = ei(clamp01((f - 134) / 20)); dx = lerp(m, dx, -320); dy = lerp(m, dy, 1100); }
  let [gx, gy] = bez(eo(clamp01((f - 4) / 24)), [2080, 720], [1700, 660], [1420, 320], [CX + R, CYY]);
  if (f > 30) { const t = eio(clamp01((f - 30) / 28)); gx = CX + R + Math.sin(t * Math.PI) * 42; gy = CYY - Math.sin(t * Math.PI * 2) * 40; }
  if (f > 60) { const t = eio(clamp01((f - 60) / 38)); gx = CX + Math.cos(t * Math.PI) * (R - 40); gy = CYY + Math.sin(t * Math.PI) * (R - 110) * 1.4; }
  if (f > 104) { const m = eio(clamp01((f - 104) / 8)); gx = lerp(m, gx, hx + 210 + 180 * scaleBox + 165 * (scaleBox - 1)); gy = lerp(m, gy, hy + 40 + 40 * scaleBox); }
  const blow = ei(clamp01((f - 140) / 34));
  gx = lerp(blow, gx, -160); gy = lerp(blow, gy, -140);
  const handoff = eio(clamp01((f - 100) / 14));
  const end = clamp01((f - 164) / 12);
  const bw = 420 * scaleBox, bh = 80 * scaleBox;
  return (
    <Fill bg="#101012">
      <C s="end-card-0" x={34} y={140} w={587} h={328} width={1590} style={{position: 'absolute', left: 165, top: 0, filter: 'brightness(.62)'}} />
      <div style={at(hx - (bw - 420) / 2, hy - (bh - 80) / 2, {width: bw, height: bh, border: `4px dashed ${CY}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'sans-serif', fontWeight: 800, fontSize: 40 * scaleBox, color: '#fff', textShadow: '0 3px 10px #000', whiteSpace: 'nowrap'})}>
        Fresh Bread Daily
        {[[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => <div key={`${a}${b}`} style={at(a * bw - 14, b * bh - 14, {width: 20, height: 20, background: CY, border: '2px solid #fff'})} />)}
      </div>
      {f <= 156 && <Cur x={dx} y={dy} scale={2.2 * (f > 26 && f < 60 ? 1 + Math.sin((f - 26) * 0.5) * 0.05 : 1)} color="#4C8DF6" name="Drag" lit={1 - handoff} op={eo(clamp01((f - 12) / 14)) * (1 - clamp01((f - 134) / 18))} />}
      <Cur x={gx} y={gy} scale={2.2 + blow * 66} color="#2FBF71" name="Resize" lit={handoff} op={eo(clamp01((f - 18) / 14)) * (1 - clamp01((f - 142) / 12))} />
      <AbsoluteFill style={{opacity: end, background: BG, alignItems: 'center', justifyContent: 'center', zIndex: 9}}>
        <Sequence from={164} layout="none"><V clip="move-resize" from={6.4} x={34} y={140} w={587} h={328} width={1500} style={framed} /></Sequence>
      </AbsoluteFill>
      <S at={60} n="transition/swoosh-slow" v={0.4} />
      <S at={106} n="ui/chime-crystal" v={0.3} />
      <S at={142} n="transition/whoosh-big" v={0.5} />
    </Fill>
  );
};

// segmented-thumb-hero: spring float-in, cursor 24f, press, 8f thumb slide, icon pop on arrival.
export const FilmLook = () => {
  const f = useCurrentFrame();
  const CLICK = 48, SL = 52, SE = 60;
  const fl = spring({frame: f, fps: 30, config: {damping: 14, stiffness: 120, mass: 0.9}});
  const CW = 1080, CH = 220, PAD = 16, SEG = (CW - PAD * 2) / 2;
  const cur = ip(f, [20, 44], [0, 1], Easing.out(Easing.cubic));
  const press = ip(f, [CLICK, CLICK + 3, CLICK + 7], [0, 1, 0]);
  const th = ip(f, [SL, SE], [0, 1], Easing.out(Easing.cubic));
  const icon = f >= SE ? spring({frame: f - SE, fps: 30, config: {damping: 10, stiffness: 220, mass: 0.6}}) : 0;
  const old = ip(f, [SL, SL + 6], [1, 0], Easing.in(Easing.cubic));
  const rip = ip(f, [CLICK, CLICK + 12], [0, 1], Easing.out(Easing.quad));
  const seg2 = (active) => ({width: SEG, height: CH - PAD * 2, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 22, fontFamily: G, fontWeight: 800, fontSize: 72, color: active ? '#2f2f2f' : '#8f8f8d', position: 'relative', zIndex: 2});
  return (
    <Fill bg="#ececea">
      <div style={at(440, 20, {width: 1040, height: 582, borderRadius: 20, overflow: 'hidden', boxShadow: '0 20px 50px rgba(0,0,0,.25)'})}>
        <C s="film-look-0" x={34} y={140} w={587} h={328} width={1040} style={{position: 'absolute'}} />
        {f >= SL && <C s="film-look-1" x={34} y={140} w={587} h={328} width={1040} style={{position: 'absolute', opacity: th}} />}
      </div>
      <div style={at(420, 640, {width: CW, height: CH, borderRadius: CH / 2, background: '#e4e4e2', border: '3px solid #d8d8d6', boxShadow: `0 ${24 - fl * 12}px ${70 - fl * 20}px rgba(0,0,0,.22)`, transform: `translateY(${(1 - fl) * 200}px)`, opacity: Math.min(1, fl * 1.5), display: 'flex', alignItems: 'center', padding: PAD, boxSizing: 'border-box'})}>
        <div style={at(PAD + th * SEG - 3, PAD - 3, {width: SEG, height: CH - PAD * 2, borderRadius: 999, background: '#fff', boxShadow: '0 6px 20px rgba(0,0,0,.18)', zIndex: 1})} />
        {rip > 0 && rip < 1 && <div style={at(PAD + SEG * 1.5 - 130 * rip, CH / 2 - 130 * rip, {width: 260 * rip, height: 260 * rip, borderRadius: '50%', border: '4px solid #8f8f8d', opacity: 1 - rip, zIndex: 3})} />}
        <div style={seg2(th < 0.5)}><span style={{display: 'inline-block', width: old < 0.05 ? 0 : 64, transform: `scale(${old})`}}>◎</span>Original</div>
        <div style={seg2(th >= 0.5)}><span style={{display: 'inline-block', width: icon < 0.05 ? 0 : 64, transform: `scale(${icon})`, color: '#b4652a'}}>✺</span>Vintage</div>
      </div>
      <Arrow x={lerp(cur, 1780, 1250)} y={lerp(cur, 900, 740)} s={2.2} style={{transform: `scale(${1 - press * 0.14})`, opacity: f < 150 ? 1 : 0}} />
      {/* the other looks, after the hero move has landed */}
      {[['film-look-2', 'Black and white', 40], ['film-look-3', 'Teal and orange', 1520]].map(([s, l, x], i) => (
        <div key={s} style={at(x, 200, {opacity: ip(f, [100 + i * 14, 112 + i * 14], [0, 1]), textAlign: 'center', fontFamily: G, fontWeight: 800, fontSize: 32, color: '#2f2f2f'})}>
          <C s={s} x={34} y={140} w={587} h={328} width={360} style={{borderRadius: 14, marginBottom: 12}} />{l}
        </div>
      ))}
      <S at={CLICK} n="ui/switch-click-quick" v={0.75} />
      <S at={SL} n="transition/swoosh-quick" v={0.4} />
      <S at={SE} n="ui/pop" v={0.45} />
    </Fill>
  );
};

// input-trigger-moves / keycap smash cut: breathing keycap, 3f squash + ring at f25, accelerating fly-bys, cut at f58.
const Keycap = ({size, thick, bright, label}) => (
  <div style={{width: size, height: size, borderRadius: size * 0.117, background: 'linear-gradient(165deg,#fff 0%,#f2f2f0 45%,#e2e2e0 100%)', border: '2px solid #d8d8d6', boxSizing: 'border-box', boxShadow: `0 ${thick}px 0 #6e6e6c, 0 ${thick + 4}px 2px #565654, 0 ${thick * 2 + 10}px ${thick * 2 + 14}px rgba(0,0,0,.28)`, filter: `brightness(${bright})`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.3, fontWeight: 800, color: '#2f2f2f', fontFamily: G}}>{label}</div>
);
export const SoundEffect = () => {
  const f = useCurrentFrame();
  const rowY = [400, 426, 452, 478, 504];
  const FLIES = [
    [[-1400, -140], [1400, 80], [-6, 5], 0], [[1400, 200], [-1400, -120], [7, -4], 1], [[-260, -900], [180, 900], [-3, 8], 2],
    [[-1300, 720], [1300, -660], [5, -7], 3], [[1350, -700], [-1350, 740], [-8, 4], 4], [[1500, 600], [-1500, -500], [4, -6], -1],
  ];
  if (f >= 58) {
    const k = f >= 118;
    return (
      <Fill bg="#0b0e15">
        <div style={at(120, 40, {})}><C s="sound-effect-2" x={632} y={222} w={296} h={250} width={950} style={framed} /></div>
        <div style={at(1180, 250, {})}><Keycap size={220} thick={8} bright={1} label="+" /></div>
        <div style={at(1100, 530, {width: 700, fontFamily: G, fontWeight: 800, fontSize: 52, color: '#fff', lineHeight: 1.2})}>Clean Ding added<br /><span style={{color: '#ffd23f'}}>1 of 39 sound effects</span></div>
        <S at={58} n="ui/chime-crystal" v={0.6} />
      </Fill>
    );
  }
  const breath = f < 25 ? -5 * Math.sin((2 * Math.PI * f) / 25) : 0;
  const pressY = ip(f, [25, 28], [0, 14]), thick = ip(f, [25, 28], [12, 3]), bright = ip(f, [25, 28], [1, 0.9]);
  const ringD = ip(f, [25, 46], [90, 640], Easing.out(Easing.cubic)), ringA = ip(f, [25, 52], [0.9, 0]);
  const bgS = ip(f, [28, 58], [1, 1.3], Easing.in(Easing.quad)), bgR = ip(f, [28, 58], [0, 1.5], Easing.in(Easing.quad));
  return (
    <Fill bg="#ececea">
      <div style={{position: 'absolute', inset: 0, transform: `scale(${bgS}) rotate(${bgR}deg)`}}>
        {f >= 25 && f < 52 && <div style={at(960 - ringD / 2, 565 + pressY - ringD / 2, {width: ringD, height: ringD, borderRadius: '50%', border: `${ip(f, [25, 46], [14, 3], Easing.out(Easing.cubic))}px solid #4a4a48`, opacity: ringA, boxSizing: 'border-box'})} />}
        <div style={at(840, 325, {transform: `translateY(${breath + pressY}px)`})}><Keycap size={240} thick={thick} bright={bright} label="+" /></div>
      </div>
      {f >= 28 && FLIES.map(([from, to, rot, row], i) => {
        let act = null;
        for (let k = 0; k < 2; k++) { const s = 28 + i * 3 + k * 16, e = s + (k ? 11 : 15); if (f >= s && f < e) { act = [s, e]; break; } }
        if (!act) return null;
        const p = ip(f, act, [0, 1], Easing.in(Easing.quad));
        const w = row < 0 ? 560 : 640;
        return (
          <div key={i} style={at(960 - w / 2, 420, {transform: `translate(${lerp(p, from[0], to[0])}px, ${lerp(p, from[1], to[1])}px) rotate(${lerp(p, rot[0], rot[1])}deg) scale(${1.5 + 1.5 * p})`, filter: `blur(${1 + 4 * p}px)`, boxShadow: '0 12px 40px rgba(0,0,0,.35)'})}>
            {row < 0 ? <C s="sound-effect-0" x={632} y={222} w={296} h={170} width={w} /> : <C s="sound-effect-0" x={636} y={rowY[row] - 3} w={286} h={25} width={w} />}
          </div>
        );
      })}
      <S at={25} n="ui/switch-tap" v={0.9} />
      <S at={28} n="transition/whoosh-fast" v={0.45} />
      <S at={40} n="transition/whoosh-swirl" v={0.4} d={18} />
    </Fill>
  );
};
