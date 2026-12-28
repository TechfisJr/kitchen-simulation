import {onWarm,useWarmup} from './shaderWarmup';
import {useEffect,useMemo,useRef} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {plan,expand} from '../data/layout';
import {PALETTE} from '../data/themes';
import {CEILING_HEIGHT} from '../data/realistic';
import * as kit from './themeKit';
import * as truc from './truc';
import {useCeiling,useWallMode} from './realView';
import {useLightingMode} from './lightingMode';
import {useRealism} from './RealismFX';
import {useGame} from '../game/store';

/* =====================================================================
 * Trúc theme (floor 3): the pieces of the bamboo-forest restaurant photos that are not plan items.
 *  - bamboo cladding of the free-standing dining columns: six tiers of culms, each tier flaring a little,
 *    brass rings between tiers, a bronze plinth and a green uplight pool on the floor
 *  - woven bamboo serpents winding under the dark ceiling, lit from inside, with brass ceiling rings
 *  - the backlit sơn mài wall behind the bar, the moon mural over the west banquette
 *  - a brass rack over the kitchen pass with copper pots, plates and hanging glasses
 *  - reflections of the room itself (a cube capture of the lit hall) instead of a bright studio environment
 * Serpent paths and rings are drawing metres (expanded like the plan); plan items are already in world metres.
 * Nothing here is pickable or an obstacle.
 * ===================================================================== */

const item=(id:string)=>plan.items.find(i=>i.id===id);
const noPick=(o:T.Object3D)=>{o.traverse(c=>{c.raycast=()=>{};});return o;};
const disposeTree=(o:T.Object3D)=>o.traverse(c=>{if(c instanceof T.Mesh&&!c.userData.shared)c.geometry.dispose();});
function rng(seed:number){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}

/* ---------- bamboo columns ---------- */
/** Free-standing dining columns get bamboo; piers inside walls, the display island or the bar wall get carved plaster. */
export const BAMBOO_COLUMNS=new Set(['col_hall_n1','col_hall_n2','col_5b','col_4a','col_p23','col_3a','col_3b']);

