import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {looseChairs,type FloorPlan,type PlanItem} from '../data/layout';
import {activeVersion,hasDrawing} from '../data/building';
import type {FloorDef} from '../data/floors/types';
import {metricBox} from './themeKit';

/* =====================================================================
 * Architectural model of one storey for the building view, made from the floor's plan data only
 * (no dependency on the floor currently open). Everything is merged into one geometry per finish,
 * so a storey costs about fifteen draw calls. Plan (x, y) = world (x, z).
 * ===================================================================== */

export type Finish='wall'|'facade'|'cap'|'wood'|'dark'|'stone'|'steel'|'white'|'fabric'|'leather'|'brass'|'glow'|'green'|'frame'|'glass'|'shaft'|'granite';
export type P2=[number,number];
export const WALL=3.2,CUT=1.25,SLAB=.3;
type Geos=Partial<Record<Finish,T.BufferGeometry>>;
export interface StoreyModel{geos:Geos;outline:P2[];area:number;seats:number;items:number}

export const shapeOf=(poly:readonly (readonly number[])[])=>{const s=new T.Shape();poly.forEach(([x,y],i)=>i?s.lineTo(x,-y):s.moveTo(x,-y));s.closePath();return s;};
export const areaOf=(poly:P2[])=>Math.abs(poly.reduce((a,[x,y],i)=>{const [u,v]=poly[(i+1)%poly.length];return a+x*v-u*y;},0))/2;

class Model{
 private lists=new Map<Finish,T.BufferGeometry[]>();
 private base=new T.Matrix4();
 /** Following parts are placed in the frame of a plan item (local +z = its front). */
 at(x:number,z:number,ry=0){this.base.makeRotationY(ry).setPosition(x,0,z);return this;}
 add(f:Finish,g:T.BufferGeometry){const n=g.index?g.toNonIndexed():g;for(const k of Object.keys(n.attributes))if(!['position','normal','uv'].includes(k))n.deleteAttribute(k);n.applyMatrix4(this.base);let l=this.lists.get(f);if(!l)this.lists.set(f,l=[]);l.push(n);}
 box(f:Finish,x:number,y:number,z:number,w:number,h:number,d:number,ry=0){if(w<=0||h<=0||d<=0)return;const g=metricBox(w,h,d);if(ry)g.rotateY(ry);g.translate(x,y,z);this.add(f,g);}
 cyl(f:Finish,x:number,y:number,z:number,r:number,h:number,r2=r,n=20){const g=new T.CylinderGeometry(r,r2,h,n);g.translate(x,y,z);this.add(f,g);}
 ball(f:Finish,x:number,y:number,z:number,rx:number,ry=rx,rz=rx){const g=new T.SphereGeometry(1,10,7);g.scale(rx,ry,rz);g.translate(x,y,z);this.add(f,g);}
 done(){const out:Geos={};for(const [k,l] of this.lists){const g=mergeGeometries(l);if(g)out[k]=g;l.forEach(x=>x.dispose());}return out;}
}

