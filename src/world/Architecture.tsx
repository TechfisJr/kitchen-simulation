import {useContent} from '../content/store';
import {grasscloth} from './photo';
import {DiningPendant} from './Pendant';
import {selectObject} from '../content/selection';
import {useEffect,useMemo,useRef,useState} from 'react';
import * as T from 'three';
import {plan,expand,VERSION} from '../data/layout';
import {useGame} from '../game/store';
import {useShift} from '../service/sim';
import {useLayoutEditor} from '../ui/LayoutEditor';
import {REALISTIC,PALETTE} from '../data/themes';
import * as luxe from './luxe';
import * as truc from './truc';
import * as kit from './themeKit';
import {pbr} from './pbr';
import {CEILING_HEIGHT} from '../data/realistic';
import {useWallMode,useCeiling} from './realView';
import {GlazedCurtainRibbon} from './Curtains';
import {CofferedCeiling} from './CofferedCeiling';
import {useRealism} from './RealismFX';
import {useLightingMode,getLightingPreset} from './lightingMode';
import {loadSolavitaLightmaps,applyPlanarUV1,applyWallRectUV1,type LightmapSet} from './lightmaps';
import {MOULDING,buildWallMouldingGeos,disposeMouldingGeos,pushBox,mergeOrNull} from './moulding';

/** The ceiling is drawn as two skins: its underside (BackSide) exactly at the ceiling height, and a top skin a
 *  little higher for the overview with the ceiling closed. One double-sided plane at 3.20 m shared its depth with
 *  every wall, column and lintel top and striped wherever they met. */
export const CEILING_SKIN=.012;
const tops=new Map<string,T.MeshStandardMaterial>();
export function ceilingTop(color:string){
 let m=tops.get(color);
 if(!m){m=new T.MeshStandardMaterial({color,roughness:.95});tops.set(color,m);}
 return m;
}

/* ---------- Floor finishes ----------
 * Geometry UVs are world metres; the PBR sets (src/world/pbr.ts) repeat at their real size. */
type FloorKind='kitchen'|'oak'|'terrazzo'|'walnut'|'wc';

/** Zones in drawing coordinates [x0,y0,x1,y1]; expanded with the same strips as the plan. */
// Floor finishes per drawing revision (see src/data/versions.ts).
const ZONES:{kind:FloorKind;rect:[number,number,number,number]}[]=VERSION.floors;
function rectShape([x0,y0,x1,y1]:[number,number,number,number]){
 const [a,b]=expand(x0,y0),[c,d]=expand(x1,y1);const s=new T.Shape();s.moveTo(a,-b);s.lineTo(c,-b);s.lineTo(c,-d);s.lineTo(a,-d);s.closePath();return s;
}
/** ShapeGeometry UVs are shape coordinates, i.e. world metres; flip v so textures read north-up. */
export function metricGeometry(shape:T.Shape){const g=new T.ShapeGeometry(shape);const uv=g.getAttribute('uv');for(let i=0;i<uv.count;i++)uv.setY(i,-uv.getY(i));return g;}

