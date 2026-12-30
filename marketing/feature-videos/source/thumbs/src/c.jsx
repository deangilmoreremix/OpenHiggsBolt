import React from 'react';
import {AbsoluteFill, Easing, interpolate, useCurrentFrame} from 'remotion';
import {INK,PAPER,YELLOW,clamp,ip,E,lerp,seg,rand,h,useT,Pic} from './lib';

// 11 aurora-bloom-bg-flip
export const Background=()=>{const t=useT(156);const f=useCurrentFrame();
 const mix=(a,b,k)=>`rgb(${a.map((v,i)=>Math.round(v+(b[i]-v)*k)).join(',')})`;
 const rise=seg(t,.04,.62,E.outCubic),flip=seg(t,.63,.7,E.inOutQuad);
 const blob=(st)=><div style={{position:'absolute',borderRadius:'50%',filter:'blur(60px)',...st}}/>;
 const words=(w,fn)=>w.split(' ').map((x,i)=><span key={i} style={{display:'inline-block',margin:'0 .18em',...fn(i)}}>{x}</span>);
 const gi=ip(f,[20,32],[0,1]),sw=ip(f,[60,72],[0,1]);const bl=ip(f,[140,160],[0,1]);
 return <AbsoluteFill style={{background:mix([236,236,236],[10,10,18],flip),fontFamily:'Gabarito'}}><div style={{position:'absolute',width:480,height:270,transform:'scale(4)',transformOrigin:'0 0'}}>
  <div style={{position:'absolute',inset:'-10%',transform:`translateY(${lerp(rise,32,-6)}%) scale(${lerp(rise,1,1.25)})`,opacity:lerp(flip,1,.4)}}>
   {blob({left:'8%',bottom:'-45%',width:'90%',height:'85%',background:'radial-gradient(circle,rgba(107,79,224,.85) 0%,rgba(107,79,224,0) 68%)'})}
   {blob({left:'32%',bottom:'-32%',width:'44%',height:'46%',background:'radial-gradient(circle,rgba(217,122,74,.9) 0%,rgba(217,122,74,0) 66%)',transform:`translateX(${Math.sin(t*Math.PI*2.2)*8}%)`})}
   {blob({left:'-12%',bottom:'-40%',width:'64%',height:'60%',background:'radial-gradient(circle,rgba(255,255,255,.8) 0%,rgba(255,255,255,0) 62%)',opacity:1-flip})}
  </div>
  <div style={{position:'absolute',left:0,width:480,top:8,textAlign:'center',font:'800 26px Gabarito'}}>
   <div style={{position:'absolute',width:480}}>{words('Choose a gradient',i=>{const o=seg(t,.46+i*.04,.56+i*.04,E.inQuad);return {color:'#1a1a1a',opacity:1-o,filter:`blur(${o*8}px)`};})}</div>
   <div style={{position:'absolute',width:480}}>{words('or your own picture',i=>{const d=.76+i*.04,a=seg(t,d,d+.11,E.outQuint),c=seg(t,d+.1,Math.min(1,d+.2),E.outQuad);return {opacity:a,filter:`blur(${(1-a)*8}px)`,color:mix([124,92,255],[245,245,250],c)};})}</div>
  </div>
  <div style={{position:'absolute',left:90,top:48,width:300,height:169,borderRadius:8,overflow:'hidden',boxShadow:'0 10px 30px rgba(0,0,0,.4)'}}>
   <Pic n="bg-grad" x={0} y={0} w={300} h={169} r={0}/>
   <Pic n="bg-pic" x={0} y={0} w={300} h={169} r={0} style={{opacity:flip}}/>
   <Pic n="bg-blur" x={0} y={0} w={300} h={169} r={0} style={{opacity:bl}}/>
  </div>
  <div style={{position:'absolute',right:10,top:200,font:'800 14px Gabarito',color:'#fff',opacity:bl}}>then blur</div>
 </div></AbsoluteFill>;};

