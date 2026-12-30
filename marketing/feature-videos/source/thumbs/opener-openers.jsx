import React from 'react';
import {AbsoluteFill, Img, staticFile, interpolate, Easing, useCurrentFrame} from 'remotion';
import {INK,PAPER,RED,YELLOW,CL,tw,Sfx,Footer,Fade} from './common';
import {PageCam2D} from './PageCam2D';

/* letterspace-materialize: every letter starts and finishes on the same frame */
const GL={P:'M 12 59 L 12 5 L 44 5 C 64 5, 64 32, 44 32 L 12 32',E:'M 62 5 L 12 5 L 12 59 L 62 59 M 12 31 L 56 31',R:'M 12 59 L 12 5 L 44 5 C 64 5, 64 31, 44 31 L 12 31 M 42 31 L 64 59',
S:'M 62 13 C 51 4, 18 3, 15 15 C 12 26, 29 29, 39 31 C 50 33, 66 37, 63 48 C 60 59, 21 61, 11 50',O:'M 39 5 C 4 5, 4 59, 39 59 C 74 59, 74 5, 39 5',N:'M 12 59 L 12 5 L 66 59 L 66 5',A:'M 7 59 L 39 5 L 71 59 M 17 41 L 61 41',L:'M 12 5 L 12 59 L 62 59',I:'M 39 5 L 39 59',Z:'M 12 5 L 64 5 L 12 59 L 66 59',T:'M 8 5 L 70 5 M 39 5 L 39 59',M:'M 8 59 L 8 6 L 39 38 L 70 6 L 70 59',D:'M 12 5 L 12 59 L 36 59 C 76 59, 76 5, 36 5 L 12 5'};
export const OpModal=()=>{const f=useCurrentFrame();const p=tw(f,16,68);const e=p<.5?2*p*p:1-Math.pow(-2*p+2,2)/2;const glow=p>=1?tw(f,68,76,1,0):p>.7?(p-.7)/.3:0;
  const word=(w,gap)=><div style={{display:'flex',gap,justifyContent:'center'}}>{w.split('').map((c,i)=><svg key={i} width={78} height={64} viewBox="0 0 78 64" style={{overflow:'visible'}}>{p>0?<path d={GL[c]} fill="none" stroke={PAPER} strokeWidth={5.5} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1-e} style={{filter:`drop-shadow(0 0 ${6+glow*10}px rgba(255,210,63,${.35+glow*.35}))`}}/>:null}</svg>)}</div>;
  return <Fade bg={INK}>
  <Img src={staticFile('modal.png')} style={{position:'absolute',width:1920,height:1080,objectFit:'cover',filter:'brightness(.22) saturate(.8)'}}/>
  <div style={{position:'absolute',top:260,width:1920}}>{word('PERSONALIZATION',34)}</div>
  <div style={{position:'absolute',top:420,width:1920}}>{word('MODAL',60)}</div>
  <div style={{position:'absolute',top:640,width:1920,textAlign:'center',color:PAPER,fontSize:44,lineHeight:1.6,opacity:tw(f,82,100)}}>Find local businesses · Suggested wording · Five ready layouts<br/>Import and style captions · Render and download free</div>
  <Sfx at={16} src="marker-pen-line" v={0.35}/><Sfx at={68} src="sparkle" v={0.4}/>
</Fade>};

/* marker-underline-title */
const mul=(a)=>()=>{let t=(a+=0x6d2b79f5);t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296};
const stroke=(len,seed)=>{const r=mul(seed),N=40,top=[],bot=[],wob=Array.from({length:N+1},()=>r()-.5);for(let i=0;i<=N;i++){const t=i/N,x=t*len,mid=19-t*9+Math.sin(t*Math.PI*1.6+.4)*2.6+wob[i]*1.6,w=Math.max(2.2,14+Math.sin(t*Math.PI)*6-Math.max(0,t-.86)*46+wob[i]*3);top.push(`${x.toFixed(1)},${(mid-w/2).toFixed(1)}`);bot.push(`${x.toFixed(1)},${(mid+w/2).toFixed(1)}`)}return `M${top.join('L')}L${bot.reverse().join('L')}Z`};
export const OpFree=()=>{const f=useCurrentFrame();const en=tw(f,0,22),eo=1-Math.pow(1-en,3);const d=tw(f,32,42),de=1-Math.pow(1-d,2.2);const LEN=390;
  return <Fade>
  <div style={{position:'absolute',top:250,width:1920,textAlign:'center',color:INK,fontSize:178,fontWeight:800,lineHeight:1.15,opacity:Math.min(1,en*1.6),transform:`translateY(${(1-eo)*36}px)`}}>
    <div><span style={{fontStyle:'italic',position:'relative',display:'inline-block'}}>Free<svg width={LEN} height={44} viewBox={`0 0 ${LEN} 44`} style={{position:'absolute',left:-6,bottom:-4,overflow:'visible'}}><defs><clipPath id="mk"><rect x={0} y={-20} width={de*(LEN+6)} height={60}/></clipPath></defs>{d>0?<path d={stroke(LEN,77)} fill={RED} clipPath="url(#mk)"/>:null}</svg></span> on your</div>
    <div>computer</div>
  </div>
  <div style={{position:'absolute',top:790,width:1920,textAlign:'center',fontSize:46,color:INK,opacity:tw(f,56,72)}}>Captions on your device · Render MP4 or GIF · Free background removal</div>
  <Sfx at={32} src="marker-pen-line" v={0.6}/>
</Fade>};