/** Point-in-polygon on the room outline (world x/z). */
export function inside(poly:[number,number][],x:number,z:number){let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [xi,zi]=poly[i],[xj,zj]=poly[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c;}return c;}
/** Realistic floor: recessed pinhole downlights on a light grid across the closed ceiling. */
function Downlights(){
 const mesh=useMemo(()=>{
  const poly=plan.room.walls,spots:[number,number][]=[];
  for(let x=.9;x<plan.room.width;x+=1.6)for(let z=.9;z<plan.room.depth;z+=1.6)if(inside(poly,x,z)&&inside(poly,x+.4,z)&&inside(poly,x-.4,z)&&inside(poly,x,z+.4)&&inside(poly,x,z-.4))spots.push([x,z]);
  const geo=new T.CircleGeometry(.045,16);geo.rotateX(Math.PI/2);
  const m=new T.InstancedMesh(geo,new T.MeshStandardMaterial({color:'#fff4dc',emissive:'#ffe2ae',emissiveIntensity:2.2,side:T.DoubleSide}),spots.length);
  const ring=new T.RingGeometry(.045,.062,16);ring.rotateX(Math.PI/2);
  const r=new T.InstancedMesh(ring,new T.MeshStandardMaterial({color:'#8c7a5c',metalness:.6,roughness:.4,side:T.DoubleSide}),spots.length);
  const o=new T.Object3D();spots.forEach(([x,z],i)=>{o.position.set(x,CEILING_HEIGHT-.003,z);o.updateMatrix();m.setMatrixAt(i,o.matrix);r.setMatrixAt(i,o.matrix);});
  const g=new T.Group();g.add(m,r);g.traverse(c=>{c.raycast=()=>{};});return g;
 },[]);
 useEffect(()=>()=>{mesh.traverse(c=>{if(c instanceof T.Mesh){c.geometry.dispose();(c.material as T.Material).dispose();}});},[mesh]);
 return <primitive object={mesh}/>;
}

/** Brushed brass floor inlays (22 mm) + dark walnut border bands (80 mm) framing FOH floor zone transitions. */
function FloorTransitions(){
 const p=PALETTE;
 const built=useMemo(()=>{
  // Trúc: one continuous black marble floor, no zone borders.
  if(!p||p.column==='bamboo')return null;
  const brassList:T.BufferGeometry[]=[],borderList:T.BufferGeometry[]=[];
  const fohZones=ZONES.filter(z=>z.kind==='terrazzo'||z.kind==='walnut');
  const yB=.0085,yD=.0075,bw=.024,dw=.085;
  for(const z of fohZones){
   const [x0,y0]=expand(z.rect[0],z.rect[1]),[x1,y1]=expand(z.rect[2],z.rect[3]);
   const w=x1-x0,d=y1-y0,cx=(x0+x1)/2,cz=(y0+y1)/2;
   // Perimeter brass inlay strips + dark border ribbons framing each FOH floor zone cleanly!
   pushBox(brassList,cx,yB,y0,w+bw,.003,bw);
   pushBox(brassList,cx,yB,y1,w+bw,.003,bw);
   pushBox(brassList,x0,yB,cz,bw,.003,d+bw);
   pushBox(brassList,x1,yB,cz,bw,.003,d+bw);
   pushBox(borderList,cx,yD,y0+dw/2,w,.0025,dw);
   pushBox(borderList,cx,yD,y1-dw/2,w,.0025,dw);
   pushBox(borderList,x0+dw/2,yD,cz,dw,.0025,d);
   pushBox(borderList,x1-dw/2,yD,cz,dw,.0025,d);
  }
  // Bespoke Grand Entry Threshold inlay centered directly under door_main (5.82, 7.98)
  const mainDoor=plan.items.find(i=>i.id==='door_main');
  if(mainDoor){
   const tw=.52,tl=mainDoor.w+.24;
   pushBox(borderList,mainDoor.x,.009,mainDoor.y,tw,.003,tl);
   pushBox(brassList,mainDoor.x-tw/2,.01,mainDoor.y,.026,.0035,tl+.03);
   pushBox(brassList,mainDoor.x+tw/2,.01,mainDoor.y,.026,.0035,tl+.03);
   pushBox(brassList,mainDoor.x,.01,mainDoor.y-tl/2,tw+.03,.0035,.026);
   pushBox(brassList,mainDoor.x,.01,mainDoor.y+tl/2,tw+.03,.0035,.026);
  }
  const brassMat=kit.brass().clone();
  brassMat.polygonOffset=true;brassMat.polygonOffsetFactor=-11;
  const borderMat=kit.wood(p.woodDark,.42).clone();
  borderMat.polygonOffset=true;borderMat.polygonOffsetFactor=-10;
  return {brassGeo:mergeOrNull(brassList),borderGeo:mergeOrNull(borderList),brassMat,borderMat};
 },[p]);
 const prevRef=useRef(built);
 useEffect(()=>{
  if(prevRef.current&&prevRef.current!==built){
   prevRef.current.brassGeo?.dispose();prevRef.current.borderGeo?.dispose();
   prevRef.current.brassMat.dispose();prevRef.current.borderMat.dispose();
  }
  prevRef.current=built;
 },[built]);
 if(!built)return null;
 return <group raycast={()=>null}>
  {built.borderGeo&&<mesh geometry={built.borderGeo} material={built.borderMat} receiveShadow/>}
  {built.brassGeo&&<mesh geometry={built.brassGeo} material={built.brassMat} receiveShadow/>}
 </group>;
}

