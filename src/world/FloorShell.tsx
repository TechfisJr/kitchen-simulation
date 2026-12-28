import {Suspense,useEffect,useMemo} from 'react';
import {useGLTF} from '@react-three/drei';
import * as T from 'three';
import {plan} from '../data/layout';
import {CEILING_HEIGHT} from '../data/realistic';
import {PALETTE} from '../data/themes';
import {FLOOR} from '../data/building';
import type {FinishKind,FloorDecor} from '../data/floors/types';
import {ceilingTop,CEILING_SKIN,floorClick,inside,metricGeometry} from './Architecture';
import {CrystalChandelier} from './Chandelier';
import {DiningPendant} from './Pendant';
import {buildWallMouldingGeos,disposeMouldingGeos,mergeOrNull,MOULDING,pushBox} from './moulding';
import {Merged,paneMaterial,type Boxes} from './floorParts';
import {useCeiling,useWallMode} from './realView';
import {useLightingMode,getLightingPreset} from './lightingMode';
import * as kit from './themeKit';
import * as luxe from './luxe';
import * as photo from './photo';
import {pbr} from './pbr';
import {IS_BASEMENT,BasementMarkings,BasementServices,epoxy,quarry,wallPaint,dado,bumper,subway,soffit,tiledAt} from './basement';

/* =====================================================================
 * Shell of a floor described by data (FloorDecor in data/floors/*): slab, floor finishes,
 * outer walls, glazing, ceiling with stepped trays, paintings, plants and the entrance terrace.
 * Items of the plan (partitions, columns, doors, furniture) are drawn by Equipment / Furniture
 * as on floor 3. Floor 3 itself keeps Architecture.tsx + ThemeDecor.tsx.
 * Plan (x, y) = world (x, z); y is up.
 * ===================================================================== */

type P2=[number,number];
const H=CEILING_HEIGHT,RECESS=.16;
const deg=(r:number)=>-r*Math.PI/180;
const quiet=()=>null;
const shapeOf=(poly:P2[])=>{const s=new T.Shape();poly.forEach(([x,y],i)=>i?s.lineTo(x,-y):s.moveTo(x,-y));s.closePath();return s;};
const corners=(x:number,y:number,w:number,d:number,rot=0):P2[]=>{const a=rot*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return ([[-1,-1],[1,-1],[1,1],[-1,1]] as P2[]).map(([u,v])=>[x+u*w/2*c-v*d/2*s,y+u*w/2*s+v*d/2*c]);};

function finish(kind:FinishKind):T.Material{
 const p=PALETTE!;
 switch(kind){
  case 'portoro':return photo.portoro();
  // Navy ground with gold vines and birds: the bedroom carpet of the sample photos (MAP THẢM sheet).
  case 'carpet':{const m=photo.carpet().clone();m.color.setRGB(1.25,1.25,1.5);
   // As the floor base it must stay under the finish areas laid over it (they set their own offsets).
   m.polygonOffset=false;m.polygonOffsetFactor=0;return m;}
  case 'herringbone':return pbr('herringbone_parquet',{color:p.floor,roughness:.44,clearcoat:.2,clearcoatRoughness:.26,period:2.4});
  case 'plank':return pbr('oak_wood_planks',{color:p.floorLounge,roughness:.5,clearcoat:.16,clearcoatRoughness:.28});
  case 'terrazzo':return pbr('terrazzo_tiles',{color:'#b9b1a2',roughness:.4,clearcoat:.2,clearcoatRoughness:.2});
  // Hotel rooms: wide dark walnut boards under a satin lacquer (sample photos 2, 7, 12, 24-29).
  case 'walnut':return pbr('oak_wood_planks',{color:'#3a281c',roughness:.42,clearcoat:.35,clearcoatRoughness:.22,period:2.4});
  // Hotel corridors: royal-blue cut-pile carpet (sample photos 6, 10, 19).
  // Measured off photos 10 and 19: sRGB ~ (18,36,64) in the shade, (45,64,103) under the downlights. A strong blue
  // sheen made it read as plastic; the pile now only lifts the colour a little at grazing angles.
  case 'epoxy':return epoxy();
  case 'quarry':return quarry();
  case 'runner':return pbr('velour_velvet',{color:'#1f2d55',roughness:.96,sheen:.5,sheenColor:'#2f416c',sheenRoughness:.62,normalScale:1,period:.35});
  default:return p.column==='noir'?pbr('marble_01',{color:p.lobby[0],roughness:.24,clearcoat:.55,clearcoatRoughness:.08,period:1.6}):luxe.calacatta(1.8);
 }
}

