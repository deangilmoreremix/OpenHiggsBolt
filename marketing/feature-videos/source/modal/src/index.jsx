import React from 'react';
import {registerRoot, Composition, AbsoluteFill, staticFile, delayRender, continueRender, useCurrentFrame, Easing} from 'remotion';
import {INK, PAPER, RED, YELLOW, ip} from './lib';
import * as K from './cam';
import * as A from './act';
import features from './features.json';
import {DesignWall, WALL_FRAMES, WallCount} from './wall';

const fonts = typeof document !== 'undefined' ? delayRender('fonts') : null;
if (fonts !== null) {
  Promise.all([['Gabarito', 'Gabarito-800', '800'], ['Gabarito', 'Gabarito-500', '500'], ['Caveat', 'Caveat-700', '700']]
    .map(([n, f, w]) => new FontFace(n, `url(${staticFile(f + '.ttf')})`, {weight: w}).load().then((x) => document.fonts.add(x)))).then(() => continueRender(fonts));
}
// clip -> [scene, frames, card]
export const SCENES = {
  'business-search': [A.BusinessSearch, 195], 'save-business': [A.SaveBusiness, 195], 'ai-demos': [K.AiDemos, 210], 'upload-video': [K.UploadVideo, 200],
  'suggest-wording': [A.SuggestWording, 190], 'brand-colors': [A.BrandColors, 180], layouts: [DesignWall, WALL_FRAMES], captions: [A.Captions, 225],
  'free-voice': [A.FreeVoice, 210], 'translate-text': [A.TranslateText, 240], 'designs-gallery': [K.DesignsGallery, 240], 'animation-library': [K.AnimationLibrary, 240],
  'lower-third': [K.LowerThird, 195], 'move-resize': [A.MoveResize, 240], 'film-look': [A.FilmLook, 190], 'sound-effect': [A.SoundEffect, 195],
  'end-card': [K.EndCard, 190], 'export-shapes': [K.ExportShapes, 230], 'render-video': [K.RenderVideo, 260], 'gif-export': [K.GifExport, 190],
  'advanced-editing': [K.AdvancedEditing, 195],
};
const Page = ({clip}) => {
  const f = useCurrentFrame();
  const [Scene] = SCENES[clip];
  const i = features.findIndex((x) => x.clip === `modal-${clip}`);
  const {title, text} = features[i];
  const out = Easing.bezier(0.16, 1, 0.3, 1);
  return (
    <AbsoluteFill style={{background: PAPER}}>
      <div style={{position: 'absolute', width: 1920, height: 1080, transform: 'scale(0.6666667)', transformOrigin: '0 0'}}>
        <div style={{position: 'absolute', left: 0, top: 0, width: 1920, height: 890, overflow: 'hidden'}}><Scene /></div>
        <div style={{position: 'absolute', left: 0, top: 890, width: 1920, height: 190, background: PAPER, borderTop: `7px solid ${INK}`, boxSizing: 'border-box', padding: '14px 60px 0', color: INK, fontFamily: 'Gabarito'}}>
          <div style={{display: 'flex', alignItems: 'baseline', justifyContent: 'space-between'}}>
            <div style={{fontSize: 66, fontWeight: 800, opacity: ip(f, [2, 14], [0, 1], out), transform: `translateY(${ip(f, [2, 14], [22, 0], out)}px)`}}>{title}</div>
            <div style={{fontFamily: 'Caveat', fontSize: 46, color: RED}}>Personalization Modal · {i + 1}</div>
          </div>
          <div style={{width: ip(f, [8, 30], [0, 340], out), height: 9, borderRadius: 9, background: YELLOW}} />
          <div style={{fontSize: 40, fontWeight: 500, marginTop: 10, opacity: ip(f, [14, 28], [0, 1], out)}}>{clip === 'layouts' ? <WallCount /> : text}</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
registerRoot(() => <>{Object.entries(SCENES).map(([clip, [, d]]) => <Composition key={clip} id={clip} component={Page} width={1280} height={720} fps={30} durationInFrames={d} defaultProps={{clip}} />)}</>);
