import React from 'react';
import {AbsoluteFill, Easing, interpolate, useCurrentFrame} from 'remotion';
import {INK,PAPER,YELLOW,clamp,ip,E,lerp,seg,rand,h,useT,Pic} from './lib';

// 1 grid-flash-mosaic
export const Templates=()=>{const f=useCurrentFrame();
 const W=600,H=290,GAP=12,GX=48,GY=2,FS=25,STEP=2;
 const order=Array.from({length:9},(_,i)=>i).sort((a,b)=>h(a+1)-h(b+1));const rank=[];order.forEach((c,k)=>rank[c]=k);
 const LAST=FS+16+3,HOLD=LAST+14,END=HOLD+14;
 const breath=f>=LAST&&f<HOLD?1+0.008*Math.sin(Math.PI*(f-LAST)/14):1;
 const zoom=ip(f,[HOLD,END],[1,3.28],Easing.in(Easing.cubic));
 const names=['tile0','tile1','tile2','tile12','tc-fitness','tile13','tile14','tile15','tile16'];
 const intro=ip(f,[0,8],[0,1]);
 const final2=ip(f,[END+45,END+45+1],[0,1]); // second layout lands on the canvas, hard cut
 return <AbsoluteFill style={{background:'#ececea'}}>
  {f<FS&&<div style={{position:'absolute',left:0,width:1920,top:330,textAlign:'center',fontFamily:'Gabarito',fontWeight:800,fontSize:200,color:INK,opacity:intro}}>30 layouts</div>}
  <div style={{position:'absolute',inset:0,transform:`scale(${breath})`,transformOrigin:'960px 447px'}}>
   {Array.from({length:9}).map((_,i)=>{const s=FS+rank[i]*STEP;if(f<s)return null;const c=i===4;
    const pop=ip(f,[s,s+3],[1.18,1]),d=ip(f,[s,s+2],[0.45,0]);
    return <div key={i} style={{position:'absolute',left:GX+(i%3)*(W+GAP),top:GY+Math.floor(i/3)*(H+GAP),width:W,height:H,overflow:'hidden',border:`3px solid #2f2f2f`,boxSizing:'border-box',background:'#111',transform:`scale(${c?pop*zoom:pop})`,zIndex:c?10:1}}>
     <Pic n={c&&final2?'tc-announce':names[i]} w="100%" h="100%" r={0}/>
     {d>0.001&&<div style={{position:'absolute',inset:0,background:'#000',opacity:d}}/>}
    </div>;})}
  </div></AbsoluteFill>;};

