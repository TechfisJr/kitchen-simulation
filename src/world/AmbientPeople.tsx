import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import {useGLTF} from '@react-three/drei';
import * as T from 'three';
import {plan,expand,VERSION,type PlanItem} from '../data/layout';
import {FLOOR} from '../data/building';
import {useContent} from '../content/store';
import {transform} from '../interaction/engine';
import * as nav from '../game/navigation';
import {useShift} from '../service/sim';
import {CAST,GUESTS,castUrl,hash,rigCast,setFar,disposeRig,filmTime,type CastId,type Rigged} from './vnCast';
import {usePeople} from './peopleToggle';

/* =====================================================================
 * People who live on each floor when no shift is being simulated: guests in the
 * chairs and sofas, staff behind desks and bars, a few people walking between
 * rooms, a runner on a treadmill. Chosen deterministically from the furniture
 * of the plan (same people in the same places every visit), so it works for
 * every floor without per-floor scripting.
 * ===================================================================== */

type P2=[number,number];
/** phase: seconds a walker is ahead on its round (from its key, so every visit and every film frame agree). */
interface Actor{key:string;cast:CastId;x:number;z:number;y:number;yaw:number;clip:string;loop?:P2[];stops?:number[];phase?:number}

/** Seat types: share of seats taken, clip, people per seat, and seat height above a dining chair (bar stools). */
const SEATS:Record<string,{share:number;clip:'sit'|'sit_table'|'sit_relaxed';n?:number;lift?:number}>={
 dining_chair:{share:.5,clip:'sit_table'},office_chair:{share:.6,clip:'sit_table'},bar_stool:{share:.5,clip:'sit_table',lift:.27},
 armchair:{share:.6,clip:'sit_relaxed'},sofa_lounge:{share:.7,clip:'sit_relaxed',n:2},sofa_banquette:{share:.6,clip:'sit_table',n:2},
};
/** Furniture sat on from its long side (bed edge, lounger, gym bench), or stood beside (therapist at a massage bed).
 * No riders on exercise bikes: a chair pose on a saddle reads as someone perched with legs stuck out. */
const SIDE:Record<string,{share:number;clip:string;lift:number;inset:number;stand?:CastId}>={
 bed:{share:.55,clip:'sit',lift:.06,inset:.2},sun_lounger:{share:.95,clip:'sit',lift:-.08,inset:.12},
 massage_bed:{share:.7,clip:'idle',lift:0,inset:-.38,stand:'quan-ly-nu'},
 gym_bench:{share:.5,clip:'sit',lift:-.05,inset:0},
};
const TABLES=new Set(['dining_table_2','meeting_table','round_decor_table','lounge_table','writing_desk','office_desk','coffee_counter','coffee_bar','side_table']);
const DESKS=new Set(['reception_desk','coffee_bar','coffee_counter']);
const STAFF:Record<string,CastId[]>={b1:['chef-nam','chef-nu','phuc-vu-nam'],f3:['phuc-vu-nam','quan-ly-nu']};
const SHARE_SCALE:Record<string,number>={b1:.6,f12:1.1,roof:1};

/** World pose of a plan item or loose chair (the interaction engine knows moved furniture). */
function pose(it:PlanItem){const t=transform(it.id);if(t.position[0]||t.position[2])return {x:t.position[0],z:t.position[2],yaw:t.yaw};return {x:it.x,z:it.y,yaw:-it.rot*Math.PI/180};}
function yawTo(x:number,z:number,tx:number,tz:number){return Math.atan2(tx-x,tz-z);}