// 12 corner-spotlight-reveal
export const Cutout=()=>{const f=useCurrentFrame();
 const panel=(n)=>{const d=ip(f,[0,100],[0,1]);return <div style={{position:'absolute',inset:0,transform:`scale(${1.2-.08*d-.12*ip(f,[100,130],[0,1],Easing.inOut(Easing.cubic))}) translate(${(-20+40*d)*(1-ip(f,[100,130],[0,1]))}px,0px) rotate(${-1.2+1.2*d}deg)`,transformOrigin:'50% 88%'}}><Pic n={n} x={160} y={0} w={1600} h={899} r={0}/></div>;};
 const r=ip(f,[0,100],[160,1300]),cx=ip(f,[0,96],[500,780]),cy=ip(f,[0,96],[300,470]),fe=r*.85;
 const mask=`radial-gradient(circle ${r+fe}px at ${cx}px ${cy}px,#fff ${Math.max(0,(r-fe*.25)/(r+fe)*100)}%,rgba(255,255,255,0) 100%)`;
 // the cut: wipe from before to after once the picture is fully lit
 const w=ip(f,[138,168],[0,1],Easing.inOut(Easing.cubic));
 return <AbsoluteFill style={{background:'#000',fontFamily:'Gabarito'}}>
  <AbsoluteFill style={{WebkitMaskImage:f<130?mask:'none',maskImage:f<130?mask:'none'}}>{panel('cut-before')}
   <div style={{position:'absolute',inset:0,clipPath:`inset(0 ${(1-w)*100}% 0 0)`}}>{panel('cut-after')}</div></AbsoluteFill>
  <div style={{position:'absolute',left:cx-r*.7,top:cy-r*.7,width:r*1.4,height:r*1.4,borderRadius:'50%',background:'radial-gradient(closest-side,rgba(255,255,255,.85),rgba(255,255,255,.25) 45%,transparent 75%)',filter:'blur(26px)',opacity:interpolate(f,[0,10,60,90],[0,.9,.55,0],clamp)}}/>
  {w>0&&w<1&&<div style={{position:'absolute',left:w*1920-4,top:0,width:8,height:910,background:YELLOW}}/>}
  <div style={{position:'absolute',left:60,top:40,fontSize:56,fontWeight:800,color:'#fff',background:'rgba(10,13,22,.85)',padding:'10px 26px',borderRadius:14,opacity:ip(f,[126,138],[0,1])}}>{w<.5?'Before':'Person cut out'}</div>
 </AbsoluteFill>;};

// 13 paparazzi-flash
export const Frames=()=>{const frame=useCurrentFrame();const F=[30,52,70];
 let s=-1;F.forEach((x,i)=>{if(frame>=x)s=i;});
 const names=['fr-main','fr-main2','fr-main'];const labels=['Frame 0:06 · score 84','Frame 0:05 · score 77','Use it as the background'];
 let sc=1,y=0;if(s>=0){const t=interpolate(frame,[F[s],F[s]+6],[1,0],{...clamp,easing:Easing.out(Easing.cubic)});sc=1+.03*t;y=-16*t;}
 let fl=0;for(const x of F){if(frame>=x&&frame<x+5)fl=Math.max(fl,interpolate(frame,[x,x+4],[.95,0],{...clamp,easing:Easing.out(Easing.quad)}));}
 const inF=F.some(x=>frame>=x&&frame<x+4);const jx=inF?2*(h(frame*7+1)*2-1):0,jy=inF?2*(h(frame*13+5)*2-1):0;
 const live=ip(frame,[0,30],[1.16,1.2],Easing.inOut(Easing.quad));
 return <AbsoluteFill style={{background:'#2f2f2f',overflow:'hidden',fontFamily:'Gabarito'}}>
  <div style={{position:'absolute',inset:0,transform:`translate(${jx}px,${jy+y}px)`}}>
   <div style={{position:'absolute',width:1920,height:910,transform:`scale(${s<0?live:sc})`,transformOrigin:s===0?'960px 230px':'960px 455px'}}>
    <Pic n={s<0?'fr-main':names[s]} x={151} y={0} w={1618} h={910} r={0}/></div></div>
  <div style={{position:'absolute',left:60,top:40,fontSize:52,fontWeight:800,color:'#fff',background:'rgba(10,13,22,.88)',padding:'10px 26px',borderRadius:14}}>{s<0?'Your own video':labels[s]}</div>
  {fl>0&&<AbsoluteFill style={{background:'#fff',opacity:fl}}/>}
 </AbsoluteFill>;};

