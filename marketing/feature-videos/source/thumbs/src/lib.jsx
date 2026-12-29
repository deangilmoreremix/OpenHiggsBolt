import React from 'react';
import {AbsoluteFill, Img, staticFile, useCurrentFrame, interpolate, Easing, delayRender, continueRender} from 'remotion';
export const INK='#0a0d16', PAPER='#faf6ee', RED='#d4351c', YELLOW='#ffd23f';
const h0 = typeof document!=='undefined'?delayRender('fonts'):null;
if(h0!==null){Promise.all([
 new FontFace('Gabarito',`url(${staticFile('Gabarito-800.ttf')})`,{weight:'800'}),
 new FontFace('Gabarito',`url(${staticFile('Gabarito-500.ttf')})`,{weight:'500'}),
 new FontFace('Caveat',`url(${staticFile('Caveat-700.ttf')})`,{weight:'700'}),
].map(f=>f.load().then(x=>document.fonts.add(x)))).then(()=>continueRender(h0));}
export const clamp={extrapolateLeft:'clamp',extrapolateRight:'clamp'};
export const ip=(f,a,b,e)=>interpolate(f,a,b,{...clamp,...(e?{easing:e}:{})});
export const outC=Easing.out(Easing.cubic);
export const E={linear:t=>t,inQuad:t=>t*t,outQuad:t=>t*(2-t),inOutQuad:t=>t<.5?2*t*t:-1+(4-2*t)*t,outCubic:t=>1-(1-t)**3,outQuint:t=>1-(1-t)**5,outBack:(t,s=1.70158)=>1+(s+1)*(t-1)**3+s*(t-1)**2};
export const lerp=(t,a,b)=>a+(b-a)*t;
export const seg=(t,a,b,e=E.linear)=>e(Math.min(1,Math.max(0,(t-a)/(b-a))));
export const rand=s=>{const x=Math.sin(s*127.1+311.7)*43758.5453;return x-Math.floor(x);};
export const h=n=>{const s=Math.sin(n*127.3)*43758.5453;return s-Math.floor(s);};
// card-local normalised time: the demo's own duration, then hold
export const useT=(dur)=>Math.min(1,useCurrentFrame()/(dur-1));
export const Pic=({n,w,h:hh,x,y,r=14,style,fit='cover'})=>(
 <Img src={staticFile(`c/${n}.png`)} style={{position:x===undefined?'relative':'absolute',left:x,top:y,width:w,height:hh,objectFit:fit,borderRadius:r,display:'block',...style}}/>);
export const Caption=({title,text,num})=>{const f=useCurrentFrame();const a=ip(f,[4,18],[0,1],outC);const b=ip(f,[14,28],[0,1],outC);
 return <div style={{position:'absolute',left:0,top:910,width:1920,height:170,background:INK,borderTop:`6px solid ${YELLOW}`,boxSizing:'border-box',fontFamily:'Gabarito',color:PAPER,zIndex:1000}}>
  <div style={{position:'absolute',left:60,top:16,fontSize:62,fontWeight:800,whiteSpace:'nowrap',opacity:a,transform:`translateY(${(1-a)*24}px)`}}>{title}</div>
  <div style={{position:'absolute',left:62,top:98,fontSize:38,fontWeight:500,whiteSpace:'nowrap',opacity:b,transform:`translateY(${(1-b)*20}px)`}}>{text}</div>
  <div style={{position:'absolute',right:50,top:26,fontFamily:'Caveat',fontSize:40,color:YELLOW,textAlign:'right',lineHeight:1,opacity:a}}>thumbnails<br/>{num} of 18</div>
 </div>;};