function cast(floor:string,f:PlanItem[]):Actor[]{
 const out:Actor[]=[],used:P2[]=[];
 const guests=floor==='b1'?STAFF.b1:floor==='f12'?['quan-ly-nam','quan-ly-nu','khach-nu-4','quan-ly-nam','khach-nu-2','khach-nam-1'] as CastId[]:floor==='f2'?['khach-nu-5','khach-nu-1','khach-nam-1','khach-nu-3','khach-nam-2'] as CastId[]:GUESTS;
 const tables=f.filter(i=>TABLES.has(i.catalogKey)).map(pose);
 // Neighbours within a few metres never share a cast member (no twins on one sofa).
 let n=0;const pick=(id:string,pool:CastId[],x=NaN,z=NaN)=>{const base=hash(id)+n++;for(let k=0;k<pool.length;k++){const c=pool[(base+k)%pool.length];if(!out.some(a=>a.cast===c&&Math.hypot(a.x-x,a.z-z)<2.6))return c;}return pool[base%pool.length];};
 // Seats.
 for(const it of f){
  const s=SEATS[it.catalogKey];if(!s)continue;
  const share=Math.min(.95,s.share*(SHARE_SCALE[floor]??1));
  if((hash(it.id)%1000)/1000>=share)continue;
  // Sofas and armchairs: sit on the cushion, in front of the back cushions, not at the middle of the whole depth.
  const fwd=s.clip==='sit_relaxed'||s.n?Math.min(.14,Math.max(0,it.d*.5-.36)):0,t=pose(it),px=t.x+Math.sin(t.yaw)*fwd,pz=t.z+Math.cos(t.yaw)*fwd;
  const places=s.n?[-1,1].map(k=>{const off=it.w*.24*k;return [px+Math.cos(t.yaw)*off,pz-Math.sin(t.yaw)*off] as P2;}):[[px,pz] as P2];
  for(const [x,z] of places){
   let yaw=t.yaw,clip:string=s.clip;
   const near=tables.map(tb=>({tb,d:Math.hypot(tb.x-x,tb.z-z)})).filter(o=>o.d<1.25).sort((a,b)=>a.d-b.d)[0];
   if(near&&s.clip!=='sit_relaxed')yaw=yawTo(x,z,near.tb.x,near.tb.z);
   else if(!near&&clip==='sit_table')clip='sit';
   out.push({key:it.id+':'+x.toFixed(2),cast:pick(it.id,guests,x,z),x,z,y:s.lift||0,yaw,clip});used.push([x,z]);
  }
 }
 // Beds, loungers, gym machines, massage beds.
 for(const it of f){
  const s=SIDE[it.catalogKey];if(!s||(hash(it.id+'side')%1000)/1000>=s.share)continue;
  const t=pose(it),first=hash(it.id)%2?1:-1;
  // outward along the item's local x; the feet (or the therapist) need free floor on that side, else try the other side
  const k=[first,-first].find(k=>nav.clearAt(t.x+Math.cos(t.yaw)*k*(it.w/2+.28),t.z-Math.sin(t.yaw)*k*(it.w/2+.28),.12));if(!k)continue;
  const ox=Math.cos(t.yaw)*k,oz=-Math.sin(t.yaw)*k;
  const off=s.inset<0?it.w/2-s.inset:Math.max(0,it.w/2-s.inset),x=t.x+ox*off,z=t.z+oz*off;
  const yaw=s.stand?Math.atan2(-ox,-oz):Math.atan2(ox,oz);
  out.push({key:it.id+':side',cast:s.stand||pick(it.id,guests,x,z),x,z,y:s.lift,yaw,clip:s.clip});used.push([x,z]);
 }
 // A hotel room holds its guests, not a waiting room's worth: at most two people per room (nearest zone).
 if(/^f([4-9]|10)$/.test(floor)){
  const zs=VERSION.zones.map(z=>({id:z.id,p:expand(...z.point)})),count:Record<string,number>={};
  const kept=out.filter(a=>{const z=zs.reduce((b,q)=>Math.hypot(q.p[0]-a.x,q.p[1]-a.z)<Math.hypot(b.p[0]-a.x,b.p[1]-a.z)?q:b);count[z.id]=(count[z.id]||0)+1;return count[z.id]<=2;});
  out.length=0;out.push(...kept);
 }
 // Staff behind reception desks and bars: the side of the desk that is free floor and faces away from the room centre.
 const cx=plan.room.width/2,cz=plan.room.depth/2;
 // Only counters someone works at: tall larders and the short end piece of a bar get nobody.
 for(const it of f.filter(i=>DESKS.has(i.catalogKey)&&i.style!=='tall'&&i.style!=='leg')){
  const t=pose(it),a=t.yaw,fx=Math.sin(a),fz=Math.cos(a);
  const sides=[1,-1].map(k=>{const d=it.d/2+.42;return {x:t.x+fx*d*k,z:t.z+fz*d*k};}).filter(p=>nav.clearAt(p.x,p.z,.18));
  if(!sides.length)continue;
  sides.sort((p,q)=>Math.hypot(q.x-cx,q.z-cz)-Math.hypot(p.x-cx,p.z-cz));
  const p=sides[0];if(used.some(u=>Math.hypot(u[0]-p.x,u[1]-p.z)<.8))continue;
  const staff:CastId=it.catalogKey==='reception_desk'?(floor==='f12'?'quan-ly-nam':'quan-ly-nu'):'phuc-vu-nam';
  out.push({key:it.id+':staff',cast:staff,x:p.x,z:p.z,y:0,yaw:yawTo(p.x,p.z,t.x,t.z),clip:'idle'});used.push([p.x,p.z]);
 }
 // Treadmills: a runner on the belt.
 for(const it of f.filter(i=>i.catalogKey==='treadmill').slice(0,1)){
  const t=pose(it);out.push({key:it.id+':run',cast:'khach-nu-5',x:t.x,z:t.z,y:.2,yaw:t.yaw+Math.PI,clip:'walk'});
 }
 // Small groups talking in the open areas, then people walking between the rooms of the floor.
 // The talkers go first: every walker's round keeps clear of everybody standing or sitting.
 const zones=VERSION.zones.map(z=>expand(...z.point)).filter(p=>nav.clearAt(p[0],p[1],.3));
 const talkers=floor==='roof'||floor==='f1'||floor==='f12'?2:floor==='f2'||floor==='f11'?1:0;
 for(let g=0;g<talkers;g++){
  const c=zones[(hash(floor+'talk'+g))%zones.length];if(!c)break;
  const a=(hash(floor+'a'+g)%628)/100,dx=Math.sin(a)*.55,dz=Math.cos(a)*.55;
  const p1:P2=[c[0]+dx,c[1]+dz],p2:P2=[c[0]-dx,c[1]-dz];
  if(![p1,p2].every(p=>nav.clearAt(p[0],p[1],.25)&&!used.some(u=>Math.hypot(u[0]-p[0],u[1]-p[1])<.8)))continue;
  out.push({key:'talk'+g+'a',cast:GUESTS[(hash(floor+g)+1)%GUESTS.length],x:p1[0],z:p1[1],y:0,yaw:yawTo(...p1,...p2),clip:'talk'});
  out.push({key:'talk'+g+'b',cast:GUESTS[(hash(floor+g)+4)%GUESTS.length],x:p2[0],z:p2[1],y:0,yaw:yawTo(...p2,...p1),clip:'listen'});
  used.push(p1,p2);
 }
 const walkers=floor==='b1'?2:floor==='roof'?1:/^f([4-9]|10)$/.test(floor)?1:2;
 // Room points taken by someone move to the nearest free floor close by.
 const free=(p:P2)=>{for(const r of [0,.4,.8,1.2])for(let k=0;k<(r?8:1);k++){const q:P2=[p[0]+Math.sin(k*.785)*r,p[1]+Math.cos(k*.785)*r];if(nav.clearAt(q[0],q[1],.3)&&!used.some(u=>Math.hypot(u[0]-q[0],u[1]-q[1])<.6))return q;}return null;};
 const goals=zones.map(free).filter((p):p is P2=>!!p);
 const rounds:{loop:P2[];phase:number;cycle:number}[]=[];
 for(let w=0;w<walkers&&goals.length>1;w++){
  // A round through up to four rooms; when someone sits in the way of a leg, try other rooms before giving up.
  let raw:P2[]=[],stops:number[]=[];
  for(let attempt=0;attempt<8&&!raw.length;attempt++){
   const order=goals.map((p,i)=>({p,k:hash(floor+w+':'+attempt+':'+i)})).sort((a,b)=>a.k-b.k).slice(0,attempt<4?4:3).map(o=>o.p);
   // findPath returns the way points after its start: chain the legs from the previous end, pausing at every room.
   const pts:P2[]=[order[0]],st:number[]=[];let ok=true;
   for(let i=0;i<order.length&&ok;i++){const path=nav.findPath(pts[pts.length-1],order[(i+1)%order.length],used);if(!path.length)ok=false;else{pts.push(...path);st.push(pts.length-1);}}
   if(ok&&pts.length>=4){raw=pts;stops=st;}
  }
  if(!raw.length)continue;
  const {pts:loop,stops:at}=roundCorners(raw,stops);
  const key='walker'+w;let phase=(hash(key)%997)/97*11;
  // Two people on the same round walk half a round apart, so they never meet (nor stand in each other at a stop).
  const same=rounds.find(o=>o.loop.length===loop.length&&o.loop.every((q,i)=>Math.hypot(q[0]-loop[i][0],q[1]-loop[i][1])<1e-6));
  let len=0;for(let i=1;i<loop.length;i++)len+=Math.hypot(loop[i][0]-loop[i-1][0],loop[i][1]-loop[i-1][1]);
  const cycle=len/WALK_SPEED+at.length*PAUSE;if(same)phase=same.phase+same.cycle/2;rounds.push({loop,phase,cycle});
  out.push({key,cast:floor==='b1'?STAFF.b1[w%3]:GUESTS[(hash(floor)+w*3)%GUESTS.length],x:loop[0][0],z:loop[0][1],y:0,yaw:0,clip:'walk',loop,stops:at,phase});
 }
 return out.slice(0,48);
}

