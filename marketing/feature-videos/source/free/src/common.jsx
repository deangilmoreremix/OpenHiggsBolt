import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, interpolate, Easing, useCurrentFrame, delayRender, continueRender} from 'remotion';
export const INK='#0a0d16', PAPER='#faf6ee', RED='#d4351c', YELLOW='#ffd23f';
if (typeof document !== 'undefined') {
  const h = delayRender('fonts');
  Promise.all([['Gabarito','Gabarito-800.ttf','800'],['Gabarito','Gabarito-500.ttf','500'],['Caveat','Caveat-700.ttf','700']]
    .map(([n,f,w]) => new FontFace(n,`url(${staticFile(f)})`,{weight:w}).load().then((x)=>document.fonts.add(x)))).then(()=>continueRender(h));
}
export const CL={extrapolateLeft:'clamp',extrapolateRight:'clamp'};
export const tw=(f,a,b,from=0,to=1,easing)=>interpolate(f,[a,b],[from,to],{...CL,easing});
export const Sfx=({at,src,v=0.5})=><Sequence from={at} layout="none"><Audio src={staticFile(src+'.mp3')} volume={v}/></Sequence>;
export const Footer=({title,how,chapter='Free on your computer'})=>{
  const f=useCurrentFrame(); const o=tw(f,2,14);
  return <div style={{position:'absolute',left:0,right:0,bottom:0,height:184,background:PAPER,borderTop:`6px solid ${INK}`,fontFamily:'Gabarito',color:INK,textAlign:'center',zIndex:100}}>
    <div style={{opacity:o,transform:`translateY(${(1-o)*20}px)`}}>
      <div style={{fontSize:66,fontWeight:800,lineHeight:1.15,paddingTop:12}}>{title}</div>
      <div style={{fontSize:38,fontWeight:500,lineHeight:1.3}}>{how}</div>
    </div>
    <div style={{position:'absolute',left:30,top:-34,fontFamily:'Caveat',fontSize:36,color:PAPER,background:RED,padding:'0 18px',borderRadius:8,transform:'rotate(-2deg)'}}>{chapter}</div>
  </div>;
};
export const Fade=({children,bg=PAPER})=><AbsoluteFill style={{background:bg,overflow:'hidden',fontFamily:'Gabarito'}}>{children}</AbsoluteFill>;