function chair(m:Model,w=.46,f:Finish='fabric'){
 for(const s of [-1,1])for(const t of [-1,1])m.box('dark',s*(w/2-.03),.22,t*(w/2-.03),.035,.44,.035);
 m.box(f,0,.46,0,w,.07,w);m.box(f,0,.68,-w/2+.03,w,.4,.06);
}
function lounge(m:Model,w:number,d:number,f:Finish){
 m.box('dark',0,.07,0,w-.06,.14,d-.06);m.box(f,0,.28,.04,w-.2,.28,d-.12);m.box(f,0,.5,-d/2+.09,w,.56,.18);
 for(const s of [-1,1])m.box(f,s*(w/2-.07),.36,.02,.14,.44,d-.06);
}
function sofa(m:Model,w:number,d:number,f:Finish,arms=true){
 const n=Math.max(1,Math.round(w/.72));m.box('dark',0,.07,0,w-.04,.14,d-.08);m.box(f,0,.6,-d/2+.1,w,.62,.2);
 for(let i=0;i<n;i++){m.box(f,-w/2+(i+.5)*w/n,.31,.08,w/n-.02,.32,d-.22);m.box(f,-w/2+(i+.5)*w/n,.62,-d/2+.25,w/n-.04,.36,.12);}
 if(arms)for(const s of [-1,1])m.box(f,s*(w/2-.06),.4,0,.12,.5,d);
}
function counter(m:Model,w:number,d:number,h:number,body:Finish,top:Finish,lit=true){
 m.box('dark',0,.05,0,w-.06,.1,d-.08);m.box(body,0,h/2+.02,0,w,h-.1,d);m.box(top,0,h,0,w+.05,.045,d+.05);if(lit)m.box('glow',0,h-.04,d/2+.01,w,.015,.015);
}
function shelves(m:Model,w:number,d:number,h:number){
 const n=Math.max(1,Math.round(w/.9));m.box('dark',0,h/2,-d/2+.02,w,h,.04);m.box('dark',0,.4,0,w,.8,d);m.box('dark',0,h-.1,0,w+.04,.2,d+.04);
 for(let i=0;i<=n;i++)m.box('dark',-w/2+i*w/n,h/2,0,.04,h,d);
 for(let y=1.15;y<h-.3;y+=.4){m.box('dark',0,y,0,w,.03,d-.02);m.box('glow',0,y-.025,-d/2+.06,w-.08,.012,.012);
  for(let i=0;i<n;i++)for(let k=0;k<3;k++)if((i*7+k*5+Math.round(y*10))%4)m.box(k%2?'leather':'white',-w/2+(i+.25+k*.24)*w/n,y+.12,-.02,w/n*.14,.17+.05*((i+k)%3),d*.5);}
}
function plant(m:Model,x:number,z:number,k=1){m.cyl('white',x,.18*k,z,.17*k,.36*k,.13*k);for(let i=0;i<7;i++){const a=i*2.4;m.ball('green',x+Math.cos(a)*.16*k,(.62+.13*(i%4))*k,z+Math.sin(a)*.16*k,.17*k,.21*k,.17*k);}}

/** Plan of the revision in use on a floor. */
export type FloorData=FloorPlan&{room:{edges?:string[]}};
export function planOf(floor:FloorDef):FloorData{const v=activeVersion(floor)!;return (floor.refine?floor.refine(v.id,v.data):v.data) as FloorData;}

