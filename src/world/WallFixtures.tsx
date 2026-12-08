import {useEffect,useMemo,useRef} from 'react';
import * as T from 'three';
import {PALETTE} from '../data/themes';
import {plan,localPoint,toWorldRotation} from '../data/layout';
import * as kit from './themeKit';
import {useWallMode} from './realView';

/* =====================================================================
 * Bespoke Heritage Fixtures from Reference Folders 04_ & 05_:
 *  1. Brass Cylinder Wall Sconces (flanking KHUNG TRANH LỚN, lobby console & entry)
 *  2. Slender Antique Brass Standing Floor Lamps (open circular ring base,
 *     curved slender stem, glowing cream silk cylindrical shade — Lounge & Sofa)
 *  3. Sculpted 3D Walnut Lotus Medallion Reliefs flanking the bar-back landscape painting
 * ===================================================================== */

/** Antique brass wall sconce with glowing cream silk-linen cylindrical shade. */
export function BrassWallSconce({position,rotY=0,scale=1}:{position:[number,number,number];rotY?:number;scale?:number}){
 const p=PALETTE!;
 const shadeMat=useMemo(()=>new T.MeshPhysicalMaterial({
  color:'#f7f0e2',
  emissive:new T.Color(p.lamp),
  emissiveIntensity:1.55,
  roughness:.75,
  sheen:.6,
  sheenColor:new T.Color('#fff5e0'),
  side:T.DoubleSide,
 }),[p.lamp]);
 const prevShade=useRef(shadeMat);
 useEffect(()=>{if(prevShade.current&&prevShade.current!==shadeMat)prevShade.current.dispose();prevShade.current=shadeMat;},[shadeMat]);

 return <group position={position} rotation={[0,rotY,0]} scale={scale} raycast={()=>null}>
  {/* Stepped antique brass backplate */}
  <mesh position={[0,0,.012]} rotation={[Math.PI/2,0,0]} material={kit.brass()}>
   <cylinderGeometry args={[.042,.048,.024,20]}/>
  </mesh>
  {/* Horizontal arm & vertical drop finial */}
  <mesh position={[0,0,.055]} rotation={[Math.PI/2,0,0]} material={kit.brass()}>
   <cylinderGeometry args={[.008,.008,.085,12]}/>
  </mesh>
  <mesh position={[0,-.035,.095]} material={kit.brass()}>
   <cylinderGeometry args={[.011,.007,.11,12]}/>
  </mesh>
  {/* Warm glowing cylindrical cream silk shade */}
  <mesh position={[0,.085,.095]} material={shadeMat}>
   <cylinderGeometry args={[.056,.062,.21,24,1,true]}/>
  </mesh>
  {/* Top & bottom brass shade trim rings + warm inner bulb core */}
  <mesh position={[0,.19,.095]} rotation={[Math.PI/2,0,0]} material={kit.brass()}>
   <torusGeometry args={[.056,.0045,8,24]}/>
  </mesh>
  <mesh position={[0,-.02,.095]} rotation={[Math.PI/2,0,0]} material={kit.brass()}>
   <torusGeometry args={[.062,.0045,8,24]}/>
  </mesh>
  <mesh position={[0,.065,.095]} material={kit.glow(p.lamp,3.2)}>
   <sphereGeometry args={[.024,12,10]}/>
  </mesh>
 </group>;
}