// 14 score-slam
export const Checks=()=>{const frame=useCurrentFrame();const I=14+24;const O=24;
 const s=frame<I?ip(frame,[8+O,I],[2.5,.97],Easing.in(Easing.quad)):ip(frame,[I,22+O],[.97,1],Easing.out(Easing.cubic));
 const rot=ip(frame,[8+O,I],[5,0],Easing.in(Easing.quad)),ty=ip(frame,[8+O,I],[-80,0],Easing.in(Easing.quad)),op=ip(frame,[8+O,11+O],[0,1]);
 let sx=0,sy=0;if(frame>=I&&frame<I+5){const a=18*Math.exp(-(frame-I)*.9);sx=a*(h(frame*7+1)*2-1);sy=a*(h(frame*13+2)*2-1);}
 const rt=ip(frame,[I,I+14],[0,1],Easing.out(Easing.cubic)),rl=ip(frame,[I,I+14],[0,1]),rd=lerp(rt,60,1100),ro=interpolate(rl,[0,.65,1],[.75,.55,0]);
 const dt=ip(frame,[I,I+16],[0,1],Easing.out(Easing.cubic)),dl=ip(frame,[I,I+16],[0,1]);
 const CX=960,CY=420,W=620,H=340;
 const after=ip(frame,[100,114],[0,1],Easing.out(Easing.cubic));
 return <AbsoluteFill style={{background:'#ececea',fontFamily:'Gabarito'}}><div style={{position:'absolute',inset:0,transform:`translate(${sx}px,${sy}px)`}}>
  <Pic n="checks" x={0} y={-90} w={1920} h={1079} r={0} style={{filter:`blur(${6*(1-after)}px)`,transform:'scale(1.05)',opacity:1}}/>
  <div style={{position:'absolute',inset:0,background:'#ececea',opacity:after*.0}}/>
  {frame>=I&&frame<I+16&&Array.from({length:8}).map((_,i)=>{const a=i/8*Math.PI*2+(h(i+3)-.5)*.7,d=260+h(i+11)*260,sz=(18+h(i+23)*12)*(1-.75*dl);return <div key={i} style={{position:'absolute',left:CX+Math.cos(a)*d*dt-sz/2,top:CY+H/2-20+Math.sin(a)*d*dt+90*dt*dt-sz/2,width:sz,height:sz,background:INK,borderRadius:2,opacity:interpolate(dl,[0,.75,1],[.9,.7,0])}}/>;})}
  {frame>=I&&frame<I+14&&<div style={{position:'absolute',left:CX-rd/2,top:CY-rd/2,width:rd,height:rd,borderRadius:'50%',border:`8px solid ${INK}`,opacity:ro,boxSizing:'border-box'}}/>}
  {frame>=8+O&&<div style={{position:'absolute',left:lerp(after,CX-W/2,1240),top:lerp(after,CY-H/2,40),width:W,height:H,background:'#fff',border:`4px solid ${INK}`,borderRadius:18,boxShadow:'0 10px 30px rgba(0,0,0,.25)',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',opacity:op,transform:`translateY(${ty}px) rotate(${rot}deg) scale(${s*lerp(after,1,1)})`}}>
   <div style={{fontSize:170,fontWeight:800,color:INK,lineHeight:1}}>92<span style={{fontSize:70,color:'#8f8f8d'}}>/100</span></div>
   <div style={{fontSize:36,fontWeight:800,color:'#0d7d55'}}>Excellent design quality</div></div>}
  <Pic n="checks-panel" x={1230} y={420} w={640} h={475} style={{opacity:after,border:`4px solid ${INK}`,transform:`translateX(${(1-after)*80}px)`}}/>
 </div></AbsoluteFill>;};

// 15 mosaic-reframe
export const Sizes=()=>{const t=useT(180);
 const sm=x=>x*x*(3-2*x);const K=['x','y','w','h','rot'];
 const acc=(base,kfs)=>{const out={...base};let prev=base;for(const kf of kfs){const u=seg(t,kf.at[0],kf.at[1],sm);for(const k of K)out[k]+=u*(kf.to[k]-prev[k]);prev=kf.to;}return out;};
 const gw=(92-6)/4,gh=(92-4)/3;
 const A=Array.from({length:12},(_,i)=>({x:4+(i%4)*(gw+2),y:4+Math.floor(i/4)*(gh+2),w:gw,h:gh,rot:0}));
 const uw=(92-6)/6,uh=(92-3.6)/4;
 const SL=[[0,0,3,2],[3,0,1,1],[4,0,1,1],[5,0,1,1],[3,1,2,1],[5,1,1,1],[0,2,1,1],[1,2,2,1],[3,2,1,2],[4,2,2,1],[0,3,3,1],[4,3,2,1]];
 const B=SL.map(([c,r,cw,rh])=>({x:4+c*(uw+1.2),y:4+r*(uh+1.2),w:cw*uw+(cw-1)*1.2,h:rh*uh+(rh-1)*1.2,rot:0}));
 const C=Array.from({length:12},(_,i)=>({x:1+i*6.4,y:6+i*5.7,w:23,h:27,rot:-15+i*3}));
 const N=['sz-yt','sz-ig','sz-45','sz-reel','sz-t0','sz-ig','sz-reel','sz-yt','sz-45','sz-t1','sz-yt','sz-t2'];
 const L=['YouTube','Instagram 1:1','4:5','Reels','Email','Square','Portrait','Full HD','Social','Small email','Landscape','Custom'];
 return <AbsoluteFill style={{background:'#0a0b10',fontFamily:'Gabarito'}}><div style={{position:'absolute',left:0,top:0,width:1920,height:905}}>
  {A.map((base,i)=>{const st=i*.007;const v=acc(base,[{at:[.26+st,.42+st],to:B[i]},{at:[.62+st,.8+st],to:C[i]}]);const pop=seg(t,i*.012,i*.012+.14,E.outCubic);
   return <div key={i} style={{position:'absolute',borderRadius:18,overflow:'hidden',boxShadow:'0 8px 22px rgba(0,0,0,.45)',border:'2px solid #3b4a7a',background:'#0c1f4d',left:`${v.x}%`,top:`${v.y}%`,width:`${v.w}%`,height:`${v.h}%`,transform:`rotate(${v.rot}deg) scale(${lerp(pop,.82,1)})`,opacity:pop,zIndex:10+(i===0?5:0)}}>
    <Pic n={N[i]} w="100%" h="100%" r={0}/>
    <div style={{position:'absolute',left:8,bottom:8,background:'rgba(10,13,22,.88)',color:'#fff',font:'800 24px Gabarito',padding:'2px 10px',borderRadius:8,whiteSpace:'nowrap'}}>{L[i]}</div></div>;})}
 </div></AbsoluteFill>;};

// 16 sakuga-timing-shift
export const Gif=()=>{const f=useCurrentFrame();
 const W=640,H=358,Y=300,XL=60,XR=1220,XC=640,SW=48,AR=70,ST=75;
 const p1=x=>ip(x,[0,SW],[XL,XR]),p2=x=>ip(x,[SW,AR,ST],[XR,XC-36,XC],Easing.out(Easing.poly(4)));
 const th=f<SW,q=Math.floor(f/3)*3,x=th?p1(q):p2(f);
 const rot=th?Math.sin(q*.7)*5:ip(f,[SW,SW+8],[Math.sin(SW*.7)*5,0]);
 const sf=th?0:Math.min(Math.abs(p2(f)-p2(f-1))/55,1);
 const sqX=ip(f,[ST-3,ST,ST+3],[1,.9,1],Easing.out(Easing.cubic)),sqY=ip(f,[ST-3,ST,ST+3],[1,1.07,1],Easing.out(Easing.cubic));
 const ghosts=!th&&f>SW+1&&f<AR+2&&sf>.15?[[p2(f-2),.28*sf],[p2(f-4),.13*sf]]:[];
 const qb=Math.min(Math.floor(f/4)*4,108);const pop=ip(f,[SW,SW+3,SW+9],[1,1.35,1],Easing.out(Easing.cubic));
 const card=<Pic n="gif" w={W} h={H} r={16}/>;
 const out=ip(f,[108,118],[0,1],Easing.out(Easing.back(2)));
 return <AbsoluteFill style={{background:'#ececea',fontFamily:'Gabarito'}}>
  <div style={{position:'absolute',top:50,width:'100%',textAlign:'center',fontSize:80,fontWeight:800,color:'#2f2f2f'}}>{th?'Create GIF':'Make MP4'}</div>
  <div style={{position:'absolute',left:100,right:100,top:Y+H+24,height:4,background:'#dcdcda'}}/>
  <div style={{position:'absolute',left:XC,top:Y,width:W,height:H,border:'3px dashed #c2c2c0',borderRadius:16,boxSizing:'border-box'}}/>
  {ghosts.map(([gx,o],i)=><div key={i} style={{position:'absolute',left:0,top:Y,opacity:o,transform:`translateX(${gx}px)`}}>{card}</div>)}
  <div style={{position:'absolute',left:0,top:Y,transform:`translateX(${x}px) rotate(${rot}deg) scale(${(1+.35*sf)*sqX},${(1-.12*sf)*sqY})`}}>{card}</div>
  <div style={{position:'absolute',left:120,top:190,fontSize:52,fontWeight:800,color:'#2f2f2f',transform:`translate(${(h(qb+1)-.5)*7}px,${(h(qb+2)-.5)*7}px) rotate(${(h(qb+3)-.5)*3}deg) scale(${pop})`}}>{th?'on 3s · stepped':'on 1s · smooth'}</div>
  <div style={{position:'absolute',left:XC,width:W,top:735,textAlign:'center',transform:`scale(${out})`}}><span style={{background:INK,color:'#fff',fontWeight:800,fontSize:48,padding:'14px 44px',borderRadius:60}}>Download GIF or MP4</span></div>
 </AbsoluteFill>;};

// 17 domino-cascade
export const Bulk=()=>{const frame=useCurrentFrame();
 const TS=36,I1=51,CD=12,ST=5,I2=I1+3*ST+CD,SE=I2+14,SS=SE+8;
 const tt=ip(frame,[TS,I1],[-260,90],Easing.in(Easing.cubic));
 const shake=(at,a)=>(frame<at||frame>at+4)?0:[a,-a*.6,a*.3,-a*.12,0][frame-at];
 const sy=shake(I1,10)+shake(I2,6);
 const dy=i=>{const t=Math.min(1,Math.max(0,(frame-(I1+i*ST))/CD));return -60*4*t*(1-t);};
 const lr=ip(frame,[I2-9,I2,SE],[0,-3,0]);
 let sx=-440;if(frame>=I2&&frame<SE)sx=-440+452*Easing.out(Easing.cubic)((frame-I2)/(SE-I2));else if(frame>=SE&&frame<SS)sx=12*(1-Easing.inOut(Easing.quad)((frame-SE)/(SS-SE)));else if(frame>=SS)sx=0;
 const CW=340,CH=200,G2=30,left=440,top=560;
 const cards=[['bulk-ruth','Ruth'],['bulk-leo','Leo'],['bulk-amara','Amara'],['bulk-hana','Hana']];
 const zip=ip(frame,[112,122],[0,1],Easing.out(Easing.back(2)));
 return <AbsoluteFill style={{background:'#ececea',overflow:'hidden',fontFamily:'Gabarito'}}><div style={{position:'absolute',inset:0,transform:`translateY(${sy}px)`}}>
  <div style={{position:'absolute',left:left-30,top:top+CH+58,width:4*CW+3*G2+60,height:6,background:'#c2c2c0',borderRadius:3}}/>
  <div style={{position:'absolute',left:420,width:1500,top:tt,textAlign:'center',fontSize:130,fontWeight:800,color:'#2f2f2f'}}>ONE PER CONTACT</div>
  {cards.map(([n,l],i)=><div key={i} style={{position:'absolute',left:left+i*(CW+G2),top,transform:`translateY(${dy(i)}px)${i===3?` rotate(${lr}deg)`:''}`,transformOrigin:'50% 100%'}}>
    <Pic n={n} w={CW} h={CH} r={14} style={{border:'3px solid #fff',boxShadow:'0 4px 14px rgba(0,0,0,.2)',boxSizing:'border-box'}}/><div style={{textAlign:'center',fontSize:34,fontWeight:800,color:'#2f2f2f'}}>{l}</div></div>)}
  <div style={{position:'absolute',left:0,top:0,width:390,height:1080,background:'#3a3a3a',transform:`translateX(${sx}px)`,color:'#fff',padding:'90px 34px',boxSizing:'border-box'}}>
   <div style={{fontSize:46,fontWeight:800,color:YELLOW,marginBottom:30}}>contacts.csv</div>
   {['Ruth · Maple Vet Clinic','Leo · Tidal Surf School','Amara · Kite Yoga Studio','Hana · Bluebird Books'].map(x=><div key={x} style={{fontSize:29,fontWeight:500,marginBottom:26,borderBottom:'2px solid #5a5a58',paddingBottom:14}}>{x}</div>)}</div>
  <div style={{position:'absolute',left:left,width:4*CW+3*G2,top:370,textAlign:'center',transform:`scale(${zip})`}}><span style={{background:INK,color:'#fff',fontSize:52,fontWeight:800,padding:'14px 46px',borderRadius:60}}>Download the zip</span></div>
 </div></AbsoluteFill>;};

// 18 pop-burst-confirm
export const Save=()=>{const f=useCurrentFrame();const AM='#b45309';const O=60;const g=f-O;const POP=27;
 const sc=g<=20?1:g<=23?ip(g,[20,23],[1,.6],Easing.in(Easing.quad)):g<=POP?.6:g<=33?ip(g,[POP,33],[.6,1.35],Easing.out(Easing.cubic)):ip(g,[33,44],[1.35,1],Easing.out(Easing.back(2)));
 const ck=ip(g,[POP,POP+8],[0,1],Easing.out(Easing.cubic));const pt=ip(g,[POP,POP+14],[0,1]),pd=210+190*Easing.out(Easing.cubic)(pt),pl=46*(1-pt);
 const rt=ip(g,[POP,POP+20],[0,1]),rr=200+300*Easing.out(Easing.cubic)(rt),ro=.85*(1-rt),rw=16-12*rt;
 const tag=ip(g,[40,50],[0,1],Easing.out(Easing.back(2.6)));
 const CX=1430,CY=400;const move=ip(f,[0,14],[0,1],Easing.out(Easing.cubic));
 return <AbsoluteFill style={{background:'#ececea',fontFamily:'Gabarito'}}>
  <Pic n="save" x={60} y={70} w={880} h={495} style={{border:`4px solid ${INK}`,opacity:move,transform:`translateY(${(1-move)*40}px)`}}/>
  <div style={{position:'absolute',left:60,top:620,width:880,background:'#fff',border:`4px solid ${INK}`,borderRadius:18,padding:'22px 30px',boxSizing:'border-box',fontSize:54,fontWeight:800,color:INK}}>
   <div style={{fontSize:30,color:'#8f8f8d'}}>Template name</div>{'Warm hello'.slice(0,Math.floor(ip(f,[20,56],[0,10])))}&nbsp;</div>
  {rt>0&&rt<1&&<svg width={1400} height={1400} style={{position:'absolute',left:CX-700,top:CY-700}}><circle cx={700} cy={700} r={rr} fill="none" stroke={AM} strokeWidth={rw} opacity={ro}/></svg>}
  {pt>0&&pt<1&&<svg width={1400} height={1400} style={{position:'absolute',left:CX-700,top:CY-700}}>{Array.from({length:10}).map((_,i)=>{const a=(i*36+9*Math.sin(i*7.31))*Math.PI/180;return <line key={i} x1={700+Math.cos(a)*pd} y1={700+Math.sin(a)*pd} x2={700+Math.cos(a)*(pd+pl)} y2={700+Math.sin(a)*(pd+pl)} stroke={i%5<2?AM:'#2f2f2f'} strokeWidth={12} strokeLinecap="round" opacity={1-pt}/>;})}</svg>}
  <svg width={480} height={480} viewBox="0 0 480 480" style={{position:'absolute',left:CX-240,top:CY-240,transform:`scale(${sc})`}}>
   <circle cx={240} cy={240} r={190} fill="#fff" stroke="#2f2f2f" strokeWidth={22}/>
   {ck>0&&<path d="M 150 245 L 215 310 L 340 175" fill="none" stroke={AM} strokeWidth={34} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1-ck}/>}
  </svg>
  {tag>0&&<div style={{position:'absolute',left:CX-260,top:CY+290,width:520,transform:`scale(${tag})`,transformOrigin:'50% 0',padding:'18px 0',borderRadius:50,background:'#2f2f2f',color:'#fff',textAlign:'center',fontWeight:800,fontSize:44}}>Saved to My templates</div>}
 </AbsoluteFill>;};