/** Unified MOULDING millwork on a solid FOH perimeter wall segment (inner +Z face only). */
function SolidPerimeterMoulding({length,height,panels}:{length:number;height:number;panels:boolean}){
 const p=PALETTE!;
 const geos=useMemo(()=>buildWallMouldingGeos(length,.18,height,{
  faces:[1],
  panels,
  acGrille:panels&&length>=3.5,
  crown:height>=MOULDING.H-.05,
  skirting:true,
 }),[length,height,panels]);
 const prevRef=useRef(geos);
 useEffect(()=>{if(prevRef.current&&prevRef.current!==geos)disposeMouldingGeos(prevRef.current);prevRef.current=geos;},[geos]);
 return <group raycast={()=>null}>
  {geos.wood&&<mesh geometry={geos.wood} material={kit.wood(p.cornice)} receiveShadow/>}
  {geos.dark&&<mesh geometry={geos.dark} material={kit.wood(p.woodDark)} receiveShadow/>}
  {geos.brass&&<mesh geometry={geos.brass} material={kit.brass()}/>}
  {geos.led&&<mesh geometry={geos.led} material={kit.glow(p.lamp,2.5)}/>}
 </group>;
}

/** Click on the floor: walk there, or drop the thing being placed. Shared by every floor shell. */
export const floorClick=(e:any)=>{if(e.delta>5)return;e.stopPropagation();
  // Layout editor: click the floor to drop the selected equipment there.
  const editor=useLayoutEditor.getState();if(editor.active){if(editor.selected)editor.placeAt(e.point.x,e.point.z);return;}
  // Shift: the floor is used to place a spill; characters are driven by the simulation.
  const shift=useShift.getState();if(shift.placing==='spill'){shift.inject({t:0,type:'spill',at:[e.point.x,e.point.z]});return;}if(shift.active){selectObject(null);return;}
  selectObject(null);if(useContent.getState().mode==='play')useGame.getState().moveTo([e.point.x,e.point.z]);};