/** Round the corners of a walking loop so people curve round furniture instead of pivoting on the spot.
 * Stops stay sharp (the walker turns while standing there); a curve that would brush an obstacle is tightened, else dropped. */
function roundCorners(pts:P2[],stops:number[]):{pts:P2[];stops:number[]}{
 const out:P2[]=[],at:number[]=[],stop=new Set(stops);
 for(let i=0;i<pts.length;i++){
  const p=pts[i];
  if(i===0||i===pts.length-1||stop.has(i)){out.push(p);if(stop.has(i))at.push(out.length-1);continue;}
  const a=pts[i-1],b=pts[i+1],l1=Math.hypot(p[0]-a[0],p[1]-a[1]),l2=Math.hypot(b[0]-p[0],b[1]-p[1]);
  if(l1<1e-3||l2<1e-3){out.push(p);continue;}
  const u1=[(p[0]-a[0])/l1,(p[1]-a[1])/l1],u2=[(b[0]-p[0])/l2,(b[1]-p[1])/l2],turn=Math.acos(Math.max(-1,Math.min(1,u1[0]*u2[0]+u1[1]*u2[1])));
  if(turn<.1){out.push(p);continue;}
  let done=false;
  for(let rad=.6;rad>.1&&!done;rad*=.5){
   const t=Math.min(rad*Math.tan(Math.min(turn,2.6)/2),l1*.45,l2*.45),s0:P2=[p[0]-u1[0]*t,p[1]-u1[1]*t],s1:P2=[p[0]+u2[0]*t,p[1]+u2[1]*t];
   const m=Math.max(3,Math.ceil(turn*t/.1)),arc:P2[]=[];
   for(let k=0;k<=m;k++){const q=k/m;arc.push([(1-q)*(1-q)*s0[0]+2*(1-q)*q*p[0]+q*q*s1[0],(1-q)*(1-q)*s0[1]+2*(1-q)*q*p[1]+q*q*s1[1]]);}
   if(arc.every((q,k)=>!k||nav.segmentWalkable(arc[k-1],q))){out.push(...arc);done=true;}
  }
  if(!done)out.push(p);
 }
 return {pts:out,stops:at};
}