/** Closed superellipse (|x/a|^n + |z/b|^n = 1) resampled at equal arc length: points with outward normals. */
function squircleRing(a:number,b:number,spacing:number,n=4){
 const fine:[number,number][]=[];const N=900;
 for(let i=0;i<N;i++){const t=i/N*Math.PI*2,c=Math.cos(t),s=Math.sin(t);fine.push([a*Math.sign(c)*Math.pow(Math.abs(c),2/n),b*Math.sign(s)*Math.pow(Math.abs(s),2/n)]);}
 const cum=[0];for(let i=1;i<=N;i++){const p=fine[i%N],q=fine[i-1];cum.push(cum[i-1]+Math.hypot(p[0]-q[0],p[1]-q[1]));}
 const L=cum[N],count=Math.max(8,Math.round(L/spacing)),out:{x:number;z:number;nx:number;nz:number}[]=[];
 let j=0;
 for(let k=0;k<count;k++){const d=k*L/count;while(cum[j+1]<d)j++;const f=(d-cum[j])/(cum[j+1]-cum[j]),p=fine[j],q=fine[(j+1)%N];
  const x=p[0]+(q[0]-p[0])*f,z=p[1]+(q[1]-p[1])*f,tx=q[0]-p[0],tz=q[1]-p[1],tl=Math.hypot(tx,tz)||1;
  out.push({x,z,nx:tz/tl,nz:-tx/tl});}
 // Normals point outward for a counter-clockwise loop in (x,z); flip if needed.
 if(out[0].x*out[0].nx+out[0].z*out[0].nz<0)for(const o of out){o.nx=-o.nx;o.nz=-o.nz;}
 return {pts:out,length:L};
}
/** One culm, unit radius and height: cut just above a node at the foot, a node ridge at the top. */
let culmGeo:T.BufferGeometry|null=null;
function culmGeometry(){
 if(culmGeo)return culmGeo;
 const prof:[number,number][]=[[.8,0],[.97,.006],[1.07,.022],[1,.045],[.985,.3],[.99,.7],[1,.93],[1.08,.962],[1.02,.982],[.86,1]];
 culmGeo=new T.LatheGeometry(prof.map(([r,y])=>new T.Vector2(r,y)),10);return culmGeo;
}
const bronze=()=>kit.wood(PALETTE!.woodDark,.5);
/** Bamboo cladding round a W x D column, floor to h (local origin at the column foot). */
export function bambooColumn(W:number,D:number,h:number,seed:number){
 // lean: each tier flares out like a cone frustum (the photos' saw-tooth silhouette).
 const g=new T.Group(),r=rng(seed),rad=.034,lean=.04,plinth=.075;
 const tiers=h>2?6:Math.max(1,Math.round(h/.5)),tierH=(h-plinth-.012)/tiers,k=Math.pow(2,1/4);
 const a0=(W/2+.012)*k,b0=(D/2+.012)*k,grow=.011;
 // Dark core behind the culms (reads as shadow in the gaps).
 const core=new T.Mesh(kit.metricBox(W,h,D),new T.MeshStandardMaterial({color:'#120f0c',roughness:.95}));core.position.y=h/2;g.add(core);
 const rings=Array.from({length:tiers},(_,t)=>squircleRing(a0+t*grow+rad,b0+t*grow+rad,rad*1.96));
 const total=rings.reduce((s,q)=>s+q.pts.length,0);
 // batchSkip: the Equipment StaticBatch would otherwise bake the instanced culms into one unit-size culm.
 const mesh=new T.InstancedMesh(culmGeometry(),truc.culm(),total);mesh.userData.shared=true;mesh.userData.batchSkip=true;
 const m=new T.Matrix4(),q=new T.Quaternion(),spin=new T.Quaternion(),pos=new T.Vector3(),scl=new T.Vector3(),axis=new T.Vector3(),up=new T.Vector3(0,1,0),col=new T.Color();
 let i=0;
 rings.forEach((ring,t)=>{const y0=plinth+t*tierH;
  for(const p of ring.pts){
   const rr=rad*(.9+r()*.18),phi=Math.atan2(lean*(.8+r()*.4),tierH);
   axis.set(p.nz,0,-p.nx).normalize();q.setFromAxisAngle(axis,phi);spin.setFromAxisAngle(up,r()*Math.PI*2);q.multiply(spin);
   pos.set(p.x,y0+.004,p.z);scl.set(rr,tierH-.008,rr);m.compose(pos,q,scl);mesh.setMatrixAt(i,m);
   // Culm to culm: most olive, some yellower, a few deep green.
   const tone=(r()<.15?.72:.88)+r()*.24,yel=r()<.25?1.12:1;col.setRGB(tone*yel*(.94+r()*.1),tone,tone*(.84+r()*.12));mesh.setColorAt(i,col);i++;}
 });
 mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
 mesh.castShadow=false;mesh.receiveShadow=true;g.add(mesh);
 // Brass rings over every joint between tiers, and at the top.
 const brassGeos:T.BufferGeometry[]=[];
 const loop=(a:number,b:number,y:number,tube:number)=>{const s=squircleRing(a,b,.04);const pts=s.pts.map(p=>new T.Vector3(p.x,y,p.z));
  const curve=new T.CatmullRomCurve3(pts,true,'centripetal');const tg=new T.TubeGeometry(curve,Math.max(48,pts.length),tube,6,true);brassGeos.push(tg.index?tg.toNonIndexed():tg);};
 for(let t=1;t<=tiers;t++){const a=a0+(t-1)*grow+lean+rad*2.05,b=b0+(t-1)*grow+lean+rad*2.05,y=plinth+t*tierH;loop(a,b,Math.min(y,h-.01),.0075);}
 const brass=new T.Mesh(mergeGeometries(brassGeos),kit.brass());brassGeos.forEach(x=>x.dispose());g.add(brass);
 // Bronze plinth: a squircle band round the foot.
 const outer=squircleRing(a0+rad*2+.012,b0+rad*2+.012,.03).pts,inner=squircleRing(a0-.01,b0-.01,.03).pts;
 const shape=new T.Shape(outer.map(p=>new T.Vector2(p.x,p.z)));shape.holes.push(new T.Path(inner.map(p=>new T.Vector2(p.x,p.z)).reverse()));
 const pg=new T.ExtrudeGeometry(shape,{depth:plinth,bevelEnabled:true,bevelThickness:.004,bevelSize:.004,bevelSegments:1,steps:1});pg.rotateX(Math.PI/2);pg.translate(0,plinth,0);
 const pl=new T.Mesh(pg,bronze());pl.receiveShadow=true;g.add(pl);
 // Uplight slot on the plinth top, and the green pool it throws on the floor.
 const slot=squircleRing(a0+rad,b0+rad,.03).pts.map(p=>new T.Vector3(p.x,plinth+.002,p.z));
 const sc=new T.CatmullRomCurve3(slot,true,'centripetal'),sg=new T.TubeGeometry(sc,96,.006,4,true);
 g.add(new T.Mesh(sg,kit.glow('#d8f08a',2.2)));
 const pool=new T.Mesh(new T.PlaneGeometry((a0+.7)*2,(b0+.7)*2),truc.uplightPool());pool.rotation.x=-Math.PI/2;pool.position.y=.004;g.add(pool);
 g.traverse(o=>{o.raycast=()=>{};});
 return g;
}
export function BambooColumn({W,D,h,seed}:{W:number;D:number;h:number;seed:number}){
 const obj=useMemo(()=>bambooColumn(W,D,h,seed),[W,D,h,seed]);
 useEffect(()=>()=>disposeTree(obj),[obj]);
 return <primitive object={obj}/>;
}

/* ---------- woven serpents ---------- */
type P3=[number,number,number];
/** Centre lines in drawing metres with the centre height; the tube radius is 0.3 m, so the bottom stays above 2.3 m
 *  and the top below the brass rings (3.10 m). Each path keeps 0.5 m clear of the clad columns and 0.6 m of the
 *  glazing (curtains) and never crosses another one (no room to pass over under a 3.2 m ceiling). */
