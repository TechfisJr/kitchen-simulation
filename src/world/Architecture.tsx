import {useContent} from '../content/store';
import {grasscloth} from './photo';
import {DiningPendant} from './Pendant';
import {selectObject} from '../content/selection';
import {useEffect,useMemo} from 'react';
import * as T from 'three';
import {plan,expand,VERSION} from '../data/layout';
import {useGame} from '../game/store';
import {useShift} from '../service/sim';
import {useLayoutEditor} from '../ui/LayoutEditor';
import {REALISTIC,PALETTE} from '../data/themes';
import * as luxe from './luxe';
import * as kit from './themeKit';
import {pbr} from './pbr';
import {CEILING_HEIGHT} from '../data/realistic';
import {useWallMode,useCeiling} from './realView';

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
function metricGeometry(shape:T.Shape){const g=new T.ShapeGeometry(shape);const uv=g.getAttribute('uv');for(let i=0;i<uv.count;i++)uv.setY(i,-uv.getY(i));return g;}

/** Point-in-polygon on the room outline (world x/z). */
function inside(poly:[number,number][],x:number,z:number){let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [xi,zi]=poly[i],[xj,zj]=poly[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c;}return c;}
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

export function Architecture(){
 const move=useGame(s=>s.moveTo);const wallMode=useWallMode(),ceiling=useCeiling();const cut=wallMode!=='full';
 // Realistic floor at full height: walls rise exactly to the 3.20 m ceiling, with a crown cornice.
 const real=REALISTIC&&!cut;
 const outline=useMemo(()=>{const shape=new T.Shape();plan.room.walls.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();return shape;},[]);
 const floor=useMemo(()=>metricGeometry(outline),[outline]);
 const slab=useMemo(()=>{const g=new T.ExtrudeGeometry(outline,{depth:.32,bevelEnabled:false});g.translate(0,0,-.32);return g;},[outline]);
 // Realistic themes: timber and stone finishes from the palette; the kitchen keeps its quarry tiles.
 // Photographic PBR floors (grey detail × finish colour, real normal and roughness maps).
 const floors=useMemo(()=>{const P=PALETTE;return {
  kitchen:pbr('anti_skid_tiles',{color:'#8f9893',roughness:.78}),
  // Lumière: herringbone oak in the dining room and lounge (70 mm blocks), Calacatta slabs in the lobby.
  oak:P?.column==='onyx'?pbr('herringbone_parquet',{color:P.floor,roughness:.4,clearcoat:.45,clearcoatRoughness:.15,period:2.4}):pbr('oak_wood_planks',{color:P?.floor??'#b48a5c',roughness:.45,clearcoat:.35,clearcoatRoughness:.2}),
  walnut:P?.column==='onyx'?pbr('herringbone_parquet',{color:P.floorLounge,roughness:.38,clearcoat:.5,clearcoatRoughness:.14,period:2.4}):pbr('oak_wood_planks',{color:P?.floorLounge??'#6b4932',roughness:.42,clearcoat:.4,clearcoatRoughness:.18}),
  terrazzo:P?.column==='onyx'?luxe.calacatta(1.6):pbr('terrazzo_tiles',{color:P?.lobby[0]??'#e4ddcd',roughness:.3,clearcoat:.6,clearcoatRoughness:.06}),
  wc:pbr('interior_tiles',{color:P?.wcStone[0]??'#dcdcd6',roughness:.3,clearcoat:.5,clearcoatRoughness:.05}),
 } as Record<FloorKind,T.MeshPhysicalMaterial>;},[]);
 // Zones sit a hair above the base floor; offset each so they never z-fight.
 const zoneMaterial=(kind:FloorKind,i:number)=>{const m=floors[kind].clone();m.polygonOffset=true;m.polygonOffsetFactor=-1-i;return m;};
 // Indochine walls: woven grasscloth (from the Royal Indochine Gold photos); Zen keeps fine plaster.
 const plaster=useMemo(()=>({wall:PALETTE?.column==='chinoiserie'?grasscloth(PALETTE.wall):kit.paint(PALETTE?.wall??'#efe8da',.88),ceiling:pbr('beige_wall_001',{color:PALETTE?.ceiling??'#ece6d8',roughness:.95,normalScale:.3,side:T.DoubleSide})}),[]);
 const tone=PALETTE?{wall:PALETTE.wall,cornice:PALETTE.cornice,corniceLow:kit.shade(PALETTE.cornice,.8),ceiling:PALETTE.ceiling,skirting:PALETTE.woodDark,brass:PALETTE.brass,lamp:PALETTE.lamp}
  :{wall:'#efe8da',cornice:'#f3ede0',corniceLow:'#e6dcc8',ceiling:'#ece6d8',skirting:'#4a4136',brass:'#a48752',lamp:'#ffe1a1'};
 const zoneGeometry=useMemo(()=>ZONES.map(z=>({kind:z.kind,geometry:metricGeometry(rectShape(z.rect))})),[]);
 const boundary=plan.room.walls;
 const click=(e:any)=>{if(e.delta>5)return;e.stopPropagation();
  // Layout editor: click the floor to drop the selected equipment there.
  const editor=useLayoutEditor.getState();if(editor.active){if(editor.selected)editor.placeAt(e.point.x,e.point.z);return;}
  // Shift: the floor is used to place a spill; characters are driven by the simulation.
  const shift=useShift.getState();if(shift.placing==='spill'){shift.inject({t:0,type:'spill',at:[e.point.x,e.point.z]});return;}if(shift.active){selectObject(null);return;}
  selectObject(null);if(useContent.getState().mode==='play')move([e.point.x,e.point.z]);};
 const wallH=wallMode==='plan'?.16:wallMode==='cut'?1.05:3.2;
 return <group onClick={click}>
  {real&&ceiling&&<Downlights/>}
  {ceiling&&<mesh geometry={floor} position={[0,REALISTIC?CEILING_HEIGHT:3.22,0]} rotation={[-Math.PI/2,0,0]}><primitive object={plaster.ceiling} attach="material"/></mesh>}
  {/* Base floor: oak planks across the dining room. */}
  <mesh geometry={floor} rotation={[-Math.PI/2,0,0]} receiveShadow material={floors.oak}/>
  {zoneGeometry.map((z,i)=><mesh key={i} geometry={z.geometry} position={[0,.004+i*.0004,0]} rotation={[-Math.PI/2,0,0]} receiveShadow material={zoneMaterial(z.kind,i)}/>)}
  {!cut&&plan.items.filter(i=>i.catalogKey==='dining_table_2').filter((_,i)=>i%2===0).map(it=>REALISTIC?<DiningPendant key={'light-'+it.id} x={it.x} z={it.y} lamp={tone.lamp}/>:<group key={'light-'+it.id} position={[it.x,2.85,it.y]}>
   <mesh position={[0,.18,0]}><cylinderGeometry args={[.008,.008,.36,6]}/><meshStandardMaterial color="#574735"/></mesh>
   <mesh><cylinderGeometry args={[.07,.21,.14,20]}/><meshStandardMaterial color={tone.brass} metalness={.55} roughness={.35}/></mesh>
   <mesh position={[0,-.074,0]}><cylinderGeometry args={[.19,.19,.012,20]}/><meshStandardMaterial color={tone.lamp} emissive={tone.lamp} emissiveIntensity={1.5}/></mesh>
  </group>)}
  {boundary.map((a,i)=>{const b=boundary[(i+1)%boundary.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]);const angle=-Math.atan2(b[1]-a[1],b[0]-a[0]);const glazed=(a[0]>12&&b[0]>12)||(a[1]>18&&b[1]>18);const h=wallH;return <group key={i} position={[(a[0]+b[0])/2,0,(a[1]+b[1])/2]} rotation={[0,angle,0]} onClick={e=>e.stopPropagation()}>
   <mesh position={[0,.06,0]} castShadow receiveShadow><boxGeometry args={[length+.12,.12,.2]}/><meshStandardMaterial color={tone.skirting} roughness={.7}/></mesh>
   {real?<>
    {glazed?<mesh position={[0,h/2,0]} receiveShadow><boxGeometry args={[length,h,.06]}/><meshPhysicalMaterial color="#c9dedb" transparent opacity={.14} depthWrite={false} roughness={.04} metalness={0} clearcoat={1} clearcoatRoughness={.02} envMapIntensity={1.4}/></mesh>
     :<mesh position={[0,h/2,0]} castShadow receiveShadow geometry={kit.metricBox(length,h,.18)} material={plaster.wall}/>}
    {/* Glazing: head frame under the ceiling. Solid walls: two-step crown cornice. */}
    {glazed?<mesh position={[0,h-.05,0]}><boxGeometry args={[length,.1,.1]}/><meshStandardMaterial color="#2f3a37" roughness={.5} metalness={.5}/></mesh>:<>
     <mesh position={[0,h-.042,0]}><boxGeometry args={[length,.09,.26]}/><meshStandardMaterial color={tone.cornice} roughness={.6}/></mesh>
     <mesh position={[0,h-.11,0]}><boxGeometry args={[length,.04,.23]}/><meshStandardMaterial color={tone.corniceLow} roughness={.6}/></mesh></>}
   </>:<>
   {glazed?<mesh position={[0,h/2+.12,0]} receiveShadow><boxGeometry args={[length,h,.06]}/><meshPhysicalMaterial color="#c9dedb" transparent opacity={.14} depthWrite={false} roughness={.04} metalness={0} clearcoat={1} clearcoatRoughness={.02} envMapIntensity={1.4}/></mesh>
   :<mesh position={[0,h/2+.12,0]} castShadow receiveShadow geometry={kit.metricBox(length,h,.18)} material={plaster.wall}/>}
   <mesh position={[0,h+.13,0]} castShadow><boxGeometry args={[length+.04,.04,glazed?.1:.22]}/><meshStandardMaterial color={glazed?'#2f3a37':'#b7a68a'} roughness={.5} metalness={glazed?.5:.1}/></mesh>
   </>}
   {glazed&&Array.from({length:Math.max(1,Math.floor(length/1.4))+1},(_,j)=>{const n=Math.max(1,Math.floor(length/1.4));return <mesh key={j} position={[-length/2+j*length/n,real?h/2:h/2+.12,0]}><boxGeometry args={[.04,h,.1]}/><meshStandardMaterial color="#2f3a37" metalness={.5} roughness={.4}/></mesh>;})}
  </group>;})}
  {/* Floor slab: the storey reads as a clean architectural model. */}
  <mesh geometry={slab} rotation={[-Math.PI/2,0,0]} position={[0,-.025,0]} onClick={e=>e.stopPropagation()}><meshStandardMaterial color="#3b3530" roughness={.9}/></mesh>
 </group>;
}
