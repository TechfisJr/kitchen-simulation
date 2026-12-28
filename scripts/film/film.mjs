// Records the SOLAVITA building film frame by frame through a headless Chrome (CDP on :9231)
// against the film server (vite.film.config.mjs on :5181).
//   node scripts/film/film.mjs <outDir> [--preview] [--only id,id] [--force]
// Frames: <outDir>/frames/<clip>/00001.jpg · timeline: <outDir>/timeline.json (read by compose.py).
import {connect,wait} from './cdp.mjs';
import {buildClips,STOREYS,ELEV,FPS,TOUR} from './shots.mjs';
import {mkdir,writeFile,access} from 'node:fs/promises';
import path from 'node:path';

const args=process.argv.slice(2),out=path.resolve(args[0]||'film-out');
const preview=args.includes('--preview'),force=args.includes('--force');
const only=(args[args.indexOf('--only')+1]||'').split(',').filter(x=>args.includes('--only')&&x);
const BASE='http://127.0.0.1:5181/';
const exists=p=>access(p).then(()=>true,()=>false);
const log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a);

const c=await connect();await c.size(1920,1080);
// Same theme on every floor: Warm Indochine (stored in this Chrome profile only).
await c.go(BASE);
await c.ev(`(()=>{for(const id of ${JSON.stringify(STOREYS)}){localStorage.setItem(id==='f3'?'solavita.theme':'solavita.theme.'+id,'indochine');}localStorage.setItem('solavita.lighting','day');})()`);

const hideUI=`(()=>{const cv=document.querySelector('canvas');if(!cv)return;const keep=new Set();for(let e=cv;e;e=e.parentElement)keep.add(e);for(const e of document.body.querySelectorAll('*')){if(keep.has(e)||e===cv)continue;if(e.parentElement&&keep.has(e.parentElement)&&e.style.display!=='none')e.style.setProperty('display','none','important');}document.body.style.cursor='none';if(!document.getElementById('film-css')){const s=document.createElement('style');s.id='film-css';s.textContent='.storey-tag,.building-view canvas~div{visibility:hidden!important}.building-view{background:radial-gradient(120% 90% at 50% 38%,rgb(90,82,70) 0%,rgb(58,52,44) 48%,rgb(29,26,22) 100%)!important}';document.head.append(s);}})()`;
// Characters: hidden everywhere but the restaurant kitchen (they stand idle at their start points).
const hideCrew=`(()=>{const sc=__kitchen.scene;if(!window.__crew){window.__crew=[];sc.traverse(o=>{if(o.isSkinnedMesh)window.__crew.push(o);});}for(const o of window.__crew)o.visible=false;return window.__crew.length;})()`;
const nextFrame=`new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))`;

async function open(page,attempt=0){
 const url=page==='building'?BASE+'?view=building':BASE+'?floor='+page;
 log('open',url);await c.size(1920,1080);await c.go(url);
 const probe=page==='building'?`!!window.__building&&!document.querySelector('.loading')`:`!!window.__kitchen&&!document.querySelector('.loading')`;
 const ready=async()=>{try{return await c.ev(probe);}catch{return false;}};
 for(let i=0;i<300&&!(await ready());i++)await wait(1000);
 await wait(page==='building'?7000:6000);
 if(!(await ready())){if(attempt<2)return open(page,attempt+1);throw new Error('page not ready '+page);}
 if(page!=='building'){const f=await c.ev('__kitchen.floor+" "+__kitchen.theme');log('floor ready',f);if(!f.startsWith(page))throw new Error('wrong floor '+f);}
}
let elev={...ELEV};
async function readElevations(){
 // Storey cards list the floors top to bottom with their level, e.g. "+7.20 m".
 const levels=await c.ev(`[...document.querySelectorAll('.storey-card .storey-main em')].map(e=>e.textContent)`);
 if(levels?.length===STOREYS.length){const ids=[...STOREYS].reverse();levels.forEach((t,i)=>{const v=parseFloat(t.replace('−','-').replace('±',''));if(!isNaN(v))elev[ids[i]]=v;});}
 log('elevations',JSON.stringify(elev));
}

const clips=buildClips(elev);
const todo=clips.filter(k=>!only.length||only.includes(k.id));
const pages=[...new Set(todo.map(k=>k.page))];
let current=null,split=null;
for(const page of pages){
 for(const clip of todo.filter(k=>k.page===page)){
  const dir=path.join(out,preview?'preview':'frames',clip.id);await mkdir(dir,{recursive:true});
  const list=preview?[0,Math.floor(clip.frames/2),clip.frames-1]:[...Array(clip.frames).keys()];
  const missing=[];for(const i of list){if(force||!(await exists(path.join(dir,String(i+1).padStart(5,'0')+'.jpg'))))missing.push(i);}
  if(!missing.length){log('skip',clip.id);continue;}
  if(current!==page){await open(page);current=page;split=null;if(page==='building'){await readElevations();}}
  // Choreography uses the measured levels.
  const k=buildClips(elev).find(x=>x.id===clip.id);
  if(page==='building'){
   await c.ev(`window.__filmS=null;window.__filmStorey=(i,id,e)=>{const s=window.__filmS&&window.__filmS[i];return s?{y:e+s.dy,visible:s.v}:{y:e,visible:true};}`);
   if(split!==k.split){await c.ev(`__building.setState({split:${k.split},picked:null,hover:null,hidden:[]})`);split=k.split;await wait(2500);}
  }else{
   await c.ev(`__kitchen.game.getState().setCamera(${JSON.stringify(k.kind==='interior'?'first':'isometric')})`);await wait(1800);
   const tour=TOUR.find(t=>t.id===page);if(!tour?.keepCrew)log('crew hidden',await c.ev(`window.__crew=null;${hideCrew}`));
  }
  await c.ev(hideUI);
  log('clip',k.id,missing.length,'frames');const t0=Date.now();
  for(const i of missing){
   const u=k.frames>1?i/(k.frames-1):0,f=k.frame(u);
   const pose=JSON.stringify({p:f.pose.p.map(v=>+v.toFixed(4)),t:f.pose.t.map(v=>+v.toFixed(4)),fov:+f.pose.fov.toFixed(3)});
   if(page==='building')await c.ev(`window.__filmS=${JSON.stringify(f.storeys.map(s=>({dy:+s.dy.toFixed(4),v:s.v})))};window.__bldPose=${pose};window.__bldInvalidate&&window.__bldInvalidate();${nextFrame}.then(()=>{window.__bldInvalidate&&window.__bldInvalidate();return ${nextFrame};})`);
   else{const tour=TOUR.find(t=>t.id===page);await c.ev(`${tour?.keepCrew?'':hideCrew+';'}window.__camPose=${pose};${nextFrame}`);}
   if(i===missing[0]){await wait(page==='building'?600:900);}
   await c.ev(hideUI);
   await writeFile(path.join(dir,String(i+1).padStart(5,'0')+'.jpg'),await c.shot(93));
   if((i+1)%60===0)log(' ',k.id,i+1,'/',k.frames,((Date.now()-t0)/(missing.indexOf(i)+1)).toFixed(0),'ms/frame');
  }
  if(c.errors.length){log('page errors',c.errors.splice(0).slice(0,3));}
 }
}
const all=buildClips(elev);
await writeFile(path.join(out,'timeline.json'),JSON.stringify({fps:FPS,width:1920,height:1080,elev,clips:all.map(({frame,...k})=>k)},null,1));
log('done');c.close();