const SERPENTS:P3[][]=[
 // Over the bar, round the flower table at the entry, across the communal row and two loops in the east room.
 [[9.4,10.0,2.74],[7.9,9.35,2.62],[6.75,8.3,2.78],[7.2,6.95,2.64],[8.8,6.7,2.78],[10.2,7.25,2.64],[11.4,8.0,2.78],[12.7,8.85,2.62],
  [14.2,9.5,2.78],[15.8,9.15,2.64],[16.6,7.6,2.78],[16.35,5.95,2.64],[17.25,4.65,2.78],[18.8,4.85,2.64],[19.7,6.25,2.78],[19.6,8.05,2.64],[18.75,9.25,2.74]],
 // Along the north banquette.
 [[14.6,4.3,2.72],[15.3,3.4,2.62],[16.4,3.15,2.76],[16.75,3.6,2.68]],
 // South: over the west sofa tables, the lounge, then a loop round the round table.
 [[6.0,14.4,2.74],[7.6,14.95,2.62],[9.2,14.45,2.78],[10.3,13.4,2.64],[11.75,13.05,2.78],[12.55,13.75,2.66],[12.35,14.95,2.78],[12.45,16.35,2.64],
  [12.95,17.35,2.78],[14.0,17.45,2.64],[14.55,16.55,2.78],[14.25,15.55,2.66],[14.65,14.95,2.74]],
];
/** Brass ceiling rings [x, y, radius] (drawing metres). */
const RINGS:[number,number,number][]=[[12.5,8.22,1.45],[17.15,7.15,1.3],[13.41,16.42,1.12],[8.92,7.95,.95],[7.3,14.1,1.05]];
const TUBE_R=.3,WEAVE=.42;

function serpentGeometry(path:P3[]){
 const pts=path.map(([x,y,hh])=>{const [wx,wz]=expand(x,y);return new T.Vector3(wx,hh,wz);});
 const curve=new T.CatmullRomCurve3(pts,false,'centripetal',.5),len=curve.getLength();
 const segs=Math.ceil(len/.05),tube=new T.TubeGeometry(curve,segs,TUBE_R,22,false);
 // The weave tile is square: a whole number of tiles round the tube, the same tile size along it.
 const uv=tube.getAttribute('uv'),around=Math.max(1,Math.round(2*Math.PI*TUBE_R/WEAVE)),tile=2*Math.PI*TUBE_R/around;
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*len/tile,uv.getY(i)*around);
 const core=new T.TubeGeometry(curve,Math.ceil(len/.15),.17,10,false);
 // Ceiling wash: a 1.5 m band on the ceiling over the centre line.
 const n=Math.ceil(len/.1),pos:number[]=[],uvs:number[]=[],idx:number[]=[],y=CEILING_HEIGHT-.008;
 for(let i=0;i<=n;i++){const t=i/n,p=curve.getPointAt(t),d=curve.getTangentAt(t),l=Math.hypot(d.x,d.z)||1,nx=-d.z/l,nz=d.x/l;
  pos.push(p.x+nx*.75,y,p.z+nz*.75,p.x-nx*.75,y,p.z-nz*.75);uvs.push(t*len/1.2,0,t*len/1.2,1);
  if(i<n){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}}
 const wash=new T.BufferGeometry();wash.setAttribute('position',new T.Float32BufferAttribute(pos,3));wash.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));wash.setIndex(idx);
 // Open mouths, finished with two bound bamboo hoops (as in the photos).
 const hoops:T.BufferGeometry[]=[],z=new T.Vector3(0,0,1);
 for(const [t,sgn] of [[0,1],[1,-1]] as const){const p=curve.getPointAt(t),d=curve.getTangentAt(t).normalize(),q=new T.Quaternion().setFromUnitVectors(z,d);
  for(const k of [.012,.055]){const h=new T.TorusGeometry(TUBE_R+.006,.011,6,48);h.applyQuaternion(q);h.translate(p.x+d.x*k*sgn,p.y+d.y*k*sgn,p.z+d.z*k*sgn);hoops.push(h.toNonIndexed());}}
 const hoop=mergeGeometries(hoops);hoops.forEach(x=>x.dispose());
 return {tube,core,wash,hoop};
}
function ceilingRing(x:number,y:number,R:number){
 const [wx,wz]=expand(x,y),g=new T.Group();
 const band=new T.Mesh(new T.CylinderGeometry(R,R,.1,128,1,true),kit.brass());band.position.y=CEILING_HEIGHT-.05;
 const lip=new T.Mesh(new T.TorusGeometry(R,.008,6,128),kit.brass());lip.rotation.x=Math.PI/2;lip.position.y=CEILING_HEIGHT-.1;
 const led=new T.Mesh(new T.TorusGeometry(R-.03,.007,6,128),kit.glow(PALETTE!.lamp,3));led.rotation.x=Math.PI/2;led.position.y=CEILING_HEIGHT-.018;
 // Inside the ring the ceiling is a dark mirror (the photos show the room reflected in it).
 const disc=new T.Mesh(new T.CircleGeometry(R-.004,96),new T.MeshStandardMaterial({color:'#1a1511',metalness:.9,roughness:.14,side:T.DoubleSide}));
 disc.rotation.x=Math.PI/2;disc.position.y=CEILING_HEIGHT-.004;
 g.add(band,lip,led,disc);g.position.set(wx,0,wz);return g;
}
function Serpents(){
 const group=useMemo(()=>{
  const g=new T.Group();
  for(const path of SERPENTS){const s=serpentGeometry(path);
   const outer=new T.Mesh(s.tube,truc.weaveOuter()),inner=new T.Mesh(s.tube,truc.weaveInner());
   outer.castShadow=false;inner.castShadow=false;outer.receiveShadow=false;
   g.add(outer,inner,new T.Mesh(s.core,truc.weaveCore()),new T.Mesh(s.wash,truc.ceilingWash()),new T.Mesh(s.hoop,truc.hoop()));}
  for(const [x,y,R] of RINGS)g.add(ceilingRing(x,y,R));
  return noPick(g);
 },[]);
 useEffect(()=>()=>disposeTree(group),[group]);
 return <primitive object={group}/>;
}

