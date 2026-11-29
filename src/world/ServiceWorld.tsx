import {useMemo,useRef,useEffect,useState} from 'react';
import {useFrame} from '@react-three/fiber';
import {Html} from '@react-three/drei';
import * as T from 'three';
import {advance,getWorld,useShift,heatSize,HEAT_CELL} from '../service/sim';
import {item} from '../service/model';

/* =====================================================================
 * Shift visuals: lightweight instanced people, per-table status beacons,
 * plates, spills, cooking badges and an optional congestion heat map.
 * Everything reads the mutable simulation world each frame (no React churn).
 * ===================================================================== */

const MAX=140;
const tmp=new T.Object3D(),local=new T.Object3D(),col=new T.Color();
const SKIN=['#f1c9a5','#e0ac83','#c68b62','#8d5a3b','#f5d6bd'];

/** Advance the simulation before characters and cameras read positions. */
export function ShiftClock(){useFrame((_,dt)=>advance(dt),-2);return null;}

function figureParts(){
 const torso=new T.CylinderGeometry(.15,.19,.56,10);torso.translate(0,.28,0);
 const head=new T.SphereGeometry(.105,14,10);
 const leg=new T.BoxGeometry(.11,.5,.12);leg.translate(0,-.25,0);
 const arm=new T.BoxGeometry(.075,.46,.08);arm.translate(0,-.23,0);
 const hair=new T.SphereGeometry(.11,12,8,0,Math.PI*2,0,Math.PI*.55);
 const apron=new T.BoxGeometry(.3,.5,.02);apron.translate(0,-.05,0);
 return {torso,head,leg,arm,hair,apron};
}
function useInstanced(geo:T.BufferGeometry,mat:T.Material){
 return useMemo(()=>{const m=new T.InstancedMesh(geo,mat,MAX);m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.castShadow=true;m.frustumCulled=false;m.count=0;m.raycast=()=>{};return m;},[geo,mat]);
}
function hashTone(id:string){let h=0;for(let i=0;i<id.length;i++)h=(h*31+id.charCodeAt(i))>>>0;return h;}