/** Slender antique brass standing floor lamp with open ring base & cylindrical silk shade (ref: 05_ lounge). */
function BrassFloorLamp({position,rotY=0}:{position:[number,number,number];rotY?:number}){
 const p=PALETTE!;
 const shadeMat=useMemo(()=>new T.MeshPhysicalMaterial({
  color:'#f6efe0',
  emissive:new T.Color(p.lamp),
  emissiveIntensity:1.35,
  roughness:.78,
  sheen:.65,
  sheenColor:new T.Color('#fff4de'),
  side:T.DoubleSide,
 }),[p.lamp]);
 const prevShade=useRef(shadeMat);
 useEffect(()=>{if(prevShade.current&&prevShade.current!==shadeMat)prevShade.current.dispose();prevShade.current=shadeMat;},[shadeMat]);

 return <group position={position} rotation={[0,rotY,0]} raycast={()=>null}>
  {/* Open circular brushed brass ring base resting flush on floor */}
  <mesh position={[0,.012,0]} rotation={[Math.PI/2,0,0]} material={kit.brass()} castShadow>
   <torusGeometry args={[.165,.011,10,32]}/>
  </mesh>
  {/* Rear collar + slender vertical brass stem (1.64 m tall) */}
  <mesh position={[0,.83,-.165]} material={kit.brass()} castShadow>
   <cylinderGeometry args={[.009,.011,1.64,12]}/>
  </mesh>
  {/* Smooth cantilevered top arm reaching over shade center */}
  <mesh position={[0,1.65,-.082]} rotation={[Math.PI/2,0,0]} material={kit.brass()} castShadow>
   <cylinderGeometry args={[.0085,.0085,.17,12]}/>
  </mesh>
  <mesh position={[0,1.59,0]} material={kit.brass()}>
   <cylinderGeometry args={[.008,.008,.12,12]}/>
  </mesh>
  {/* Tall cylindrical silk-linen shade */}
  <mesh position={[0,1.40,0]} material={shadeMat} castShadow>
   <cylinderGeometry args={[.128,.135,.35,28,1,true]}/>
  </mesh>
  <mesh position={[0,1.575,0]} rotation={[Math.PI/2,0,0]} material={kit.brass()}>
   <torusGeometry args={[.128,.005,8,28]}/>
  </mesh>
  <mesh position={[0,1.225,0]} rotation={[Math.PI/2,0,0]} material={kit.brass()}>
   <torusGeometry args={[.135,.005,8,28]}/>
  </mesh>
  {/* Inner diffuser bulb */}
  <mesh position={[0,1.38,0]} material={kit.glow(p.lamp,3.0)}>
   <sphereGeometry args={[.04,12,10]}/>
  </mesh>
 </group>;
}

/** Layered 3D carved dark-walnut lotus medallion relief (ref: imperial_mural_bedroom_01 flanking panels). */
export function CarvedLotusMedallion({position,rotY=0,scale=1,color}:{position:[number,number,number];rotY?:number;scale?:number;color?:string}){
 const mat=color?kit.wood(color,.5):kit.wood(PALETTE!.woodDark,.45);
 const petals:[number,number,number,number][]=[
  [0,.042,0,.048],         // Center upright lotus petal
  [-.044,.032,.36,.042],   // Inner left petal
  [.044,.032,-.36,.042],   // Inner right petal
  [-.088,.014,.74,.038],   // Mid left petal
  [.088,.014,-.74,.038],   // Mid right petal
  [-.128,-.004,1.12,.032], // Outer left scroll
  [.128,-.004,-1.12,.032], // Outer right scroll
 ];
 return <group position={position} rotation={[0,rotY,0]} scale={scale} raycast={()=>null}>
  {/* Curved base cradle */}
  <mesh position={[0,-.016,.008]} material={mat}>
   <boxGeometry args={[.22,.018,.016]}/>
  </mesh>
  {petals.map(([px,py,rz,len],i)=><mesh key={i} position={[px,py,.01]} rotation={[0,0,rz]} scale={[.48,1,.32]} material={mat}>
   <sphereGeometry args={[len,10,8]}/>
  </mesh>)}
 </group>;
}