/* ---------- backlit lacquer wall behind the bar ---------- */
function LacquerWall(){
 const group=useMemo(()=>{
  const wall=item('w_bar_back');if(!wall)return null;
  const g=new T.Group(),p=PALETTE!,r=rng(77);
  // North face of the wall (the bartender's side).
  const face=wall.y-wall.d/2,rows=4,rowH=.36,y0=1.14,W=2.38,H=rows*rowH;
  g.position.set(wall.x,0,face);g.rotation.y=Math.PI;// local +z faces the bar (north)
  const box=(w:number,h:number,d:number,x:number,y:number,z:number,mat:T.Material)=>{const m=new T.Mesh(kit.metricBox(w,h,d),mat);m.position.set(x,y,z);m.receiveShadow=true;g.add(m);return m;};
  // Back bar: a low walnut cabinet with a black marble top; above it the lacquer wall of the photos.
  box(W+.2,.92,.3,0,.46,.15,kit.wood(p.woodDark,.45));
  const staves=Math.round((W+.2)/.11);for(let i=0;i<staves;i++){const st=new T.Mesh(new T.CylinderGeometry(.055,.055,.8,10,1,true,-Math.PI/2,Math.PI),kit.wood());st.position.set(-(W+.2)/2+.055+i*(W+.2-.11)/(staves-1),.5,.3);g.add(st);}
  box(W+.26,.04,.36,0,.94,.17,truc.marble(1.2));
  box(W+.2,.012,.02,0,.905,.31,kit.glow(p.lamp,2.4));
  // The light box: amber glass glowing behind the shelves, brightest under each shelf's LED.
  const glow=new T.Mesh(new T.BoxGeometry(W,H,.02),truc.lacquerGlow(rows));glow.position.set(0,y0+H/2,.01);g.add(glow);
  // Brass shelves with an LED under each front lip, brass uprights at the ends.
  for(let i=0;i<=rows;i++){const y=y0+i*rowH;box(W+.04,.022,.2,0,y,.1,kit.brass());if(i>0)box(W,.008,.012,0,y-.015,.19,kit.glow(p.lamp,2.2));}
  for(const sx of [-1,1])box(.03,H+.022,.2,sx*(W/2+.015),y0+H/2,.1,kit.brass());
  // Lacquer panels standing on the shelves: mixed widths and heights on two depths, a few overlapping, the
  // light box glowing in the gaps. Each panel crops its painting to its own proportions (some mirrored).
  const faces:T.BufferGeometry[]=[],backs:T.BufferGeometry[]=[];let n=0;
  for(let row=0;row<rows;row++){const base=y0+row*rowH+.011;let x=-W/2+.03+r()*.04,lane=r()<.5?0:1;
   while(x<W/2-.12){let pw=.24+r()*.2;if(x+pw>W/2-.03)pw=W/2-.03-x;if(pw<.12)break;
    const ph=rowH*(.62+r()*.28),z=lane?.12:.055+r()*.02,k=(n*5+row*3+Math.floor(r()*3))%12,[u0,v0,u1,v1]=truc.lacquerCell(k,pw/ph,r()<.4);n++;
    const pg=new T.PlaneGeometry(pw,ph),uv=pg.getAttribute('uv');for(let i=0;i<uv.count;i++)uv.setXY(i,u0+(u1-u0)*uv.getX(i),v0+(v1-v0)*uv.getY(i));
    pg.translate(x+pw/2,base+ph/2,z+.009);faces.push(pg);
    const bg=new T.BoxGeometry(pw,ph,.016);bg.translate(x+pw/2,base+ph/2,z);backs.push(bg.toNonIndexed());
    x+=pw+(r()<.3?-.04:.015+r()*.06);lane=1-lane;}}
  g.add(new T.Mesh(mergeGeometries(faces),truc.lacquer()),new T.Mesh(mergeGeometries(backs),new T.MeshStandardMaterial({color:'#1a0f08',roughness:.35})));
  return noPick(g);
 },[]);
 useEffect(()=>()=>{if(group)disposeTree(group);},[group]);
 return group?<primitive object={group}/>:null;
}

/* ---------- moon mural over the west banquette ---------- */
/** The wall behind the west banquette carries a pier half-way along; a carved-plaster feature wall is built out flush
 *  with the pier above the banquette back, and the long moon mural is set into it (photo 5). */
