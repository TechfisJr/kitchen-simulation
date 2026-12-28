import {Suspense,useMemo} from 'react';
import {useGLTF} from '@react-three/drei';
import * as T from 'three';
import {CEILING_HEIGHT} from '../data/realistic';
import {prepFohGlb} from './Furniture';
import {PALETTE} from '../data/themes';

/* =====================================================================
 * D02 · DiningPendant: Cycles-audited SOLAVITA Indochine 36-pleat
 * glowing cream-silk & antique brass pendant with frosted opal diffuser.
 * GLB origin sits at shade bottom (Y = 0) and rises 1.00 m to canopy.
 * ===================================================================== */

const PENDANT_URL='/assets/furniture/pendant_indochine_pleated.glb';

function DiningPendantInner({x,z,bottom=2.5,lamp}:{x:number;z:number;bottom?:number;lamp:string}){
 const gltf=useGLTF(PENDANT_URL);
 const model=useMemo(()=>{
  prepFohGlb(gltf.scene);
  const clone=gltf.scene.clone(true);
  const col=new T.Color(lamp);
  clone.traverse(o=>{
   if(!(o instanceof T.Mesh))return;
   o.castShadow=false;
   o.receiveShadow=false;
   o.raycast=()=>{};
   const m=o.material;
   if(m instanceof T.MeshStandardMaterial){
    if(m.name.includes('Pleated_Silk_Shade')){m.emissive=col;m.emissiveIntensity=2.15;}
    else if(m.name.includes('Opal_Ribbed')){m.emissive=col;m.emissiveIntensity=2.6;}
   }
  });
  return clone;
 },[gltf,lamp]);
 const dropScale=Math.max(.5,(CEILING_HEIGHT-bottom)/1.0);
 return <group position={[x,bottom,z]} scale={[1,dropScale,1]} raycast={()=>null}>
  <primitive object={model}/>
 </group>;
}

export function DiningPendant(props:{x:number;z:number;bottom?:number;lamp:string}){
 // Trúc: the woven bamboo serpents and the table lamps light the tables.
 if(PALETTE?.column==='bamboo')return null;
 return <Suspense fallback={null}><DiningPendantInner {...props}/></Suspense>;
}

useGLTF.preload(PENDANT_URL);
