import {modelledIds} from './EquipmentModels';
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
 ball(p:number[],s:number[],c:string,r:number[]=[0,0,0]){const g=new T.SphereGeometry(1,12,8);g.scale(s[0],s[1],s[2]);this.add(g,p,c,r);}
 add2(g:T.BufferGeometry,p:number[],c:string,r:number[]=[0,0,0]){this.add(g,p,c,r);}
 finish(){const group=new T.Group();for(const[c,list]of this.parts){const geometry=mergeGeometries(list);list.forEach(g=>g.dispose());const mesh=new T.Mesh(geometry,mat(c));mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);}return group;}
}
const oak='#805939',dark='#233b36',cream='#e7dfca',gold='#b99a58',steel='#b8c4c1';
export const furnitureTypes=new Set(['sofa_banquette','sofa_lounge','curved_booth','bar_counter','bar_stool','display_island','dining_chair','service_trolley','round_decor_table','dining_table_2','credenza_sideboard','waiter_station','planter_divider','reception_cashier','wc_toilet','wc_lavabo','staircase_fire_exit','elevator_door_bank','vented_shelf_4tier','waste_bin_90l','heating_lamp_ceiling']);
function chair(b:Builder,x:number,z:number,facing:number){
 const c=Math.cos(facing),s=Math.sin(facing),point=(a:number,y:number,d:number)=>[x+a*c+d*s,y,z-a*s+d*c];
 b.box(point(0,.46,0),[.43,.09,.43],dark,[0,facing,0]);
 b.box(point(0,.73,-.19),[.43,.42,.065],dark,[0,facing,0]);
 b.box(point(0,.94,-.19),[.45,.035,.07],oak,[0,facing,0]);
 for(const dx of [-.16,.16])for(const dz of [-.16,.16])b.box(point(dx,.23,dz),[.033,.46,.033],oak,[0,facing,0]);
}
function plant(b:Builder,x:number,y:number,z:number,scale=1){
 // Tapered ceramic pot, soil, and a fan of flat leaves angled outward (reads as foliage, not a toy cactus).
 const k=scale;
 b.cyl([x,y+.15*k,z],.13*k,.095*k,.30*k,cream);b.cyl([x,y+.305*k,z],.135*k,.135*k,.022*k,'#d9cfb6');b.cyl([x,y+.30*k,z],.118*k,.118*k,.02*k,'#4a3a2c');
 for(let i=0;i<14;i++){const a=i*2.399,ring=i%3,tilt=.35+ring*.28,len=(.30-ring*.05)*k;
  b.ball([x+Math.sin(a)*Math.sin(tilt)*len*.55,y+.31*k+Math.cos(tilt)*len*.55,z+Math.cos(a)*Math.sin(tilt)*len*.55],[.045*k,len*.55,.012*k],ring===1?'#4e7a57':i%2?'#3b6649':'#5f8a5e',[tilt,a,0]);}
}
function elevator(b:Builder,w:number,d:number,h:number){
 // Closed lift core: side and back walls, roof, a framed stainless door pair facing local +z (the lobby).
 const wall='#e9e3d4',door=Math.min(1.1,w*.52),fz=d/2;
 for(const side of [-1,1])b.box([side*(w/2-.06),h/2,0],[.12,h,d],wall);
 b.box([0,h/2,-d/2+.06],[w,h,.12],wall);b.box([0,h-.04,0],[w,.08,d],'#cfc8b6');
 for(const side of [-1,1])b.box([side*(door/2+(w/2-door/2)/2),h/2,fz-.06],[w/2-door/2,h,.12],wall);
 b.box([0,h-(h-2.15)/2,fz-.06],[door,h-2.15,.12],wall);
 for(const side of [-1,1]){b.box([side*(door/2+.03),1.08,fz+.005],[.06,2.16,.05],steel);b.box([side*door/4,1.06,fz-.03],[door/2-.01,2.1,.03],steel);}
 b.box([0,2.18,fz+.005],[door+.12,.06,.05],steel);b.box([0,2.38,fz+.006],[.34,.1,.02],dark);b.box([0,2.38,fz+.018],[.16,.04,.006],gold);
 b.box([door/2+.22,1.15,fz+.006],[.08,.2,.015],steel);for(const dy of [-.04,.04])b.cyl([door/2+.22,1.15+dy,fz+.016],.014,.014,.01,gold,[Math.PI/2,0,0]);
 b.box([0,.015,fz+.04],[door+.1,.03,.08],steel);
}
function builtInCabinet(b:Builder,w:number,d:number,h:number){
 // Floor-to-ceiling joinery: recessed plinth, flush leaves separated by shadow gaps, slim vertical pulls.
 const n=Math.max(1,Math.round(w/.48)),leaf=w/n;
 b.box([0,h/2+.05,-.01],[w,h-.1,d-.02],'#e6dfcf');b.box([0,.05,-.03],[w-.04,.1,d-.08],dark);
 for(let i=0;i<n;i++){const cx=-w/2+leaf*(i+.5);b.box([cx,h/2+.05,d/2-.012],[leaf-.012,h-.12,.024],'#efe9dc');
  b.box([cx+(i%2?-1:1)*(leaf/2-.06),Math.min(1.05,h*.55),d/2+.012],[.014,Math.min(.5,h*.3),.018],gold);}
 if(h>1.6)b.box([0,h-.02,0],[w,.04,d],'#d8cfbc');
}
function halfRoundConsole(b:Builder,w:number,d:number,h:number){
 // Demilune console: half-disc top against the wall, fluted apron, two tapered legs, vase with branches.
 const r=w/2,top=new T.CylinderGeometry(r,r,.045,32,1,false,-Math.PI/2,Math.PI);top.scale(1,1,d/r);
 b.add2(top,[0,h-.0225,-d/2+.001],cream);
 const apron=new T.CylinderGeometry(r*.92,r*.92,.12,32,1,true,-Math.PI/2,Math.PI);apron.scale(1,1,d/r);b.add2(apron,[0,h-.11,-d/2+.001],oak);
 b.box([0,h-.11,-d/2+.01],[w*.92,.12,.02],oak);
 for(const side of [-1,1])b.box([side*r*.55,(h-.17)/2,-d/2+d*.45],[.04,h-.17,.04],gold);
 b.box([0,.18,-d/2+d*.3],[r*1.15,.025,d*.35],gold);
 b.cyl([r*.25,h+.13,-d*.05],.05,.07,.22,'#d9cfb6');for(let i=0;i<5;i++){const a=i*1.3;b.box([r*.25+Math.sin(a)*.06,h+.42,-d*.05+Math.cos(a)*.05],[.008,.42,.008],oak,[Math.cos(a)*.25,0,Math.sin(a)*.25]);b.ball([r*.25+Math.sin(a)*.12,h+.62,-d*.05+Math.cos(a)*.1],[.04,.03,.04],'#e8d7c0');}
}
const fabric='#3d6253',fabric2='#2f5145',linen='#d8cbb2',linen2='#c3b294',stone='#e2dccf';
function sofaRun(b:Builder,w:number,d:number,h:number,c1:string,c2:string,arms:boolean){
 // Plinth, seat cushions split every ~0.6 m, back cushions against local -z, optional arms.
 const seatH=.44,backT=.16,n=Math.max(1,Math.round(w/.62)),cw=(w-(arms?.24:0))/n,x0=-w/2+(arms?.12:0);
 b.box([0,.06,0],[w-.04,.12,d-.04],dark);b.box([0,.2,0],[w,.16,d],c2);
 for(let i=0;i<n;i++){const cx=x0+cw*(i+.5);b.box([cx,seatH-.06,backT/2],[cw-.02,.14,d-backT-.02],c1);b.box([cx,(seatH+h)/2+.02,-d/2+backT/2+.04],[cw-.03,h-seatH-.04,backT],c1,[-.12,0,0]);}
 b.box([0,(.28+h)/2,-d/2+.04],[w,h-.28,.08],c2);
 if(arms)for(const s of [-1,1])b.box([s*(w/2-.06),(.28+h*.8)/2,0],[.12,h*.8-.28,d],c2);
}
function curvedBooth(b:Builder,it:PlanItem){
 // Arc of seat segments around the table centre; params.arc in drawing degrees (x→y), params.radius = back line.
 const p=(it.params||{}) as {arc?:number[];radius?:number;depth?:number};const [a0,a1]=p.arc||[150,305],R=p.radius||1.35,D=p.depth||.6,n=18;
 for(let i=0;i<n;i++){const t=(a0+(a1-a0)*(i+.5)/n)*Math.PI/180,len=R*Math.abs(a1-a0)*Math.PI/180/n,phi=-t-Math.PI/2;
  const at=(r:number,y:number)=>[Math.cos(t)*r,y,Math.sin(t)*r];
  b.box(at(R-D/2,.2),[len*1.04,.16,D],linen2,[0,phi,0]);b.box(at(R-D/2-.02,.38),[len*1.02,.12,D-.12],linen,[0,phi,0]);
  b.box(at(R-.08,.62),[len*1.04,.5,.14],linen2,[0,phi,0]);b.box(at(R-.02,.48),[len*1.06,.96,.05],oak,[0,phi,0]);}
}
function barCounter(b:Builder,w:number,d:number,h:number){
 // Guest side faces local +z: oak slatted front, brass foot rail, rounded stone top; staff side has a lower work shelf.
 b.box([0,h-.025,0],[w,.05,d],stone);b.box([0,(h-.05)/2+.05,0],[w-.06,h-.15,d-.12],cream);b.box([0,.05,0],[w-.1,.1,d-.2],dark);
 const n=Math.round((w-.1)/.07);for(let i=0;i<n;i++)b.box([-w/2+.08+i*(w-.16)/(n-1),(h-.05)/2+.04,d/2-.05],[.045,h-.18,.03],oak);
 b.cyl([0,.22,d/2+.08],.022,.022,w-.2,gold,[0,0,Math.PI/2]);for(const x of [-w*.4,0,w*.4])b.box([x,.16,d/2+.04],[.03,.12,.08],gold);
 b.box([0,.9,-d/2+.2],[w-.12,.03,.32],steel);
 for(let i=0;i<6;i++)b.cyl([-w*.35+i*.11,h+.12,-d*.25],.035,.035,.24,i%2?'#6b8f5a':'#a8643c');
 b.box([w*.28,h+.17,-d*.18],[.32,.34,.34],steel);b.cyl([w*.28,h+.08,d*.02],.03,.03,.04,dark);
}
function barStool(b:Builder,h:number){
 b.cyl([0,.012,0],.2,.22,.024,dark);b.cyl([0,h/2,0],.03,.03,h-.05,gold);
 for(let i=0;i<10;i++){const a=i*Math.PI/5;b.box([Math.cos(a)*.17,.3,Math.sin(a)*.17],[.11,.016,.016],gold,[0,-a+Math.PI/2,0]);}
 b.cyl([0,h-.03,0],.2,.19,.06,fabric);b.box([0,h+.17,-.17],[.32,.3,.04],fabric,[.15,0,0]);
}
function displayIsland(b:Builder,w:number,d:number,h:number){
 // Oak base cabinets with a stone top, an open brass frame above with two shelves of signature products.
 b.box([0,.05,0],[w-.1,.1,d-.1],dark);b.box([0,h/2+.03,0],[w-.04,h-.1,d-.04],oak);b.box([0,h-.02,0],[w,.04,d],stone);
 const n=Math.round(w/.6);for(let i=1;i<n;i++)for(const s of [-1,1])b.box([-w/2+i*w/n,h/2,s*(d/2-.005)],[.012,h-.2,.01],dark);
 for(const sx of [-1,1])for(const sz of [-1,1])b.cyl([sx*(w/2-.25),h+.55,sz*(d/2-.25)],.018,.018,1.1,gold);
 for(const y of [h+.5,h+1.05]){b.box([0,y,0],[w-.4,.03,d-.4],oak);
  for(let i=0;i<9;i++){const x=-w/2+.35+i*(w-.7)/8;if(i%3===0)b.cyl([x,y+.1,0],.06,.06,.17,'#d9c6a0');else if(i%3===1)b.box([x,y+.08,.05],[.14,.14,.1],i%2?'#8a5a3a':'#b99a58');else b.cyl([x,y+.13,-.05],.045,.035,.24,'#5d7f63');}}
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
 }else if(k==='dining_table_2'&&!it.style){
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
 }else if(it.style==='half_round'){halfRoundConsole(b,w,d,h);
  if(k==='reception_cashier'){b.box([0,h+.045,-d*.15],[.28,.035,.2],dark);b.box([0,h+.22,-d*.2],[.34,.27,.035],dark);b.box([0,h+.22,-d*.2+.022],[.29,.21,.006],'#67877e');}
 }else if(k==='sofa_banquette'){sofaRun(b,w,d,h,fabric,fabric2,false);
 }else if(k==='sofa_lounge'){sofaRun(b,w,d,h,linen,linen2,true);
 }else if(k==='curved_booth'){curvedBooth(b,it);
 }else if(k==='bar_counter'){barCounter(b,w,d,h);
 }else if(k==='bar_stool'){barStool(b,h);
 }else if(k==='display_island'){displayIsland(b,w,d,h);
 }else if(k==='dining_table_2'&&it.style==='round'){
  b.cyl([0,h-.025,0],w/2,w/2,.05,cream);b.cyl([0,h-.07,0],w/2-.04,w/2-.04,.04,oak);b.cyl([0,(h-.09)/2,0],.06,.08,h-.09,dark);b.cyl([0,.02,0],.32,.34,.04,dark);
  for(let i=0;i<6;i++){const a=i*Math.PI/3;b.cyl([Math.cos(a)*w*.34,h+.012,Math.sin(a)*w*.34],.11,.1,.016,'#f7f0dc');}
  b.cyl([0,h+.06,0],.042,.034,.11,gold);b.ball([0,h+.14,0],[.055,.065,.055],'#edf0d4');
 }else if(k==='dining_table_2'&&it.style==='coffee'){
  const th=.42;b.box([0,th-.03,0],[w,.06,d],oak);b.box([0,th-.07,0],[w-.06,.03,d-.06],dark);for(const sx of [-1,1])for(const sz of [-1,1])b.box([sx*(w/2-.07),(th-.07)/2,sz*(d/2-.07)],[.04,th-.07,.04],dark);
  b.cyl([w*.2,th+.05,0],.06,.05,.1,'#d9c6a0');b.cyl([-w*.18,th+.012,.05],.1,.09,.014,'#f7f0dc');
 }else if(it.style==='built_in'){builtInCabinet(b,w,d,h);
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
 }else if(k==='elevator_door_bank'){elevator(b,w,d,h);
 }else if(k==='staircase_fire_exit'){
  for(let i=0;i<10;i++){const x=-w/2+(i+.5)*w/10;const step=(i+1)*.13;b.box([x,step/2,0],[w/10,step,d*.82],cream);b.box([x,step+.008,d*.36],[w/10,.015,.045],gold);}
  for(const side of [-1,1]){for(let i=0;i<6;i++){const x=-w*.44+i*w*.176;b.box([x,.48+(i+1)*.22,side*d*.43],[.025,.86,.025],dark);}b.box([0,1.21,side*d*.43],[Math.hypot(w,1.3),.045,.045],oak,[0,0,Math.atan2(1.3,w)]);}
 }else if(k==='waste_bin_90l'){b.box([0,h/2,0],[w,h,d],dark);b.box([0,h,0],[w+.025,.05,d+.025],steel);}
 else if(k==='heating_lamp_ceiling'){b.cyl([0,h*.5,0],.06,w*.48,h,gold);b.cyl([0,.01,0],w*.40,w*.40,.015,'#ffe6a6');b.box([0,.45,0],[.012,.7,.012],dark);}
 return b.finish();
}
export function Furniture(){
 const mode=useGame(s=>s.camera);const cut=mode==='isometric'||mode==='top';const pack=useContent(s=>s.pack);const movableIds=useMemo(()=>new Set(pack.instances.filter(i=>['dining_table_2','dining_chair','service_trolley'].includes(i.definitionId)).map(i=>i.id)),[pack]);const layout=useSimulation(s=>Object.entries(s.bodies).filter(([id])=>movableIds.has(id)).map(([id,b])=>[id,...b.relation.position,b.relation.yaw].join(',')).join(';'));
 const root=useMemo(()=>{const g=new T.Group();for(const it of [...plan.items,...pack.instances.filter(i=>['dining_chair','service_trolley'].includes(i.definitionId)).map(i=>{const d=pack.definitions.find(d=>d.id===i.definitionId)!;return {id:i.id,catalogKey:i.definitionId,name:d.name,x:i.position[0],y:i.position[2],w:Number(d.properties.width),h:Number(d.properties.height),d:Number(d.properties.depth),rot:-i.rotation[1]*180/Math.PI,fixed:false,mep:{}};})].filter(i=>furnitureTypes.has(i.catalogKey)&&!modelledIds.has(i.id)&&pack.definitions.find(d=>d.id===i.catalogKey)?.asset.kind!=='glb')){const obj=build(it);if(['credenza_sideboard','waiter_station','reception_cashier'].includes(it.catalogKey)&&!(it as PlanItem).style){const pivot=new T.Group();pivot.name='CabinetDoor';pivot.userData.batchSkip=true;pivot.position.set(-it.w*.465,it.h*.46,it.d*.49);const panel=new T.Mesh(new T.BoxGeometry(it.w*.93,it.h*.74,.035),mat(oak));panel.position.x=it.w*.465;panel.castShadow=true;const handle=new T.Mesh(new T.BoxGeometry(.10,.018,.025),mat(gold));handle.position.set(it.w*.83,0,.03);pivot.add(panel,handle);obj.add(pivot);}obj.name=it.id;obj.userData.entityId=it.id;obj.userData.overhead=it.catalogKey==='heating_lamp_ceiling';obj.userData.batchSkip=obj.userData.overhead;const pose=transform(it.id);obj.position.set(...pose.position);obj.rotation.y=pose.yaw;// Cutaway views: anything taller than the cut walls is cut to the same 1.05 m datum.
if(cut&&it.h>1.3&&it.catalogKey!=='heating_lamp_ceiling')obj.scale.y=1.05/it.h;g.add(obj);}return g;},[pack,layout,cut]);
 useFrame((_,dt)=>{for(const o of root.children){const door=o.getObjectByName('CabinetDoor');if(door)door.rotation.y=T.MathUtils.damp(door.rotation.y,body(o.name)?.states.open?-1.35:0,7,dt);}});
 useEffect(()=>()=>{root.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});},[root]);
 useEffect(()=>{root.children.forEach(o=>{if(o.userData.overhead)o.visible=mode==='first'||mode==='third';});},[mode,root]);
 return <StaticBatch version={mode+useContent(s=>s.revision)+':'+root.uuid}><primitive object={root} onClick={(e:any)=>{if(e.delta>5)return;const hit=resolveHit(e.object,e.faceIndex);if(!hit)return;e.stopPropagation();selectObject(hit.id,hit.component);}}/></StaticBatch>;
}
