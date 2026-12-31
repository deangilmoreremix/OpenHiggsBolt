import React from 'react';
import {AbsoluteFill, Audio, Sequence, Img, staticFile, interpolate, Easing, useCurrentFrame, delayRender, continueRender} from 'remotion';
export {React, AbsoluteFill, Audio, Sequence, Img, staticFile, interpolate, Easing, useCurrentFrame};
export const INK = '#0a0d16', PAPER = '#faf6ee', RED = '#d4351c', YELLOW = '#ffd23f', CYAN = '#22d3ee', G = 'Gabarito';
const h = delayRender('fonts');
Promise.all([['Gabarito-800.ttf', '800'], ['Gabarito-500.ttf', '500']].map(([f, w]) => new FontFace(G, `url(${staticFile(f)})`, {weight: w}).load().then((x) => document.fonts.add(x)))).then(() => continueRender(h));
export const ip = (f, a, b, easing) => interpolate(f, a, b, {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', ...(easing ? {easing} : {})});
export const seg = (f, a, b, e = (x) => x) => e(Math.min(1, Math.max(0, (f - a) / (b - a))));
export const lerp = (t, a, b) => a + (b - a) * t;
export const out = Easing.out(Easing.cubic), inOut = Easing.inOut(Easing.cubic), back = Easing.out(Easing.back(1.4)), quint = Easing.out(Easing.poly(5));
// Crop of a 2x still. r = [x, y, w, h] in CSS px of the 1440x900 capture; w = drawn width. Never drawn above native (2x).
export const Crop = ({n, r, w, style, rad = 18, shadow = true}) => {
  const [x, y, cw, ch] = r;
  if (w > cw * 2 + 0.5) throw new Error(`upscale ${n} ${w} > ${cw * 2}`);
  const k = w / cw;
  return (<div style={{width: w, height: ch * k, overflow: 'hidden', position: 'relative', borderRadius: rad, background: '#0b0c0f', boxShadow: shadow ? '0 24px 60px rgba(10,13,22,.25)' : 'none', ...style}}>
    <Img src={staticFile(`${n}.png`)} style={{position: 'absolute', width: 1440 * k, left: -x * k, top: -y * k, maxWidth: 'none'}} />
  </div>);
};
export const At = ({x, y, children, style}) => <div style={{position: 'absolute', left: x, top: y, ...style}}>{children}</div>;
export const Sfx = ({at, s, v = 0.45}) => <Sequence from={Math.round(at)}><Audio src={staticFile(`${s}.mp3`)} volume={v} /></Sequence>;
export const Title = ({t, how, color = INK, y = 46, center = false}) => {
  const f = useCurrentFrame();
  const a = ip(f, [2, 16], [0, 1], out), b = ip(f, [14, 28], [0, 1], out);
  const s = {position: 'absolute', left: 90, width: 1740, textAlign: center ? 'center' : 'left', fontFamily: G, color, zIndex: 100};
  return (<>
    <div style={{...s, top: y, fontWeight: 800, fontSize: 76, lineHeight: 1.05, opacity: a, transform: `translateY(${(1 - a) * 20}px)`}}>{t}</div>
    <div style={{...s, top: y + 96, fontWeight: 500, fontSize: 38, opacity: b, transform: `translateY(${(1 - b) * 14}px)`}}><span style={{borderBottom: `5px solid ${RED}`, paddingBottom: 2}}>{how}</span></div>
  </>);
};

// Crop of an image: r = [x, y, w, h] in the image's own pixels, iw = image width, w = drawn width.
export const Shot = ({n, iw, r, w, style, rad = 18}) => {
  const [x, y, cw, ch] = r, k = w / cw;
  return (<div style={{width: w, height: ch * k, overflow: 'hidden', position: 'relative', borderRadius: rad, background: '#0b0c0f', boxShadow: '0 24px 60px rgba(10,13,22,.28)', ...style}}>
    <Img src={staticFile(`${n}.png`)} style={{position: 'absolute', width: iw * k, left: -x * k, top: -y * k, maxWidth: 'none'}} />
  </div>);
};
export const Sample = ({dark = false}) => <div style={{position: 'absolute', right: 40, top: 30, zIndex: 200, fontFamily: G, fontWeight: 500, fontSize: 28, padding: '8px 20px', borderRadius: 30, background: dark ? '#fff' : INK, color: dark ? INK : '#fff'}}>Sample data</div>;