/* ---------- floor ---------- */
function Finishes({decor}:{decor:FloorDecor}){
 const built=useMemo(()=>{
  const areas=decor.finishes.map((f,i)=>{const m=finish(f.kind).clone();m.polygonOffset=true;m.polygonOffsetFactor=-1-i;return {id:f.id,geometry:metricGeometry(shapeOf(f.poly)),material:m,y:.004+i*.0004};});
  // Framed areas: black stone band with a brass line on both sides (the carpet edge of the sample corridors).
  const stone:T.BufferGeometry[]=[],brass:T.BufferGeometry[]=[];
  for(const f of decor.finishes.filter(f=>f.border))f.poly.forEach((a,i)=>{const b=f.poly[(i+1)%f.poly.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]),ang=Math.atan2(b[1]-a[1],b[0]-a[0]),nx=-Math.sin(ang),nz=Math.cos(ang);
   const put=(list:T.BufferGeometry[],off:number,y:number,width:number)=>pushBox(list,(a[0]+b[0])/2+nx*off,y,(a[1]+b[1])/2+nz*off,l+.02,.003,width,-ang);
   put(stone,.08,.0075,.16);put(brass,.004,.0085,.012);put(brass,.165,.0085,.012);});
  return {areas,stone:mergeOrNull(stone),brass:mergeOrNull(brass)};
 },[decor]);
 const med=decor.medallion;
 const medallion=useMemo(()=>med?new T.MeshPhysicalMaterial({map:kit.medallionTexture(),transparent:true,roughness:.25,clearcoat:.7,clearcoatRoughness:.06,polygonOffset:true,polygonOffsetFactor:-12}):null,[med]);
 return <>
  {built.areas.map(a=><mesh key={a.id} geometry={a.geometry} material={a.material} rotation={[-Math.PI/2,0,0]} position={[0,a.y,0]} receiveShadow/>)}
  {built.stone&&<mesh geometry={built.stone} material={photo.portoro()} receiveShadow/>}{built.brass&&<mesh geometry={built.brass} material={kit.brass()}/>}
  {med&&<mesh position={[med.x,.006,med.y]} rotation={[-Math.PI/2,0,0]} material={medallion!} receiveShadow><circleGeometry args={[med.r,96]}/></mesh>}
  {decor.rugs.map((r,i)=><Rug key={i} {...r}/>)}
 </>;
}
function Rug({x,y,w,d,rot}:{x:number;y:number;w:number;d:number;rot:number}){
 const m=useMemo(()=>new T.MeshPhysicalMaterial({map:kit.rugTexture(false),roughness:.95,sheen:.4,sheenColor:new T.Color('#e8d3a4'),sheenRoughness:.8,polygonOffset:true,polygonOffsetFactor:-14}),[]);
 return <mesh position={[x,.014,y]} rotation={[0,deg(rot),0]} material={m} receiveShadow><boxGeometry args={[w,.014,d]}/></mesh>;
}

/* ---------- outer walls ---------- */
function Perimeter({decor}:{decor:FloorDecor}){
 const mode=useWallMode(),full=mode==='full',h=mode==='plan'?.16:mode==='cut'?1.05:H,p=PALETTE!,pts=plan.room.walls,kinds=plan.room.edges||[];
 const lighting=useLightingMode(s=>s.mode),preset=getLightingPreset(lighting);
 const sheer=useMemo(()=>new T.MeshStandardMaterial({color:preset.sheerColor,transparent:true,opacity:preset.sheerOpacity*.8,side:T.DoubleSide,roughness:1,depthWrite:false}),[preset.sheerColor,preset.sheerOpacity]);
 const drape=useMemo(()=>{const m=kit.fabric(p.column==='noir'?'#8d6636':p.linen,'linen').clone();m.side=T.DoubleSide;return m;},[p]);
 return <>{pts.map((a,i)=>{const b=pts[(i+1)%pts.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]),ang=-Math.atan2(b[1]-a[1],b[0]-a[0]),kind=kinds[i];
  if(kind==='door')return null;
  // Interior side (+z in wall space) decides whether this stretch gets millwork.
  const mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,nx=-(b[1]-a[1])/len,ny=(b[0]-a[0])/len,plain=!!FLOOR.plainAt?.(mx+nx*.3,my+ny*.3);
  return <group key={i} position={[mx,0,my]} rotation={[0,ang,0]} onClick={e=>e.stopPropagation()}>
   {kind==='glazed'?<Glazing len={len} h={h} full={full} curtain={full&&decor.curtains.includes(i)} sheer={sheer} drape={drape}/>:kind==='parapet'?<Parapet len={len} h={Math.min(h,PARAPET)}/>:<SolidWall len={len} h={h} full={full} plain={plain} a={a as P2} b={b as P2} n={[nx,ny]}/>}
  </group>;})}</>;
}
/** Basement walls: charcoal dado and a PVC bumper rail, or white subway tile where the wall faces a tiled room
 * (decided every 10 cm along the wall, a point 30 cm in front of it). Interior face = +z in wall space. */
