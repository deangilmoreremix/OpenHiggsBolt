import React from 'react';
import {AbsoluteFill, Img, OffthreadVideo, Audio, Sequence, Freeze, staticFile, interpolate, Easing, useCurrentFrame} from 'remotion';

export const INK = '#0a0d16', PAPER = '#faf6ee', RED = '#d4351c', YELLOW = '#ffd23f', CY = '#29d3f2', BG = '#080b11';
export const W = 1920, H = 890;
export const cl = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'};
export const ip = (f, a, b, easing) => interpolate(f, a, b, {...cl, easing});
export const LEN = {'advanced-editing': 5.88, 'ai-demos': 7.88, 'animation-library': 10, 'brand-colors': 7.4, 'business-search': 10, captions: 10, 'designs-gallery': 7.92, 'end-card': 7.36, 'export-shapes': 10, 'film-look': 10, 'free-voice': 10, 'gif-export': 10, layouts: 10, 'lower-third': 10, 'move-resize': 10, 'render-video': 10, 'save-business': 7.4, 'sound-effect': 6.44, 'suggest-wording': 7.28, 'translate-text': 10, 'upload-video': 6.64};

// crop of a real frame; x/y/w/h are in the recording's 960x526 pixel space, width is the on-screen width
export const C = ({s, x = 0, y = 0, w = 960, h = 526, width, style}) => {
  const k = width / w;
  return (
    <div style={{width, height: h * k, overflow: 'hidden', position: 'relative', flex: 'none', ...style}}>
      <Img src={staticFile(`s/${s}.jpg`)} style={{position: 'absolute', width: 960 * k, height: 526 * k, left: -x * k, top: -y * k, maxWidth: 'none'}} />
    </div>
  );
};
// same crop, but the live recording; from = clip time in seconds at frame 0 of the parent sequence
export const V = ({clip, from = 0, x = 0, y = 0, w = 960, h = 526, width, style}) => {
  const f = useCurrentFrame();
  const k = width / w;
  const vf = Math.max(0, Math.min(Math.floor(LEN[clip] * 30) - 3, Math.round(from * 30) + f));
  return (
    <div style={{width, height: h * k, overflow: 'hidden', position: 'relative', flex: 'none', ...style}}>
      <Freeze frame={vf}>
        <OffthreadVideo muted src={staticFile(`modal-${clip}.mp4`)} style={{position: 'absolute', width: 960 * k, height: 526 * k, left: -x * k, top: -y * k, maxWidth: 'none'}} />
      </Freeze>
    </div>
  );
};
export const S = ({at, n, v = 0.4, d}) => (
  <Sequence from={at} durationInFrames={d} layout="none"><Audio src={staticFile(`sfx/${n}.mp3`)} volume={v} /></Sequence>
);
export const Arrow = ({x, y, s = 1, fill = '#fff', style}) => (
  <svg width={42 * s} height={62 * s} viewBox="0 0 13.5 20" style={{position: 'absolute', left: x, top: y, overflow: 'visible', filter: 'drop-shadow(0 6px 10px rgba(0,0,0,.5))', ...style}}>
    <path d="M0.5 0.5 L0.5 17.2 L4.7 13.4 L7.3 19.5 L10 18.3 L7.4 12.3 L13 12.3 Z" fill={fill} stroke="#101320" strokeWidth="1" strokeLinejoin="round" />
  </svg>
);
export const Fill = ({bg = BG, children, style}) => <AbsoluteFill style={{background: bg, overflow: 'hidden', ...style}}>{children}</AbsoluteFill>;
export const at = (x, y, extra) => ({position: 'absolute', left: x, top: y, ...extra});
export const framed = {borderRadius: 16, border: '2px solid #2a3344', boxShadow: '0 30px 70px rgba(0,0,0,.55)'};
