import React from 'react';
import {registerRoot, Composition} from 'remotion';
import * as A from './features';
import * as B from './openers';
const L=[['free-captions-transcribe',A.Transcribe,215],['free-captions-restyle',A.Restyle,210],['free-captions-render',A.Burn,195],['free-render-formats',A.Formats,200],['free-business-video',A.Business,310],['free-brand-colours',A.Colours,210],['free-image-check',A.Shrink,190],['free-cut-out',A.Cutout,190],['opener-modal',B.OpModal,190],['opener-free',B.OpFree,180],['opener-thumbs',B.OpThumbs,200],['opener-pages',B.OpPages,180]];
registerRoot(()=><>{L.map(([id,C,d])=><Composition key={id} id={id} component={C} width={1920} height={1080} fps={30} durationInFrames={d}/>)}</>);