function BasementSkin({len,h,a,b,n}:{len:number;h:number;a:P2;b:P2;n:[number,number]}){
 const runs=useMemo(()=>{const out:{u0:number;u1:number;tiled:boolean}[]=[];const step=.1,N=Math.max(1,Math.round(len/step));
  for(let i=0;i<N;i++){const u=(i+.5)/N,x=a[0]+(b[0]-a[0])*u+n[0]*.3,y=a[1]+(b[1]-a[1])*u+n[1]*.3,t=tiledAt(x,y),u0=-len/2+len*i/N,u1=-len/2+len*(i+1)/N;
   const last=out[out.length-1];if(last&&last.tiled===t)last.u1=u1;else out.push({u0,u1,tiled:t});}
  return out;},[len,a,b,n]);
 return <>{runs.map((r,i)=>{const w=r.u1-r.u0,c=(r.u0+r.u1)/2;return r.tiled
  ?<mesh key={i} position={[c,1.05,.086]} material={subway()} receiveShadow><boxGeometry args={[w,2.1,.008]}/></mesh>
  :<group key={i}><mesh position={[c,.55,.084]} material={dado()} receiveShadow><boxGeometry args={[w,1.1,.006]}/></mesh>
    <mesh position={[c,.95,.094]} material={bumper()} castShadow receiveShadow><boxGeometry args={[w,.1,.022]}/></mesh>
    <mesh position={[c,.05,.09]} material={bumper()} receiveShadow><boxGeometry args={[w,.1,.012]}/></mesh></group>;})}
  {h>2.2&&<mesh position={[0,h-.01,.083]}><boxGeometry args={[len,.02,.004]}/><meshStandardMaterial color="#bfc1bd" roughness={.8}/></mesh>}</>;
}
function SolidWall({len,h,full,plain,a,b,n}:{len:number;h:number;full:boolean;plain:boolean;a:P2;b:P2;n:[number,number]}){
 const p=PALETTE!,geo=useMemo(()=>kit.metricBox(len+.14,full?h-.004:h,.16),[len,h,full]),face=useMemo(()=>kit.metricBox(len+.18,h-.4,.03),[len,h]),trims=useMemo(()=>full&&!plain?buildWallMouldingGeos(len,.16,h,{faces:[1],panels:true,acGrille:len>=3.5,crown:h>=MOULDING.H-.05,skirting:true}):null,[len,h,full,plain]);
 useEffect(()=>()=>{geo.dispose();face.dispose();},[geo,face]);useEffect(()=>()=>disposeMouldingGeos(trims),[trims]);
 return <>
  {/* Street side: pale stone facade on a black stone base. */}
  <mesh position={[0,h/2+.2,-.09]} geometry={face} material={pbr('marble_01',{color:'#cfc3ad',roughness:.6,period:2.2})} castShadow receiveShadow/>
  <mesh position={[0,.12,-.1]} material={photo.portoro()} castShadow receiveShadow><boxGeometry args={[len+.2,.56,.05]}/></mesh>
  <mesh position={[0,(full?h-.004:h)/2,0]} geometry={geo} material={IS_BASEMENT?wallPaint():plain?kit.paint('#e4dfd4'):p.column==='noir'||p.column==='chinoiserie'?photo.grasscloth(p.wall):kit.paint(p.wall)} castShadow receiveShadow/>
  {IS_BASEMENT&&<BasementSkin len={len} h={h} a={a} b={b} n={n}/>}
  {!full&&<mesh position={[0,h+.005,0]}><boxGeometry args={[len+.14,.012,.165]}/><meshStandardMaterial color="#8d7a5e" roughness={.6}/></mesh>}
  {trims&&<>{trims.wood&&<mesh geometry={trims.wood} material={kit.wood(p.cornice)} receiveShadow/>}{trims.dark&&<mesh geometry={trims.dark} material={kit.wood(p.woodDark)} receiveShadow/>}{trims.brass&&<mesh geometry={trims.brass} material={kit.brass()}/>}{trims.led&&<mesh geometry={trims.led} material={kit.glow(p.lamp,2.5)}/>}
   {/* Light line at the foot of the wall, as along the sample corridors. */}
   <mesh position={[0,.012,.112]} material={kit.glow(p.lamp,2.2)}><boxGeometry args={[len,.008,.008]}/></mesh></>}
 </>;
}
/** Pleated cloth hanging in the x/y plane. */
function pleats(w:number,h:number,amp:number,wave:number){
 const n=Math.max(8,Math.round(w/wave*8)),g=new T.PlaneGeometry(w,h,n,1),a=g.getAttribute('position'),uv=g.getAttribute('uv');
 for(let i=0;i<a.count;i++){const x=a.getX(i);a.setZ(i,Math.sin((x+w/2)/wave*Math.PI*2)*amp*(a.getY(i)>0?.75:1)+Math.sin(x*23)*amp*.15);uv.setXY(i,uv.getX(i)*w*1.6,uv.getY(i)*h);}
 g.computeVertexNormals();return g;
}
function Glazing({len,h,full,curtain,sheer,drape}:{len:number;h:number;full:boolean;curtain:boolean;sheer:T.Material;drape:T.Material}){
 const p=PALETTE!,n=Math.max(1,Math.round(len/1.5));
 const frame=useMemo(()=>{const b:Boxes=[[0,.05,0,len+.06,.1,.12]];if(full)b.push([0,h-.1,0,len+.08,.2,.16],[0,h-.215,.02,len+.08,.03,.2],[0,h-.022,.03,len+.08,.04,.24],[0,2.42,0,len,.05,.07]);else b.push([0,h,0,len+.06,.03,.1]);
  const one=len>.75;for(let j=one?0:1;j<=(one?n:0);j++)b.push([-len/2+j*len/n,h/2,0,.06,h,.1]);return b;},[len,h,full,n]);
 const cloth=useMemo(()=>{if(!curtain)return null;const side=Math.min(.55,len*.2),top=h-.23,list:{g:T.BufferGeometry;x:number}[]=[];
  if(len>1.2)for(const s of [-1,1])list.push({g:pleats(side,top,.035,.1),x:s*(len/2-side/2-.04)});
  return {list,sheer:pleats(len+.02,top,.014,.13),y:top/2+.012};},[curtain,len,h]);
 useEffect(()=>()=>{cloth?.list.forEach(c=>c.g.dispose());cloth?.sheer.dispose();},[cloth]);
 return <>
  <mesh position={[0,h/2,0]} material={paneMaterial()}><boxGeometry args={[len,h-.05,.02]}/></mesh>
  <Merged boxes={frame} material={kit.wood(p.woodDark,.42)}/>
  {cloth&&<group raycast={quiet}><mesh geometry={cloth.sheer} material={sheer} position={[0,cloth.y,.12]}/>{cloth.list.map((c,i)=><mesh key={i} geometry={c.g} material={drape} position={[c.x,cloth.y,.19]} castShadow receiveShadow/>)}</group>}
 </>;
}

