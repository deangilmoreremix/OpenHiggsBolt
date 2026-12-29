import React from 'react';
import {registerRoot, Composition, AbsoluteFill, Audio, Sequence, staticFile} from 'remotion';
import {Caption} from './lib';
import * as A from './a';
import * as B from './b';
import * as C from './c';

const s=(at,n,v=0.5)=>[at,n,v];
// slug: component, frames, sfx [frame,file,volume], recipe card
export const SCENES={
 templates:[A.Templates,188,[...[0,1,2,3,4,5,6,7,8].map(k=>s(25+k*2,'switch-tap',.45)),s(58,'whoosh-fast'),s(72,'bass-hit-short',.45),s(117,'ui-select-click')],'grid-flash-mosaic'],
 contact:[A.Contact,230,[s(6,'swoosh-quick'),s(52,'typewriter-hit-soft'),s(62,'typewriter-hit-soft'),s(90,'typewriter-hit-soft'),s(158,'ui-confirm-tone',.45),s(160,'sparkle',.35)],'assemble-then-type-flyin'],
 photos:[A.Photos,200,[s(7,'data-scan',.35),s(20,'swoosh-quick',.35),s(48,'swoosh-quick',.35),s(78,'swoosh-quick',.35),s(104,'ui-confirm-tone',.4)],'scanline-assemble-flyin'],
 colours:[A.Colours,190,[s(30,'switch-click-quick',.6),s(48,'switch-click-quick',.6),s(66,'switch-click-quick',.6),s(82,'whoosh-fast',.35)],'beat-step-list-theme-cycle'],
 font:[A.Font,200,[30,54,78,102].map(x=>s(x,'hit-weak',.55)),'riso-beat-pump (riso-print-hits)'],
 finder:[B.Finder,200,[s(24,'swoosh-quick',.4),s(56,'lock-quick',.6),s(98,'ui-confirm-tone',.4)],'reticle-lock-on (fui-hud-moves)'],
 qr:[B.Qr,210,[s(3,'transition-snap',.4),s(27,'data-scan',.35),s(75,'data-scan',.3),s(122,'data-scan',.3),s(150,'ui-confirm-tone',.45)],'scan-bracket-sweep'],
 draw:[B.Draw,210,[s(2,'marker-pen-line',.55),s(36,'marker-pen-line',.45),s(94,'chalk-line',.45),s(116,'ui-select-click')],'line-carry-transition'],
 markup:[B.Markup,200,[s(9,'data-scan',.3),...[40,58,75,90].map(x=>s(x,'camera-lens-shutter',.3)),s(115,'ui-confirm-tone',.4)],'scanline-annotate-focus'],
 devices:[B.Devices,210,[s(34,'pop',.4),s(64,'pop',.4),s(92,'pop',.4)],'radial-ripple-phone-chips'],
 background:[C.Background,220,[s(70,'riser-cine',.3),s(98,'bass-hit-short',.45),s(140,'whoosh-fast',.3),s(160,'sparkle-touch',.35)],'aurora-bloom-bg-flip'],
 cutout:[C.Cutout,210,[s(0,'shimmer-sparkle-sweep',.3),s(138,'swoosh-quick',.5),s(168,'ui-confirm-tone',.4)],'corner-spotlight-reveal (spotlight-sweep-moves)'],
 frames:[C.Frames,190,[30,52,70].map(x=>s(x,'camera-shutter-hard',.55)),'paparazzi-flash (beat-cut-moves)'],
 checks:[C.Checks,200,[s(38,'impact-zoom-quick',.7),s(100,'swoosh-quick',.35)],'score-slam (slam-entrance-moves)'],
 sizes:[C.Sizes,210,[s(46,'transition-snap',.4),s(111,'air-woosh-quick',.45)],'mosaic-reframe'],
 gif:[C.Gif,190,[...[0,6,12,18,24,30,36,42].map(x=>s(x,'switch-tap',.3)),s(48,'whoosh-fast',.55),s(75,'hit-weak',.4),s(110,'pop',.45)],'sakuga-timing-shift'],
 bulk:[C.Bulk,190,[s(51,'bass-hit-short',.55),...[52,57,62,67].map(x=>s(x,'paper-slide',.35)),s(78,'hit-weak',.5),s(114,'pop',.4)],'domino-cascade (montage-rhythm-moves)'],
 save:[C.Save,200,[s(20,'typewriter-hit-soft',.3),s(32,'typewriter-hit-soft',.3),s(44,'typewriter-hit-soft',.3),s(87,'pop',.6),s(88,'chime-crystal',.35)],'pop-burst-confirm (icon-performance-moves)'],
};
const Video=({slug,title,text,num})=>{const [Scene,,sfx]=SCENES[slug];
 return <AbsoluteFill style={{background:'#000'}}>
  <div style={{position:'absolute',left:0,top:0,width:1920,height:1080,overflow:'hidden',transform:'scale(0.6666667)',transformOrigin:'0 0'}}>
   <Scene/><Caption title={title} text={text} num={num}/>
  </div>
  {sfx.map(([at,n,v],i)=><Sequence key={i} from={at}><Audio src={staticFile(`sfx/${n}.mp3`)} volume={v}/></Sequence>)}
 </AbsoluteFill>;};
const Root=()=><>{Object.keys(SCENES).map(k=><Composition key={k} id={k} component={Video} width={1280} height={720} fps={30} durationInFrames={SCENES[k][1]} defaultProps={{slug:k,title:'',text:'',num:1}}/>)}</>;
registerRoot(Root);
