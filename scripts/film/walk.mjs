// SOLAVITA walkthrough: an eye-level camera walks slowly through every room of each floor, one continuous take per floor.
// Route: the floor's named zones in a fixed order. The floor is sampled once from the app (walkable cells, things taller
// than the lens, the people), and the route is planned here (camplan.mjs): along the middle of corridors and doors,
// away from walls and faces, stopping where each room opens up, always looking into the room.
// People walking around are timed on the film clock; each walker's rhythm is shifted so that nobody crosses the lens.
//   node scripts/film/walk.mjs <outDir> [--floors b1,f4] [--plan-only [--from-dump]] [--preview] [--force] [--dump]
// Needs the film server (vite.film.config.mjs, :5181) and a headless Chrome with CDP on :9231.
import {connect,wait} from './cdp.mjs';
import {mkdir,writeFile,readFile,access} from 'node:fs/promises';
import path from 'node:path';
import {makeGrid,setPeople,snap,reach,pathTo,chooseStop,smoothPath,ringWith,bestYaw,lookArc,angDiff} from './camplan.mjs';

const FPS=30,EYE=1.58,FOV=56,SPEED=.72,ACC=.45,LOOK_SEC=4.6,START_HOLD=1.4,TURN=22;
/** Floors in film order: zones visited (ids that a floor lacks are skipped), and the floor's name on screen. */
export const ROUTES=[
 {id:'b1',  name:'TẦNG HẦM B1',start:['b1-lifts'],zones:['dock','prep','canteen']},
 {id:'f1',  name:'TẦNG 1',start:['lifts'],zones:['lobby','showcase','reception','lounge','coffee']},
 {id:'f2',  name:'TẦNG 2',start:['f2-lifts'],zones:['reception','lounge','treatment','couple','sound','gym']},
 {id:'f3',  name:'TẦNG 3',start:['lobby'],zones:['bar','restaurant','open-kitchen','back-kitchen','beverage','south','lounge','vip23','vip22']},
 {id:'f4',  name:'TẦNG 4 – 8',start:['hotel-lifts'],zones:['corridor','room-d','room-c','room-h','room-g','room-e']},
 {id:'f9',  name:'TẦNG 9 – 10',start:['hotel-lifts'],zones:['corridor','room-d','room-c','room-b','room-a']},
 {id:'f11', name:'TẦNG 11',start:['f11-lifts'],zones:['living','kitchen','dining','reading','bedroom']},
 {id:'f12', name:'TẦNG 12',start:['lift-lobby','f12-lifts'],zones:['lobby','entry','meet-42','meet-58']},
 {id:'roof',name:'SÂN THƯỢNG',start:['roof-lifts'],zones:['deck','garden','trees']},
];

const WORK_FLOORS=new Set(['b1','f3']);
const D2R=Math.PI/180,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const smooth=t=>t*t*(3-2*t);

/* ---------- the floor, sampled in the page ---------- */
const DATA_JS=`(()=>{const K=window.__kitchen,nav=K.nav,def=K.def,X=p=>K.expand(p[0],p[1]),C=.1;
 const W=Math.ceil(K.plan.room.width/C),H=Math.ceil(K.plan.room.depth/C);
 // the people's navigation walks under dining tables and booths (chairs hold them off); the lens must not
 const solid=K.plan.items.filter(i=>['dining_table_2','curved_booth'].includes(i.catalogKey)).map(i=>({x:i.x,y:i.y,w:i.w/2+.12,d:i.d/2+.12,a:i.rot*Math.PI/180}));
 const inSolid=(x,y)=>solid.some(o=>{const dx=x-o.x,dy=y-o.y,c=Math.cos(o.a),s=Math.sin(o.a);return Math.abs(dx*c+dy*s)<o.w&&Math.abs(-dx*s+dy*c)<o.d;});
 const free=[],tall=[];
 for(let j=0;j<H;j++){let f='',t='';for(let i=0;i<W;i++){const x=(i+.5)*C,y=(j+.5)*C;f+=nav.clearAt(x,y,.12)&&!inSolid(x,y)?'1':'0';t+=nav.cameraClear(x,y,1.45)?'0':'1';}free.push(f);tall.push(t);}
 return {W,H,free:free.join(''),tall:tall.join(''),zones:def.zones.map(z=>({id:z.id,name:z.name,point:X(z.point),view:z.view?X(z.view):null,rect:z.rect?[...X([z.rect[0],z.rect[1]]),...X([z.rect[2],z.rect[3]])]:null})),
  people:(window.__ambient||[]),chefs:(K.game.getState().chefs||[]).map(c=>c.position)};})()`;