// 2 assemble-then-type-flyin (480x270 design, x4)
export const Contact=()=>{const t=useT(156);const f=useCurrentFrame();
 const shell=([fx,fy],rot,ft)=>{const a=seg(t,ft,ft+0.14,E.outBack);const sp=a>0&&a<0.97?1-a:0;return {position:'absolute',opacity:t>=ft?Math.min(1,seg(t,ft,ft+0.05)*1.5):0,transform:`translate(${lerp(a,fx,0)}px,${lerp(a,fy,0)}px) rotate(${lerp(a,rot,0)}deg)`,filter:sp>0.03?`blur(${sp*2}px)`:'none'};};
 const SERIF="Gabarito";
 const BL=[{x:24,y:26,fs:9,c:'#ffd23f',st:0.34,s:'TYPE THEIR NAME'},{x:24,y:52,fs:34,c:'#f4f5f8',st:0.4,s:'Marco'},{x:24,y:98,fs:9,c:'#ffd23f',st:0.5,s:'AND THEIR BUSINESS'},{x:24,y:120,fs:19,c:'#f4f5f8',st:0.58,s:'Rossi Kitchen'},{x:34,y:172,fs:9,c:'#e8e9ee',st:0.66,s:'PICK A LAYOUT'}];
 let k=0;
 const res=ip(f,[158,159],[0,1]);
 return <AbsoluteFill style={{background:'#0a0b0e'}}><div style={{position:'absolute',width:480,height:270,transform:'scale(4)',transformOrigin:'0 0'}}>
  <div style={{position:'absolute',inset:0,opacity:.5,background:'repeating-linear-gradient(0deg,transparent 0 23px,rgba(255,255,255,.025) 23px 24px),repeating-linear-gradient(90deg,transparent 0 23px,rgba(255,255,255,.025) 23px 24px)'}}/>
  <div style={{...shell([0,-60],0,0.04),left:18,top:14,width:148,height:80,border:'1px solid #3a3d46',borderRadius:8}}/>
  <div style={{...shell([-140,-30],-8,0.07),left:18,top:98,width:148,height:60,border:'1px solid #3a3d46',borderRadius:8}}/>
  <div style={{...shell([-70,120],-4,0.13),left:22,top:164,width:104,height:28,border:'1px solid #ffd23f',borderRadius:14}}/>
  <div style={{...shell([220,30],6,0.17),left:184,top:36,width:276,height:158,background:'#121319',border:'1px solid #3a3d46',borderRadius:8}}>
    <Pic n={res?'contact':'contact-empty'} w={268} h={151} x={3} y={3} r={6} style={{opacity:res?1:0.28}}/></div>
  {BL.map((b,bi)=>{const n=b.s.length;const step=Math.min(0.012,Math.max(0.002,(0.94-b.st-0.13)/n));
   return <div key={bi} style={{position:'absolute',left:b.x,top:b.y,font:`800 ${b.fs}px ${SERIF}`,color:b.c,whiteSpace:'nowrap'}}>
    {Array.from(b.s,(ch,i)=>{const s=k++;const a=seg(t,b.st+i*step,b.st+i*step+0.13,E.outCubic);
     return <span key={i} style={{display:'inline-block',opacity:a>0?Math.min(1,a*1.8):0,transform:a>=1?'none':`perspective(600px) translate3d(${lerp(a,(rand(s)-.5)*340,0)}px,${lerp(a,(rand(s+50)-.5)*260,0)}px,${lerp(a,-120-rand(s+99)*300,0)}px) rotateX(${lerp(a,(rand(s+7)-.5)*340,0)}deg) rotateY(${lerp(a,(rand(s+13)-.5)*380,0)}deg) rotateZ(${lerp(a,(rand(s+23)-.5)*240,0)}deg)`}}>{ch===' '?'\u00a0':ch}</span>;})}
   </div>;})}
 </div></AbsoluteFill>;};