/** Roof parapet: stone upstand, a frameless glass balustrade and a timber handrail. */
const PARAPET=1.1;
function Parapet({len,h}:{len:number;h:number}){
 const p=PALETTE!,wall=Math.min(h,.45);
 return <>
  <mesh position={[0,wall/2,-.02]} material={pbr('marble_01',{color:'#cfc3ad',roughness:.6,period:2.2})} castShadow receiveShadow><boxGeometry args={[len+.12,wall,.2]}/></mesh>
  {h>wall+.1&&<><mesh position={[0,(wall+h)/2,-.02]} material={paneMaterial()}><boxGeometry args={[len,h-wall-.05,.016]}/></mesh>
   <mesh position={[0,h-.02,-.02]} material={kit.wood(p.woodDark,.42)} castShadow><boxGeometry args={[len+.12,.05,.09]}/></mesh></>}
 </>;
}
/** Terrace or balcony outside the outline: slab, paving and a glass balustrade on every edge. */
function Deck({poly,kind}:{poly:P2[];kind:FinishKind}){
 const mode=useWallMode(),h=mode==='plan'?.16:PARAPET;
 const geos=useMemo(()=>{const shape=shapeOf(poly),top=metricGeometry(shape),slab=new T.ExtrudeGeometry(shape,{depth:.32,bevelEnabled:false});slab.translate(0,0,-.32);return {top,slab};},[poly]);
 useEffect(()=>()=>{geos.top.dispose();geos.slab.dispose();},[geos]);
 return <group>
  <mesh geometry={geos.top} rotation={[-Math.PI/2,0,0]} position={[0,.002,0]} material={finish(kind)} receiveShadow/>
  <mesh geometry={geos.slab} rotation={[-Math.PI/2,0,0]} position={[0,-.025,0]}><meshStandardMaterial color="#3b3530" roughness={.9}/></mesh>
  {poly.map((a,i)=>{const b=poly[(i+1)%poly.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.05)return null;
   return <group key={i} position={[(a[0]+b[0])/2,0,(a[1]+b[1])/2]} rotation={[0,-Math.atan2(b[1]-a[1],b[0]-a[0]),0]}><Parapet len={len} h={h}/></group>;})}
 </group>;
}