const within=(poly:P2[],x:number,y:number)=>{let c=false;poly.forEach(([x1,y1],i)=>{const [x2,y2]=poly[(i+1)%poly.length];if((y1>y)!==(y2>y)&&x<(x2-x1)*(y-y1)/(y2-y1)+x1)c=!c;});return c;};
function item(m:Model,it:PlanItem,cut:boolean,outside:boolean){
 const {w,d,h}=it,k=it.catalogKey,top=cut?CUT:WALL;
 m.at(it.x,it.y,-it.rot*Math.PI/180);
 switch(k){
  case 'partition_wall':{const t=Math.min(h>2?WALL:h,top);m.box('wall',0,t/2,0,w,t,d);if(t===CUT)m.box('cap',0,t+.006,0,w,.012,d);return;}
  case 'column_square':m.box(outside?'facade':'dark',0,top/2,0,w+.02,top,d+.02);if(cut)m.box('cap',0,top+.008,0,w+.02,.014,d+.02);return;
  case 'door_single':case 'door_double':{const dh=Math.min(2.15,top),n=k==='door_double'?2:1,lw=w/n,ang=.55;
   for(const s of [-1,1])m.box('dark',s*(w/2-.03),dh/2,0,.07,dh,.14);
   if(!cut){m.box('dark',0,dh+.03,0,w,.07,.14);m.box('wall',0,(dh+WALL)/2+.03,0,w,WALL-dh-.07,.1);}
   for(let i=0;i<n;i++){const s=i?1:-1,a=s*ang,cx=s*(w/2-.05)-s*Math.cos(ang)*lw/2;m.box(n===2?'glass':'wood',cx,dh/2,Math.sin(ang)*lw/2,lw-.08,dh-.04,.045,a);}
   return;}
  case 'elevator_door_bank':{const t=top;for(const s of [-1,1])m.box('shaft',s*(w/2-.06),t/2,0,.12,t,d);m.box('shaft',0,t/2,-d/2+.06,w,t,.12);
   for(const s of [-1,1])m.box('shaft',s*(w/2-(w-1.1)/4),t/2,d/2-.06,(w-1.1)/2,t,.12);if(!cut)m.box('shaft',0,2.65,d/2-.06,1.1,1.1,.12);
   const dh=Math.min(2.1,t);for(const s of [-1,1])m.box('brass',s*.275,dh/2,d/2-.07,.54,dh,.04);m.box('steel',0,.04,0,w-.3,.08,d-.3);if(cut)for(const s of [-1,1])m.box('cap',s*(w/2-.06),t+.006,0,.12,.012,d);return;}
  case 'staircase_fire_exit':{if(Number(it.params?.flights)===1){const L=Number(it.params?.landing)||.6,run=(w-L)/10;for(let i=0;i<10;i++){const y=(i+1)*.18;m.box('granite',w/2-run*(i+.5),y/2,0,run,y,d);}m.box('granite',-w/2+L/2,.9,0,L,1.8,d);return;}
   const n=10,rise=.18,lw=w>=d?d/2:w/2,run=(Math.max(w,d)-.95)/n,long=w>=d;
   const put=(u:number,v:number,y:number,du:number,dv:number,t:number)=>long?m.box('granite',u,y,v,du,t,dv):m.box('granite',v,y,u,dv,t,du);const L=Math.max(w,d);
   for(let i=0;i<n;i++){const y=(i+1)*rise,u=L/2-run*(i+.5);put(u,-lw/2,y/2,run,lw-.06,y);const y2=1.8+(i+1)*rise,u2=-L/2+.95+run*(i+.5);if(!cut)put(u2,lw/2,y2-.11,run,lw-.06,.22);else if(y2<2.6)put(u2,lw/2,y2-.11,run,lw-.06,.22);}
   put(-L/2+.475,0,1.71,.95,lw*2,.18);return;}
  case 'dining_table_2':case 'side_table':case 'lounge_table':case 'round_decor_table':case 'neutral_table':{const th=k==='lounge_table'?.42:Math.min(h||.75,.8),round=(it as {shape?:string}).shape==='round'||Math.abs(w-d)<.05&&k!=='neutral_table';
   if(round){const r=w/2;m.cyl(k==='round_decor_table'?'stone':'wood',0,th-.02,0,r,.04,r,32);m.cyl('brass',0,th/2,0,.04,th,.05);m.cyl('dark',0,.02,0,r*.55,.04,r*.6,28);}
   else{m.box('wood',0,th-.02,0,w,.045,d);for(const s of [-1,1])for(const t of [-1,1])m.box('dark',s*(w/2-.05),th/2,t*(d/2-.05),.045,th-.04,.045);}
   if(k==='round_decor_table'){m.cyl('dark',0,th+.12,0,.09,.22,.06);for(let i=0;i<8;i++){const a=i*2.4;m.ball(i%2?'white':'green',Math.cos(a)*.17,th+.34+.06*(i%3),Math.sin(a)*.17,.1);}}
   else if(k!=='lounge_table'&&k!=='side_table')m.cyl('white',0,th+.012,0,.09,.012);return;}
  case 'dining_chair':chair(m);return;
  case 'armchair':lounge(m,w,d,'leather');return;
  case 'bar_stool':m.cyl('leather',0,.72,0,.19,.09);m.cyl('brass',0,.36,0,.025,.7);m.cyl('brass',0,.015,0,.19,.03);return;
  case 'office_chair':m.cyl('dark',0,.24,0,.03,.42);m.cyl('dark',0,.04,0,.24,.05);m.box('leather',0,.47,0,.48,.08,.48);m.box('leather',0,.76,-.22,.46,.5,.07);return;
  case 'sofa_banquette':case 'sofa_lounge':sofa(m,w,d,'leather',k==='sofa_lounge');return;
  case 'curved_booth':{const r=Math.min(w,d*1.4)/2,s=new T.Shape();s.absarc(0,0,r,0,Math.PI,false);s.absarc(0,0,r-.5,Math.PI,0,true);const seat=new T.ExtrudeGeometry(s,{depth:.42,bevelEnabled:false,curveSegments:24});seat.rotateX(-Math.PI/2);seat.translate(0,0,d/2-.1);m.add('leather',seat);
   const b=new T.Shape();b.absarc(0,0,r,0,Math.PI,false);b.absarc(0,0,r-.16,Math.PI,0,true);const back=new T.ExtrudeGeometry(b,{depth:.9,bevelEnabled:false,curveSegments:24});back.rotateX(-Math.PI/2);back.translate(0,0,d/2-.1);m.add('leather',back);return;}
  case 'reception_desk':case 'reception_cashier':case 'bar_counter':case 'coffee_bar':counter(m,w,d,Math.min(h,1.1),'dark','stone');return;
  case 'coffee_counter':case 'credenza_sideboard':case 'lobby_console':case 'waiter_station':case 'display_island':if(h>1.4){m.box('dark',0,Math.min(h,top)/2,0,w,Math.min(h,top),d);return;}counter(m,w,d,h,'dark','stone',false);return;
  case 'showcase_cabinet':case 'storage_shelf':if(cut){m.box('dark',0,CUT/2,0,w,CUT,d);m.box('cap',0,CUT+.006,0,w,.012,d);m.box('glow',0,.82,d/2+.005,w-.06,.02,.012);}else shelves(m,w,d,Math.min(h,WALL-.05));return;
  case 'office_desk':m.box('wood',0,.73,0,w,.04,d);for(const s of [-1,1])m.box('dark',s*(w/2-.03),.36,0,.04,.7,d-.06);m.box('dark',0,.98,-d/2+.14,.5,.3,.03);return;
  case 'planter_divider':{m.box('dark',0,.3,0,w,.6,d);const n=Math.max(2,Math.round(w/.22));for(let i=0;i<n;i++)m.ball('green',-w/2+(i+.5)*w/n,.74+.07*(i%3),0,.16,.22,Math.min(.17,d*.6));return;}
  case 'bed':m.box('dark',0,.12,0,w,.22,d);m.box('white',0,.4,.03,w-.06,.3,d-.1);m.box('wood',0,.7,-d/2+.05,w+.1,1.0,.1);return;
  case 'nightstand':case 'minibar':case 'tv_console':case 'luggage_bench':case 'writing_desk':m.box('dark',0,Math.min(h,.9)/2,0,w,Math.min(h,.9),d);return;
  case 'wardrobe':case 'locker_bank':case 'aquarium_cabinet':case 'fridge':m.box('dark',0,Math.min(h,top)/2,0,w,Math.min(h,top),d);return;
  case 'bathtub':m.ball('white',0,.28,0,w/2,.3,d/2);return;
  case 'shower':m.box('glass',0,1,0,w,2,d);return;
  case 'massage_bed':case 'gym_bench':m.box('leather',0,h/2,0,w,h,d);return;
  case 'floor_mat':m.box('fabric',0,.04,0,w,.08,d);return;
  case 'meeting_table':m.box('wood',0,h-.03,0,w,.05,d);m.box('dark',0,(h-.05)/2,0,Math.max(.1,w-.5),h-.05,Math.max(.1,d-.5));return;
  case 'tree_planter':m.box('stone',0,.3,0,w,.6,d);m.ball('green',0,1.6,0,w*.8,.8,d*.8);return;
  case 'sun_lounger':m.box('white',0,.3,0,w,.12,d);return;
  case 'car':m.box('dark',0,.45,0,w,.6,d);m.box('glass',0,.95,-.1,w-.2,.4,d*.5);return;
  case 'wc_toilet':m.ball('white',0,.3,.08,.19,.16,.25);m.box('white',0,.55,-d/2+.1,.38,.5,.16);return;
  case 'wc_urinal':m.box('white',0,.75,0,.34,.6,.28);return;
  case 'wc_lavabo':m.box('stone',0,.78,0,w,.14,d);m.ball('white',0,.88,.02,Math.min(.2,w*.35),.07,.15);return;
  case 'floor_drain':case 'heating_lamp_ceiling':return;
  case 'exhaust_hood':if(!cut)m.box('steel',0,2.25,0,w,.5,d);return;
  default:{const t=Math.min(h||.9,top);m.box('steel',0,t/2,0,w,t,d);m.box('dark',0,t*.5,d/2+.004,w-.06,.02,.01);if(t<1.1)m.box('steel',0,t+.012,0,w+.02,.03,d+.02);}
 }
}