// 3 scanline-assemble-flyin
export const Photos=()=>{const t=useT(138);const f=useCurrentFrame();
 const A='#9fb6e8',RGB='159,182,232';
 const P=[{k:'title',y:30,from:[0,-70],rot:0},{k:'shot',y:60,from:[-160,-30],rot:-6},{k:'photo',y:100,from:[230,40],rot:5},{k:'btn1',y:150,from:[-260,60],rot:-4},{k:'btn2',y:170,from:[-60,130],rot:3},{k:'res',y:190,from:[150,70],rot:-3}];
 let prev=-1;for(const p of P){p.ft=Math.max(0.05+((p.y+30)/330)*0.67-0.02,prev+0.045);prev=p.ft;}
 const fly=({from,rot,ft})=>{const a=seg(t,ft,ft+0.15,E.outBack);const sp=a>0&&a<0.97?1-a:0;return {position:'absolute',opacity:(t>=ft?1:0)*Math.min(1,seg(t,ft,ft+0.06)*1.4),transform:`translate(${lerp(a,from[0],0)}px,${lerp(a,from[1],0)}px) rotate(${lerp(a,rot,0)}deg)`,filter:sp>0.03?`blur(${sp*2.2}px)`:'none'};};
 const flash=ft=><div style={{position:'absolute',inset:-3,border:`1px solid rgba(${RGB},.9)`,borderRadius:6,opacity:seg(t,ft+0.11,ft+0.15)*(1-seg(t,ft+0.15,ft+0.26))}}/>;
 const ly=lerp(seg(t,0.05,0.72),-30,300),lo=seg(t,0.03,0.08)*(1-seg(t,0.72,0.77));
 const placed=P.filter(p=>seg(t,p.ft,p.ft+0.15,E.outBack)>=0.99).length;
 const lab=(x)=><div style={{font:'800 7px Gabarito',whiteSpace:'nowrap',color:'#e8e9ee',border:'1px solid #3a3d46',borderRadius:10,padding:'4px 5px',textAlign:'center'}}>{x}</div>;
 const els=[
  <div style={{left:0,top:0,width:480,height:30}}><div style={{position:'absolute',left:18,top:10,font:'800 11px Gabarito',color:'#f4f5f8'}}>Your pictures, in the layout</div></div>,
  <div style={{left:18,top:36,width:150,height:68}}><div style={{width:150,height:50,borderRadius:6,overflow:'hidden',position:'relative'}}><Pic n="spotlight" x={-101} y={-24} w={254} h={143} r={0}/></div></div>,
  <div style={{left:18,top:112,width:56,height:68}}><img/></div>,
  <div style={{left:80,top:118,width:94}}>{lab('Website screenshot')}</div>,
  <div style={{left:80,top:146,width:94}}>{lab('Presenter photo')}</div>,
  <div style={{left:184,top:36,width:278,height:156}}><Pic n="spotlight" w={278} h={156} r={6}/></div>,
 ];
 return <AbsoluteFill style={{background:'linear-gradient(180deg,#0f1114,#0a0c10)'}}><div style={{position:'absolute',width:480,height:270,transform:'scale(4)',transformOrigin:'0 0'}}>
  <div style={{position:'absolute',inset:0,opacity:.5,background:'repeating-linear-gradient(0deg,transparent 0 23px,rgba(255,255,255,.025) 23px 24px),repeating-linear-gradient(90deg,transparent 0 23px,rgba(255,255,255,.025) 23px 24px)'}}/>
  {els.map((el,i)=>{const p=P[i];const {children,style}=el.props;return <div key={i} style={{...fly(p),...style}}>
   {i===2?<div style={{width:54,height:63,borderRadius:6,border:'2px solid #fff',boxSizing:'border-box',overflow:'hidden',position:'relative'}}><Pic n="spotlight" x={-99} y={-79} w={268} h={151} r={0}/></div>:children}
   {flash(p.ft)}</div>;})}
  <div style={{position:'absolute',left:0,top:0,width:'100%',height:40,background:`linear-gradient(180deg,transparent,rgba(${RGB},.07) 55%,rgba(${RGB},.02) 96%,transparent)`,transform:`translateY(${ly-40}px)`,opacity:lo}}>
   <div style={{position:'absolute',bottom:0,left:0,width:'100%',height:1.5,background:'rgba(238,244,255,.9)',boxShadow:`0 0 7px ${A},0 0 18px rgba(${RGB},.35)`}}/></div>
  <div style={{position:'absolute',right:18,top:12,font:'800 8px Gabarito',letterSpacing:1.5,color:A}}>{t>0.86?'LAYOUT · COMPLETE':`BUILD · ${placed}/${P.length}`}</div>
 </div></AbsoluteFill>;};