/** Speed along a path: SPEED on the straight, slower where the way bends so the camera never has to turn faster than
 *  about TURN deg/s (someone rounding a corridor corner slows down too), from rest and back to rest at ACC.
 *  Returns [duration, s(t)]. */
function profileFor(A){
 const L=A.L,ds=.05,n=Math.max(2,Math.ceil(L/ds)+1),hd=new Float64Array(n);
 for(let i=0;i<n;i++){const s=Math.min(L,i*ds),q=A.at(Math.min(L,s+1.1)),o=A.at(Math.max(0,s-1.1));hd[i]=Math.atan2(q[1]-o[1],q[0]-o[0]);}
 for(let i=1;i<n;i++)hd[i]=hd[i-1]+angDiff(hd[i-1],hd[i]);
 const cap=new Float64Array(n),w=12;
 for(let i=0;i<n;i++){const a=Math.max(0,i-w),b=Math.min(n-1,i+w),k=Math.abs(hd[b]-hd[a])/Math.max(ds,(b-a)*ds);cap[i]=clamp(TURN*D2R/Math.max(k,1e-6),.24,SPEED);}
 const v=new Float64Array(n);
 for(let i=1;i<n;i++)v[i]=Math.min(cap[i],Math.sqrt(v[i-1]**2+2*ACC*ds));
 v[n-1]=0;for(let i=n-2;i>=0;i--)v[i]=Math.min(v[i],Math.sqrt(v[i+1]**2+2*ACC*ds));
 const t=new Float64Array(n);for(let i=1;i<n;i++)t[i]=t[i-1]+ds/Math.max((v[i]+v[i-1])/2,.04);
 const T=t[n-1];
 return [T,tt=>{if(tt<=0)return 0;if(tt>=T)return L;let lo=0,hi=n-1;while(hi-lo>1){const m=(lo+hi)>>1;if(t[m]<=tt)lo=m;else hi=m;}return Math.min(L,(lo+(tt-t[lo])/Math.max(1e-9,t[hi]-t[lo]))*ds);}];
}
function arc(pts){const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
 return {L:cum.at(-1),at:s=>{s=clamp(s,0,cum.at(-1));let lo=0,hi=cum.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(cum[m]<=s)lo=m;else hi=m;}const t=(s-cum[lo])/Math.max(1e-9,cum[hi]-cum[lo]);return [pts[lo][0]+(pts[hi][0]-pts[lo][0])*t,pts[lo][1]+(pts[hi][1]-pts[lo][1])*t];}};}

/** Walker position at film time t (same rules as AmbientPeople.tsx). */
function walkerAt(w,t){
 const L=[0];for(let i=1;i<w.loop.length;i++)L.push(L[i-1]+Math.hypot(w.loop[i][0]-w.loop[i-1][0],w.loop[i][1]-w.loop[i-1][1]));
 const stops=w.stops.map(i=>L[i]),total=L.at(-1),cycle=total/w.speed+stops.length*w.pause;
 let tt=((t+w.phase)%cycle+cycle)%cycle,d=0;
 for(let k=0;k<=stops.length;k++){const end=k<stops.length?stops[k]:total,leg=(end-d)/w.speed;if(tt<leg){d+=tt*w.speed;break;}tt-=leg;d=end;if(k<stops.length){if(tt<w.pause)break;tt-=w.pause;}}
 d=((d%total)+total)%total;let i=1;while(i<L.length-1&&L[i]<d)i++;const u=(d-L[i-1])/Math.max(1e-6,L[i]-L[i-1]),a=w.loop[i-1],b=w.loop[i];
 return [a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u];
}
const cycleOf=w=>{let L=0;for(let i=1;i<w.loop.length;i++)L+=Math.hypot(w.loop[i][0]-w.loop[i-1][0],w.loop[i][1]-w.loop[i-1][1]);return L/w.speed+w.stops.length*w.pause;};

