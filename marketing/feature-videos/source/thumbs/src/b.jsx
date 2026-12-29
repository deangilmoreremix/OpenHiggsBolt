import React from 'react';
import {AbsoluteFill, Easing, interpolate, useCurrentFrame, OffthreadVideo, staticFile} from 'remotion';
import {INK,PAPER,YELLOW,clamp,ip,E,lerp,seg,useT,Pic} from './lib';

// 6 reticle-lock-on
export const Finder=()=>{const f=useCurrentFrame();
 // board: the recorded picture finder, then the lock on the suggested picture
 const PX=1240,PY=15,PW=528,PH=875,k=PW/338;
 const CX0=PX+(598-590)*k,CY0=PY+(80-30)*k,CW=(922-598)*k,CH=(152-80)*k; // suggestion row
 const TCX=CX0+CW/2,TCY=CY0+CH/2,PAD=14;
 const fly=ip(f,[24,34],[0,1],Easing.out(Easing.cubic));
 const sh=ip(f,[34,48,53,56],[2.2,1.06,.94,1],Easing.inOut(Easing.cubic));
 const hw=(CW/2+PAD)*sh,hh=(CH/2+PAD)*sh;const L=56,T=10;
 const glow=ip(f,[56,59,66],[0,.55,.28]);const lab=ip(f,[58,66],[0,1],Easing.out(Easing.back(1.8)));
 const res=ip(f,[96,112],[0,1],Easing.out(Easing.cubic));
 return <AbsoluteFill style={{background:'#ececea',fontFamily:'Gabarito'}}>
  <Pic n="finder-panel" x={PX} y={PY} w={PW} h={PH}/>
  <Pic n="made" x={70} y={150} w={1090} h={587} style={{border:`4px solid ${INK}`}}/>
  <div style={{position:'absolute',left:70,top:40,fontSize:64,fontWeight:800,color:INK}}>Deep search of nairdental.com</div>
  {f>=56&&<div style={{position:'absolute',left:CX0,top:CY0,width:CW,height:CH,background:'#fff',opacity:glow,borderRadius:10}}/>}
  {f>=24&&<div style={{position:'absolute',left:0,top:0,transform:`translate(${(1-fly)*-1100}px,${(1-fly)*620}px)`}}>
   {[[-1,-1],[1,-1],[-1,1],[1,1]].map(([sx,sy],i)=><div key={i} style={{position:'absolute',left:TCX+sx*hw,top:TCY+sy*hh,transform:`scale(${-sx},${-sy})`,transformOrigin:'0 0'}}>
     <div style={{position:'absolute',width:L,height:T,background:'#d4351c'}}/><div style={{position:'absolute',width:T,height:L,background:'#d4351c'}}/></div>)}
  </div>}
  {f>=58&&<div style={{position:'absolute',left:TCX-hw-250,top:TCY-28,transform:`scale(${lab})`,transformOrigin:'100% 50%',background:INK,color:'#fff',fontWeight:800,fontSize:36,padding:'12px 22px',borderRadius:8,whiteSpace:'nowrap'}}>USE THIS</div>}
  <div style={{position:'absolute',left:70,top:770,fontSize:44,fontWeight:800,color:'#d4351c',opacity:res}}>Their picture, straight into the design.</div>
 </AbsoluteFill>;};