function MoonWall(){
 const group=useMemo(()=>{
  const wall=item('w_bar_back'),pier=item('col_p22_door');if(!wall)return null;
  const g=new T.Group(),p=PALETTE!;
  const south=wall.y+wall.d/2,front=pier?pier.y+pier.d/2:south+.12,depth=front-south,x0=wall.x-wall.w/2,x1=wall.x+wall.w/2;
  g.position.set((x0+x1)/2,0,south);// local +z faces south (the banquette)
  const W=x1-x0,bottom=.95,top=CEILING_HEIGHT-.006;
  const box=new T.Mesh(kit.metricBox(W,top-bottom,depth),truc.plaster());box.position.set(0,(top+bottom)/2,depth/2);box.receiveShadow=true;g.add(box);
  // Shadow reveal under the feature wall.
  const rev=new T.Mesh(kit.metricBox(W,.02,depth-.02),new T.MeshStandardMaterial({color:'#0e0b09',roughness:.9}));rev.position.set(0,bottom-.01,depth/2-.01);g.add(rev);
  const MW=Math.min(3.0,W-.3),MH=MW/truc.MOON_ASPECT,y=1.86;
  const frame=new T.Mesh(kit.metricBox(MW+.05,MH+.05,.03),kit.wood(p.woodDark,.5));frame.position.set(0,y,depth+.015);g.add(frame);
  const art=new T.Mesh(new T.PlaneGeometry(MW,MH),truc.moonMural());art.position.set(0,y,depth+.031);g.add(art);
  // Two slim brass picture lights.
  for(const s of [-1,1]){const arm=new T.Mesh(new T.CylinderGeometry(.01,.01,.12,8),kit.brass());arm.rotation.x=Math.PI/2;arm.position.set(s*MW*.25,y+MH/2+.1,depth+.06);
   const bar=new T.Mesh(new T.CylinderGeometry(.022,.022,.5,12),kit.brass());bar.rotation.z=Math.PI/2;bar.position.set(s*MW*.25,y+MH/2+.08,depth+.12);
   const led=new T.Mesh(new T.BoxGeometry(.46,.006,.02),kit.glow(p.lamp,3));led.position.set(s*MW*.25,y+MH/2+.058,depth+.12);g.add(arm,bar,led);}
  return noPick(g);
 },[]);
 useEffect(()=>()=>{if(group)disposeTree(group);},[group]);
 return group?<primitive object={group}/>:null;
}

/* ---------- black track spots ---------- */
/** Surface-mounted black tracks with cylinder spots on the dark ceiling (photos 1 and 3): one over the bartender's
 *  aisle aimed at the lacquer wall, one along the porcelain island aimed at its shelves. Only the lenses glow; the
 *  light itself is in the pieces they point at. */
function TrackLights(){
 const group=useMemo(()=>{
  const wall=item('w_bar_back'),island=item('it_display_island'),C=CEILING_HEIGHT,p=PALETTE!;
  const metal:T.BufferGeometry[]=[],lens:T.BufferGeometry[]=[],up=new T.Vector3(0,1,0);
  const put=(geo:T.BufferGeometry,list:T.BufferGeometry[],at:T.Vector3,q?:T.Quaternion)=>{if(q)geo.applyQuaternion(q);geo.translate(at.x,at.y,at.z);list.push(geo.index?geo.toNonIndexed():geo);};
  const track=(x0:number,x1:number,z:number,xs:number[],aim:(x:number,i:number)=>T.Vector3)=>{
   put(new T.BoxGeometry(x1-x0,.032,.036),metal,new T.Vector3((x0+x1)/2,C-.016,z));
   put(new T.BoxGeometry(.06,.04,.05),metal,new T.Vector3(x0-.03,C-.02,z));// feed
   xs.forEach((x,i)=>{
    put(new T.BoxGeometry(.05,.026,.04),metal,new T.Vector3(x,C-.045,z));// adapter
    put(new T.CylinderGeometry(.006,.006,.035,8),metal,new T.Vector3(x,C-.07,z));// stem
    const pivot=new T.Vector3(x,C-.1,z),q=new T.Quaternion().setFromUnitVectors(up,aim(x,i).sub(pivot).normalize());
    const body=new T.CylinderGeometry(.034,.034,.13,20,1,true);body.translate(0,.02,0);put(body,metal,pivot,q);
    const back=new T.CircleGeometry(.034,20);back.rotateX(Math.PI/2);back.translate(0,-.045,0);put(back,metal,pivot,q);
    const ln=new T.CircleGeometry(.026,20);ln.rotateX(-Math.PI/2);ln.translate(0,.062,0);put(ln,lens,pivot,q);
   });
  };
  if(wall){const face=wall.y-wall.d/2;track(wall.x-1.15,wall.x+1.15,face-.75,[-.95,-.48,0,.48,.95].map(d=>wall.x+d),x=>new T.Vector3(x,1.75,face));}
  // The island wraps two piers: the track spans the open bay between them.
  if(island){const a=item('col_p23_pier'),b=item('col_4b'),x0=a?a.x+a.w/2:island.x-1.5,x1=b?b.x-b.w/2:island.x+1.5;
   track(x0,x1,island.y,[0,1,2,3].map(i=>x0+(x1-x0)*(i+.5)/4),(x,i)=>new T.Vector3(x,1.9,island.y+(i%2?.45:-.45)));}
  if(!metal.length)return null;
  // Satin black powder coat: on the near-black ceiling the tracks only read by the room caught along their edges.
  const black=truc.blackMetal().clone();black.side=T.DoubleSide;black.roughness=.26;black.metalness=.75;black.color.set('#1d1c1b');
  const g=new T.Group();g.add(new T.Mesh(mergeGeometries(metal),black),new T.Mesh(mergeGeometries(lens),kit.glow(p.lamp,3)));
  return noPick(g);
 },[]);
 // The black metal is this component's own clone (double-sided for the open tubes); the lens glow is shared.
 useEffect(()=>()=>{if(!group)return;disposeTree(group);((group.children[0] as T.Mesh).material as T.Material).dispose();},[group]);
 return group?<primitive object={group}/>:null;
}