/** Outer walls: solid stretches in facade stone, glazing with dark mullions, the entrance as glass doors. */
function shell(m:Model,floor:FloorDef,outline:P2[],kinds:string[]|undefined,cut:boolean){
 const h=cut?CUT:WALL;
 outline.forEach((a,i)=>{const b=outline[(i+1)%outline.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.01)return;
  const kind=kinds?.[i]??(floor.glazedEdge?.(a,b)?'glazed':'solid');m.at((a[0]+b[0])/2,(a[1]+b[1])/2,-Math.atan2(b[1]-a[1],b[0]-a[0]));
  if(kind==='parapet'){const ph=Math.min(h,1.1);m.box('facade',0,.225,0,len+.12,.45,.2);m.box('glass',0,(ph+.45)/2,0,len,ph-.45,.02);m.box('frame',0,ph-.02,0,len+.12,.05,.09);return;}
  if(kind==='solid'){m.box('facade',0,h/2,-.03,len+.16,h,.14);m.box('wall',0,h/2,.06,len+.1,h,.05);if(cut)m.box('cap',0,h+.006,0,len+.16,.012,.2);return;}
  const n=Math.max(1,Math.round(len/(kind==='door'?1.1:1.45)));
  m.box('glass',0,h/2,0,len,h-.06,.03);m.box('frame',0,.06,0,len+.04,.12,.12);m.box('frame',0,h-(cut?.02:.1),0,len+.04,cut?.04:.2,.14);if(!cut)m.box('frame',0,2.4,0,len,.05,.08);
  for(let j=len>.8?0:1;j<=(len>.8?n:0);j++)m.box('frame',-len/2+j*len/n,h/2,0,.06,h,.11);});
 m.at(0,0);
}
function exterior(m:Model,floor:FloorDef){
 const e=floor.decor?.exterior;if(!e)return;const drop=-e.street,s=e.steps,n=s.risers-1,run=(s.x1-s.x0)/n,rise=drop/s.risers,cy=(s.y0+s.y1)/2,depth=s.y1-s.y0;m.at(0,0);
 const t=new T.ExtrudeGeometry(shapeOf(e.terrace),{depth:drop,bevelEnabled:false});t.rotateX(-Math.PI/2);t.translate(0,-drop,0);m.add('granite',t);
 for(let i=0;i<n;i++){const top=-rise*(i+1);m.box('granite',s.x0+run*(i+.5),(top-drop)/2,cy,run,top+drop,depth);m.box('brass',s.x0+run*(i+1)-.02,top+.003,cy,.03,.008,depth-.1);}
 for(const z of [s.y0+.1,s.y1-.1])for(let i=0;i<=4;i++)m.box('brass',s.x0+(s.x1-s.x0)*i/4,-drop*i/4+.45,z,.03,.95,.03);
 for(const q of e.planters){m.at(q.x,q.y,-(q.rot||0)*Math.PI/180);m.box('stone',0,(.42-drop)/2,0,q.w,.42+drop,q.d);const k=Math.round(q.w/.24);for(let i=0;i<k;i++)m.ball('green',-q.w/2+(i+.5)*q.w/k,.56+.05*(i%2),0,.17,.2,q.d*.42);}
 m.at(0,0);if(e.column)m.box('stone',e.column[0],(WALL-drop)/2,e.column[1],e.column[2],WALL+drop,e.column[3]);
 if(e.lift){m.at(e.lift.x,e.lift.y);m.box('dark',0,-.03,0,e.lift.w-.06,.06,e.lift.d-.06);for(const u of [-1,1])for(const v of [-1,1])m.box('brass',u*(e.lift.w/2-.03),(1.1-drop)/2,v*(e.lift.d/2-.03),.05,1.1+drop,.05);for(const v of [-1,1])m.box('glass',0,.5-drop/2,v*(e.lift.d/2-.03),e.lift.w-.1,1.1+drop,.02);}
 m.at(0,0);
}

