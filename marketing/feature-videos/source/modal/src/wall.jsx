// wall-reveal-moves B (grid-wave-flip): a wall of cards flips in a diagonal wave, one page of designs after another.
import React from 'react';
import {AbsoluteFill, Easing, Img, staticFile, useCurrentFrame} from 'remotion';
import {INK, RED, ip} from './lib';
import {S} from './lib';
import names from './designs.json';

const LAYOUTS = 5, TOTAL = names.length - LAYOUTS; // 146 designs
const FLIP = 14, STEP = 3;
const INTRO = 120, PAGE = 66, PER = 12;
const PAGES = Math.ceil(TOTAL / PER); // 13; the last one flips only the cards that are left
const END_AT = INTRO + PAGES * PAGE + 12;
export const WALL_FRAMES = END_AT + 150;
const ease = Easing.bezier(0.35, 0, 0.25, 1);

const pageStart = (p) => INTRO + p * PAGE;
const slotDelay = (s) => (Math.floor(s / 4) + (s % 4)) * STEP;
const slotsOn = (p) => Math.min(PER, TOTAL - p * PER);
// designs showing their face by frame f
const shown = (f) => {
  let n = 0;
  for (let i = 0; i < TOTAL; i++) if (f >= pageStart(Math.floor(i / PER)) + slotDelay(i % PER) + FLIP / 2) n++;
  return n;
};
export const WallCount = () => {
  const f = useCurrentFrame();
  const n = shown(f);
  return (
    <span style={{fontVariantNumeric: 'tabular-nums'}}>
      {f < INTRO ? <>Start with <b style={{color: RED}}>5 ready layouts</b></> : <><b style={{color: RED}}>{n}</b> of {TOTAL} designs shown, plus 5 layouts</>}
    </span>
  );
};

const Face = ({i, w, h, label}) => i == null ? (
  <div style={{width: w, height: h + label, borderRadius: 14, background: '#d9d6cf'}} />
) : (
  <div style={{width: w, height: h + label, borderRadius: 14, overflow: 'hidden', background: INK}}>
    <Img src={staticFile(`d/${String(i).padStart(3, '0')}.jpg`)} style={{display: 'block', width: w, height: h}} />
    {label ? <div style={{height: label, lineHeight: `${label}px`, textAlign: 'center', color: '#fff', fontFamily: 'Gabarito', fontWeight: 800, fontSize: label * 0.62, whiteSpace: 'nowrap'}}>{names[i]}</div> : null}
  </div>
);

// card turning from face `a` to face `b`
const Flip = ({a, b, at, x, y, w, h, label}) => {
  const f = useCurrentFrame();
  const angle = ip(f, [at, at + FLIP], [0, 180], ease);
  const lift = Math.sin((angle * Math.PI) / 180);
  const side = {position: 'absolute', inset: 0, backfaceVisibility: 'hidden'};
  return (
    <div style={{position: 'absolute', left: x, top: y, width: w, height: h + label, perspective: 1200}}>
      {angle <= 0 || angle >= 180 ? <Face i={angle <= 0 ? a : b} w={w} h={h} label={label} /> : (
        <div style={{width: '100%', height: '100%', position: 'relative', transformStyle: 'preserve-3d', transform: `rotateX(${angle}deg)`, borderRadius: 14, boxShadow: `0 ${4 + lift * 22}px ${10 + lift * 40}px rgba(0,0,0,${0.1 + lift * 0.2})`}}>
          <div style={side}><Face i={a} w={w} h={h} label={label} /></div>
          <div style={{...side, transform: 'rotateX(180deg)'}}><Face i={b} w={w} h={h} label={label} /></div>
        </div>
      )}
    </div>
  );
};

const Intro = () => (
  <>
    {[0, 1, 2, 3, 4].map((i) => {
      const row = i < 3 ? 0 : 1, col = i % 3;
      const x = (row ? 342 : 36) + col * 624;
      return <Flip key={i} a={null} b={i} at={8 + (row + col) * 6} x={x} y={32 + row * 420} w={600} h={338} label={44} />;
    })}
  </>
);

const Grid = ({f}) => {
  const p = Math.min(PAGES - 1, Math.floor((f - INTRO) / PAGE));
  return (
    <>
      {Array.from({length: PER}, (_, s) => {
        const next = s < slotsOn(p);
        const prev = p === 0 ? null : LAYOUTS + (p - 1) * PER + s;
        const cur = next ? LAYOUTS + p * PER + s : prev;
        return <Flip key={`${p}-${s}`} a={next ? prev : cur} b={cur} at={pageStart(p) + slotDelay(s)} x={44 + (s % 4) * 464} y={7 + Math.floor(s / 4) * 295} w={440} h={248} label={38} />;
      })}
    </>
  );
};

// closing wall: all 151 cards at once
const All = () => (
  <>
    {names.map((n, i) => {
      const c = i % 14, r = Math.floor(i / 14);
      return <Flip key={i} a={null} b={i} at={END_AT + (r + c) * 1.5} x={23 + c * 134.5 + (r === 10 ? 1.5 * 134.5 : 0)} y={8 + r * 79.5} w={130} h={73} label={0} />;
    })}
  </>
);

export const DesignWall = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{background: '#14161a'}}>
      {f < INTRO ? <Intro /> : f < END_AT ? <Grid f={f} /> : <All />}
      {[8, 14, 20].map((a) => <S key={a} at={a} n="ui/pop" v={0.35} />)}
      {Array.from({length: PAGES}, (_, p) => <S key={p} at={pageStart(p)} n="transition/swoosh-quick" v={0.4} />)}
      <S at={END_AT} n="transition/whoosh-big" v={0.45} />
      <S at={END_AT + 36} n="ui/ui-success-soft" v={0.5} />
    </AbsoluteFill>
  );
};
