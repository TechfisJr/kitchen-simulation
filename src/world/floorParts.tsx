import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import type {PlanItem} from '../data/layout';
import {CEILING_HEIGHT} from '../data/realistic';
import {PALETTE} from '../data/themes';
import * as kit from './themeKit';
import {useWallMode} from './realView';
import {mergeOrNull,pushBox} from './moulding';

/* Architectural parts shared by floors drawn with FloorShell. */

export type Boxes=[number,number,number,number,number,number][];
/** Boxes [x,y,z,w,h,d] merged into one mesh. */
export function Merged({boxes,material,shadow=true}:{boxes:Boxes;material:T.Material;shadow?:boolean}){
 const geometry=useMemo(()=>{const l:T.BufferGeometry[]=[];for(const b of boxes)pushBox(l,...b);return mergeOrNull(l);},[JSON.stringify(boxes)]);
 useEffect(()=>()=>geometry?.dispose(),[geometry]);
 return geometry?<mesh geometry={geometry} material={material} castShadow={shadow} receiveShadow/>:null;
}

let pane:T.MeshPhysicalMaterial|null=null;
/** Clear glazing: reflections without transmission (cheap on integrated graphics). */
export const paneMaterial=()=>pane??=new T.MeshPhysicalMaterial({color:'#d5e2e0',transparent:true,opacity:.13,depthWrite:false,roughness:.03,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:1.5,side:T.DoubleSide});

/** Main entrance: glazed timber double door with moulded stiles, brass pulls and a transom light. Opens inwards (+z). */
export function MainGlazedDoor({it,open}:{it:PlanItem;open:boolean}){
 const mode=useWallMode(),full=mode==='full',h=mode==='plan'?.16:mode==='cut'?1.02:Math.min(it.h,CEILING_HEIGHT-.45),w=it.w,lw=w/2;
 const left=useRef<T.Group>(null),right=useRef<T.Group>(null);
 useFrame((_,dt)=>{const t=open?Math.PI/2:0;if(left.current)left.current.rotation.y=T.MathUtils.damp(left.current.rotation.y,-t,6,dt);if(right.current)right.current.rotation.y=T.MathUtils.damp(right.current.rotation.y,t,6,dt);});
 const p=PALETTE,wood=p?kit.wood(p.woodDark,.42):kit.paint('#3a2a1f'),brass=p?kit.brass():kit.paint('#b99a58'),H=CEILING_HEIGHT;
 const frame:Boxes=[[-w/2-.07,(full?H:h)/2,0,.14,full?H:h,.2],[w/2+.07,(full?H:h)/2,0,.14,full?H:h,.2]];
 if(full)frame.push([0,h+.05,0,w,.1,.2],[0,H-.09,0,w+.28,.18,.22],[0,H-.2,0,w+.28,.03,.26],[0,h+.115,0,w+.1,.03,.25],[0,(h+H)/2,0,.04,H-h-.2,.06],[-w/4,(h+H)/2,0,.03,H-h-.2,.05],[w/4,(h+H)/2,0,.03,H-h-.2,.05]);
 const leaf=(s:1|-1)=>{const cx=s*lw/2,g=.006,kick=full?.34:.1,b:Boxes=[[s*.05,h/2,0,.09,h-.02,.05],[s*(lw-.05-g),h/2,0,.09,h-.02,.05],[cx,h-.07,0,lw-.02,.11,.05],[cx,kick/2+.02,0,lw-.02,kick,.05]];
  if(full)b.push([cx,kick/2+.02,0,lw-.28,kick-.14,.066],[cx,h*.42,0,lw-.18,.035,.042]);
  return <group userData={{batchSkip:true,componentId:'door'}} ref={s>0?left:right} position={[-s*w/2,0,0]} rotation={[0,open?-s*Math.PI/2:0,0]}>
   <Merged boxes={b} material={wood}/>
   <mesh position={[cx,h/2,0]} material={paneMaterial()}><boxGeometry args={[lw-.18,h-.2,.012]}/></mesh>
   {full&&<Merged boxes={[[s*(lw-.055),1.12,.055,.022,.62,.022],[s*(lw-.055),1.12,-.055,.022,.62,.022],[s*(lw-.055),1.38,0,.014,.014,.1],[s*(lw-.055),.86,0,.014,.014,.1],[cx,kick+.03,.027,lw-.2,.008,.006],[cx,h-.13,.027,lw-.2,.008,.006]]} material={brass}/>}
  </group>;};
 return <>
  <Merged boxes={frame} material={wood}/>
  {full&&<mesh position={[0,(h+H)/2-.03,0]} material={paneMaterial()}><boxGeometry args={[w,H-h-.2,.012]}/></mesh>}
  {leaf(1)}{leaf(-1)}
  <mesh position={[0,.006,0]} receiveShadow material={brass}><boxGeometry args={[w,.012,.12]}/></mesh>
 </>;
}