const WALK_SPEED=1.05,PAUSE=5;

function Person({a}:{a:Actor}){
 const near=useGLTF(castUrl(a.cast)),far=useGLTF(castUrl(a.cast,true));
 // Walk cycle played at the pace the person really moves, so the planted foot stays put on the floor.
 const r=useMemo<Rigged>(()=>{const x=rigCast(near as any,far as any);if(x.actions.walk)x.actions.walk.timeScale=WALK_SPEED/(x.walkSpeed*CAST[a.cast].scale);return x;},[near,far,a.cast]);
 const root=useRef<T.Group>(null);
 const st=useRef({t:-1,clip:'',far:false,acc:0,phase:(hash(a.key)%997)/97});
 // StrictMode runs this cleanup once on a live rig: forget the playing clip so the next frame starts it again.
 useEffect(()=>{st.current.clip='';return ()=>{disposeRig(r);st.current.clip='';};},[r]);
 // Route of a walker: legs between rooms walked at constant speed, with a pause (phone / look around) at each room.
 const route=useMemo(()=>{if(!a.loop)return null;const L=[0];for(let i=1;i<a.loop.length;i++)L.push(L[i-1]+Math.hypot(a.loop[i][0]-a.loop[i-1][0],a.loop[i][1]-a.loop[i-1][1]));
  const stops=(a.stops||[]).map(i=>L[i]);return {pts:a.loop,L,total:L[L.length-1],stops,cycle:L[L.length-1]/WALK_SPEED+stops.length*PAUSE};},[a.loop,a.stops]);
 const at=(d:number):P2=>{const R=route!;d=T.MathUtils.euclideanModulo(d,R.total);let i=1;while(i<R.L.length-1&&R.L[i]<d)i++;const p0=R.pts[i-1],p1=R.pts[i],u=(d-R.L[i-1])/Math.max(1e-6,R.L[i]-R.L[i-1]);return [p0[0]+(p1[0]-p0[0])*u,p0[1]+(p1[1]-p0[1])*u];};
 const play=(name:string,fade=.35)=>{const s=st.current;if(s.clip===name)return;const next=r.actions[name]||r.actions.idle;if(!next)return;const prev=r.actions[s.clip];if(prev){if(fade>0)prev.fadeOut(fade);else prev.stop();}next.reset().setEffectiveWeight(1);if(s.clip&&fade>0)next.fadeIn(fade);next.play();if(!s.clip)next.time=s.phase%Math.max(.1,next.getClip().duration);s.clip=name;};
 useFrame(({camera,clock})=>{
  const g=root.current;if(!g)return;
  const ft=filmTime(),now=ft??clock.elapsedTime,s=st.current;const dt=s.t<0?0:Math.max(0,Math.min(.25,now-s.t));s.t=now;
  // The walkthrough film keeps out of its frames whoever would stand in the lens, and re-times walkers.
  const film=globalThis as any;if(ft!==undefined&&film.__filmHide?.includes(a.key)){g.visible=false;return;}
  if(route){
   // Time along the cycle -> distance: walking between stops, standing PAUSE s at each stop.
   let tt=T.MathUtils.euclideanModulo(now+(a.phase||0)+(ft!==undefined?film.__filmPhase?.[a.key]||0:0),route.cycle),d=0,moving=true,left=0;
   for(let k=0;k<=route.stops.length;k++){const end=k<route.stops.length?route.stops[k]:route.total,leg=(end-d)/WALK_SPEED;
    if(tt<leg){d+=tt*WALK_SPEED;tt=-1;break;}tt-=leg;d=end;if(k<route.stops.length){if(tt<PAUSE){moving=false;left=PAUSE-tt;tt=-1;break;}tt-=PAUSE;}}
   // Face along the (rounded) path while walking; at a stop, turn towards the next leg in the last moments of the pause.
   const p=at(d),ahead=at(d+(moving?.45:.6));g.position.set(p[0],0,p[1]);
   if(moving||left<1.6){const want=Math.atan2(ahead[0]-p[0],ahead[1]-p[1]);g.rotation.y+=(T.MathUtils.euclideanModulo(want-g.rotation.y+Math.PI,Math.PI*2)-Math.PI)*Math.min(1,dt*(moving?6:2.6));}
   play(moving?'walk':(hash(a.key)%2?'phone':'look'));
  }else play(a.clip,0);
  const dist=camera.position.distanceTo(g.position),farLOD=dist>(s.far?10:12);
  if(farLOD!==s.far){s.far=farLOD;setFar(r,farLOD);}
  g.visible=dist<38;
  // Far people animate at 10 Hz; the film clock advances them exactly.
  s.acc+=dt;if(ft===undefined&&farLOD&&s.acc<.1)return;
  r.mixer.update(s.acc);s.acc=0;
 });
 return <group ref={root} position={[a.x,a.y,a.z]} rotation={[0,a.yaw,0]} name={'person:'+a.key}><primitive object={r.rig} scale={CAST[a.cast].scale}/></group>;
}

