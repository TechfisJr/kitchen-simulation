import {Suspense,useMemo} from 'react';
import {useGLTF} from '@react-three/drei';
import * as T from 'three';
import {PALETTE} from '../data/themes';
import {plan,localPoint,toWorldRotation} from '../data/layout';
import * as kit from './themeKit';
import {useWallMode} from './realView';
import {prepFohGlb} from './Furniture';

/* =====================================================================
 * D03 · Bespoke Indochine Heritage Accent Fixtures (Cycles-audited GLBs):
 *  1. BrassWallSconce (x6): cast antique brass swan-arm sconce + 24-pleat silk shade
 *  2. BrassFloorLamp  (x3): marble & brass arc standing lamp + 32-pleat silk shade
 *  3. CarvedLotusMedallion (x2): 3D carved dark-walnut lotus reliefs
 * ===================================================================== */

const SCONCE_URL='/assets/furniture/wall_sconce_indochine.glb';
const FLOOR_LAMP_URL='/assets/furniture/floor_lamp_indochine.glb';

function cloneLamp(scene:T.Object3D,lampColor:string,castShadow:boolean){
 prepFohGlb(scene);
 const clone=scene.clone(true);
 const col=new T.Color(lampColor);
 clone.traverse(o=>{
  if(!(o instanceof T.Mesh))return;
  o.castShadow=castShadow;
  o.receiveShadow=castShadow;
  o.raycast=()=>{};
  const m=o.material;
  if(m instanceof T.MeshStandardMaterial&&m.name.includes('Pleated_Silk_Shade')){
   m.side=T.DoubleSide;m.emissive=col;m.emissiveIntensity=2.05;
  }
 });
 return clone;
}

function BrassWallSconceInner({position,rotY=0,scale=1}:{position:[number,number,number];rotY?:number;scale?:number}){
 const p=PALETTE!;
 const gltf=useGLTF(SCONCE_URL);
 const model=useMemo(()=>cloneLamp(gltf.scene,p.lamp,false),[gltf,p.lamp]);
 return <group position={position} rotation={[0,rotY,0]} scale={scale} raycast={()=>null}>
  <primitive object={model}/>
 </group>;
}

/** Antique brass swan-arm wall sconce with glowing 24-pleat cream silk shade. */
export function BrassWallSconce(props:{position:[number,number,number];rotY?:number;scale?:number}){
 return <Suspense fallback={null}><BrassWallSconceInner {...props}/></Suspense>;
}

function BrassFloorLampInner({position,rotY=0}:{position:[number,number,number];rotY?:number}){
 const p=PALETTE!;
 const gltf=useGLTF(FLOOR_LAMP_URL);
 const model=useMemo(()=>cloneLamp(gltf.scene,p.lamp,true),[gltf,p.lamp]);
 return <group position={position} rotation={[0,rotY,0]} raycast={()=>null}>
  <primitive object={model}/>
 </group>;
}

/** Slender antique brass & marble arc floor lamp with glowing 32-pleat cream silk drum shade. */
function BrassFloorLamp(props:{position:[number,number,number];rotY?:number}){
 return <Suspense fallback={null}><BrassFloorLampInner {...props}/></Suspense>;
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

useGLTF.preload(SCONCE_URL);
useGLTF.preload(FLOOR_LAMP_URL);