/* ---------- ceiling ---------- */
function Ceiling({decor}:{decor:FloorDecor}){
 const p=PALETTE!;
 const built=useMemo(()=>{
  const outline=shapeOf(plan.room.walls as P2[]),wood:T.BufferGeometry[]=[],led:T.BufferGeometry[]=[],riser:T.BufferGeometry[]=[],inner:T.BufferGeometry[]=[];
  const ring=(r0:number,r1:number,y:number,tall:number,x:number,z:number,list:T.BufferGeometry[])=>{const s=new T.Shape();s.absarc(0,0,r1,0,Math.PI*2,false);const hole=new T.Path();hole.absarc(0,0,r0,0,Math.PI*2,true);s.holes.push(hole);const g=new T.ExtrudeGeometry(s,{depth:tall,bevelEnabled:false,curveSegments:72});g.rotateX(-Math.PI/2);g.translate(x,y,z);list.push(g);};
  for(const t of decor.trays){
   if(t.shape==='round'){
    const r=t.w/2,hole=new T.Path();hole.absarc(t.x,-t.y,r,0,Math.PI*2,true);outline.holes.push(hole);
    ring(r-.005,r+.1,H-.035,.035,t.x,t.y,wood);ring(r-.045,r+.03,H-.06,.03,t.x,t.y,wood);ring(r-.06,r-.04,H+.01,.012,t.x,t.y,led);ring(r*.58,r*.58+.05,H+RECESS-.03,.03,t.x,t.y,wood);
    const c=new T.CylinderGeometry(r,r,RECESS+.01,72,1,true).toNonIndexed();c.translate(t.x,H+RECESS/2,t.y);riser.push(c);
    const disc=new T.CircleGeometry(r,72).toNonIndexed();disc.rotateX(Math.PI/2);disc.translate(t.x,H+RECESS,t.y);inner.push(disc);
   }else{
    const c=corners(t.x,t.y,t.w,t.d,t.rot),hole=new T.Path();c.forEach(([x,y],i)=>i?hole.lineTo(x,-y):hole.moveTo(x,-y));hole.closePath();outline.holes.push(hole);
    const a=deg(t.rot||0),at=(u:number,v:number):P2=>{const k=(t.rot||0)*Math.PI/180;return [t.x+u*Math.cos(k)-v*Math.sin(k),t.y+u*Math.sin(k)+v*Math.cos(k)];};
    const bar=(list:T.BufferGeometry[],u:number,v:number,y:number,w:number,tall:number,d:number)=>{const [x,z]=at(u,v);pushBox(list,x,y,z,w,tall,d,a);};
    for(const s of [-1,1]){
     bar(wood,0,s*(t.d/2+.045),H-.018,t.w+.2,.036,.1);bar(wood,s*(t.w/2+.045),0,H-.018,.1,.036,t.d+.2);
     bar(wood,0,s*(t.d/2-.005),H-.045,t.w+.06,.03,.06);bar(wood,s*(t.w/2-.005),0,H-.045,.06,.03,t.d+.06);
     bar(led,0,s*(t.d/2-.05),H+.012,t.w-.1,.012,.02);bar(led,s*(t.w/2-.05),0,H+.012,.02,.012,t.d-.1);
     bar(riser,0,s*(t.d/2+.005),H+RECESS/2,t.w+.02,RECESS,.01);bar(riser,s*(t.w/2+.005),0,H+RECESS/2,.01,RECESS,t.d+.02);
     bar(wood,0,s*(t.d/2-.34),H+RECESS-.012,t.w-.64,.024,.03);bar(wood,s*(t.w/2-.34),0,H+RECESS-.012,.03,.024,t.d-.64);}
    const pl=new T.PlaneGeometry(t.w,t.d).toNonIndexed();pl.rotateX(Math.PI/2);pl.rotateY(a);pl.translate(t.x,H+RECESS,t.y);inner.push(pl);
   }}
  // Downlights in threes, clear of trays and walls (sample photos).
  const poly=plan.room.walls as P2[],hit=(x:number,z:number,m:number)=>decor.trays.some(t=>t.shape==='round'?Math.hypot(x-t.x,z-t.y)<t.w/2+m:Math.abs(x-t.x)<t.w/2+m&&Math.abs(z-t.y)<t.d/2+m);
  const spots:[number,number,number][]=[];
  if(!IS_BASEMENT)for(let x=1;x<plan.room.width;x+=1.55)for(let z=.8;z<plan.room.depth;z+=1.55)if([[0,0],[.45,0],[-.45,0],[0,.45],[0,-.45]].every(([u,v])=>inside(poly,x+u,z+v))&&!hit(x,z,.32))for(const o of [-.13,0,.13])spots.push([x+o,H-.003,z]);
  for(const t of decor.trays)if(t.shape==='rect')for(const s of [-1,0,1])for(const o of [-.13,0,.13])spots.push([t.x+s*t.w*.3+o,H+RECESS-.003,t.y]);
  const disc=new T.CircleGeometry(.034,14);disc.rotateX(Math.PI/2);const lamp=new T.InstancedMesh(disc,new T.MeshStandardMaterial({color:'#fff4dc',emissive:'#ffdfae',emissiveIntensity:2.6}),spots.length);
  const rim=new T.RingGeometry(.034,.046,14);rim.rotateX(Math.PI/2);const rims=new T.InstancedMesh(rim,new T.MeshStandardMaterial({color:'#4b3d2f',metalness:.5,roughness:.5}),spots.length),o=new T.Object3D();
  spots.forEach((q,i)=>{o.position.set(...q);o.updateMatrix();lamp.setMatrixAt(i,o.matrix);rims.setMatrixAt(i,o.matrix);});lamp.raycast=rims.raycast=()=>{};
  return {main:metricGeometry(outline),wood:mergeOrNull(wood.map(g=>g.index?g.toNonIndexed():g)),led:mergeOrNull(led.map(g=>g.index?g.toNonIndexed():g)),riser:mergeOrNull(riser),inner:mergeOrNull(inner),lamp,rims};
 },[decor]);
 const plaster=pbr('beige_wall_001',{color:p.ceiling,roughness:.6,normalScale:.15,clearcoat:.18,clearcoatRoughness:.35,side:T.DoubleSide});
 const underside=IS_BASEMENT?soffit(T.BackSide):pbr('beige_wall_001',{color:p.ceiling,roughness:.6,normalScale:.15,clearcoat:.18,clearcoatRoughness:.35,side:T.BackSide});
 return <group raycast={quiet}>
  <mesh geometry={built.main} rotation={[-Math.PI/2,0,0]} position={[0,H,0]} material={underside} raycast={quiet}/>
  <mesh geometry={built.main} rotation={[-Math.PI/2,0,0]} position={[0,H+CEILING_SKIN,0]} material={ceilingTop(p.ceiling)} raycast={quiet}/>
  {built.riser&&<mesh geometry={built.riser} material={plaster} raycast={quiet}/>}{built.inner&&<mesh geometry={built.inner} material={plaster} raycast={quiet}/>}
  {built.wood&&<mesh geometry={built.wood} material={kit.wood(p.woodDark,.42)} raycast={quiet}/>}{built.led&&<mesh geometry={built.led} material={kit.glow(p.lamp,2.6)} raycast={quiet}/>}
  <primitive object={built.lamp}/><primitive object={built.rims}/>
  {IS_BASEMENT&&<BasementServices/>}
 </group>;
}