/** Everybody on the floor, except during a running shift of floor 3 (the simulation then owns the people)
 * or while people are switched off (the "Người" toggle). */
export function AmbientPeople(){
 const shift=useShift(s=>s.active),pack=useContent(s=>s.pack),on=usePeople(s=>s.on);
 const actors=useMemo(()=>{
  // Chairs the drawing already holds are not seated twice (some floors carry them in both the plan and the pack).
  const drawn=new Set(plan.items.map(i=>i.id));
  const loose=pack.instances.filter(i=>(i.definitionId==='dining_chair'||i.definitionId==='dining_table_2')&&!drawn.has(i.id)).map(i=>({id:i.id,catalogKey:i.definitionId,name:'',x:i.position[0],y:i.position[2],w:.5,d:.5,h:.9,rot:-i.rotation[1]*180/Math.PI,fixed:false,mep:{}}) as PlanItem);
  const list=cast(FLOOR.id,[...plan.items,...loose]);
  // For the film planner: where everybody is, and the walkers' rounds (it re-times them away from the lens).
  (globalThis as any).__ambient=list.map(a=>({key:a.key,x:a.x,z:a.z,walker:!!a.loop,seated:a.clip.startsWith('sit'),...(a.loop?{loop:a.loop,stops:a.stops,phase:a.phase||0,speed:WALK_SPEED,pause:PAUSE}:{})}));return list;
 },[pack]);
 if(shift||!on)return null;
 return <group name="Ambient people">{actors.map(a=><Person key={a.key} a={a}/>)}</group>;
}