/* spotlight-hero-card */
const CARD={x:730,y:576,w:460,h:248},MCX=960,MCY=700;
const PAGE=[['op-marco.png',210,252],['op-leo.png',730,252],['op-priya.png',1250,252],['op-carlos.png',210,576],['op-sofia.png',1250,576]];
const BEAM='rgba(255,248,232,.98)',AMBER=RED;
export const OpThumbs=()=>{const f=useCurrentFrame();const t=(k,v,ez)=>interpolate(f,k,v,{...CL,easing:ez});const se=Easing.bezier(.4,0,.3,1);
  const sx=t([4,8,16,22,28,48],[25,25,70,42,50,50],se),sy=t([4,8,16,22,28,48],[30,30,45,60,61,46],se),on=tw(f,2,10);
  const pool=t([22,32,48],[620,420,360],se)*(1+t([32,36,41],[0,.06,0])),vig=t([22,32,48],[.16,.34,.42]);
  const rise=t([48,58],[0,1],Easing.bezier(.2,1.25,.3,1)),reseat=t([112,130],[0,1],Easing.bezier(.4,0,.3,1.05)),lift=rise*(1-reseat),z=110*lift+Math.sin((f-58)/40*Math.PI*2)*4*lift;
  const press=t([126,129,130],[1,.997,1]);const b1=f>=59&&f<=75,b2=f>=79&&f<=101;const prog=b1?tw(f,60,74):tw(f,80,100,0,1,Easing.bezier(.4,0,.4,1));
  const note=tw(f,60,70)*tw(f,116,126,1,0),hl=tw(f,74,86);const R=16,bw=CARD.w+6,bh=CARD.h+6;
  const keys=[[0,960,540,.78,0,0,0],[32,960,540,.78,0,0,0],[48,MCX-75,MCY+25,2.3,8,34,2],[200,MCX-75,MCY+25,2.3,8,34,2]].map(([frame,cx,cy,zoom,rotX,rotY,rotZ])=>({frame,cx,cy,zoom,rotX,rotY,rotZ,persp:1200}));
  return <Fade>
  <PageCam2D src="" pageH={1080} keys={keys} ease={Easing.bezier(.35,0,.2,1)} bg={PAPER}>
    <div style={{position:'absolute',top:70,width:1920,textAlign:'center',color:INK,fontSize:96,fontWeight:800,opacity:t([30,44],[1,0])}}>Personalized thumbnails</div>
    {PAGE.map(([n,x,y])=><Img key={n} src={staticFile(n)} style={{position:'absolute',left:x,top:y,width:CARD.w,height:CARD.h,objectFit:'cover',borderRadius:R,boxShadow:'0 4px 14px rgba(0,0,0,.18)'}}/>)}
    <div style={{transformStyle:'preserve-3d'}}>
      <div style={{position:'absolute',left:CARD.x,top:CARD.y,width:CARD.w,height:CARD.h,borderRadius:R,border:`2px solid ${RED}`,boxSizing:'border-box',opacity:Math.min(1,rise*2)*(1-reseat)}}/>
      <div style={{position:'absolute',left:CARD.x,top:CARD.y,width:CARD.w,height:CARD.h,transform:`translateZ(${z}px) scale(${press})`,transformStyle:'preserve-3d'}}>
        <Img src={staticFile('op-dana.png')} style={{width:'100%',height:'100%',objectFit:'cover',borderRadius:R,boxShadow:`0 ${8*lift}px ${10+12*lift}px rgba(40,30,20,${.18*lift}), 0 ${46*lift}px ${90*lift}px rgba(40,30,20,${.22*lift})`}}/>
        {(b1||b2)&&lift>.4?<svg width={bw} height={bh} style={{position:'absolute',left:-3,top:-3,overflow:'visible',opacity:b1?1:.62,filter:`drop-shadow(0 0 6px ${AMBER})`}}>{[[AMBER,b1?5:3.5],[BEAM,b1?2.5:1.75]].map(([c,w])=><rect key={c} x={2} y={2} width={bw-4} height={bh-4} rx={R} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" pathLength={1} strokeDasharray="0.14 1" strokeDashoffset={-prog}/>)}</svg>:null}
      </div>
      {f>=60&&f<=130?<div style={{position:'absolute',left:CARD.x-190,top:CARD.y+60,width:172,padding:'8px 4px 8px 10px',borderRadius:12,background:PAPER,transform:`translateZ(92px) translateY(${(1-tw(f,60,70))*26}px)`,opacity:note,color:INK,fontFamily:'Caveat',fontSize:44,lineHeight:1.05}}>Their name<br/><span style={{background:`linear-gradient(${YELLOW},${YELLOW}) 0 80%/${hl*100}% 50% no-repeat`}}>on it.</span></div>:null}
    </div>
  </PageCam2D>
  <AbsoluteFill style={{background:`radial-gradient(${pool}px ${pool*.8}px at ${sx}% ${sy}%, rgba(255,241,214,.3), rgba(255,241,214,.06) 45%, rgba(40,30,20,${vig*on*t([136,156],[1,.3])}) 100%)`,opacity:on}}/>
  <div style={{opacity:tw(f,132,146)}}><Footer title="Personalized thumbnails" how="30 ready-made layouts, their name on it, and every size previewed." chapter="Next chapter"/></div>
  <Sfx at={48} src="whoosh-big" v={0.45}/><Sfx at={60} src="sparkle" v={0.35}/><Sfx at={126} src="transition-snap" v={0.4}/>
</Fade>};

/* crane-rise-reveal */
const TITLES=['Pick a design','Edit words and colours','Drag and reorder sections','Start from your website','Use a YouTube video','Video that asks back','Multi-step lead form','Video replies','Leads in one place','Publish and share','Personal links from a list','QR code and embed','Schedule and privacy','Visits and clicks','Try a second headline','Save and restore'];
const rowTop=(i)=>24+i*214,ROW_H=200;
const ez=Easing.out(Easing.quad);
const camAt=(f)=>{const p=ez(tw(f,20,120));const s=3.2-2.2*p,fx=260+700*p,fy=rowTop(3)+ROW_H/2+(540-rowTop(3)-ROW_H/2)*p;return{s,tx:960-fx*s,ty:(450+90*p)-fy*s,visTop:fy-(450+90*p)/s}};
const TRIG=[0,1,2,3].map(i=>{for(let f=20;f<=120;f++)if(camAt(f).visTop<=rowTop(i)+1)return f;return 120});
export const OpPages=()=>{const f=useCurrentFrame();const {s,tx,ty}=camAt(f);return <Fade>
  <div style={{position:'absolute',width:1920,height:1080,transformOrigin:'0 0',transform:`translate(${tx}px,${ty}px) scale(${s})`}}>
    {TITLES.map((n,i)=>{const r=Math.floor(i/4),c=i%4;return <div key={n} style={{position:'absolute',left:30+c*470,top:rowTop(r),width:450,height:ROW_H,borderRadius:14,overflow:'hidden',background:INK,border:`3px solid ${INK}`,boxSizing:'border-box'}}>
      <Img src={staticFile(`page${i}.png`)} style={{width:'100%',height:150,objectFit:'cover',objectPosition:'top'}}/>
      <div style={{height:44,background:'#fff',color:INK,fontSize:27,fontWeight:800,textAlign:'center',lineHeight:'44px'}}>{n}</div></div>})}
    {TRIG.map((t,i)=>{const o=interpolate(f,[t,t+4,t+22],[0,.22,0],CL);return o>.001?<div key={i} style={{position:'absolute',left:30,top:rowTop(i),width:1860,height:ROW_H,borderRadius:14,background:INK,opacity:o}}/>:null})}
  </div>
  <Footer title="Video Pages" how="Pick a design, edit it, publish and share, and see your leads." chapter="Next chapter"/>
  <Sfx at={20} src="whoosh-big" v={0.45}/><Sfx at={120} src="transition-snap" v={0.35}/>
</Fade>};