/* ---------- feature walls ---------- */
function Painting({d}:{d:FloorDecor['paintings'][number]}){
 const p=PALETTE!,m=d.art==='landscape'?photo.landscape():d.art==='art_pine'?photo.art():photo.mural('pine_gold'),cy=d.cy??1.7,f=.11;
 const frame:Boxes=[],gilt:Boxes=[];
 for(const s of [-1,1]){frame.push([0,s*(d.h/2+f/2),.03,d.w+f*2,f,.06],[s*(d.w/2+f/2),0,.03,f,d.h,.06],[0,s*(d.h/2+f-.015),.045,d.w+f*2,.03,.06],[s*(d.w/2+f-.015),0,.045,.03,d.h+f*2,.06]);gilt.push([0,s*(d.h/2-.006),.05,d.w,.016,.022],[s*(d.w/2-.006),0,.05,.016,d.h,.022]);}
 // Brass picture light on two arms.
 const ly=d.h/2+f+.1,lamp:Boxes=[[0,ly,.2,Math.min(.9,d.w*.4),.035,.05],[-.12,ly-.03,.1,.014,.014,.2],[.12,ly-.03,.1,.014,.014,.2]];
 return <group position={[d.x,cy,d.y]} rotation={[0,deg(d.rot),0]} raycast={quiet}>
  <mesh position={[0,0,.028]} material={m} receiveShadow><planeGeometry args={[d.w,d.h]}/></mesh>
  <Merged boxes={frame} material={kit.wood('#4a2d1c',.4)}/><Merged boxes={gilt} material={kit.brass()} shadow={false}/><Merged boxes={lamp} material={kit.brass()} shadow={false}/>
  <mesh position={[0,ly-.02,.2]} material={kit.glow(p.lamp,3)}><boxGeometry args={[Math.min(.86,d.w*.38),.008,.035]}/></mesh>
 </group>;
}
/** Black stone slabs (1.15 m wide, book-matched joints in brass) over a lit plinth. */
function Cladding({x,y,rot,w}:{x:number;y:number;rot:number;w:number}){
 const n=Math.max(1,Math.round(w/1.15)),top=MOULDING.FRIEZE_BOT;
 return <group position={[x,0,y]} rotation={[0,deg(rot),0]} raycast={quiet}>
  <Merged boxes={[[0,top/2+.06,.02,w,top-.12,.06]]} material={photo.portoro()}/>
  <Merged boxes={Array.from({length:n+1},(_,i)=>[-w/2+i*w/n,top/2+.06,.03,.01,top-.12,.046] as Boxes[number])} material={kit.brass()} shadow={false}/>
  <mesh position={[0,.1,.052]} material={kit.glow(PALETTE!.lamp,2.4)}><boxGeometry args={[w,.01,.01]}/></mesh>
 </group>;
}

