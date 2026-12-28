import {useMemo} from 'react';
import * as T from 'three';
import {expand} from '../data/layout';
import {CEILING_HEIGHT} from '../data/realistic';
import {FLOOR} from '../data/building';
import {pbr} from './pbr';
import * as kit from './themeKit';
import {mergeOrNull,pushBox} from './moulding';

/* =====================================================================
 * Basement (B1) back of house, finished the way hotel service floors are:
 * sealed epoxy floor with yellow traffic markings, anti-slip quarry tiles in the prep kitchen,
 * two-tone painted walls (charcoal dado, PVC bumper rail), white subway tile behind the prep benches,
 * hazard-striped column bases round the van yard, and an exposed concrete soffit carrying the services:
 * a galvanised supply duct, a cable tray, red sprinkler mains with drops, all on threaded-rod hangers,
 * lit by LED battens instead of downlights.
 * Coordinates below are drawing metres (expand() maps them to the world).
 * ===================================================================== */

export const IS_BASEMENT=FLOOR.id==='b1';
const H=CEILING_HEIGHT;

/** Rooms tiled to 2.1 m (drawing rects). */
const TILED:[number,number,number,number][]=[[4.7,-.3,9.9,3]];
/** The van yard and the dock: columns there get hazard bands (drawing rect). */
const YARD:[number,number,number,number]=[2.5,5.4,11,11.2];
const inRect=(r:[number,number,number,number],x:number,y:number,m=0)=>x>=r[0]-m&&x<=r[2]+m&&y>=r[1]-m&&y<=r[3]+m;
export const tiledAt=(x:number,y:number)=>TILED.some(r=>inRect(r,x,y,.2));
export const yardAt=(x:number,y:number)=>inRect(YARD,x,y);

/* ---------- materials ---------- */
const cache=new Map<string,T.Material>();
const once=<M extends T.Material>(k:string,f:()=>M):M=>{let m=cache.get(k) as M|undefined;if(!m){m=f();cache.set(k,m);}return m;};
/** Two-component epoxy on power-floated concrete: grey-green, satin, the slab's wear still showing through. */
export const epoxy=()=>pbr('painted_concrete_02',{color:'#7c8580',roughness:.42,clearcoat:.55,clearcoatRoughness:.2,normalScale:.45,period:4});
/** Kitchen floor: anti-slip quarry tiles. */
export const quarry=()=>pbr('anti_skid_tiles',{color:'#948a7f',roughness:.75,period:1.8});
/** Upper wall: washable eggshell paint. */
export const wallPaint=()=>kit.paint('#dadcd8',.8);
/** Dado: satin charcoal, 1.1 m. */
export const dado=()=>kit.paint('#575d61',.5);
export const bumper=()=>once('bumper',()=>new T.MeshStandardMaterial({color:'#2c2f31',roughness:.42}));
/** White subway tile with a grey grout line. */
export const subway=()=>pbr('long_white_tiles',{color:'#f2f2ee',roughness:.22,clearcoat:.45,clearcoatRoughness:.1,period:1.27});
/** Concrete soffit, rolled with white emulsion. */
export const soffit=(side:T.Side)=>pbr('painted_concrete_02',{color:'#cfd0cb',roughness:.92,normalScale:.3,period:4,side});
const galv=()=>once('galv',()=>new T.MeshStandardMaterial({color:'#aeb3b4',metalness:.75,roughness:.42}));
const galvDark=()=>once('galvd',()=>new T.MeshStandardMaterial({color:'#8d9294',metalness:.7,roughness:.5}));
const red=()=>once('sprink',()=>new T.MeshStandardMaterial({color:'#a3211b',roughness:.38}));
const brassHead=()=>once('head',()=>new T.MeshStandardMaterial({color:'#b48a45',metalness:.9,roughness:.3}));
const cable=()=>once('cable',()=>new T.MeshStandardMaterial({color:'#1d1f20',roughness:.6}));
const cableGrey=()=>once('cableg',()=>new T.MeshStandardMaterial({color:'#5d6366',roughness:.6}));
const line=()=>once('line',()=>new T.MeshStandardMaterial({color:'#e3b21f',roughness:.55,polygonOffset:true,polygonOffsetFactor:-20}));
const rubber=()=>once('rubber',()=>new T.MeshStandardMaterial({color:'#18191a',roughness:.85}));
const battenBody=()=>once('batb',()=>new T.MeshStandardMaterial({color:'#d9dcdc',roughness:.5,metalness:.2}));
const battenLamp=()=>once('batl',()=>new T.MeshStandardMaterial({color:'#f6f8ff',emissive:'#eef3ff',emissiveIntensity:2.4,roughness:.4}));