/** Plans one floor: legs between rooms, per-frame camera poses, the walkers' timing and who must stay out of the film. */
function planFloor(route,data,log){
 const G=makeGrid(data);
 const people=data.people.map(p=>({...p}));
 // the playable staff are only on screen where they work (Chef.tsx hides them elsewhere while filming)
 const chefs=WORK_FLOORS.has(route.id)?data.chefs:[];
 const still=[...people.filter(p=>!p.walker).map(p=>({x:p.x,z:p.z,standing:!p.seated,key:p.key})),...chefs.map((c,i)=>({x:c[0],z:c[1],standing:true,key:'chef'+i}))];
 setPeople(G,still);
 const zones=Object.fromEntries(data.zones.map(z=>[z.id,z]));
 const startId=route.start.find(id=>zones[id]);if(!startId)throw new Error(route.id+': no start zone among '+Object.keys(zones));
 const z0=zones[startId],at0=snap(G,z0.view||z0.point,1,3)||snap(G,z0.view||z0.point,.6,3);
 if(!at0)throw new Error(route.id+': start not walkable');
 let here=at0;const legs=[],skipped=[];
 for(const id of route.zones){const z=zones[id];if(!z){skipped.push(id+':missing');continue;}
  // the stop must be in the room: if people or furniture keep the roomy way out, the way in is allowed closer to them
  // (whoever then stands too near the lens is left out of the film), and only failing that the room is seen from outside
  let leg=null,outside=null;
  for(const relax of [1,.8,.6]){const R=reach(G,here,relax),c=chooseStop(G,R,z.view||z.point,still,z.rect,z.view||z.point);if(!c)continue;
   if(!c.inZone){outside=outside||{R,c,relax};continue;}
   const raw=pathTo(G,R,c.k);raw[raw.length-1]=c.p;leg={id,name:z.name,path:smoothPath(G,raw),focus:z.point,rect:z.rect,yaw:c.yaw};if(relax<1)skipped.push(id+':tight');break;}
  if(!leg&&outside){const {R,c}=outside,raw=pathTo(G,R,c.k);raw[raw.length-1]=c.p;leg={id,name:z.name,path:smoothPath(G,raw),focus:z.point,rect:z.rect,yaw:c.yaw};skipped.push(id+':outside');}
  if(!leg){skipped.push(id+':nopath');continue;}
  legs.push(leg);here=leg.path.at(-1);}
 log(route.id,'legs',legs.map(l=>l.id).join(' → '),skipped.length?'notes '+skipped.join(' '):'');

 // poses. The whole floor is one take, planned ahead: the heading the walk wants frame by frame is smoothed with no lag
 // (a turn through a door starts before the door, like someone who knows the way), kept off near walls, then limited
 // to a calm turning speed.
 const dt=1/FPS,seq=[],clips=[];
 legs.forEach((leg,k)=>{
  const A=arc(leg.path),[T,sOf]=profileFor(A),first=seq.length;
  const end=A.at(A.L),rEnd=ringWith(G,end[0],end[1],still);
  // where the room is best seen from the stop, without turning round more than needed
  const base=leg.yaw;
  const hold=k===0?START_HOLD:0,nWalk=Math.round((hold+T)*FPS);
  for(let f=0;f<nWalk;f++){const t=f*dt-hold,s=t<0?0:sOf(t),p=A.at(s);
   const ahead=A.at(s+2.2),dirYaw=Math.hypot(ahead[0]-p[0],ahead[1]-p[1])>.3?Math.atan2(ahead[1]-p[1],ahead[0]-p[0]):(seq.length?seq.at(-1).want:base);
   const toEnd=A.L-s,w=smooth(clamp((2.6-toEnd)/2.4));
   seq.push({p,want:dirYaw+angDiff(dirYaw,base)*w,pitch:(-6-3*w)*D2R,walk:true});}
  // stop: a slow look across the part of the room that stays in view, then settle
  // (ending the look on the side the walk leaves by was tried: it settles on the wall beside the door more often)
  const [L,Rr]=lookArc(rEnd,base,60),aL=Math.min(L,38)*.8*D2R,aR=Math.min(Rr,38)*.8*D2R,nLook=Math.round(LOOK_SEC*FPS);
  for(let f=0;f<nLook;f++){const u=f/(nLook-1);const sw=u<.45?aL*Math.sin(Math.PI*u/.45*.5)**2:u<.9?aL+(-aR-aL)*smooth((u-.45)/.45):-aR*(1-smooth((u-.9)/.1)*.4);
   seq.push({p:end,want:base+sw,pitch:-9*D2R,walk:false});}
  clips.push({room:leg.id,name:leg.name,from:first,to:seq.length});
 });
 const n=seq.length,yaw=new Float64Array(n);
 yaw[0]=seq[0].want;for(let i=1;i<n;i++)yaw[i]=yaw[i-1]+angDiff(yaw[i-1],seq[i].want);
 const gauss=(v,sig)=>{const r=Math.ceil(sig*3),k=[];for(let j=-r;j<=r;j++)k.push(Math.exp(-j*j/(2*sig*sig)));const o=new Float64Array(v.length);
  for(let i=0;i<v.length;i++){let a=0,wsum=0;for(let j=-r;j<=r;j++){const q=Math.min(v.length-1,Math.max(0,i+j));a+=v[q]*k[j+r];wsum+=k[j+r];}o[i]=a/wsum;}return o;};
 let y=gauss(yaw,16);
 // keep the lens off walls met on the way: where the smoothed heading would stare at one, lean it to the open side
 const rings=seq.map((q,i)=>q.walk&&i%2===0?ringWith(G,q.p[0],q.p[1],still):null);
 for(let it=0;it<3;it++){const corr=new Float64Array(n);let last=0;
  for(let i=0;i<n;i++){if(rings[i]){const b=bestYaw(rings[i],y[i],55);last=angDiff(y[i],b);}corr[i]=seq[i].walk?last:0;}
  const cs=gauss(corr,22);for(let i=0;i<n;i++)y[i]+=cs[i];}
 // calm turning: 32 deg/s, eased in and out (rate limited both ways, then smoothed once more). Where the lens would sit
 // on a wall close by (the turn out of a door into a narrow corridor), it may turn up to 56 deg/s to get past the wall.
 const ringAt=[];for(let i=0;i<n;i+=2)ringAt[i>>1]=rings[i]||(i>1&&seq[i].p===seq[i-2].p?ringAt[(i>>1)-1]:ringWith(G,seq[i].p[0],seq[i].p[1],still));
 const shut=(i,a)=>{const r=ringAt[i>>1],c=Math.round(a/D2R/5);let b=0;for(let k=-8;k<=8;k++)if(r[((c+k)%72+72)%72]<1.3)b++;return b/17;};
 const y0=Float64Array.from(y);let fast=new Float64Array(n);
 for(let it=0;it<3;it++){const yl=Float64Array.from(y0),m=i=>(32+24*fast[i])*D2R*dt;
  for(let i=1;i<n;i++)yl[i]=yl[i-1]+clamp(yl[i]-yl[i-1],-m(i),m(i));for(let i=n-2;i>=0;i--)yl[i]=yl[i+1]+clamp(yl[i]-yl[i+1],-m(i),m(i));
  const f=new Float64Array(n);for(let i=0;i<n;i++)f[i]=Math.max(fast[i],smooth(clamp((shut(i,yl[i])-.3)/.35)));
  fast=gauss(f,8);y=yl;}
 y=gauss(y,6);
 const pt=gauss(Float64Array.from(seq,q=>q.pitch),20);
 const pose=(p,yw,pc)=>{const c=Math.cos(pc);return {p:[p[0],EYE,p[1]],t:[p[0]+Math.cos(yw)*c*3,EYE+Math.sin(pc)*3,p[1]+Math.sin(yw)*c*3],fov:FOV};};
 for(const c of clips){c.poses=[];for(let i=c.from;i<c.to;i++)c.poses.push(pose(seq[i].p,y[i],pt[i]));delete c.from;delete c.to;}

 // the people against the lens, frame by frame (film time restarts at 0 for each floor)
 const cams=[];let fi=0;for(const c of clips)for(const p of c.poses){cams.push({t:fi/FPS,x:p.p[0],z:p.p[2],yaw:Math.atan2(p.t[2]-p.p[2],p.t[0]-p.p[0])});fi++;}
 const hide=[],phase={};
 const clash=(x,z,standing)=>{let worst=0;for(let i=0;i<cams.length;i+=2){const c=cams[i],d=Math.hypot(x-c.x,z-c.z);
   const face=Math.abs(angDiff(c.yaw,Math.atan2(z-c.z,x-c.x)))<44*D2R;
   const lim=standing?(face?1.45:.85):(face?.95:.55);if(d<lim)worst=Math.max(worst,lim-d);}return worst;};
 for(const p of still){if(p.key.startsWith('chef'))continue;if(clash(p.x,p.z,p.standing)>0)hide.push(p.key);}
 for(const w of people.filter(p=>p.walker)){
  const cyc=cycleOf(w);let best=null;
  for(let off=0;off<cyc;off+=1.5){let min=99,inview=0;
   for(let i=0;i<cams.length;i+=3){const c=cams[i],q=walkerAt(w,c.t+off),d=Math.hypot(q[0]-c.x,q[1]-c.z);
    // in frame (16:9 at 56 deg is about 88 deg across) keep 2.2 m off, at the edge 1.4 m, out of view just do not collide
    const ang=Math.abs(angDiff(c.yaw,Math.atan2(q[1]-c.z,q[0]-c.x))),face=ang<44*D2R,eff=face?d-1.6:ang<68*D2R?d-.8:d;
    if(eff<min)min=eff;if(face&&d>3&&d<9)inview++;}
   const s=Math.min(min,1.8)*10+Math.min(inview,120)*.02;if(!best||s>best.s)best={s,off,min};}
  if(best&&best.min>=.6)phase[w.key]=+best.off.toFixed(2);else hide.push(w.key);
 }
 log(route.id,'hidden',hide.length?hide.join(' '):'none','walker offsets',JSON.stringify(phase));
 return {clips,hide,phase,notes:skipped};
}