/* ---------- plants ---------- */
const PLANT={potted:'/assets/furniture/plant_potted_hero.glb',pachira:'/assets/furniture/plant_pachira_hero.glb'};
function Plants({list,outdoor}:{list:FloorDecor['plants'];outdoor?:boolean}){
 const potted=useGLTF(PLANT.potted),pachira=useGLTF(PLANT.pachira);
 const group=useMemo(()=>{const g=new T.Group();for(const q of list){const c=(q.kind==='potted'?potted:pachira).scene.clone(true);c.position.set(q.x,0,q.y);c.rotation.y=q.rot??q.x*2.3;c.scale.setScalar(q.scale);
  c.traverse(o=>{o.raycast=()=>{};if(!(o instanceof T.Mesh))return;o.castShadow=true;o.receiveShadow=true;for(const m of Array.isArray(o.material)?o.material:[o.material])if(m instanceof T.MeshStandardMaterial&&(m.transparent||m.alphaTest>0||/leaves/i.test(m.name))){m.alphaTest=Math.max(m.alphaTest,.4);m.transparent=false;m.depthWrite=true;m.side=T.DoubleSide;
   // out in the sun a leaf lets light through: without it the dark scanned leaves read black against the sky
   if(outdoor&&/leaves/i.test(m.name)&&!m.userData.sunlit){m.userData.sunlit=true;m.color.setScalar(1.5);m.emissiveMap=m.map;m.emissive.setRGB(1.1,1.7,.55);m.emissiveIntensity=.55;m.needsUpdate=true;}}});
  g.add(c);}return g;},[potted,pachira,list,outdoor]);
 // a tree's planter is planted over with low ground cover, the trunk coming up through it
 return <><primitive object={group}/>{list.map((q,i)=>q.bed&&<group key={i} position={[q.x,.57,q.y]} rotation={[0,deg(q.bed[2]),0]}><Hedge w={q.bed[0]-.14} d={q.bed[1]-.14} h={.26} seed={i*53+7} core={false}/></group>)}</>;
}

