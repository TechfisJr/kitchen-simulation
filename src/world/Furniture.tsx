import {useFrame} from '@react-three/fiber';
import {body} from '../interaction/engine';
import {useSimulation,transform} from '../interaction/engine';
import {selectObject,resolveHit} from '../content/selection';
import {useContent} from '../content/store';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {StaticBatch} from './StaticBatch';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { plan, type PlanItem } from '../data/layout';
import { useMemo, useEffect } from 'react';
import { useGame } from '../game/store';

// Each authored fixture is merged by material; individual entities keep their source ID.
const palette:Record<string,T.MeshStandardMaterial>={};
function mat(color:string){return palette[color] ||= new T.MeshStandardMaterial({color,roughness:color==='#b8c4c1'?.28:.63,metalness:color==='#b8c4c1'?.72:color==='#b99a58'?.6:0});}
class Builder{
 parts=new Map<string,T.BufferGeometry[]>();
 add(g:T.BufferGeometry,p:number[],color:string,r:number[]=[0,0,0]){if(g.index){const old=g;g=g.toNonIndexed();old.dispose();}g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...p),new T.Quaternion().setFromEuler(new T.Euler(...r)),new T.Vector3(1,1,1)));if(!this.parts.has(color))this.parts.set(color,[]);this.parts.get(color)!.push(g);}
 box(p:number[],s:number[],c:string,r:number[]=[0,0,0]){this.add(new RoundedBoxGeometry(s[0],s[1],s[2],1,Math.min(.012,s[0]/5,s[1]/5,s[2]/5)),p,c,r);}
 cyl(p:number[],top:number,bottom:number,h:number,c:string,r:number[]=[0,0,0]){this.add(new T.CylinderGeometry(top,bottom,h,16),p,c,r);}
 ball(p:number[],s:number[],c:string){const g=new T.SphereGeometry(1,12,8);g.scale(s[0],s[1],s[2]);this.add(g,p,c);}
 finish(){const group=new T.Group();for(const[c,list]of this.parts){const geometry=mergeGeometries(list);list.forEach(g=>g.dispose());const mesh=new T.Mesh(geometry,mat(c));mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);}return group;}
}
const oak='#805939',dark='#233b36',cream='#e7dfca',gold='#b99a58',steel='#b8c4c1';
export const furnitureTypes=new Set(['dining_chair','service_trolley','round_decor_table','dining_table_2','credenza_sideboard','waiter_station','planter_divider','reception_cashier','wc_toilet','wc_lavabo','staircase_fire_exit','elevator_door_bank','vented_shelf_4tier','waste_bin_90l','heating_lamp_ceiling']);
function chair(b:Builder,x:number,z:number,facing:number){
 const c=Math.cos(facing),s=Math.sin(facing),point=(a:number,y:number,d:number)=>[x+a*c+d*s,y,z-a*s+d*c];
 b.box(point(0,.46,0),[.43,.09,.43],dark,[0,facing,0]);
 b.box(point(0,.73,-.19),[.43,.42,.065],dark,[0,facing,0]);
 b.box(point(0,.94,-.19),[.45,.035,.07],oak,[0,facing,0]);
 for(const dx of [-.16,.16])for(const dz of [-.16,.16])b.box(point(dx,.23,dz),[.033,.46,.033],oak,[0,facing,0]);
}
function plant(b:Builder,x:number,y:number,z:number,scale=1){
 b.cyl([x,y+.17*scale,z],.15*scale,.11*scale,.34*scale,cream);
 b.cyl([x,y+.35*scale,z],.13*scale,.13*scale,.02, '#3f3025');
 for(let i=0;i<7;i++){const a=i*2.4;b.box([x+Math.sin(a)*.045,y+.57*scale,z+Math.cos(a)*.045],[.012,.45*scale,.012],oak);b.ball([x+Math.sin(a)*.13*scale,y+(.6+(i%3)*.12)*scale,z+Math.cos(a)*.13*scale],[.09*scale,.23*scale,.07*scale],i%2?'#3c6651':'#5d8057');}
}
function build(it:PlanItem){
 const b=new Builder(),{w,d,h}=it,k=it.catalogKey;
 if(k==='dining_chair'){chair(b,0,0,0);}
 else if(k==='service_trolley'){
  for(const x of [-w*.44,w*.44])for(const z of [-d*.4,d*.4]){b.box([x,h*.5,z],[.025,h-.12,.025],steel);b.cyl([x,.065,z],.055,.055,.035,dark,[Math.PI/2,0,0]);}
  for(const y of [.19,h-.0125]){b.box([0,y,0],[w,.025,d],steel);for(const z of [-d/2,d/2])b.box([0,y+.035,z],[w,.045,.018],steel);}
  b.box([-w*.48,h,0],[.025,.025,d],steel);
 }else if(k==='round_decor_table'){
  b.cyl([0,h-.035,0],w/2,w/2,.07,cream);b.cyl([0,h/2,0],.23,.3,h-.08,dark);b.cyl([0,.035,0],.32,.32,.04,gold);
  for(let i=0;i<20;i++){const a=i*Math.PI/10;b.box([Math.cos(a)*.26,h/2,Math.sin(a)*.26],[.018,h*.85,.018],gold);}
  plant(b,0,h,0,.7);
  for(let i=0;i<9;i++){const a=i*2.4;b.ball([Math.cos(a)*.17,h+.5+(i%3)*.08,Math.sin(a)*.17],[.065,.065,.065],i%3?'#f1debd':'#bf886e');}
 }else if(k==='dining_table_2'){
  b.box([0,h-.035,0],[w,.07,d],cream);b.box([0,h-.09,0],[w*.93,.045,d*.93],oak);
  b.cyl([0,h/2-.04,0],.045,.065,h-.13,dark);b.box([0,.035,0],[w*.6,.045,d*.6],dark);
  b.box([0,h+.006,0],[w*.33,.012,d*.95],'#b2b09a');
  for(const side of [-1,1]){
   // Chairs have independent identities and colliders.
   b.cyl([0,h+.018,side*d*.28],.13,.115,.018,'#f7f0dc');b.cyl([0,h+.03,side*d*.28],.09,.09,.008,'#ddd5bd');
   b.box([w*.24,h+.025,side*d*.28],[.018,.009,.16],steel);b.box([-w*.24,h+.025,side*d*.28],[.018,.009,.16],steel);
   b.cyl([w*.29,h+.085,side*d*.12],.033,.026,.14,'#aabbb5');
  }
  b.cyl([0,h+.06,0],.042,.034,.11,gold);b.ball([0,h+.14,0],[.055,.065,.055],'#edf0d4');
 }else if(k==='credenza_sideboard'||k==='waiter_station'||k==='reception_cashier'){
  b.box([0,h*.46,-d*.45],[w*.96,h*.88,.04],oak);for(const x of [-w*.46,w*.46])b.box([x,h*.46,0],[.04,h*.88,d*.94],oak);b.box([0,h*.2,0],[w*.92,.03,d*.9],oak);b.box([0,h-.025,0],[w,.05,d],cream);
  for(const x of [-w*.4,w*.4])b.box([x,.07,0],[.035,.14,d*.65],dark);
  if(k==='reception_cashier'){b.box([0,h+.045,0],[.28,.035,.2],dark);b.box([0,h+.22,-.05],[.31,.27,.035],dark);b.box([0,h+.22,-.028],[.26,.21,.006],'#67877e');}
  else plant(b,w*.27,h+.01,0,.45);
 }else if(k==='planter_divider'){plant(b,0,0,0,.9);}
 else if(k==='vented_shelf_4tier'){
  for(const x of [-w*.46,w*.46])for(const z of [-d*.44,d*.44])b.box([x,h/2,z],[.026,h,.026],steel);
  for(let level=0;level<4;level++){const y=.13+level*(h-.2)/3;b.box([0,y,0],[w,.025,d],steel);for(let n=0;n<3;n++)b.cyl([-w*.25+n*w*.25,y+.035,0],.10,.10,.035,cream);}
 }else if(k==='wc_toilet'){
  b.box([0,.52,-d*.33],[w*.86,.62,.19],'#eeeae0');b.ball([0,.28,d*.04],[w*.46,.29,d*.32],'#f4f0e5');b.ball([0,.48,d*.08],[w*.36,.035,d*.25],dark);b.ball([0,.49,d*.07],[w*.28,.025,d*.18],'#c4d3cd');b.box([0,.84,-d*.33],[w*.9,.025,.2],'#eeeae0');b.box([0,.85,-d*.33],[.055,.012,.035],steel);
 }else if(k==='wc_lavabo'){
  b.box([0,.51,0],[w,.64,d],oak);b.box([0,.85,0],[w+.04,.055,d+.025],cream);b.ball([0,.9,0],[w*.35,.065,d*.35],'#f5f0e6');b.ball([0,.93,0],[w*.28,.025,d*.27],'#a1b5ae');b.cyl([0,1,-d*.3],.016,.016,.28,steel);b.box([0,1.13,-d*.2],[.03,.025,.12],steel);b.box([0,1.53,-d*.51],[w,.7,.02],gold);b.box([0,1.53,-d*.49],[w-.04,.66,.012],'#9cafab');
 }else if(k==='elevator_door_bank'){
  b.box([0,1.4,-d*.44],[w,2.8,.12],dark);for(const side of [-1,1]){b.box([side*w*.48,1.4,0],[.09,2.8,d],cream);b.box([side*w*.22,1.13,d*.46],[w*.43,2.25,.035],steel);}b.box([0,2.55,d*.46],[w,.45,.08],oak);b.box([0,2.58,d*.51],[.3,.13,.025],dark);b.box([w*.43,1.2,d*.51],[.07,.21,.025],gold);b.box([0,0,0],[w,.04,d],dark);
 }else if(k==='staircase_fire_exit'){
  for(let i=0;i<10;i++){const x=-w/2+(i+.5)*w/10;const step=(i+1)*.13;b.box([x,step/2,0],[w/10,step,d*.82],cream);b.box([x,step+.008,d*.36],[w/10,.015,.045],gold);}
  for(const side of [-1,1]){for(let i=0;i<6;i++){const x=-w*.44+i*w*.176;b.box([x,.48+(i+1)*.22,side*d*.43],[.025,.86,.025],dark);}b.box([0,1.21,side*d*.43],[Math.hypot(w,1.3),.045,.045],oak,[0,0,Math.atan2(1.3,w)]);}
 }else if(k==='waste_bin_90l'){b.box([0,h/2,0],[w,h,d],dark);b.box([0,h,0],[w+.025,.05,d+.025],steel);}
 else if(k==='heating_lamp_ceiling'){b.cyl([0,h*.5,0],.06,w*.48,h,gold);b.cyl([0,.01,0],w*.40,w*.40,.015,'#ffe6a6');b.box([0,.45,0],[.012,.7,.012],dark);}
 return b.finish();
}
export function Furniture(){
 const mode=useGame(s=>s.camera);const cut=mode==='isometric'||mode==='top';const pack=useContent(s=>s.pack);const movableIds=useMemo(()=>new Set(pack.instances.filter(i=>['dining_table_2','dining_chair','service_trolley'].includes(i.definitionId)).map(i=>i.id)),[pack]);const layout=useSimulation(s=>Object.entries(s.bodies).filter(([id])=>movableIds.has(id)).map(([id,b])=>[id,...b.relation.position,b.relation.yaw].join(',')).join(';'));
 const root=useMemo(()=>{const g=new T.Group();for(const it of [...plan.items,...pack.instances.filter(i=>['dining_chair','service_trolley'].includes(i.definitionId)).map(i=>{const d=pack.definitions.find(d=>d.id===i.definitionId)!;return {id:i.id,catalogKey:i.definitionId,name:d.name,x:i.position[0],y:i.position[2],w:Number(d.properties.width),h:Number(d.properties.height),d:Number(d.properties.depth),rot:-i.rotation[1]*180/Math.PI,fixed:false,mep:{}};})].filter(i=>furnitureTypes.has(i.catalogKey)&&pack.definitions.find(d=>d.id===i.catalogKey)?.asset.kind!=='glb')){const obj=build(it);if(['credenza_sideboard','waiter_station','reception_cashier'].includes(it.catalogKey)){const pivot=new T.Group();pivot.name='CabinetDoor';pivot.userData.batchSkip=true;pivot.position.set(-it.w*.465,it.h*.46,it.d*.49);const panel=new T.Mesh(new T.BoxGeometry(it.w*.93,it.h*.74,.035),mat(oak));panel.position.x=it.w*.465;panel.castShadow=true;const handle=new T.Mesh(new T.BoxGeometry(.10,.018,.025),mat(gold));handle.position.set(it.w*.83,0,.03);pivot.add(panel,handle);obj.add(pivot);}obj.name=it.id;obj.userData.entityId=it.id;obj.userData.overhead=it.catalogKey==='heating_lamp_ceiling';obj.userData.batchSkip=obj.userData.overhead;const pose=transform(it.id);obj.position.set(...pose.position);obj.rotation.y=pose.yaw;if(cut&&['elevator_door_bank','staircase_fire_exit'].includes(it.catalogKey))obj.scale.y=.38;g.add(obj);}return g;},[pack,layout,cut]);
 useFrame((_,dt)=>{for(const o of root.children){const door=o.getObjectByName('CabinetDoor');if(door)door.rotation.y=T.MathUtils.damp(door.rotation.y,body(o.name)?.states.open?-1.35:0,7,dt);}});
 useEffect(()=>()=>{root.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});},[root]);
 useEffect(()=>{root.children.forEach(o=>{if(o.userData.overhead)o.visible=mode==='first'||mode==='third';});},[mode,root]);
 return <StaticBatch version={mode+useContent(s=>s.revision)+':'+root.uuid}><primitive object={root} onClick={(e:any)=>{if(e.delta>5)return;const hit=resolveHit(e.object,e.faceIndex);if(!hit)return;e.stopPropagation();selectObject(hit.id,hit.component);}}/></StaticBatch>;
}