/* ---------- brass rack over the kitchen pass ---------- */
function PotRack(){
 const group=useMemo(()=>{
  const pass=item('k_pass');if(!pass)return null;
  const g=new T.Group(),r=rng(31),L=Math.min(3.3,pass.w-.5),D=.34,low=2.02,high=2.4;
  g.position.set(pass.x,0,pass.y);
  const brass=kit.brass(),parts:T.BufferGeometry[]=[];
  const rod=(x:number,y:number,z:number,len:number,axis:'x'|'y'|'z',rad=.011)=>{const c=new T.CylinderGeometry(rad,rad,len,10);if(axis==='x')c.rotateZ(Math.PI/2);if(axis==='z')c.rotateX(Math.PI/2);c.translate(x,y,z);parts.push(c.toNonIndexed());};
  for(const y of [low,high])for(const z of [-D/2,D/2])rod(0,y,z,L,'x');
  for(const x of [-L/2,-L/6,L/6,L/2])for(const z of [-D/2,D/2])rod(x,(low+CEILING_HEIGHT)/2,z,CEILING_HEIGHT-low,'y',.009);
  for(const x of [-L/2,L/2])for(const y of [low,high])rod(x,y,0,D,'z');
  // Top shelf: slatted brass.
  for(let i=0;i<7;i++)rod(0,high+.012,-D/2+.03+i*(D-.06)/6,L,'x',.006);
  g.add(new T.Mesh(mergeGeometries(parts),brass));
  // On the shelf: stacks of plates and copper pots.
  const plates:T.BufferGeometry[]=[],copperG:T.BufferGeometry[]=[];
  for(let x=-L/2+.2;x<L/2-.15;x+=.26+r()*.12){
   if(r()<.5){const n=6+Math.floor(r()*8);for(let k=0;k<n;k++){const pl=new T.CylinderGeometry(.13,.1,.016,28);pl.translate(x,high+.03+k*.018,(r()-.5)*.03);plates.push(pl.toNonIndexed());}}
   else{const R=.09+r()*.05,H=.1+r()*.08,pot=new T.LatheGeometry([new T.Vector2(0,0),new T.Vector2(R*.95,.004),new T.Vector2(R,.02),new T.Vector2(R,H),new T.Vector2(R*1.04,H+.006),new T.Vector2(R*.98,H+.008),new T.Vector2(R*.97,.02),new T.Vector2(0,.016)],28);
    pot.translate(x,high+.024,0);copperG.push(pot.toNonIndexed());const h=new T.TorusGeometry(.03,.007,6,12,Math.PI);h.rotateY(Math.PI/2);h.translate(x+R+.02,high+.024+H*.7,0);copperG.push(h.toNonIndexed());}
  }
  // Hanging under the low rail: saucepans on hooks, and rows of wine glasses upside down.
  const glasses:T.BufferGeometry[]=[];
  for(let x=-L/2+.15;x<L/2-.1;x+=.09){
   if(Math.abs(x)<L*.18||r()<.25){// a pan
    if(r()<.4){const R=.08+r()*.04,pan=new T.LatheGeometry([new T.Vector2(0,0),new T.Vector2(R,.004),new T.Vector2(R*1.02,.07),new T.Vector2(R*.99,.072),new T.Vector2(R*.97,.006),new T.Vector2(0,.004)],24);
     pan.rotateX(Math.PI/2);pan.translate(x,low-.2,-D/2+.02);copperG.push(pan.toNonIndexed());
     const handle=new T.CylinderGeometry(.008,.01,.18,8);handle.translate(x,low-.1,-D/2+.02);copperG.push(handle.toNonIndexed());x+=.12;}
    continue;}
   for(const z of [-.07,.07]){const gl=new T.LatheGeometry([new T.Vector2(.034,0),new T.Vector2(.036,.004),new T.Vector2(.004,.008),new T.Vector2(.004,.09),new T.Vector2(.03,.1),new T.Vector2(.042,.15),new T.Vector2(.036,.2),new T.Vector2(.033,.21)],16);
    gl.rotateX(Math.PI);gl.translate(x,low-.012,z);glasses.push(gl.toNonIndexed());}
  }
  g.add(new T.Mesh(mergeGeometries(plates),new T.MeshPhysicalMaterial({color:'#f4f1ea',roughness:.22,clearcoat:1,clearcoatRoughness:.04})));
  g.add(new T.Mesh(mergeGeometries(copperG),truc.copper()));
  if(glasses.length)g.add(new T.Mesh(mergeGeometries(glasses),kit.glass('#eef2f0',.28)));
  return noPick(g);
 },[]);
 useEffect(()=>()=>{if(group)disposeTree(group);},[group]);
 return group?<primitive object={group}/>:null;
}

/* ---------- the room's own reflections ---------- */
/** The studio and interior HDRIs are bright rooms: on polished black marble at a grazing angle they read as a white
 *  glare, and brass or glass reflect daylight that is not there. Trúc captures its own lit hall instead: a cube
 *  camera at eye level in the middle of the dining room (rendered without any environment, so only lamps, the
 *  woven serpents, uplights and the city at the windows light it), prefiltered like any environment map.
 *  Captured once the models and shaders are in, and again whenever the lighting or the cutaway changes. */