const cache=new Map<string,StoreyModel>();
/** Model of a storey, or null when its drawing has not been supplied. */
export function storeyModel(floor:FloorDef,cut:boolean):StoreyModel|null{
 if(!hasDrawing(floor))return null;
 const version=activeVersion(floor)!,key=floor.id+version.id+cut,hit=cache.get(key);if(hit)return hit;
 const data=planOf(floor),outline=data.room.walls as P2[],items=[...data.items,...version.extras] as PlanItem[],m=new Model();
 shell(m,floor,outline,data.room.edges,cut);let seats=0;
 for(const it of items){item(m,it,cut,!within(outline,it.x,it.y));
  if(it.catalogKey==='dining_table_2'){seats+=it.seats?.length||2;for(const c of looseChairs(it)){m.at(c.point[0],c.point[1],Math.atan2(it.x-c.point[0],it.y-c.point[1]));floor.decor?lounge(m,.6,.6,'fabric'):chair(m);}}
  else if(it.catalogKey==='bar_stool'||it.catalogKey==='armchair')seats++;}
 m.at(0,0);for(const p of floor.decor?.plants||[])plant(m,p.x,p.y,p.scale);
 exterior(m,floor);
 const out={geos:m.done(),outline,area:areaOf(outline),seats,items:items.length};cache.set(key,out);return out;
}
/** Lift shafts and stairs of a floor, to show that the storeys line up. */
export const shaftsOf=(floor:FloorDef):P2[]=>hasDrawing(floor)?planOf(floor).items.filter(i=>i.catalogKey==='elevator_door_bank').map(i=>[i.x,i.y] as P2):[];