/** Black and yellow chevron, 10 cm bands at 45 deg (UVs in metres). */
export const hazard=()=>once('hazard',()=>{
 const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d')!;
 x.fillStyle='#1c1c1c';x.fillRect(0,0,256,256);x.fillStyle='#e9b81f';
 for(let k=-2;k<4;k++){x.beginPath();x.moveTo(k*128,0);x.lineTo(k*128+64,0);x.lineTo(k*128+64+256,256);x.lineTo(k*128+256,256);x.closePath();x.fill();}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1/.36,1/.36);t.anisotropy=8;
 return new T.MeshStandardMaterial({map:t,roughness:.5});
});
/** Diagonal yellow hatch on clear floor (keep-clear box), transparent between the bars. */
const hatch=()=>once('hatch',()=>{
 const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d')!;
 x.clearRect(0,0,256,256);x.fillStyle='#e3b21f';
 for(let k=-2;k<4;k++){x.beginPath();x.moveTo(k*128,0);x.lineTo(k*128+40,0);x.lineTo(k*128+40+256,256);x.lineTo(k*128+256,256);x.closePath();x.fill();}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;
 return new T.MeshStandardMaterial({map:t,transparent:true,alphaTest:.5,roughness:.55,polygonOffset:true,polygonOffsetFactor:-18});
});

/* ---------- floor markings ---------- */
/** Yellow lines round the van bay, a keep-clear hatch at the dock, wheel stops behind the van. */
export function BasementMarkings(){
 const built=useMemo(()=>{
  const paint:T.BufferGeometry[]=[],stops:T.BufferGeometry[]=[];
  const seg=(a:[number,number],b:[number,number],w=.1)=>{const [x0,z0]=expand(...a),[x1,z1]=expand(...b),l=Math.hypot(x1-x0,z1-z0);pushBox(paint,(x0+x1)/2,.006,(z0+z1)/2,l+w,.002,w,-Math.atan2(z1-z0,x1-x0));};
  // Van bay 4.3 x 2.5 m round the parked van, open on the yard side.
  const bx0=5.15,bx1=9.55,by0=6.75,by1=9.25;
  seg([bx0,by0],[bx1,by0]);seg([bx0,by1],[bx1,by1]);seg([bx1,by0],[bx1,by1]);
  // Walkway edge from the lifts along the yard.
  seg([3.05,5.55],[3.05,10.3],.12);
  for(const y of [7.6,8.4]){const [x,z]=expand(9.75,y);pushBox(stops,x,.05,z,.14,.1,.55,0);}
  const [hx,hz]=expand(4.25,6.05),hatchGeo=new T.PlaneGeometry(1.5,.9);hatchGeo.rotateX(-Math.PI/2);hatchGeo.translate(hx,.007,hz);
  const uv=hatchGeo.attributes.uv as T.BufferAttribute;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*1.5/.36,uv.getY(i)*.9/.36);
  const frame:T.BufferGeometry[]=[];for(const [a,b] of [[[3.5,5.6],[5.0,5.6]],[[3.5,6.5],[5.0,6.5]],[[3.5,5.6],[3.5,6.5]],[[5.0,5.6],[5.0,6.5]]] as [[number,number],[number,number]][]){const [x0,z0]=expand(...a),[x1,z1]=expand(...b),l=Math.hypot(x1-x0,z1-z0);pushBox(frame,(x0+x1)/2,.006,(z0+z1)/2,l+.08,.002,.08,-Math.atan2(z1-z0,x1-x0));}
  return {paint:mergeOrNull([...paint,...frame]),stops:mergeOrNull(stops),hatch:hatchGeo};
 },[]);
 return <group raycast={()=>null}>
  {built.paint&&<mesh geometry={built.paint} material={line()} receiveShadow/>}
  {built.stops&&<mesh geometry={built.stops} material={rubber()} castShadow receiveShadow/>}
  <mesh geometry={built.hatch} material={hatch()} receiveShadow/>
 </group>;
}

/* ---------- exposed services ---------- */
type Run={a:[number,number];b:[number,number]};
/** Service runs under the slab (drawing metres): corridors and the yard only, rooms keep their plain soffit. */
const TRAY:Run[]=[{a:[3.0,5.72],b:[17.4,5.72]}];
const DUCT:Run[]=[{a:[3.0,9.85],b:[15.0,9.85]}];
const MAINS:Run[]=[{a:[3.0,6.2],b:[17.4,6.2]},{a:[3.0,8.0],b:[10.6,8.0]},{a:[3.0,10.25],b:[15.0,10.25]}];
/** LED battens (drawing metres): along the corridors and over the yard. */
const BATTENS:[number,number][]=[
 ...[4,6.6,9.2,11.8,14.4,17].map(x=>[x,5.95] as [number,number]),
 ...[4,6.6,9.2,11.8,14.4].map(x=>[x,9.65] as [number,number]),
 ...[4.2,7.3,10.2].map(x=>[x,7.15] as [number,number]),...[4.2,10.2].map(x=>[x,8.85] as [number,number]),
];