let roomEnv:T.WebGLRenderTarget|null=null;
function RoomReflections(){
 const {gl,scene}=useThree();
 const mode=useLightingMode(s=>s.mode),wallMode=useWallMode();
 const env=useRef<T.Texture|null>(null);
 useEffect(()=>{
  let dead=false;
  const capture=()=>{if(dead)return;
   const cube=new T.WebGLCubeRenderTarget(256,{type:T.HalfFloatType}),cam=new T.CubeCamera(.05,60,cube);
   const [x,z]=expand(12.3,9.6);cam.position.set(x,1.45,z);scene.add(cam);
   // The post chain turns autoClear off; every face must start clean. The floor mirror is drawn for the eye, not
   // for this camera: the floor falls back to plain stone meanwhile.
   // The environment is dimmed to nothing, not removed: without one every shader would be compiled a second time.
   const level=scene.environmentIntensity,clear=gl.autoClear,mirror=truc.floorMirror.on.value;
   scene.environmentIntensity=0;gl.autoClear=true;truc.floorMirror.on.value=0;
   cam.update(gl,scene);gl.autoClear=clear;scene.environmentIntensity=level;truc.floorMirror.on.value=mirror;scene.remove(cam);
   // A few texels hold point-light glints off the clear-coated marble (radiance 20-200): prefiltered they would
   // smear into white blotches, and the table lamps and light strips into smudges on the moon painting and the
   // curtains. Clamp every channel at .35 (positive half floats order like their bits), and hand the faces back as a
   // cube texture. PMREM mirrors x for a plain cube texture, so mirror each face and swap +X/-X first.
   const N=256,CAP=0x359a,ONE=0x3c00,raw=new Uint16Array(N*N*4),faces:T.DataTexture[]=[];
   for(let f=0;f<6;f++){gl.readRenderTargetPixels(cube,0,0,N,N,raw,f);const d=new Uint16Array(N*N*4);
    for(let y=0;y<N;y++)for(let x0=0;x0<N;x0++){const s=(y*N+x0)*4,t=(y*N+N-1-x0)*4;d[t]=Math.min(raw[s],CAP);d[t+1]=Math.min(raw[s+1],CAP);d[t+2]=Math.min(raw[s+2],CAP);d[t+3]=ONE;}
    faces[f===0?1:f===1?0:f]=new T.DataTexture(d,N,N,T.RGBAFormat,T.HalfFloatType);}
   const ct=new T.CubeTexture(faces as unknown as HTMLImageElement[],T.CubeReflectionMapping,undefined,undefined,T.LinearFilter,T.LinearFilter,T.RGBAFormat,T.HalfFloatType);
   ct.generateMipmaps=false;ct.needsUpdate=true;cube.dispose();
   const pm=new T.PMREMGenerator(gl),out=pm.fromCubemap(ct);pm.dispose();ct.dispose();faces.forEach(q=>q.dispose());
   const old=roomEnv;roomEnv=out;env.current=out.texture;scene.environment=out.texture;old?.dispose();
  };
  // Once everything is in, before the hall is shown; or just after a change of light. Only once: the GPU readback
  // stalls, and each swap of the environment shifts every reflection at once.
  let cancel=()=>{};const go=()=>{cancel=onWarm(capture);};
  const timer=useWarmup.getState().ready?setTimeout(go,300):undefined;if(timer===undefined)go();
  return()=>{dead=true;clearTimeout(timer);cancel();};
 },[gl,scene,mode,wallMode]);
 useEffect(()=>()=>{if(scene.environment===env.current)scene.environment=null;env.current=null;roomEnv?.dispose();roomEnv=null;},[scene]);
 // The realism pass loads its interior HDRI asynchronously (and turns it): keep the room's own, unrotated.
 useFrame(()=>{if(!env.current)return;if(scene.environment!==env.current)scene.environment=env.current;if(scene.environmentRotation.y!==0)scene.environmentRotation.set(0,0,0);});
 return null;
}

/** The polished floor as a mirror: right before anything else in the frame is drawn (an invisible marker mesh that
 *  sorts first), the room is rendered reflected in the floor plane, at half resolution, with the floor hidden and an
 *  oblique near plane on the floor so nothing below it shows. truc.marble's floor shader samples the image (mip-blurred
 *  a touch) through its clear coat. Only with the realism pass at high quality; otherwise the cube capture stands in.
 *  Cost: only the large, static room goes into the mirror (its own camera layer): walls, columns, ceiling, big
 *  furniture and the lights. People, small things and glass stay out (each glass costs a whole transmission pass),
 *  and so does the city (five of the scene's seven million triangles, behind curtains): none of it reads through the
 *  blurred clear coat. The reflected room is therefore static: it is redrawn every second frame while the eye moves
 *  (the image keeps the matrix it was drawn with, so it stays put on the floor) and not at all when it is still. */