/* ---------- outside the main entrance ---------- */
/** Clipped hedge: many small leaves over a soft box. */
function Hedge({w,d,h,seed,core=true}:{w:number;d:number;h:number;seed:number;core?:boolean}){
 const mesh=useMemo(()=>{const n=Math.round(w*d*2600),g=new T.PlaneGeometry(.05,.085,1,2),a=g.getAttribute('position');for(let i=0;i<a.count;i++){if(Math.abs(a.getY(i))>.03)a.setX(i,a.getX(i)*.25);}
  const m=new T.InstancedMesh(g,new T.MeshStandardMaterial({color:'#ffffff',side:T.DoubleSide,roughness:.7}),n),o=new T.Object3D(),c=new T.Color();let s=seed;const r=()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296;};
  for(let i=0;i<n;i++){const u=r()*2-1,v=r()*2-1,e=r();o.position.set(u*w/2,h*(.25+.75*Math.sqrt(e))+Math.sin(u*9+v*5)*.03,v*d/2);o.rotation.set(r()*3,r()*6.3,r()*3);o.scale.setScalar(.7+r()*.7);o.updateMatrix();m.setMatrixAt(i,o.matrix);m.setColorAt(i,c.setHSL(.27+r()*.06,.32+r()*.2,.16+e*.16));}
  m.castShadow=true;m.receiveShadow=true;m.raycast=()=>{};return m;},[w,d,h,seed]);
 return <>{core&&<mesh position={[0,h*.4,0]}><boxGeometry args={[w*.94,h*.8,d*.9]}/><meshStandardMaterial color="#1d2a18" roughness={1}/></mesh>}<primitive object={mesh}/></>;
}
function Exterior({e}:{e:NonNullable<FloorDecor['exterior']>}){
 const full=useWallMode()==='full',p=PALETTE!,drop=-e.street,s=e.steps,depth=s.y1-s.y0,cy=(s.y0+s.y1)/2,n=s.risers-1,run=(s.x1-s.x0)/n,rise=drop/s.risers;
 const terrace=useMemo(()=>{const g=new T.ExtrudeGeometry(shapeOf(e.terrace),{depth:drop,bevelEnabled:false});g.rotateX(-Math.PI/2);g.translate(0,-drop,0);return kit.metricUV(g);},[e,drop]);
 const granite=pbr('terrazzo_tiles',{color:'#8f887c',roughness:.55,period:1.2}),dark=photo.portoro();
 const steps:Boxes=Array.from({length:n},(_,i)=>{const top=-rise*(i+1);return [s.x0+run*(i+.5),(top-drop)/2,cy,run,top+drop,depth];});
 const nose:Boxes=Array.from({length:n},(_,i)=>[s.x0+run*(i+1)-.02,-rise*(i+1)+.003,cy,.035,.006,depth-.1]);
 const rail:Boxes=[];for(const z of [s.y0+.12,s.y1-.12])for(let i=0;i<=3;i++){const t=i/3;rail.push([s.x0+(s.x1-s.x0)*t,-drop*t*.94+.45,z,.03,.9,.03]);}
 return <group raycast={quiet}>
  <mesh geometry={terrace} material={granite} position={[0,-.004,0]} receiveShadow castShadow/>
  <Merged boxes={steps} material={granite}/><Merged boxes={nose} material={kit.brass()} shadow={false}/><Merged boxes={rail} material={kit.brass()}/>
  {[s.y0+.12,s.y1-.12].map(z=><mesh key={z} position={[(s.x0+s.x1)/2,.9-drop*.47,z]} rotation={[0,0,-Math.atan2(drop*.94,s.x1-s.x0)]} material={kit.brass()} castShadow><boxGeometry args={[Math.hypot(s.x1-s.x0,drop*.94),.04,.04]}/></mesh>)}
  {e.planters.map((q,i)=><group key={i} position={[q.x,0,q.y]} rotation={[0,deg(q.rot||0),0]}>
   <Merged boxes={[[0,(.42-drop)/2,0,q.w,.42+drop,q.d]]} material={dark}/><Merged boxes={[[0,.425,0,q.w+.02,.02,q.d+.02]]} material={kit.brass()} shadow={false}/>
   <group position={[0,.4,0]}><Hedge w={q.w-.12} d={q.d-.12} h={.48} seed={i*97+11}/></group></group>)}
  {e.column&&<Merged boxes={[[e.column[0],(full?H:1.05)/2-drop/2,e.column[1],e.column[2],(full?H:1.05)+drop,e.column[3]]]} material={dark}/>}
  {e.lift&&<group position={[e.lift.x,0,e.lift.y]}>
   <Merged boxes={[[0,-.03,0,e.lift.w-.06,.06,e.lift.d-.06]]} material={kit.wood(p.woodDark)}/>
   <Merged boxes={([[-1,-1],[1,-1],[1,1],[-1,1]] as P2[]).map(([u,v])=>[u*(e.lift!.w/2-.03),(1.1-drop)/2,v*(e.lift!.d/2-.03),.05,1.1+drop,.05] as Boxes[number])} material={kit.brass()}/>
   {([[0,-1],[0,1]] as P2[]).map(([,v])=><mesh key={v} position={[0,.55-drop/2,v*(e.lift!.d/2-.03)]} material={paneMaterial()}><boxGeometry args={[e.lift!.w-.1,1.05+drop,.012]}/></mesh>)}</group>}
  {full&&<mesh position={[14,e.street-.01,9]} rotation={[-Math.PI/2,0,0]} receiveShadow><circleGeometry args={[34,48]}/><meshStandardMaterial color="#4b4a48" roughness={.95}/></mesh>}
 </group>;
}

export function FloorShell({decor}:{decor:FloorDecor}){
 const mode=useWallMode(),ceiling=useCeiling(),full=mode==='full',p=PALETTE!;
 const outline=useMemo(()=>shapeOf(plan.room.walls as P2[]),[]);
 const base=useMemo(()=>metricGeometry(outline),[outline]),slab=useMemo(()=>{const g=new T.ExtrudeGeometry(outline,{depth:.32,bevelEnabled:false});g.translate(0,0,-.32);return g;},[outline]);
 return <group onClick={floorClick}>
  <mesh geometry={base} rotation={[-Math.PI/2,0,0]} receiveShadow material={finish(decor.base)}/>
  <Finishes decor={decor}/>
  {IS_BASEMENT&&<BasementMarkings/>}
  <mesh geometry={slab} rotation={[-Math.PI/2,0,0]} position={[0,-.025,0]} onClick={e=>e.stopPropagation()}><meshStandardMaterial color="#3b3530" roughness={.9}/></mesh>
  <Perimeter decor={decor}/>
  {full&&ceiling&&!decor.open&&<Ceiling decor={decor}/>}
  {decor.decks?.map((d,i)=><Deck key={i} {...d}/>)}
  {full&&decor.cladding.map((c,i)=><Cladding key={i} {...c}/>)}
  {full&&decor.paintings.map(d=><Painting key={d.id} d={d}/>)}
  {full&&decor.pendants.map(([x,y],i)=><DiningPendant key={i} x={x} z={y} bottom={1.95} lamp={p.lamp}/>)}
  {full&&decor.chandelier&&<CrystalChandelier at={[decor.chandelier.x,decor.chandelier.y]} p={p}/>}
  <Suspense fallback={null}>{mode!=='plan'&&<Plants list={decor.plants} outdoor={!!decor.open}/>}</Suspense>
  {decor.exterior&&<Exterior e={decor.exterior}/>}
 </group>;
}