// 4 beat-step-list-theme-cycle
export const Colours=()=>{const frame=useCurrentFrame();
 const ROW=150,WORDS=['your logo','primary','secondary','accent','neutral'];
 const BL=18,FB=30,N=3;
 const TH=[{pill:'#d8d8d4',bg:'#241a12'},{pill:'#0d9488',bg:'#06302d'},{pill:'#4f9f98',bg:'#1c3f3d'},{pill:'#f97316',bg:'#3d1c06'}];
 const HEX=['Extract colours','#0d9488','#78c3bc','#f97316'];
 const snap=t=>interpolate(t,[0,1],[0,1],{...clamp,easing:x=>1-Math.pow(1-x,3.2)});
 const raw=(frame-FB)/BL;const beat=Math.min(N,Math.max(0,Math.floor(raw)+1));
 const tb=beat===0?1:snap((frame-(FB+(beat-1)*BL))/6);const step=beat===0?0:beat-1+tb;
 const mix=(a,b,t)=>{const p=[1,3,5].map(i=>parseInt(a.slice(i,i+2),16)),q=[1,3,5].map(i=>parseInt(b.slice(i,i+2),16));return `rgb(${p.map((v,i)=>Math.round(v+(q[i]-v)*t)).join(',')})`;};
 const pv=TH[Math.max(0,beat-1)],nw=TH[beat];const pill=mix(pv.pill,nw.pill,beat===0?1:tb),bg=mix(pv.bg,nw.bg,beat===0?1:tb);
 const pop=beat===0?1:interpolate(tb,[0,.6,1],[1.12,.97,1],clamp);
 const MID=450;
 const res=ip(frame,[82,100],[0,1],Easing.out(Easing.cubic));
 return <AbsoluteFill style={{background:bg,fontFamily:'Gabarito'}}>
  <div style={{position:'absolute',left:480,top:MID-ROW/2+10,width:760,height:ROW-20,transform:`translateX(-50%) scale(${pop})`,background:pill,borderRadius:999,boxShadow:'0 14px 40px rgba(0,0,0,.35)'}}/>
  <div style={{position:'absolute',left:0,width:960,top:MID-ROW/2,transform:`translateY(${-step*ROW}px)`}}>
   {WORDS.map((w,i)=><div key={w} style={{height:ROW,display:'flex',alignItems:'center',justifyContent:'center',fontSize:92,fontWeight:800,color:i===beat?(beat===0?'#2a2018':'#fff'):'rgba(255,255,255,.34)',position:'relative',zIndex:2}}>{w}</div>)}
  </div>
  <div style={{position:'absolute',left:0,width:960,top:0,height:250,background:`linear-gradient(${bg},transparent)`,zIndex:3}}/>
  <div style={{position:'absolute',left:0,width:960,bottom:170,height:250,background:`linear-gradient(transparent,${bg})`,zIndex:3}}/>
  <div style={{position:'absolute',left:1020,top:190,width:820,textAlign:'center',color:'#fff',fontWeight:800,fontSize:90}}>{HEX[beat]}</div>
  <Pic n="colours-panel" x={1070} y={300} w={720} h={580} style={{border:'3px solid rgba(255,255,255,.35)',opacity:res,transform:`translateY(${(1-res)*60}px)`,objectFit:'cover',objectPosition:'left top'}}/>
 </AbsoluteFill>;};

// 5 riso-beat-pump
export const Font=()=>{const frame=useCurrentFrame();
 const HITS=[30,54,78,102],AMP=[4,7,11,16];
 let bi=-1;HITS.forEach((x,i)=>{if(frame>=x)bi=i;});const t=bi>=0?frame-HITS[bi]:1e9;
 const pump=t<14?1+0.08*Math.exp(-t/3):1;const split=t<12;const m=split?Math.cos(2*Math.PI*t/6)*Math.exp(-t/3):0;const dx=bi>=0?AMP[bi]*m:0,dy=dx*.45;
 const fam=['Gabarito','Caveat','Georgia, serif','Gabarito','Caveat'];
 const txt='YOUR BRAND FONT';const family=fam[bi+1];
 const st={position:'absolute',left:0,width:1920,top:55,textAlign:'center',fontSize:family==='Caveat'?200:150,lineHeight:'200px',fontWeight:family==='Caveat'?700:800,fontStyle:family.startsWith('Georgia')?'italic':'normal',fontFamily:family,whiteSpace:'nowrap'};
 const card=bi>=1;
 return <AbsoluteFill style={{background:PAPER}}><div style={{position:'absolute',inset:0,transform:`scale(${pump})`,transformOrigin:'960px 447px'}}>
  {!split?<div style={{...st,color:INK}}>{txt}</div>:<><div style={{...st,color:'#d4351c',mixBlendMode:'multiply',transform:`translate(${-dx}px,${dy}px)`}}>{txt}</div><div style={{...st,color:'#1f3a8a',mixBlendMode:'multiply',transform:`translate(${dx}px,${-dy}px)`}}>{txt}</div></>}
  <Pic n={card?'font-b':'font-a'} x={440} y={285} w={1040} h={585} style={{border:`4px solid ${INK}`,boxShadow:`14px 14px 0 ${YELLOW}`}}/>
  <div style={{position:'absolute',left:200,top:500,display:'flex',flexDirection:'column',gap:44}}>{HITS.map((x,i)=>{const d=frame-x,on=d>=0;return <div key={i} style={{width:30,height:30,borderRadius:15,background:on?INK:'#c2c2c0',transform:`scale(${on&&d<8?1+.8*(1-d/8):1})`}}/>;})}</div>
 </div></AbsoluteFill>;};