// 7 scan-bracket-sweep (480x270 design x4; document = the QR thumbnail 300x169)
export const Qr=()=>{const t=useT(150);
 const DW=340,DH=191,X=70,Y=18;const cl=v=>Math.max(0,Math.min(1,v));
 const dp=seg(t,0,.11,E.outCubic);const sp=seg(t,.17,.95);const raw=sp*5,pi=Math.min(4,Math.floor(raw)),loc=cl((raw-pi)/.88),dir=pi%2===0?1:-1;
 const prog=.5-Math.cos(Math.PI*loc)/2;const y=dir>0?prog*DH:DH-prog*DH;const op=seg(t,.16,.2)*(1-seg(t,.93,.99));
 const CB=`2px solid #0B0B0C`;
 const C=[[{left:-7,top:-7,borderLeft:CB,borderTop:CB},1,1],[{right:-7,top:-7,borderRight:CB,borderTop:CB},-1,1],[{right:-7,bottom:-7,borderRight:CB,borderBottom:CB},-1,-1],[{left:-7,bottom:-7,borderLeft:CB,borderBottom:CB},1,-1]];
 return <AbsoluteFill style={{background:'#F1F1F3'}}><div style={{position:'absolute',width:480,height:270,transform:'scale(4)',transformOrigin:'0 0'}}>
  <div style={{position:'absolute',left:X,top:Y,width:DW,height:DH}}>
   <div style={{width:DW,height:DH,borderRadius:8,overflow:'hidden',transform:`scale(${lerp(dp,.86,1)})`,opacity:cl(dp*3),boxShadow:'0 8px 26px rgba(0,0,0,.2)'}}><Pic n="qr" w={DW} h={DH} r={0}/></div>
   <div style={{position:'absolute',inset:0,borderRadius:8,overflow:'hidden',opacity:op}}>
    <div style={{position:'absolute',left:0,right:0,top:0,transform:`translateY(${y}px)`}}>
     <div style={{position:'absolute',left:0,right:0,height:82,top:dir>0?-82:2.5,background:dir>0?'linear-gradient(180deg,rgba(20,20,22,0),rgba(20,20,22,.5))':'linear-gradient(180deg,rgba(20,20,22,.5),rgba(20,20,22,0))'}}/>
     <div style={{position:'absolute',left:0,right:0,top:0,height:2.5,background:'#0B0B0C'}}/></div></div>
   {C.map(([pos,dx,dy],i)=>{const p=seg(t,.08+i*.022,.135+i*.022,E.outCubic);return <div key={i} style={{position:'absolute',width:34,height:34,opacity:p,transform:`translate(${(1-p)*8*dx}px,${(1-p)*8*dy}px)`,...pos}}/>;})}
  </div>
 </div></AbsoluteFill>;};

// 8 line-carry-transition
export const Draw=()=>{const frame=useCurrentFrame();
 const PATH='M 400 790 L 2600 790 L 2600 240 L 3760 240 L 3760 894 L 2000 894';
 const P='M 400 830 L 2180 830 L 2180 110 L 3300 110 L 3300 750 L 2180 750';
 const SEG=[[400,830,2180,830,1780],[2180,830,2180,110,720],[2180,110,3300,110,1120],[3300,110,3300,750,640],[3300,750,2180,750,1120]];
 const TOTAL=5380;const tip=d=>{for(const [a,b,c,e,l] of SEG){if(d<=l){const t=d/l;return [a+(c-a)*t,b+(e-b)*t];}d-=l;}return [2180,750];};
 const cam=ip(frame,[34,94],[0,1700],Easing.inOut(Easing.cubic));
 const drawn=frame<24?ip(frame,[0,24],[0,560],Easing.out(Easing.cubic)):frame<34?ip(frame,[24,34],[560,900]):frame<94?900+cam*(1780-900)/1700:ip(frame,[94,116],[1780,TOTAL],Easing.out(Easing.cubic));
 const c=ip(frame,[116,128],[0,1]);const [tx,ty]=tip(drawn);
 const lab=(x,s)=><div style={{position:'absolute',left:x,top:40,fontFamily:'Gabarito',fontWeight:800,fontSize:56,color:'#2f2f2f'}}>{s}</div>;
 return <AbsoluteFill style={{background:'#ececea',overflow:'hidden'}}>
  <div style={{position:'absolute',width:3620,height:1080,transform:`translateX(${-cam}px)`}}>
   <div style={{position:'absolute',left:1920,top:0,width:1900,height:1080,background:'#f7f7f6'}}/>
   {lab(400,'Add an arrow')}
   <div style={{position:'absolute',left:1600,top:420,fontFamily:'Gabarito',fontWeight:800,fontSize:64,color:'#2f2f2f',whiteSpace:'nowrap',opacity:ip(frame,[36,50],[0,1])*ip(frame,[84,94],[1,0])}}>then drag it into place</div>
   <Pic n="priya" x={400} y={180} w={1100} h={594} style={{objectFit:'cover'}}/>
   <div style={{position:'absolute',left:400,top:827,width:560,height:6,background:'#dcdcda'}}/>
   <Pic n="draw" x={2188} y={118} w={1104} h={624} r={0} style={{opacity:c}}/>
   <div style={{position:'absolute',left:2180,top:772,fontFamily:'Gabarito',fontWeight:800,fontSize:56,color:'#2f2f2f',opacity:c}}>Drag it into place. Undo or redo.</div>
   <svg width={3620} height={1080} style={{position:'absolute',inset:0}}>
    <path d={P} fill="none" stroke="#2f2f2f" strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={TOTAL} strokeDashoffset={TOTAL-drawn}/>
    {frame<122&&<circle cx={tx} cy={ty} r={13} fill="#2f2f2f" opacity={ip(frame,[116,122],[1,0])}/>}
   </svg>
  </div></AbsoluteFill>;};