const FLOOR_Y=.004,MIRROR_LAYER=7,MIRROR_SCALE=.35,MIRROR_MIN_RADIUS=.35;
function FloorMirror(){
 const gl=useThree(s=>s.gl),size=useThree(s=>s.size),get=useThree(s=>s.get);
 const rt=useMemo(()=>new T.WebGLRenderTarget(2,2,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter}),[]);
 useEffect(()=>{const r=gl.getPixelRatio();rt.setSize(Math.max(2,Math.round(size.width*r*MIRROR_SCALE)),Math.max(2,Math.round(size.height*r*MIRROR_SCALE)));},[gl,size,rt]);
 // Drawn as a pass of its own before the eye's. Nested in it (from an onBeforeRender, as three's Reflector does) it
 // had a second set of light data, and every material looked its shader up again twice per frame.
 const reflect=useMemo(()=>{
  const fm=truc.floorMirror,vc=new T.PerspectiveCamera(),plane=new T.Plane(),clip=new T.Vector4(),q=new T.Vector4();
  const n=new T.Vector3(0,1,0),p=new T.Vector3(),eye=new T.Vector3(),look=new T.Vector3(),target=new T.Vector3(),rot=new T.Matrix4();
  const bias=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
  let frame=0,tagged=-999,drawn=-99,pending=true;const sphere=new T.Sphere(),last=new Float32Array(32);
  // Large static meshes and every light join the mirror layer. Re-run now and then for models that load late.
  const tag=(o:T.Object3D)=>{
   if(o.name==='CityScape')return;
   if((o as T.Light).isLight)o.layers.enable(MIRROR_LAYER);
   const mesh=o as T.Mesh;
   if(mesh.isMesh&&!(o as T.SkinnedMesh).isSkinnedMesh&&!o.layers.isEnabled(MIRROR_LAYER)&&!([] as T.Material[]).concat(mesh.material).some(q=>((q as T.MeshPhysicalMaterial).transmission??0)>0)){
    if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere();
    sphere.copy(mesh.geometry.boundingSphere!).applyMatrix4(o.matrixWorld);
    if((o as T.InstancedMesh).isInstancedMesh||sphere.radius>=MIRROR_MIN_RADIUS)o.layers.enable(MIRROR_LAYER);
   }
   for(const c of o.children)tag(c);
  };
  return()=>{
   if(!useWarmup.getState().ready)return;
   const {gl:renderer,scene,camera}=get();frame++;camera.updateMatrixWorld();
   eye.setFromMatrixPosition(camera.matrixWorld);
   if(!(camera as T.PerspectiveCamera).isPerspectiveCamera||eye.y<FLOOR_Y+.02){fm.on.value=0;return;}
   if(frame-tagged>120){tagged=frame;scene.updateMatrixWorld();tag(scene);}
   let still=fm.on.value===1&&frame>30;const a=camera.matrixWorld.elements,b=camera.projectionMatrix.elements;
   for(let i=0;i<16;i++){if(Math.abs(last[i]-a[i])>1e-6||Math.abs(last[16+i]-b[i])>1e-6)still=false;last[i]=a[i];last[16+i]=b[i];}
   // `pending`: the eye moved in a frame that was skipped, so the last image is one step behind.
   if(!still)pending=true;if(!pending||fm.on.value===1&&frame-drawn<2)return;
   drawn=frame;pending=false;
   // The eye reflected in the floor (three's Reflector, with world-space texture coordinates).
   p.set(eye.x,FLOOR_Y,eye.z);rot.extractRotation(camera.matrixWorld);
   look.set(0,0,-1).applyMatrix4(rot).add(eye);
   target.subVectors(p,look).reflect(n).negate().add(p);
   vc.position.subVectors(p,eye).reflect(n).negate().add(p);
   vc.up.set(0,1,0).applyMatrix4(rot).reflect(n);vc.lookAt(target);
   vc.far=(camera as T.PerspectiveCamera).far;vc.layers.set(MIRROR_LAYER);vc.updateMatrixWorld();
   vc.projectionMatrix.copy(camera.projectionMatrix);
   fm.matrix.value.copy(bias).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
   // Oblique near plane on the floor (Lengyel).
   plane.setFromNormalAndCoplanarPoint(n,p).applyMatrix4(vc.matrixWorldInverse);
   clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
   const e=vc.projectionMatrix.elements;
   q.set((Math.sign(clip.x)+e[8])/e[0],(Math.sign(clip.y)+e[9])/e[5],-1,(1+e[10])/e[14]);
   clip.multiplyScalar(2/clip.dot(q));
   e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1-.003;e[14]=clip.w;
   const prev=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate;
   for(const mat of fm.materials)mat.visible=false;
   fm.on.value=0;renderer.shadowMap.autoUpdate=false;
   renderer.setRenderTarget(rt);renderer.state.buffers.depth.setMask(true);renderer.clear();
   renderer.render(scene,vc);
   renderer.setRenderTarget(prev);renderer.shadowMap.autoUpdate=shadows;
   for(const mat of fm.materials)mat.visible=true;
   fm.map.value=rt.texture;fm.on.value=1;
  };
 },[get,rt]);
 useEffect(()=>()=>{const fm=truc.floorMirror;fm.on.value=0;fm.map.value=null;rt.dispose();},[rt]);
 // After the camera has moved (0), before the post chain draws the frame (1).
 useFrame(reflect,.5);
 return null;
}

export function TrucDecor(){
 const wallMode=useWallMode(),ceiling=useCeiling(),full=wallMode==='full';
 const realism=useRealism(s=>s.on),quality=useGame(s=>s.quality),mirror=realism&&quality==='high';
 const mode=useLightingMode(s=>s.mode);
 // Light thrown back down on the floor (irradiance, linear): near neutral, as the lamps already bring the warmth (a
 // warm bounce crushed the blue and turned the black marble brown).
 useEffect(()=>{truc.floorMirror.bounce.value.set(mode==='dark'?'#efe6dc':'#f6f1ea').multiplyScalar(mode==='dark'?2:.6);},[mode]);
 if(PALETTE?.column!=='bamboo')return null;
 return <group>
  <RoomReflections/>
  {mirror&&<FloorMirror/>}
  {full&&ceiling&&<Serpents/>}
  {full&&ceiling&&<TrackLights/>}
  {full&&<LacquerWall/>}
  {full&&<MoonWall/>}
  {full&&<PotRack/>}
 </group>;
}