/* ---------- recording ---------- */
const args=process.argv.slice(2),out=path.resolve(args[0]||'walk-out');
const opt=k=>args.includes(k),val=k=>args.includes(k)?args[args.indexOf(k)+1]:null;
const pick=(val('--floors')||'').split(',').filter(Boolean);
const BASE='http://127.0.0.1:5181/';
const exists=p=>access(p).then(()=>true,()=>false);
const log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a);
const hideUI=`(()=>{const cv=document.querySelector('canvas');if(!cv)return;const keep=new Set();for(let e=cv;e;e=e.parentElement)keep.add(e);for(const e of document.body.querySelectorAll('*')){if(keep.has(e)||e===cv)continue;if(e.parentElement&&keep.has(e.parentElement)){e.style.setProperty('display','none','important');e.style.setProperty('visibility','hidden','important');}}document.body.style.cursor='none';if(!document.getElementById('film-css')){const st=document.createElement('style');st.id='film-css';st.textContent='.aim-hint{display:none!important}';document.head.appendChild(st);}})()`;
const nextFrame=`new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))`;

// --plan-only --from-dump plans again from the floors sampled by an earlier --dump, without the page (and without
// touching the browser, which may be busy with a render)
const offline=opt('--plan-only')&&opt('--from-dump');
const c=offline?null:await connect();
if(c){await c.size(1920,1080);
await c.go(BASE);
await c.ev(`(()=>{for(const id of ['b1','f1','f2','f3','f4','f5','f6','f7','f8','f9','f10','f11','f12','roof'])localStorage.setItem(id==='f3'?'solavita.theme':'solavita.theme.'+id,'indochine');localStorage.setItem('solavita.lighting','day');})()`);}
async function open(page,attempt=0){
 log('open',page);await c.size(1920,1080);await c.go(BASE+'?floor='+page);
 const ready=async()=>{try{return await c.ev(`!!(window.__kitchen&&window.__kitchen.def)&&!document.querySelector('.loading')&&!!window.__ambient`);}catch{return false;}};
 for(let i=0;i<300&&!(await ready());i++)await wait(1000);
 await wait(6000);
 if(!(await ready())){if(attempt<2)return open(page,attempt+1);throw new Error('page not ready '+page);}
 const f=await c.ev('__kitchen.floor+" "+__kitchen.theme');log('floor ready',f);if(!f.startsWith(page))throw new Error('wrong floor '+f);
}