// 9 scanline-annotate-focus (x4)
export const Markup=()=>{const t=useT(150);
 // markup crop 548x308 shown at 384x216 design
 const X=48,Y=8,S=384/548;const A='#9fb6e8',RGB='159,182,232';
 const bx=(x,y,w,hh)=>({x:X+x*S,y:Y+y*S,w:w*S,h:hh*S});
 const T=[{...bx(20,75,190,115),label:'THEIR NAME',side:'l'},{...bx(336,86,76,72),label:'CIRCLE',side:'r'},{...bx(216,164,104,44),label:'CURVED ARROW',side:'l2'},{...bx(20,200,160,28),label:'THEIR BUSINESS',side:'l'}];
 let prev=-1;for(const g of [...T].sort((a,b)=>a.y+a.h-b.y-b.h)){g.ft=Math.max(.06+((g.y+g.h+30)/330)*.6,prev+.05);prev=g.ft;}
 const ly=lerp(seg(t,.06,.66),-30,300),lo=seg(t,.04,.09)*(1-seg(t,.66,.71));
 const fired=T.filter(g=>t>g.ft).length,done=seg(t,.74,.8);
 return <AbsoluteFill style={{background:'#0a0b0e'}}><div style={{position:'absolute',width:480,height:270,transform:'scale(4)',transformOrigin:'0 0'}}>
  <Pic n="markup" x={X} y={Y} w={384} h={216} r={4}/>
  {T.map((g,i)=>{const a=seg(t,g.ft,g.ft+.11,E.outCubic);const s=lerp(E.outBack(seg(t,g.ft,g.ft+.13)),1.75,1);const fo=.07*seg(t,g.ft+.04,g.ft+.09)*(1-seg(t,g.ft+.09,g.ft+.22));const la=seg(t,g.ft+.05,g.ft+.16,E.outCubic);const C='2px solid #ffd23f';
   return <React.Fragment key={i}><div style={{position:'absolute',left:g.x,top:g.y,width:g.w,height:g.h,opacity:Math.min(1,a*1.6),transform:`scale(${a>0?s:1.75})`}}>
     {[{left:0,top:0,borderTop:C,borderLeft:C},{right:0,top:0,borderTop:C,borderRight:C},{left:0,bottom:0,borderBottom:C,borderLeft:C},{right:0,bottom:0,borderBottom:C,borderRight:C}].map((c,k)=><div key={k} style={{position:'absolute',width:9,height:9,...c}}/>)}
     <div style={{position:'absolute',inset:1,background:'#fff',opacity:fo}}/></div>
    <div style={{position:'absolute',left:g.x,top:g.y-13,font:'800 8px Gabarito',letterSpacing:1,color:'#0a0d16',background:'#ffd23f',padding:'1px 5px',borderRadius:2,whiteSpace:'nowrap',opacity:la,transform:`translateY(${lerp(la,4,0)}px)`}}>{g.label}</div></React.Fragment>;})}
  <div style={{position:'absolute',left:0,top:0,width:'100%',height:40,background:`linear-gradient(180deg,transparent,rgba(${RGB},.07) 55%,rgba(${RGB},.02) 96%,transparent)`,transform:`translateY(${ly-40}px)`,opacity:lo}}><div style={{position:'absolute',bottom:0,left:0,width:'100%',height:1.5,background:'rgba(238,244,255,.9)',boxShadow:`0 0 7px ${A},0 0 18px rgba(${RGB},.35)`}}/></div>
  <div style={{position:'absolute',right:4,top:3,font:'800 6.5px Gabarito',letterSpacing:1,color:done>=1?A:'#8d93a0',writingMode:'vertical-rl'}}>{done>=1?'MARKUP · COMPLETE':`SCAN · ${fired}/${T.length}`}</div>
 </div></AbsoluteFill>;};

