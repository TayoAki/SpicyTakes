import React,{useEffect,useState} from 'react';
import {AbsoluteFill,Audio,Composition,Img,Sequence,continueRender,delayRender,registerRoot,staticFile,useCurrentFrame,useVideoConfig} from 'remotion';
import fixture from '../sample-game.json';
import {summarize} from './results.mjs';

const C={ink:'#37152e',cream:'#fff0d2',coral:'#ff7849',mint:'#94e3b3',pink:'#ff709c',gold:'#ffcf51',berry:'#66254a',violet:'#c39cfb'};
const media=name=>staticFile('media/'+name);
const clamp=n=>Math.max(0,Math.min(1,n));
const ease=t=>1-Math.pow(1-clamp(t),3);
const pop=t=>{const x=clamp(t)-1;return 1+2.55*x*x*x+1.55*x*x;};
const sets={
 Recap:[['recap',2.7],['take',5.3],['lone',4.5],['mind',4.5],['podium',8]],
 Trailer:[['logo',4],['question',6],['choose',6],['minority',6],['predict',5],['outro',6]],
 TrailerVertical:[['logo',4],['question',6],['choose',6],['minority',6],['predict',5],['outro',6]],
 Social:[['socialQ',4],['socialResult',5]],
 Intro:[['logo',3]], Reveal:[['stamp',2.5]]
};
function FileImage({name,style={}}){return <Img src={media(name+'.png')} style={{objectFit:'contain',...style}}/>}
function FontLoad(){
 const [handle]=useState(()=>delayRender('Load Spicy Takes fonts'));
 useEffect(()=>{let done=false;Promise.all([['Display','ArchivoBlack-Regular.ttf'],['Body','Poppins-Bold.ttf']].map(async ([family,path])=>{const f=await new FontFace(family,'url('+media(path)+')').load();document.fonts.add(f);})).then(()=>{if(!done){done=true;continueRender(handle)}}).catch(()=>{if(!done){done=true;continueRender(handle)}});},[handle]);return null;
}
function dataFor(k,s) {
 const r=s.featured;
 const pct=Math.round(100*r.no/r.total);
 const best=s.readers.length>2?s.readers[0]+' + '+(s.readers.length-1)+' others':s.readers.join(' & ');
 const loner=s.loner;
 const specs={
  recap:['GAME RECAP','The room has spoken.',s.demo?'Demo game highlights':'Game highlights','brand',C.ink],
  logo:['PARTY GAME','Spicy Takes','Pick a side.','brand',C.ink],
  outro:['SPICY TAKES','Grab your phones.','Play on Roku or any big screen. Everyone joins with a code.','brand',C.ink],
  take:['SPICIEST TAKE',r.take,r.yes+' agree   /   '+r.no+' disagree','shocked',C.cream],
  lone:['LONE WOLF',loner||'No lone wolf',loner?'Stood alone on “'+s.loneTake+'”':'Nobody stood alone in this game.','most-unpopular',C.gold],
  mind:['BEST READ',s.reads||s.closestAvg!==null?best:'No exact guesses',s.reads?s.reads+(s.live?' perfect read':' exact crowd read')+(s.reads===1?'':'s')+(s.readers.length>1?' each':(s.live?' of the room':'')):s.closestAvg!==null?'Closest guesses: '+s.closestAvg+' points off on average':'The room kept everyone guessing.','mind-reader',C.mint],
  podium:['FINAL PODIUM','The standings','Points after the final vote','crowned',C.ink],
  question:['READ THE TAKE','Cereal is a soup.','Read it aloud. Hear the room react.','pizza',C.cream],
  choose:['SECRET VOTE','Vote on your phone.','Scan the code on the TV. Lock in Agree or Disagree in secret.','envelope',C.mint],
  minority:['THE REVEAL','See the split.','Find out who stood alone. Then argue about it.','most-unpopular',C.gold],
  predict:['READ THE ROOM','Guess the split.','Points for guessing how much of the room agrees. Closer is better.','mind-reader',C.violet],
  socialQ:['WOULD YOU AGREE?',r.take,'Pick your side before the reveal.','thinking',C.cream],
  socialResult:['THIS ROOM',pct+'% disagreed',r.no+' of '+r.total+' audience votes. How would your room vote?','disagree',C.pink],
  stamp:['THE VERDICT','UNPOPULAR','','unpopular',C.ink]
 };return specs[k];
}
function Frame({kind,s,index,count}) {
 const f=useCurrentFrame(),{width,height,fps}=useVideoConfig(),v=height>width;
 const [label,title,sub,art,bg]=dataFor(kind,s);
 const dark=bg===C.ink,fg=dark?C.cream:C.ink;
 const u=width/(v?720:1280),w=width/u,h=height/u;
 const mark=kind==='stamp', brand=kind==='logo'||kind==='outro'||kind==='recap',pod=kind==='podium';
 const t=f/fps,fast=ease(t/.45),sc=pop(t/.52);
 const col=dark?C.gold:C.berry;
 const txtSize=title.length>80?(v?52:56):v?(title.length>40?65:title.length>22?78:90):(title.length>42?59:title.length>24?70:91);
 const artWidth=v?570:510, artH=v?426:480;
 const textTop=v?175:154;
 const css={position:'absolute',boxSizing:'border-box'};
 const footer=s.demo&&['recap','take','lone','mind','podium','socialQ','socialResult'].includes(kind)?'DEMO GAME':'SPICY TAKES';
 if(count===1){
   return <AbsoluteFill style={{background:C.ink,display:'grid',placeItems:'center',overflow:'hidden'}}>
    <Img src={media('stage.jpg')} style={{position:'absolute',width:'100%',height:'100%'}}/>
    <FileImage name={mark?'unpopular':'brand'} style={{position:'absolute',width:mark?'71%':'63%',height:mark?'68%':'82%',transform:mark?'scale('+(1+1.8*Math.pow(1-clamp(t/.35),2))+') rotate('+(-6+6*pop(t/.4))+'deg)':'scale('+(.76+.24*sc)+') translateY('+Math.sin(t*3)*3+'px)',opacity:fast}}/>
   </AbsoluteFill>;
 }
 return <AbsoluteFill style={{background:bg,overflow:'hidden',fontFamily:'Body, sans-serif'}}>
 <div style={{width:w,height:h,transformOrigin:'top left',transform:'scale('+u+')',...css}}>
 {dark?<Img src={media('stage.jpg')} style={{...css,width:'100%',height:'100%',objectFit:'cover'}}/>:<div style={{...css,inset:0,backgroundImage:'radial-gradient('+C.ink+'33 1px, transparent 1.35px)',backgroundSize:'8px 8px',maskImage:'linear-gradient(115deg,transparent 42%,black 100%)'}}/>}
 <div style={{...css,top:v?95:47,left:v?52:70,right:v?52:70,display:'flex',justifyContent:'space-between',alignItems:'center',color:fg,fontSize:v?20:17,letterSpacing:3}}>
 <span style={{background:dark?C.cream:C.ink,color:dark?C.ink:C.cream,padding:'6px 14px',transform:'rotate(-2deg)'}}>{label}</span><span>{String(index+1).padStart(2,'0')} / {String(count).padStart(2,'0')}</span></div>
 {mark?<><div style={{...css,inset:0,display:'grid',gridTemplateColumns:'minmax(0,1fr)',gridTemplateRows:'minmax(0,1fr)',placeItems:'center',transform:'scale('+(1+1.6*Math.pow(1-clamp(t/.32),2)) +') rotate('+(-4+4*sc)+'deg)',opacity:fast}}><FileImage name={art} style={{width:'73%'}}/></div></>:pod?<>
 <div style={{...css,left:v?52:72,top:v?185:130,color:fg,fontFamily:'Display',fontSize:v?67:68,lineHeight:1}}>The standings</div>
 <div style={{...css,left:v?55:72,top:v?320:254,width:v?610:670}}>{s.podium.slice(0,3).map((p,i)=>{
 const rank=s.podium.findIndex(x=>x.score===p.score)+1;
 return <div key={p.id} style={{height:v?120:94,display:'flex',gap:20,alignItems:'center',borderBottom:'2px solid #fff0d250',color:fg,opacity:ease((t-i*.16)/.35),transform:'translateX('+(-80*(1-ease((t-i*.16)/.55)))+'px)'}}>
 <FileImage name={'place-'+rank} style={{width:v?72:60,height:'82%'}}/>{p.avatar&&<Img src={media('avatars/'+p.avatar+'.png')} style={{width:v?64:54,height:v?64:54,objectFit:'contain'}}/>}<span style={{flex:1,fontSize:p.name.length>14?24:(v?43:42),overflowWrap:'anywhere',lineHeight:1}}>{p.name}</span><span style={{color:C.gold,fontSize:34}}>{Number(p.score).toLocaleString('en-US')} pts</span></div>;})}</div>
 <FileImage name="crowned" style={{...css,left:v?229:788,top:v?754:154,width:v?277:396,height:v?295:396,transform:'translateY('+(Math.sin(t*3)*6)+'px)'}}/></>:brand?<>
 <div style={{...css,left:v?42:91,top:v?216:107,width:v?636:650,height:v?546:484,transform:'rotate('+(-4+4*sc)+'deg) scale('+(.85+.15*sc)+')',opacity:fast,display:'grid',gridTemplateColumns:'minmax(0,1fr)',gridTemplateRows:'minmax(0,1fr)',placeItems:'center'}}><FileImage name="brand" style={{width:'100%',height:'100%'}}/></div>
 <div style={{...css,left:v?55:775,top:v?794:253,width:v?612:431,color:fg,transform:'translateY('+(29*(1-fast))+'px)'}}>
 <div style={{fontFamily:'Display',fontSize:v?72:60,lineHeight:1.0,letterSpacing:-3}}>{kind==='logo'?'Pick a side.':title}</div>
 {kind!=='logo'&&<div style={{color:C.gold,fontSize:v?31:25,marginTop:19,lineHeight:1.3}}>{sub}</div>}</div></>:<>
 <div style={{...css,left:v?52:70,top:textTop,width:v?616:680,color:fg,opacity:fast,transform:'translateY('+(58*(1-fast))+'px)'}}>
 <div style={{fontFamily:'Display',fontSize:txtSize,lineHeight:1.02,letterSpacing:-2.8,overflowWrap:'anywhere'}}>{title}</div>
 <div style={{width:v?580:625,marginTop:26,fontSize:v?32:28,lineHeight:1.33,color:col}}>{sub}</div>
 {['take','socialResult'].includes(kind)&&<div style={{marginTop:26,width:'90%',height:18,background:C.pink,border:'3px solid '+C.ink,overflow:'hidden'}}><div style={{width:(100*s.featured.yes/s.featured.total*ease(t/.8))+'%',height:'100%',background:C.mint}}/></div>}</div>
 <div style={{...css,left:v?72:746,top:v?634:132,width:artWidth,height:artH,transform:'translateY('+(Math.sin(t*2.6)*5)+'px) rotate('+(-6+4*sc)+'deg) scale('+(.78+.22*sc)+')',opacity:fast,display:'grid',gridTemplateColumns:'minmax(0,1fr)',gridTemplateRows:'minmax(0,1fr)',placeItems:'center'}}><FileImage name={art} style={{width:'95%',height:'95%'}}/></div></>}
 <div style={{...css,left:v?52:70,right:v?52:70,bottom:v?128:42,borderTop:'2px solid '+fg,display:'flex',justifyContent:'space-between',paddingTop:10,fontSize:v?17:14,letterSpacing:2,color:fg}}><span>{footer}</span><span>{kind==='podium'?'FINAL RESULTS':'SPICY TAKES'===footer?'OPINION NIGHT':'SPICY TAKES'}</span></div>
 </div></AbsoluteFill>;
}
function Show({format,...game}) {
 const s=summarize(game); const {fps}=useVideoConfig();let start=0;
 return <AbsoluteFill><FontLoad/>{format.startsWith('Trailer')&&<Audio src={media('promo-loop.wav')} loop volume={f=>.20*Math.min(1,f/12,Math.max(0,(990-f)/30))}/>} {sets[format].map(([kind,sec],index)=>{
  const from=start,len=Math.round(sec*fps);start+=len;
  const cue=kind==='podium'||kind==='outro'?'fanfare':kind==='stamp'||kind==='minority'||kind==='socialResult'?'stamp-hit':kind==='choose'?'lock-in':kind==='mind'||kind==='predict'?'drumroll':kind==='recap'||kind==='logo'?'lock-in':null;
  return <Sequence key={index} from={from} durationInFrames={len}><Frame kind={kind} s={s} index={index} count={sets[format].length}/>{cue&&<Audio src={media(cue+'.wav')} volume={.62}/>}</Sequence>;
 })}</AbsoluteFill>;
}
function Root(){return <>{Object.entries(sets).map(([name,scenes])=>{
 const portrait=['Recap','Social','TrailerVertical'].includes(name); return <Composition key={name} id={name} component={Show}
 fps={30} width={portrait?720:1280} height={portrait?1280:720} durationInFrames={scenes.reduce((sum,[,s])=>sum+Math.round(s*30),0)} defaultProps={{format:name,...fixture}}/>;})}</>}
registerRoot(Root);