/** Places all FOH wall sconces, carved lotus reliefs & standing brass floor lamps cleanly anchored to the plan. */
export function WallFixtures(){
 const wallMode=useWallMode();
 const p=PALETTE;
 const show=!!p&&wallMode==='full';

 const barBack=plan.items.find(i=>i.id==='w_bar_back');
 const lobbyWall=plan.items.find(i=>i.id==='w_11');
 const mainDoor=plan.items.find(i=>i.id==='door_main');
 const sofa=plan.items.find(i=>i.id==='it_lounge_sofa');
 const col3a=plan.items.find(i=>i.id==='col_3a');

 // Compute exact bar-back painting bounds so sconces & lotus reliefs flank it symmetrically!
 const barDecor=useMemo(()=>{
  if(!show||!barBack)return null;
  const pier=plan.items.find(i=>i.id==='col_p22_door');
  const left=barBack.x-barBack.w/2,right=pier?pier.x-pier.w/2:barBack.x+barBack.w/2;
  const cx=(left+right)/2,faceZ=barBack.y+barBack.d/2+.006;
  const halfSpan=Math.min(1.42,(right-left)/2-.08);
  return {cx,faceZ,halfSpan};
 },[show,barBack]);

 // Standing floor lamps tightly anchored to the 45-degree Lounge axis & West Sofa column
 const floorLamps=useMemo(()=>{
  if(!show)return [];
  const out:{pos:[number,number,number];rotY:number}[]=[];
  if(sofa){
   const r=toWorldRotation(sofa.rot);
   const pR=localPoint(sofa,1.66,.26);
   const pL=localPoint(sofa,-1.68,.22);
   out.push({pos:[pR[0],0,pR[1]],rotY:r-.45});
   out.push({pos:[pL[0],0,pL[1]],rotY:r+.45});
  }
  if(col3a){
   out.push({pos:[col3a.x+.58,0,col3a.y+.05],rotY:Math.PI*.75});
  }
  return out;
 },[show,sofa,col3a]);

 if(!show)return null;

 return <group raycast={()=>null}>
  {/* 1. Flanking pair of brass wall sconces + carved lotus medallions beside KHUNG TRANH LỚN on w_bar_back */}
  {barDecor&&<>
   <BrassWallSconce position={[barDecor.cx-barDecor.halfSpan,1.94,barDecor.faceZ]} rotY={0}/>
   <BrassWallSconce position={[barDecor.cx+barDecor.halfSpan,1.94,barDecor.faceZ]} rotY={0}/>
   {p.column==='chinoiserie'&&<>
    <CarvedLotusMedallion position={[barDecor.cx-barDecor.halfSpan,1.46,barDecor.faceZ]} rotY={0} scale={1.05}/>
    <CarvedLotusMedallion position={[barDecor.cx+barDecor.halfSpan,1.46,barDecor.faceZ]} rotY={0} scale={1.05}/>
   </>}
  </>}

  {/* 2. Symmetric pair of brass wall sconces framing the Lobby Lotus Console against w_11 (facing +X into lobby) */}
  {lobbyWall&&<>
   <BrassWallSconce position={[lobbyWall.x+lobbyWall.d/2+.008,1.88,lobbyWall.y-.56]} rotY={Math.PI/2}/>
   <BrassWallSconce position={[lobbyWall.x+lobbyWall.d/2+.008,1.88,lobbyWall.y+.56]} rotY={Math.PI/2}/>
  </>}

  {/* 3. Grand Entry Door flanking sconces on the dining side facing the Flower Table & Crystal Chandelier */}
  {mainDoor&&<>
   <BrassWallSconce position={[mainDoor.x+.10,1.92,mainDoor.y-mainDoor.w/2-.24]} rotY={Math.PI/2}/>
   <BrassWallSconce position={[mainDoor.x+.10,1.92,mainDoor.y+mainDoor.w/2+.24]} rotY={Math.PI/2}/>
  </>}

  {/* 4. Slender antique brass standing floor lamps anchoring Lounge Sofa & West Sofa */}
  {floorLamps.map((fl,i)=><BrassFloorLamp key={i} position={fl.pos} rotY={fl.rotY}/>)}
 </group>;
}