export function BasementServices(){
 const built=useMemo(()=>{
  const g:T.BufferGeometry[]=[],gd:T.BufferGeometry[]=[],r:T.BufferGeometry[]=[],heads:T.BufferGeometry[]=[],cab:T.BufferGeometry[]=[],cabg:T.BufferGeometry[]=[],bb:T.BufferGeometry[]=[],bl:T.BufferGeometry[]=[];
  const along=(run:Run,f:(x:number,z:number,ang:number,len:number,ux:number,uz:number)=>void)=>{const [x0,z0]=expand(...run.a),[x1,z1]=expand(...run.b),len=Math.hypot(x1-x0,z1-z0);f((x0+x1)/2,(z0+z1)/2,-Math.atan2(z1-z0,x1-x0),len,(x1-x0)/len,(z1-z0)/len);};
  const cyl=(list:T.BufferGeometry[],x:number,y:number,z:number,rad:number,len:number,ang:number,vertical=false)=>{const c=new T.CylinderGeometry(rad,rad,len,14,1,false).toNonIndexed();if(!vertical){c.rotateZ(Math.PI/2);c.rotateY(ang);}c.translate(x,y,z);list.push(c);};
  const rod=(x:number,z:number,y0:number)=>cyl(gd,x,(y0+H)/2,z,.006,H-y0,0,true);
  // Cable tray: perforated steel channel 300 x 60 at 2.95 m, a bundle of cables, rods and unistrut every 1.5 m.
  for(const run of TRAY)along(run,(x,z,ang,len,ux,uz)=>{const y=2.95;
   for(const s of [-1,1])pushBox(g,x-uz*s*.15,y+.03,z+ux*s*.15,len,.06,.006,ang);
   pushBox(g,x,y,z,len,.004,.3,ang);
   [[-.09,0,cable()],[-.05,0,cableGrey()],[-.01,0,cable()],[.03,0,cable()],[.07,0,cableGrey()],[-.07,.022,cable()],[.0,.022,cableGrey()]].forEach(([o,dy,m])=>cyl(m===cable()?cab:cabg,x-uz*(o as number),y+.014+(dy as number),z+ux*(o as number),.011,len-.04,ang));
   for(let s=-len/2+.3;s<len/2;s+=1.5){const px=x+ux*s,pz=z+uz*s;pushBox(gd,px,y-.02,pz,.04,.04,.42,ang);for(const k of [-1,1])rod(px-uz*k*.19,pz+ux*k*.19,y-.04);}});
  // Supply duct 600 x 300, flanged every 1.2 m, on trapeze hangers.
  for(const run of DUCT)along(run,(x,z,ang,len,ux,uz)=>{const y=2.95;
   pushBox(g,x,y,z,len,.3,.6,ang);
   for(let s=-len/2+.6;s<len/2;s+=1.2)pushBox(gd,x+ux*s,y,z+uz*s,.03,.33,.63,ang);
   for(let s=-len/2+.9;s<len/2;s+=2.4){const px=x+ux*s,pz=z+uz*s;pushBox(gd,px,y-.17,pz,.04,.04,.72,ang);for(const k of [-1,1])rod(px-uz*k*.34,pz+ux*k*.34,y-.19);}});
  // Sprinkler mains DN65 at 3.08 m with drops every 3 m to pendent heads at 3.0 m.
  for(const run of MAINS)along(run,(x,z,ang,len,ux,uz)=>{const y=3.08;
   cyl(r,x,y,z,.038,len,ang);
   for(let s=-len/2+.4;s<len/2;s+=3){const px=x+ux*s,pz=z+uz*s;cyl(r,px,y,pz,.045,.07,ang);rod(px,pz,y+.04);}
   for(let s=-len/2+1.5;s<len/2;s+=3){const px=x+ux*s,pz=z+uz*s;cyl(r,px,y-.06,pz,.016,.12,0,true);cyl(heads,px,y-.13,pz,.012,.025,0,true);cyl(heads,px,y-.148,pz,.026,.004,0,true);}});
  // LED battens 1.5 m, two rods each.
  for(const [dx,dy] of BATTENS){const [x,z]=expand(dx,dy);pushBox(bb,x,2.86,z,1.5,.05,.075,0);pushBox(bl,x,2.833,z,1.46,.006,.06,0);for(const k of [-1,1])rod(x+k*.6,z,2.885);}
  const m=(l:T.BufferGeometry[])=>mergeOrNull(l.map(q=>q.index?q.toNonIndexed():q));
  return {g:m(g),gd:m(gd),r:m(r),heads:m(heads),cab:m(cab),cabg:m(cabg),bb:m(bb),bl:m(bl)};
 },[]);
 const parts:[T.BufferGeometry|null,T.Material,boolean][]=[[built.g,galv(),true],[built.gd,galvDark(),false],[built.r,red(),true],[built.heads,brassHead(),false],[built.cab,cable(),false],[built.cabg,cableGrey(),false],[built.bb,battenBody(),false],[built.bl,battenLamp(),false]];
 return <group raycast={()=>null}>{parts.map(([geo,mat,shadow],i)=>geo&&<mesh key={i} geometry={geo} material={mat} castShadow={shadow} receiveShadow raycast={()=>null}/>)}</group>;
}