export function Architecture(){
 const wallMode=useWallMode(),ceiling=useCeiling(),realismOn=useRealism(s=>s.on);const cut=wallMode!=='full';
 const lightingMode=useLightingMode(s=>s.mode);
 const lightPreset=getLightingPreset(lightingMode);
 // Realistic floor at full height: walls rise exactly to the 3.20 m ceiling, with a crown cornice.
 const real=REALISTIC&&!cut;
 const [lm,setLm]=useState<LightmapSet|null>(null);
 useEffect(()=>{let live=true;loadSolavitaLightmaps().then(set=>{if(live)setLm(set);});return()=>{live=false;};},[]);
 const useLm=!!(lm&&realismOn&&real);
 const outline=useMemo(()=>{const shape=new T.Shape();plan.room.walls.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();return shape;},[]);
 const floor=useMemo(()=>{const g=metricGeometry(outline);applyPlanarUV1(g,lm?.meta.width??plan.room.width,lm?.meta.depth??plan.room.depth);return g;},[outline,lm]);
 const slab=useMemo(()=>{const g=new T.ExtrudeGeometry(outline,{depth:.32,bevelEnabled:false});g.translate(0,0,-.32);return g;},[outline]);
 // Realistic themes: timber and stone finishes from the palette; the kitchen keeps its quarry tiles.
 // Satin wood clearcoat (.16-.18) avoids grazing Fresnel white glare at eye level while keeping subtle polish.
 const floors=useMemo(()=>{const P=PALETTE;const base={
  kitchen:pbr('anti_skid_tiles',{color:'#8f9893',roughness:.78}),
  // Lumière: herringbone oak in the dining room and lounge (70 mm blocks), Calacatta slabs in the lobby.
  // Trúc: polished Nero Marquina everywhere the guests walk (the photos' black marble floor).
  oak:P?.column==='bamboo'?truc.marble(1.8,true):P?.column==='onyx'?pbr('herringbone_parquet',{color:P.floor,roughness:.44,clearcoat:.22,clearcoatRoughness:.24,period:2.4}):pbr('oak_wood_planks',{color:P?.floor??'#b48a5c',roughness:.50,clearcoat:.16,clearcoatRoughness:.28}),
  walnut:P?.column==='bamboo'?truc.marble(1.8,true):P?.column==='onyx'?pbr('herringbone_parquet',{color:P.floorLounge,roughness:.42,clearcoat:.24,clearcoatRoughness:.22,period:2.4}):pbr('oak_wood_planks',{color:P?.floorLounge??'#6b4932',roughness:.48,clearcoat:.18,clearcoatRoughness:.26}),
  terrazzo:P?.column==='bamboo'?truc.marble(1.8,true):P?.column==='onyx'?luxe.calacatta(1.6):pbr('terrazzo_tiles',{color:P?.lobby[0]??'#e4ddcd',roughness:.34,clearcoat:.35,clearcoatRoughness:.14}),
  wc:pbr('interior_tiles',{color:P?.wcStone[0]??'#dcdcd6',roughness:.34,clearcoat:.35,clearcoatRoughness:.12}),
 } as Record<FloorKind,T.MeshPhysicalMaterial>;
 if(!useLm)return base;
 const out={} as Record<FloorKind,T.MeshPhysicalMaterial>;
 for(const k of Object.keys(base) as FloorKind[]){
  const c=base[k].clone();c.lightMap=lm!.floor;c.lightMapIntensity=lightPreset.lightMapFloor;out[k]=c;
 }
 return out;},[useLm,lm]);
 // Zones sit a hair above the base floor; offset each so they never z-fight.
 const zoneMaterials=useMemo(()=>ZONES.map((z,i)=>{const m=floors[z.kind].clone();m.polygonOffset=true;m.polygonOffsetFactor=-1-i;return m;}),[floors]);
 // Indochine walls: woven grasscloth (from the Royal Indochine Gold photos); Zen keeps fine plaster.
 const plaster=useMemo(()=>{
  const wallBase=PALETTE?.column==='chinoiserie'?grasscloth(PALETTE.wall):PALETTE?.column==='bamboo'?truc.plaster():kit.paint(PALETTE?.wall??'#efe8da',.88);
  const ceilBase=pbr('beige_wall_001',{color:PALETTE?.ceiling??'#ece6d8',roughness:.95,normalScale:.3,side:T.BackSide});
  if(!useLm)return {wall:wallBase,ceiling:ceilBase};
  const wall=wallBase.clone();wall.lightMap=lm!.walls;wall.lightMapIntensity=lightPreset.lightMapWalls;
  const ceiling=ceilBase.clone();ceiling.lightMap=lm!.ceiling;ceiling.lightMapIntensity=lightPreset.lightMapCeiling;
  return {wall,ceiling};
 },[useLm,lm]);
 // Instant Light/Dark adjustment of Cycles baked GI lightmap intensities without recreating materials!
 useEffect(()=>{
  if(!useLm)return;
  for(const m of Object.values(floors))m.lightMapIntensity=lightPreset.lightMapFloor;
  for(const m of zoneMaterials)m.lightMapIntensity=lightPreset.lightMapFloor;
  plaster.wall.lightMapIntensity=lightPreset.lightMapWalls;
  plaster.ceiling.lightMapIntensity=lightPreset.lightMapCeiling;
 },[useLm,floors,zoneMaterials,plaster,lightPreset.lightMapFloor,lightPreset.lightMapWalls,lightPreset.lightMapCeiling]);
 const tone=PALETTE?{wall:PALETTE.wall,cornice:PALETTE.cornice,corniceLow:kit.shade(PALETTE.cornice,.8),ceiling:PALETTE.ceiling,skirting:PALETTE.woodDark,brass:PALETTE.brass,lamp:PALETTE.lamp}
  :{wall:'#efe8da',cornice:'#f3ede0',corniceLow:'#e6dcc8',ceiling:'#ece6d8',skirting:'#4a4136',brass:'#a48752',lamp:'#ffe1a1'};
 const zoneGeometry=useMemo(()=>ZONES.map(z=>{const g=metricGeometry(rectShape(z.rect));applyPlanarUV1(g,lm?.meta.width??plan.room.width,lm?.meta.depth??plan.room.depth);return {kind:z.kind,geometry:g};}),[lm]);
 const boundary=plan.room.walls;
 const click=floorClick;
 const wallH=wallMode==='plan'?.16:wallMode==='cut'?1.05:3.2;
 const wallGeos=useMemo(()=>boundary.map((a,i)=>{
  const b=boundary[(i+1)%boundary.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const g=kit.metricBox(length,wallH,.18);
  const rect=lm?.meta.wallRects[String(i)];
  if(rect)applyWallRectUV1(g,length,wallH,rect);
  return g;
 }),[boundary,wallH,lm]);
 const prevWalls=useRef(wallGeos);
 useEffect(()=>{if(prevWalls.current&&prevWalls.current!==wallGeos)prevWalls.current.forEach(g=>g.dispose());prevWalls.current=wallGeos;},[wallGeos]);
 return <group onClick={click}>
  {real&&ceiling&&<Downlights/>}
  {real&&ceiling&&<CofferedCeiling/>}
  {real&&<FloorTransitions/>}
  {real&&<GlazedCurtainRibbon boundary={boundary} height={wallH}/>}
  {ceiling&&<mesh geometry={floor} position={[0,REALISTIC?CEILING_HEIGHT:3.22,0]} rotation={[-Math.PI/2,0,0]}><primitive object={plaster.ceiling} attach="material"/></mesh>}
  {/* Seen from above (overview, ceiling closed) the slab shows its own top, held clear of the wall and column tops at 3.20 m. */}
  {ceiling&&<mesh geometry={floor} position={[0,(REALISTIC?CEILING_HEIGHT:3.22)+CEILING_SKIN,0]} rotation={[-Math.PI/2,0,0]} material={ceilingTop(PALETTE?.ceiling??'#ece6d8')} raycast={()=>{}}/>}
  {/* Base floor: oak planks across the dining room. */}
  <mesh geometry={floor} rotation={[-Math.PI/2,0,0]} receiveShadow material={floors.oak}/>
  {zoneGeometry.map((z,i)=><mesh key={i} geometry={z.geometry} position={[0,.004+i*.0004,0]} rotation={[-Math.PI/2,0,0]} receiveShadow material={zoneMaterials[i]}/>)}
  {!cut&&plan.items.filter(i=>i.catalogKey==='dining_table_2').filter((_,i)=>i%2===0).map(it=>REALISTIC?<DiningPendant key={'light-'+it.id} x={it.x} z={it.y} lamp={tone.lamp}/>:<group key={'light-'+it.id} position={[it.x,2.85,it.y]}>
   <mesh position={[0,.18,0]}><cylinderGeometry args={[.008,.008,.36,6]}/><meshStandardMaterial color="#574735"/></mesh>
   <mesh><cylinderGeometry args={[.07,.21,.14,20]}/><meshStandardMaterial color={tone.brass} metalness={.55} roughness={.35}/></mesh>
   <mesh position={[0,-.074,0]}><cylinderGeometry args={[.19,.19,.012,20]}/><meshStandardMaterial color={tone.lamp} emissive={tone.lamp} emissiveIntensity={1.5}/></mesh>
  </group>)}
  {boundary.map((a,i)=>{const b=boundary[(i+1)%boundary.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]);const angle=-Math.atan2(b[1]-a[1],b[0]-a[0]);const glazed=(a[0]>12&&b[0]>12)||(a[1]>18&&b[1]>18);const h=wallH;const classicSolid=real&&!glazed&&PALETTE?.column==='chinoiserie';const isNorthKitchen=i===0;const top=real&&wallMode==='full'?h-.004:h;return <group key={i} position={[(a[0]+b[0])/2,0,(a[1]+b[1])/2]} rotation={[0,angle,0]} onClick={e=>e.stopPropagation()}>
   {!classicSolid&&<mesh position={[0,.06,0]} castShadow receiveShadow><boxGeometry args={[length+.12,.12,.2]}/><meshStandardMaterial color={tone.skirting} roughness={.7}/></mesh>}
   {real?<>
    {glazed?
      <mesh position={[0,top/2,0]} receiveShadow><boxGeometry args={[length,top,.06]}/><meshPhysicalMaterial color="#d2e4e0" transparent opacity={.16} depthWrite={false} roughness={.02} metalness={0} clearcoat={1} clearcoatRoughness={.015} envMapIntensity={1.85}/></mesh>
     :<>
      <mesh position={[0,top/2,0]} scale={[1,top/h,1]} castShadow receiveShadow geometry={wallGeos[i]} material={plaster.wall}/>
      {classicSolid&&<SolidPerimeterMoulding length={length} height={h} panels={!isNorthKitchen}/>}
     </>}
    {/* Glazing: dark bronze head frame under pelmet. Non-classic solid walls: two-step crown cornice. */}
    {glazed?<mesh position={[0,top-.05,0]}><boxGeometry args={[length,.1,.1]}/><meshStandardMaterial color="#2a241d" roughness={.42} metalness={.55}/></mesh>:!classicSolid&&<>
     <mesh position={[0,h-.042,0]}><boxGeometry args={[length,.09,.26]}/><meshStandardMaterial color={tone.cornice} roughness={.6}/></mesh>
     <mesh position={[0,h-.11,0]}><boxGeometry args={[length,.04,.23]}/><meshStandardMaterial color={tone.corniceLow} roughness={.6}/></mesh></>}
   </>:<>
   {glazed?<mesh position={[0,h/2+.12,0]} receiveShadow><boxGeometry args={[length,h,.06]}/><meshPhysicalMaterial color="#c9dedb" transparent opacity={.14} depthWrite={false} roughness={.04} metalness={0} clearcoat={1} clearcoatRoughness={.02} envMapIntensity={1.4}/></mesh>
   :<mesh position={[0,h/2+.12,0]} castShadow receiveShadow geometry={wallGeos[i]} material={plaster.wall}/>}
   <mesh position={[0,h+.13,0]} castShadow><boxGeometry args={[length+.04,.04,glazed?.1:.22]}/><meshStandardMaterial color={glazed?'#2f3a37':'#b7a68a'} roughness={.5} metalness={glazed?.5:.1}/></mesh>
   </>}
   {glazed&&Array.from({length:Math.max(1,Math.floor(length/1.4))+1},(_,j)=>{const n=Math.max(1,Math.floor(length/1.4));return <mesh key={j} position={[-length/2+j*length/n,real?top/2:h/2+.12,0]}><boxGeometry args={[.04,real?top:h,.1]}/><meshStandardMaterial color={real?'#2a241d':'#2f3a37'} metalness={.55} roughness={.38}/></mesh>;})}
  </group>;})}
  {/* Floor slab: the storey reads as a clean architectural model. */}
  <mesh geometry={slab} rotation={[-Math.PI/2,0,0]} position={[0,-.025,0]} onClick={e=>e.stopPropagation()}><meshStandardMaterial color="#3b3530" roughness={.9}/></mesh>
 </group>;
}