const routes=ROUTES.filter(r=>!pick.length||pick.includes(r.id));
await mkdir(out,{recursive:true});
for(const r of routes){
 if(!offline)await open(r.id);
 const planFile=path.join(out,`plan-${r.id}.json`);
 let floor;
 if(!opt('--force')&&await exists(planFile))floor=JSON.parse(await readFile(planFile,'utf-8'));
 else{
  const data=offline?JSON.parse(await readFile(path.join(out,`grid-${r.id}.json`),'utf-8')):await c.ev(DATA_JS);
  if(opt('--dump'))await writeFile(path.join(out,`grid-${r.id}.json`),JSON.stringify(data));
  const t0=Date.now(),pl=planFloor(r,data,log);
  floor={id:r.id,name:r.name,hide:pl.hide,phase:pl.phase,notes:pl.notes,clips:pl.clips.map((k,i)=>({id:`${r.id}-${String(i+1).padStart(2,'0')}-${k.room}`,room:k.room,name:k.name,poses:k.poses.map(p=>({p:p.p.map(v=>+v.toFixed(4)),t:p.t.map(v=>+v.toFixed(4)),fov:p.fov}))}))};
  await writeFile(planFile,JSON.stringify(floor));
  log(r.id,floor.clips.length,'rooms',(floor.clips.reduce((a,k)=>a+k.poses.length,0)/FPS).toFixed(1)+'s','planned in',((Date.now()-t0)/1000).toFixed(1)+'s');
 }
 if(opt('--plan-only'))continue;
 await c.ev(`__kitchen.game.getState().setCamera('first');window.__filmHide=${JSON.stringify(floor.hide||[])};window.__filmPhase=${JSON.stringify(floor.phase||{})};`);await wait(1800);
 let clock=0;
 for(const k of floor.clips){
  const dir=path.join(out,opt('--preview')?'preview':'frames',k.id);await mkdir(dir,{recursive:true});
  const step=+(val('--step')||0),n=k.poses.length,list=opt('--preview')?(step?[...Array(n).keys()].filter(i=>i%step===0):[0,Math.floor(n/3),Math.floor(2*n/3),n-1]):[...Array(n).keys()];
  const missing=[];for(const i of list)if(!(await exists(path.join(dir,String(i+1).padStart(5,'0')+'.jpg'))))missing.push(i);
  if(!missing.length){log('skip',k.id);clock+=n;continue;}
  log('clip',k.id,missing.length,'frames');const t0=Date.now();
  for(const i of missing){
   // people move on the film clock: one frame = 1/FPS s, whatever the render speed
   await c.ev(`window.__filmTime=${((clock+i)/FPS).toFixed(4)};window.__camPose=${JSON.stringify(k.poses[i])};${nextFrame}`);
   if(i===missing[0])await wait(900);
   await c.ev(hideUI);
   await writeFile(path.join(dir,String(i+1).padStart(5,'0')+'.jpg'),await c.shot(92));
   if((i+1)%300===0)log(' ',k.id,i+1,'/',n,((Date.now()-t0)/(missing.indexOf(i)+1)).toFixed(0),'ms/frame');
  }
  clock+=n;
 }
 if(c.errors.length)log('page errors',c.errors.splice(0).slice(0,3));
}
// Timeline for compose.py: opening tower shot, every planned floor (rooms back to back, a dissolve between floors), end title.
const PURPOSE={b1:'NHẬN HÀNG · BẾP SƠ CHẾ · KHU NHÂN VIÊN',f1:'SẢNH CHÍNH · LỄ TÂN · COFFEE',f2:'SPA · GYM · SOUND HEALING',f3:'NHÀ HÀNG · BẾP MỞ',
 f4:'KHÁCH SẠN · 5 PHÒNG C D E G H · TẦNG 4 ĐẾN 8 CÙNG BỐ CỤC',f9:'KHÁCH SẠN · 4 PHÒNG A B C D · TẦNG 9 VÀ 10',f11:'PENTHOUSE · SÂN VƯỜN',f12:'PHÒNG HỌP · HỘI NGHỊ',roof:'VƯỜN MÁI · SÀN GỖ NÂNG'};