/** Servers, steward and guests as instanced low-poly figures with walk / sit poses. */
function People(){
 const parts=useMemo(figureParts,[]);
 const mats=useMemo(()=>({cloth:new T.MeshStandardMaterial({roughness:.75}),skin:new T.MeshStandardMaterial({roughness:.6}),dark:new T.MeshStandardMaterial({color:'#2a2c30',roughness:.8}),hair:new T.MeshStandardMaterial({roughness:.9}),apron:new T.MeshStandardMaterial({color:'#f4efe4',roughness:.8})}),[]);
 const torso=useInstanced(parts.torso,mats.cloth),head=useInstanced(parts.head,mats.skin),legL=useInstanced(parts.leg,mats.dark),legR=useInstanced(parts.leg,mats.dark),
  armL=useInstanced(parts.arm,mats.cloth),armR=useInstanced(parts.arm,mats.cloth),hair=useInstanced(parts.hair,mats.hair),apron=useInstanced(parts.apron,mats.apron);
 const all=[torso,head,legL,legR,armL,armR,hair,apron];
 useEffect(()=>()=>{for(const m of all)m.dispose();},[all]);
 const smooth=useRef(new Map<string,{x:number;z:number;yaw:number;sit:number}>());
 useFrame((_,dt)=>{
  const w=getWorld();if(!w){for(const m of all)m.count=0;return;}
  let n=0;const k=1-Math.exp(-18*Math.min(dt,.05));
  for(const a of w.agents){
   if(a.kind==='chef'||a.gone||n>=MAX)continue;
   let s=smooth.current.get(a.id);if(!s){s={x:a.pos[0],z:a.pos[1],yaw:a.yaw,sit:a.seated?1:0};smooth.current.set(a.id,s);}
   s.x+=(a.pos[0]-s.x)*k;s.z+=(a.pos[1]-s.z)*k;s.yaw+=(((a.yaw-s.yaw+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI)*k;s.sit+=((a.seated?1:0)-s.sit)*Math.min(1,dt*6);
   const sit=s.sit,swing=sit>.5?0:Math.sin(a.gait*5.2)*Math.min(1,a.speed/1.2)*.55;const hip=.92-sit*.44;
   const tone=hashTone(a.id),carrying=a.carry==='food'||a.carry==='dirty'||a.carry==='drink'||a.carry==='clean'||a.carry==='ingredient';
   const place=(m:T.InstancedMesh,x:number,y:number,z:number,rx=0,color?:string)=>{tmp.position.set(s!.x,0,s!.z);tmp.rotation.set(0,s!.yaw,0);tmp.updateMatrix();
    local.position.set(x,y,z);local.rotation.set(rx,0,0);local.updateMatrix();tmp.matrix.multiply(local.matrix);m.setMatrixAt(n,tmp.matrix);if(color)m.setColorAt(n,col.set(color));};
   const cloth=a.kind==='guest'?a.color:a.kind==='server'?'#232a2e':'#4e647c';
   place(torso,0,hip,0,0,cloth);
   place(head,0,hip+.7,0,0,SKIN[tone%SKIN.length]);
   place(hair,0,hip+.72,-.01,0,['#1d1712','#3a2418','#5a3a22','#20201f','#6b5a44'][tone%5]);
   place(legL,-.06,hip,0,sit>.5?-1.45:swing,a.kind==='guest'?['#2b3442','#3d3a35','#1f2328','#4b4f5a'][tone%4]:'#1d1f22');
   place(legR,.06,hip,0,sit>.5?-1.45:-swing,a.kind==='guest'?['#2b3442','#3d3a35','#1f2328','#4b4f5a'][tone%4]:'#1d1f22');
   place(armL,-.2,hip+.52,0,carrying?-1.15:-swing*.8,cloth);
   place(armR,.2,hip+.52,0,carrying?-1.15:swing*.8,cloth);
   place(apron,0,hip+.2,.17,0,a.kind==='guest'?cloth:a.kind==='server'?'#f2eee6':'#9fb5c9');
   n++;
  }
  for(const m of all){m.count=n;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
 },0);
 return <>{all.map((m,i)=><primitive key={i} object={m}/>)}</>;
}

/** Things people carry (plates, glasses, dirty stacks, mops) for every agent incl. chefs. */
function Carried(){
 const plate=useMemo(()=>{const g=new T.CylinderGeometry(.13,.11,.025,18);const m=new T.InstancedMesh(g,new T.MeshStandardMaterial({roughness:.4}),MAX);m.count=0;m.frustumCulled=false;m.raycast=()=>{};return m;},[]);
 const food=useMemo(()=>{const g=new T.SphereGeometry(.075,10,6,0,Math.PI*2,0,Math.PI/2);const m=new T.InstancedMesh(g,new T.MeshStandardMaterial({roughness:.6}),MAX);m.count=0;m.frustumCulled=false;m.raycast=()=>{};return m;},[]);
 useFrame(()=>{
  const w=getWorld();if(!w){plate.count=food.count=0;return;}let n=0;
  for(const a of w.agents){
   if(a.gone||!a.carry||a.carry==='tool'||n>=MAX)continue;
   const f=.32,h=a.kind==='chef'?1.02:a.seated?.7:1.0;
   tmp.position.set(a.pos[0]+Math.sin(a.yaw)*f,h,a.pos[1]+Math.cos(a.yaw)*f);tmp.rotation.set(0,a.yaw,0);tmp.scale.setScalar(a.carry==='dirty'?1.1:1);tmp.updateMatrix();
   plate.setMatrixAt(n,tmp.matrix);plate.setColorAt(n,col.set(a.carry==='dirty'?'#9a9a8e':a.carry==='drink'?'#7fb8c8':a.carry==='ingredient'?'#c9b48a':'#f7f3ea'));
   tmp.position.y+=.015;tmp.scale.set(a.carry==='drink'?.6:1,a.carry==='drink'?2.2:1,a.carry==='drink'?.6:1);tmp.updateMatrix();food.setMatrixAt(n,tmp.matrix);
   food.setColorAt(n,col.set(a.carry==='dirty'?'#6d6a5f':a.carry==='drink'?'#e8a33d':a.carry==='ingredient'?'#c0503a':a.carry==='clean'?'#e9e6dc':'#b9672f'));n++;
  }
  plate.count=food.count=n;plate.instanceMatrix.needsUpdate=food.instanceMatrix.needsUpdate=true;if(plate.instanceColor)plate.instanceColor.needsUpdate=true;if(food.instanceColor)food.instanceColor.needsUpdate=true;
 });
 return <><primitive object={plate}/><primitive object={food}/></>;
}

/** Plates on tables (food / dirty), on the pass and at the cold hand-off, plus table beacons. */
function TablesAndPass(){
 const plates=useMemo(()=>{const m=new T.InstancedMesh(new T.CylinderGeometry(.12,.1,.022,16),new T.MeshStandardMaterial({roughness:.35}),260);m.count=0;m.frustumCulled=false;m.raycast=()=>{};return m;},[]);
 const beacons=useMemo(()=>{const g=new T.OctahedronGeometry(.11,0);const m=new T.InstancedMesh(g,new T.MeshStandardMaterial({emissiveIntensity:.9,roughness:.3}),60);m.count=0;m.frustumCulled=false;m.raycast=()=>{};return m;},[]);
 useFrame(({clock})=>{
  const w=getWorld();if(!w){plates.count=beacons.count=0;return;}let p=0,b=0;
  const put=(x:number,y:number,z:number,c:string)=>{if(p>=260)return;tmp.position.set(x,y,z);tmp.rotation.set(0,0,0);tmp.scale.setScalar(1);tmp.updateMatrix();plates.setMatrixAt(p,tmp.matrix);plates.setColorAt(p,col.set(c));p++;};
  for(const g of w.groups){
   if(!g.table)continue;const t=w.tables.find(t=>t.id===g.table);if(!t)continue;
   const served=g.orders.map(id=>w.orders.find(o=>o.id===id)!).filter(o=>o.status==='served');
   if(['eating','dessert','paying'].includes(g.state))served.forEach((_,i)=>{const s=t.seats[i%t.seats.length];const x=t.center[0]+(s.point[0]-t.center[0])*.42+(i>=t.seats.length?.12:0),z=t.center[1]+(s.point[1]-t.center[1])*.42;put(x,.77,z,g.state==='paying'?'#d9d4c4':'#f8f4ea');});
   // Beacon: what this table is waiting for (colour shifts to red as waits grow).
   const wait=w.t-g.since;let c='';
   if(g.state==='seated')c=wait>60?'#e2574c':'#f2c14e';
   else if(g.state==='ordered'||g.state==='dessert')c=wait>420?'#e2574c':wait>240?'#f08a3c':'#f7b84b';
   else if(g.state==='eating')c='#5fbf75';else if(g.state==='paying')c=wait>60?'#e2574c':'#5b9bd5';
   if(c&&b<60){tmp.position.set(t.center[0],1.55+Math.sin(clock.elapsedTime*2+b)*.05,t.center[1]);tmp.rotation.set(0,clock.elapsedTime,0);tmp.scale.setScalar(1);tmp.updateMatrix();beacons.setMatrixAt(b,tmp.matrix);beacons.setColorAt(b,col.set(c));b++;}
  }
  for(const [id,n] of Object.entries(w.tableDirty)){const t=w.tables.find(t=>t.id===id);if(!t)continue;for(let i=0;i<Math.min(n,6);i++)put(t.center[0]+(i%3-1)*.14,.77+Math.floor(i/3)*.025,t.center[1]+(i<3?-.08:.08),'#a7a597');}
  const pass=item('k_pass');const ready=w.orders.filter(o=>o.status==='ready');
  ready.filter(o=>o.dish.category==='hot').forEach((o,i)=>{const n=item(o.plateStation||'');const x=n?n.x:pass?.x||0;if(pass)put(x+(i%3-1)*.16,pass.h+.08,pass.y,'#fbf6ea');});
  const cold=item('k_dessert_storage');ready.filter(o=>o.dish.category!=='hot').forEach((o,i)=>{if(cold)put(cold.x+(i%3-1)*.14,cold.h+.03,cold.y,'#fbf6ea');void o;});
  const shelf=item('k_shelf_910');if(shelf)for(let i=0;i<Math.min(16,Math.floor(w.cleanPlates/3));i++)put(shelf.x-.3+(i%4)*.2,.25+Math.floor(i/4)*.38,shelf.y,'#ffffff');
  const soiled=item('k_soiled_table');if(soiled)for(let i=0;i<Math.min(12,w.dirtyPlates);i++)put(soiled.x-.3+(i%4)*.2,soiled.h+.03+Math.floor(i/4)*.025,soiled.y,'#9c9a8c');
  plates.count=p;beacons.count=b;plates.instanceMatrix.needsUpdate=beacons.instanceMatrix.needsUpdate=true;if(plates.instanceColor)plates.instanceColor.needsUpdate=true;if(beacons.instanceColor){beacons.instanceColor.needsUpdate=true;}
  (beacons.material as T.MeshStandardMaterial).emissive.set('#3a2a10');
 });
 return <><primitive object={plates}/><primitive object={beacons}/></>;
}

/** Spill puddles with a caution cone; removed when cleaned. */
function Spills(){
 const [list,setList]=useState<{id:string;at:[number,number]}[]>([]);
 useFrame(()=>{const w=getWorld();const now=w?w.incidents.filter(i=>i.type==='spill'&&!i.resolvedAt&&i.at).map(i=>({id:i.id,at:i.at!})):[];if(now.map(s=>s.id).join()!==list.map(s=>s.id).join())setList(now);});
 return <>{list.map(s=><group key={s.id} position={[s.at[0],0,s.at[1]]}>
  <mesh rotation={[-Math.PI/2,0,0]} position={[0,.014,0]}><circleGeometry args={[.36,28]}/><meshStandardMaterial color="#3a2614" transparent opacity={.9} roughness={.04} metalness={.35} envMapIntensity={1.4}/></mesh>
  <mesh rotation={[-Math.PI/2,0,0]} position={[.18,.016,.1]}><circleGeometry args={[.18,20]}/><meshStandardMaterial color="#4b331b" transparent opacity={.85} roughness={.04} metalness={.35}/></mesh>
  <mesh rotation={[-Math.PI/2,0,0]} position={[0,.012,0]}><ringGeometry args={[.36,.42,32]}/><meshBasicMaterial color="#f2b21b" transparent opacity={.55} toneMapped={false}/></mesh>
  <group position={[-.42,0,-.2]}><mesh position={[0,.22,0]} castShadow><coneGeometry args={[.11,.44,14]}/><meshStandardMaterial color="#f2b21b" roughness={.5}/></mesh><mesh position={[0,.24,0]}><cylinderGeometry args={[.07,.085,.07,14]}/><meshStandardMaterial color="#1b1b1b"/></mesh><mesh position={[0,.01,0]}><boxGeometry args={[.26,.02,.26]}/><meshStandardMaterial color="#1b1b1b"/></mesh></group>
 </group>)}</>;
}

/** Cooking / fault badges over equipment (DOM labels, only for active stations). */
function StationBadges(){
 const [rows,setRows]=useState<{id:string;x:number;y:number;z:number;text:string;tone:string}[]>([]);
 const last=useRef(0);
 useFrame(({clock})=>{
  if(clock.elapsedTime-last.current<.25)return;last.current=clock.elapsedTime;const w=getWorld();if(!w){if(rows.length)setRows([]);return;}
  const out:typeof rows=[];
  for(const st of Object.values(w.stations)){
   const it=item(st.id);if(!it)continue;let text='',tone='';
   if(st.broken){text='⚠ Hỏng · '+(st.repairAt?Math.max(0,Math.ceil(st.repairAt-w.t))+'s':'');tone='bad';}
   else if(st.cooking.length){const parts=st.cooking.map(id=>w.orders.find(o=>o.id===id)).filter(Boolean).map(o=>o!.status==='cooked'?'✓ '+o!.dish.name:o!.dish.name+' '+Math.max(0,Math.ceil((o!.cookUntil||0)-w.t))+'s');text=parts.join(' · ');tone=st.cooking.some(id=>w.orders.find(o=>o.id===id)?.status==='cooked')?'ready':'cook';}
   else if(st.stock!==undefined&&st.maxStock&&st.stock<=Math.ceil(st.maxStock*.25)){text=st.stock?`Còn ${st.stock} phần`:'Hết nguyên liệu';tone=st.stock?'warn':'bad';}
   if(text)out.push({id:st.id,x:it.x,y:it.h+.55,z:it.y,text,tone});
  }
  if(JSON.stringify(out)!==JSON.stringify(rows))setRows(out);
 });
 return <>{rows.map(r=><Html key={r.id} position={[r.x,r.y,r.z]} center zIndexRange={[20,0]} style={{pointerEvents:'none'}}><div className={'station-badge '+r.tone}>{r.text}</div></Html>)}</>;
}

/** Congestion / footfall heat map draped over the floor. */
function HeatMap(){
 const show=useShift(s=>s.showHeat);
 const [hw,hh]=heatSize();
 const tex=useMemo(()=>{const t=new T.DataTexture(new Uint8Array(hw*hh*4),hw,hh,T.RGBAFormat);t.magFilter=T.LinearFilter;t.minFilter=T.LinearFilter;
  // Row 0 is the north edge (small z); the floor plane's v axis runs south→north, so flip v.
  t.repeat.set(1,-1);t.offset.set(0,1);t.needsUpdate=true;return t;},[hw,hh]);
 const last=useRef(-1);
 useFrame(({clock})=>{
  if(!show||clock.elapsedTime-last.current<.5)return;last.current=clock.elapsedTime;const w=getWorld();if(!w)return;
  const data=tex.image.data as Uint8Array;let max=0;for(let i=0;i<w.heat.length;i++)max=Math.max(max,w.heat[i]+w.congestion[i]*6);
  for(let i=0;i<w.heat.length;i++){const v=Math.min(1,Math.sqrt((w.heat[i]+w.congestion[i]*6)/(max||1)));const c=heatColor(v);data[i*4]=c[0];data[i*4+1]=c[1];data[i*4+2]=c[2];data[i*4+3]=v<.04?0:Math.round(60+v*170);}
  tex.needsUpdate=true;
 });
 if(!show)return null;
 return <mesh position={[hw*HEAT_CELL/2,.03,hh*HEAT_CELL/2]} rotation={[-Math.PI/2,0,0]} raycast={()=>null}><planeGeometry args={[hw*HEAT_CELL,hh*HEAT_CELL]}/><meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false}/></mesh>;
}
function heatColor(v:number):[number,number,number]{
 // Blue (light traffic) → yellow → red (jams).
 const stops:[number,[number,number,number]][]=[[0,[40,90,200]],[.45,[60,190,170]],[.7,[245,205,70]],[1,[225,60,50]]];
 for(let i=1;i<stops.length;i++)if(v<=stops[i][0]){const [a,ca]=stops[i-1],[b,cb]=stops[i],t=(v-a)/(b-a);return [ca[0]+(cb[0]-ca[0])*t,ca[1]+(cb[1]-ca[1])*t,ca[2]+(cb[2]-ca[2])*t].map(Math.round) as [number,number,number];}
 return stops[stops.length-1][1];
}

export function ServiceWorld(){
 const active=useShift(s=>s.active);
 return <><ShiftClock/>{active&&<><People/><Carried/><TablesAndPass/><Spills/><StationBadges/><HeatMap/></>}</>;
}