// 10 radial-ripple-phone-chips (x4, content above y=228)
export const Devices=()=>{const t=useT(168);const f=useCurrentFrame();
 const RINGS=[[560,'#d7dbe1'],[440,'#e0e4e9'],[320,'#e8ebef'],[210,'#eef0f3']];
 const chip=(t0,ph)=>{const p=seg(t,t0,t0+.12,E.outBack);const fl=Math.sin(t*Math.PI*4+ph)*3*seg(t,t0+.12,t0+.3);return {position:'absolute',padding:'7px 12px',borderRadius:999,background:'#fff',color:'#2c3038',font:'800 12px Gabarito',whiteSpace:'nowrap',boxShadow:'0 10px 26px rgba(58,64,74,.22)',opacity:seg(t,t0,t0+.08),transform:`scale(${lerp(p,.8,1)}) translateY(${fl}px)`};};
 const scroll=seg(t,.08,.98)*150;
 return <AbsoluteFill style={{background:'#f2f3f5'}}><div style={{position:'absolute',width:480,height:270,transform:'scale(4)',transformOrigin:'0 0'}}>
  {RINGS.map(([s,c],i)=><div key={i} style={{position:'absolute',left:240,top:114,width:s,height:s,margin:`${-s/2}px 0 0 ${-s/2}px`,borderRadius:'50%',background:c,transform:`scale(${1+.06*Math.sin(t*Math.PI*3+i*1.7)})`}}/>)}
  <div style={{position:'absolute',left:240-60,top:5,width:106,height:204,padding:7,borderRadius:22,background:'#1b1c22',boxShadow:'0 24px 50px rgba(58,64,74,.35)'}}>
   <div style={{position:'relative',width:'100%',height:'100%',borderRadius:16,background:'#0c1f4d',overflow:'hidden'}}>
    <div style={{position:'absolute',left:0,top:0,width:'100%',transform:`translateY(${-scroll}px)`}}>
     {['dev-browser','dev-laptop','dev-phone','dev-browser','dev-laptop','dev-phone'].map((n,i)=><div key={i} style={{margin:'6px 5px 0',height:60,borderRadius:6,overflow:'hidden',position:'relative'}}><Pic n={n} x={-((n==='dev-phone'?345:n==='dev-laptop'?375:380)*108/548*1.8-48)} y={-28} w={548*108/548*1.8*1} h={308*108/548*1.8} r={0}/></div>)}
    </div></div></div>
  <div style={{position:'absolute',left:8,top:30,width:150,...{opacity:seg(t,.2,.28),transform:`scale(${lerp(seg(t,.2,.32,E.outBack),.8,1)})`}}}><Pic n="dev-browser" w={150} h={84} r={5} style={{boxShadow:'0 8px 20px rgba(0,0,0,.3)'}}/></div>
  <div style={{position:'absolute',right:8,top:30,width:150,opacity:seg(t,.38,.46),transform:`scale(${lerp(seg(t,.38,.5,E.outBack),.8,1)})`}}><Pic n="dev-laptop" w={150} h={84} r={5} style={{boxShadow:'0 8px 20px rgba(0,0,0,.3)'}}/></div>
  <div style={{position:'absolute',right:8,top:113,width:150,opacity:seg(t,.54,.62),transform:`scale(${lerp(seg(t,.54,.66,E.outBack),.8,1)})`}}><Pic n="dev-phone" w={150} h={84} r={5} style={{boxShadow:'0 8px 20px rgba(0,0,0,.3)'}}/></div>
  <div style={{...chip(.22,0),top:122,left:46}}>Browser window</div>
  <div style={{...chip(.4,1.8),top:4,right:52}}>Laptop</div>
  <div style={{...chip(.56,3),top:198,right:60}}>Phone</div>
 </div></AbsoluteFill>;};
