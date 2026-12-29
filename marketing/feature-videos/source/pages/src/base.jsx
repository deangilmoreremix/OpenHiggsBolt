import React from 'react';
import {AbsoluteFill, Audio, Sequence, Img, OffthreadVideo, staticFile, interpolate, spring, Easing, useCurrentFrame, delayRender, continueRender} from 'remotion';
export {React, AbsoluteFill, Audio, Sequence, Img, OffthreadVideo, staticFile, interpolate, spring, Easing, useCurrentFrame};
export const INK = '#0a0d16', PAPER = '#faf6ee', RED = '#d4351c', YELLOW = '#ffd23f';
const h = delayRender('fonts');
Promise.all([['Gabarito', 'Gabarito-800.ttf', '800'], ['Gabarito', 'Gabarito-500.ttf', '500'], ['Caveat', 'Caveat-700.ttf', '700']]
  .map(([n, f, w]) => new FontFace(n, `url(${staticFile(f)})`, {weight: w}).load().then((x) => document.fonts.add(x)))).then(() => continueRender(h));
export const CL = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'};
export const ip = (f, a, b, easing) => interpolate(f, a, b, {...CL, ...(easing ? {easing} : {})});
export const E = {
  outQuad: (t) => t * (2 - t), outCubic: (t) => 1 - (1 - t) ** 3, inOutCubic: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  outQuart: (t) => 1 - (1 - t) ** 4, outBack: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  spring: (t, bounce = 0.25) => 1 - Math.exp(-6 * t) * Math.cos((8 + 8 * (1 - bounce)) * t * bounce * 2.2),
};
export const lerp = (t, a, b) => a + (b - a) * t;
export const seg = (t, a, b, e = (x) => x) => e(Math.min(1, Math.max(0, (t - a) / (b - a))));
export const rand = (s) => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const Pic = ({n, style}) => <Img src={staticFile(`${n}.png`)} style={{display: 'block', ...style}} />;
export const Clip = ({c, from = 0, start = 0, style}) => (
  <Sequence from={from} layout="none"><OffthreadVideo muted src={staticFile(`pages-${c}.mp4`)} startFrom={start} style={{width: '100%', height: '100%', objectFit: 'cover', display: 'block', ...style}} /></Sequence>
);
export const Sfx = ({at, s, v = 0.45}) => <Sequence from={Math.max(0, Math.round(at))}><Audio src={staticFile(`${s}.mp3`)} volume={v} /></Sequence>;
// title + how-to; every scene chooses its own position, alignment and colours
export const Copy = ({title, how, x = 60, y = 36, w = 1160, align = 'left', color = INK, size = 52, at = 4, howAt = 24, howY, howX, howW, howSize = 27, accent = RED}) => {
  const f = useCurrentFrame();
  const a = ip(f, [at, at + 14], [0, 1], Easing.bezier(0.16, 1, 0.3, 1));
  const b = ip(f, [howAt, howAt + 14], [0, 1], Easing.bezier(0.16, 1, 0.3, 1));
  return (<>
    <div style={{position: 'absolute', left: x, top: y, width: w, textAlign: align, fontFamily: 'Gabarito', fontWeight: 800, fontSize: size, lineHeight: 1.08, color, opacity: a, transform: `translateY(${(1 - a) * 18}px)`, zIndex: 50}}>{title}</div>
    <div style={{position: 'absolute', left: howX ?? x, top: howY ?? y + size * 1.2 + 6, width: howW ?? w, textAlign: align, fontFamily: 'Gabarito', fontWeight: 500, fontSize: howSize, lineHeight: 1.3, color, opacity: b, transform: `translateY(${(1 - b) * 14}px)`, zIndex: 50}}>
      <span style={{borderBottom: `4px solid ${accent}`, paddingBottom: 1, boxDecorationBreak: 'clone'}}>{how}</span>
    </div>
  </>);
};