const ELEV={b1:-3.6,f1:0,f2:3.6,f3:7.2,f4:10.8,f5:14.4,f6:18,f7:21.6,f8:25.2,f9:28.8,f10:32.4,f11:36,f12:39.6,roof:43.2};
const tl=[{id:'open',frames:126,xfade:0,label:null,title:'open'}];
for(const r of ROUTES){const f=path.join(out,`plan-${r.id}.json`);if(!(await exists(f)))continue;const fl=JSON.parse(await readFile(f,'utf-8'));
 fl.clips.forEach((k,i)=>tl.push({id:k.id,frames:k.poses.length,xfade:i===0?1.2:0,progress:'floor',floor:r.id,
  label:{act:null,n:i+1,text:`${r.name} · ${k.name.toUpperCase()}`},...(i===0?{title:{big:r.name,sub:'SOLAVITA · WALKTHROUGH',line2:PURPOSE[r.id]||''}}:{})}));}
tl.push({id:'close',frames:138,xfade:1.2,label:null,title:'end'});
await writeFile(path.join(out,'timeline.json'),JSON.stringify({fps:FPS,width:1920,height:1080,bpm:72,elev:ELEV,clips:tl},null,1));
log('timeline',tl.length,'clips',(tl.reduce((a,k)=>a+k.frames/FPS-k.xfade,0)/60).toFixed(1),'min');
log('done');c?.close();
